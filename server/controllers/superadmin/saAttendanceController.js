import { calculateEmployeePayroll, payrollEmployeeQuery, payrollInputs, payrollPeriods } from '../../services/employeePayrollService.js';
import { paidStatusSql } from '../../services/leaveService.js';
import { attendancePunchFields } from '../../utils/attendancePunches.js';
import { isDateKey, workDate, workTimeZone } from '../../utils/workDate.js';
import pool from '../../config/db.js';
import { applicableSalaryVersions, applySalaryVersion } from '../../services/employeeSalaryVersionService.js';
import { lockedPayrollRates } from '../../services/lockedPayrollService.js';

// Configurable GPS freshness threshold (default: 2 minutes)
const STALE_THRESHOLD_MS = (parseInt(process.env.GPS_STALE_MINUTES || '2', 10) || 2) * 60 * 1000;

// Haversine formula to calculate distance in km between two GPS points
const calcDistanceKm = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const getAttendanceOverview = async (req, res) => {
    try {
        const { date, company, branch, department } = req.query;
        const today = workDate();
        const targetDate = date || today;
        if (!isDateKey(targetDate)) return res.status(400).json({ message: 'Invalid attendance date.' });

        let empQuery = `${payrollEmployeeQuery} WHERE e.status = 'Active'`;
        const empParams = [];
        
        if (company && company !== 'All') {
            empParams.push(company);
            empQuery += ` AND e.company = $${empParams.length}`;
        }
        if (branch && branch !== 'All') {
            empParams.push(branch);
            empQuery += ` AND e.branch = $${empParams.length}`;
        }
        if (department && department !== 'All') {
            empParams.push(department);
            empQuery += ` AND e.department = $${empParams.length}`;
        }

        const empResult = await pool.query(empQuery, empParams);
        const employees = empResult.rows;

        if (employees.length === 0) {
            return res.status(200).json({ records: [], metrics: { present: 0, absent: 0, pendingApproval: 0, onLeave: 0, wfh: 0, total: 0 } });
        }

        const empIds = employees.map(e => e.employee_id);

        const attQuery = `
            SELECT * FROM emp_attendance 
            WHERE date = $1 AND employee_id = ANY($2::varchar[])
            ORDER BY clock_in ASC
        `;
        const periods = payrollPeriods(1, targetDate);
        const current = periods[0].firstDay === payrollPeriods(1, today)[0].firstDay;
        const employeeAccounts = employees.map(employee => employee.id);
        const [attResult, inputs, versions, lockedRates] = await Promise.all([
            pool.query(attQuery, [targetDate, empIds]),
            current ? payrollInputs(employees, periods) : null,
            current ? applicableSalaryVersions(pool, employeeAccounts, periods[0].firstDay) : new Map(),
            lockedPayrollRates(employeeAccounts, periods[0].firstDay)
        ]);

        const attendanceMap = {};
        attResult.rows.forEach(row => {
            if (!attendanceMap[row.employee_id]) attendanceMap[row.employee_id] = [];
            attendanceMap[row.employee_id].push(row);
        });

        const leaveQuery = `
            SELECT employee_id, leave_type, ${paidStatusSql()} AS paid_status FROM emp_leave_requests
            WHERE status = 'Approved' AND applicant_role = 'employee'
            AND from_date <= $1 AND to_date >= $1
            AND employee_id = ANY($2::varchar[])
        `;
        const leaveResult = await pool.query(leaveQuery, [targetDate, empIds]);
        
        const leaveMap = {};
        leaveResult.rows.forEach(row => {
            leaveMap[row.employee_id] = row;
        });

        let present = 0, absent = 0, pendingApproval = 0, onLeave = 0, wfh = 0;

        const sumHours = (logs) => {
            let totalMins = 0;
            logs.forEach(log => {
                if (log.total_hours && log.total_hours !== 'In Progress' && log.total_hours !== 'Missed Checkout') {
                    const [h, m] = log.total_hours.replace(' Hrs', '').split(':').map(Number);
                    totalMins += (h * 60) + (m || 0);
                }
            });
            if (totalMins === 0) return null;
            const hrs = Math.floor(totalMins / 60).toString().padStart(2, '0');
            const mins = (totalMins % 60).toString().padStart(2, '0');
            return `${hrs}:${mins} Hrs`;
        };

        const records = employees.map(emp => {
            const logs = attendanceMap[emp.employee_id];
            const leave = leaveMap[emp.employee_id];
            
            let status = 'Absent';
            let first_clock_in = null;
            let last_clock_out = null;
            let total_hours = null;
            let is_working = false;

            if (leave && !logs?.some(log => log.clock_in)) {
                status = 'On Leave';
                onLeave++;
            } else if (logs && logs.length > 0) {
                first_clock_in = logs[0].clock_in;
                const latestLog = logs[logs.length - 1];
                last_clock_out = latestLog.clock_out;
                is_working = latestLog.clock_out === null;
                total_hours = sumHours(logs);
                
                if (logs.some(l => l.status?.includes('Pending Approval'))) {
                    status = 'Absent (Pending Approval)';
                    pendingApproval++;
                } else if (emp.location?.toLowerCase().includes('remote') || emp.location?.toLowerCase().includes('wfh')) {
                    status = 'WFH';
                    wfh++;
                } else {
                    status = 'Present';
                    present++;
                }
            } else {
                absent++;
            }

            const savedRate = lockedRates.get(emp.id);
            const payroll = savedRate == null && inputs && calculateEmployeePayroll(
                applySalaryVersion(emp, versions.get(emp.id)), periods[0], inputs.get(emp.employee_id), today, emp.joining_date_key
            );
            const liveRate = payroll?.grossSalary > 0 && Number.isFinite(payroll.dailyRate) ? payroll.dailyRate : null;
            const perDaySalary = Number.isFinite(savedRate) ? savedRate : liveRate;

            return {
                id: emp.employee_id,
                first_name: emp.first_name,
                last_name: emp.last_name,
                employee_id: emp.employee_id,
                company: emp.company,
                branch: emp.branch,
                department: emp.department,
                location: emp.location,
                shift: emp.shift,
                first_clock_in,
                last_clock_out,
                total_hours,
                is_working,
                status,
                per_day_salary: perDaySalary,
                per_day_salary_status: perDaySalary !== null ? 'available' : current ? 'not_configured' : 'period_unavailable',
                calculated_pay: perDaySalary,
                daily_logs: logs || [],
                leave_type: status === 'On Leave' ? leave.leave_type : null,
                paid_status: status === 'On Leave' ? leave.paid_status : null
            };
        });

        res.status(200).json({
            records,
            metrics: { present, absent, pendingApproval, onLeave, wfh, total: employees.length }
        });
    } catch (error) {
        console.error('Overview Error:', error);
        res.status(500).json({ message: 'Error fetching attendance overview' });
    }
};

// NEW: Get all currently active (checked-in) employees with their latest GPS ping
export const getLiveTrackingData = async (req, res) => {
    try {
        const { company, branch, department } = req.query;

        const filterClauses = [];
        const params = [];

        if (company && company !== 'All') {
            params.push(company);
            filterClauses.push(`e.company = $${params.length}`);
        }
        if (branch && branch !== 'All') {
            params.push(branch);
            filterClauses.push(`e.branch = $${params.length}`);
        }
        if (department && department !== 'All') {
            params.push(department);
            filterClauses.push(`e.department = $${params.length}`);
        }

        const whereFilter = filterClauses.length > 0 ? `AND ${filterClauses.join(' AND ')}` : '';

        // Latest active session per employee + latest GPS log for that session
        const activeQuery = `
            WITH latest_active_sessions AS (
                SELECT DISTINCT ON (a.employee_id)
                    a.id AS attendance_id,
                    a.employee_id,
                    a.date,
                    a.clock_in,
                    a.clock_in_location,
                    a.status AS attendance_status
                FROM emp_attendance a
                WHERE a.clock_in IS NOT NULL AND a.clock_out IS NULL
                ORDER BY a.employee_id, a.clock_in DESC
            ),
            latest_gps AS (
                SELECT DISTINCT ON (l.attendance_id)
                    l.attendance_id,
                    l.latitude,
                    l.longitude,
                    l.accuracy,
                    l.recorded_at
                FROM emp_location_logs l
                ORDER BY l.attendance_id, l.recorded_at DESC
            )
            SELECT
                e.employee_id,
                e.first_name,
                e.last_name,
                e.company,
                e.branch,
                e.department,
                e.designation,
                s.attendance_id,
                s.date,
                s.clock_in,
                s.clock_in_location,
                s.attendance_status,
                g.latitude,
                g.longitude,
                g.accuracy,
                g.recorded_at AS last_gps_at
            FROM latest_active_sessions s
            JOIN sa_employees e ON e.employee_id = s.employee_id
            LEFT JOIN latest_gps g ON g.attendance_id = s.attendance_id
            WHERE e.status = 'Active' ${whereFilter}
            ORDER BY s.clock_in DESC;
        `;

        // Count employees checked out today (matching same org filters)
        const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const checkedOutParams = [todayStr, ...params];
        const checkedOutFilter = filterClauses.length > 0
            ? `AND ${filterClauses.map((clause, idx) => clause.replace(`$${idx + 1}`, `$${idx + 2}`)).join(' AND ')}`
            : '';

        const checkedOutQuery = `
            SELECT COUNT(DISTINCT a.employee_id) AS count
            FROM emp_attendance a
            JOIN sa_employees e ON e.employee_id = a.employee_id
            WHERE a.date = $1
              AND a.clock_out IS NOT NULL
              AND e.status = 'Active'
              AND NOT EXISTS (
                  SELECT 1 FROM emp_attendance a2
                  WHERE a2.employee_id = a.employee_id AND a2.clock_out IS NULL
              )
              ${checkedOutFilter};
        `;

        const [activeRes, checkedOutRes] = await Promise.all([
            pool.query(activeQuery, params),
            pool.query(checkedOutQuery, checkedOutParams)
        ]);

        const nowMs = Date.now();
        let recentCount = 0;
        let staleOrUnavailableCount = 0;

        const employees = activeRes.rows.map(row => {
            const hasCoords = row.latitude !== null && row.longitude !== null;
            let trackingStatus = 'LOCATION UNAVAILABLE';

            if (hasCoords && row.last_gps_at) {
                const ageMs = nowMs - new Date(row.last_gps_at).getTime();
                if (ageMs <= STALE_THRESHOLD_MS) {
                    trackingStatus = 'ACTIVE';
                    recentCount++;
                } else {
                    trackingStatus = 'STALE';
                    staleOrUnavailableCount++;
                }
            } else {
                staleOrUnavailableCount++;
            }

            return {
                employee_id: row.employee_id,
                first_name: row.first_name,
                last_name: row.last_name,
                company: row.company,
                branch: row.branch,
                department: row.department,
                designation: row.designation,
                attendance_id: row.attendance_id,
                date: row.date,
                clock_in: row.clock_in,
                clock_in_location: row.clock_in_location,
                latitude: hasCoords ? parseFloat(row.latitude) : null,
                longitude: hasCoords ? parseFloat(row.longitude) : null,
                accuracy: row.accuracy != null ? parseFloat(row.accuracy) : null,
                last_gps_at: row.last_gps_at,
                tracking_status: trackingStatus
            };
        });

        res.status(200).json({
            staleThresholdMinutes: Math.round(STALE_THRESHOLD_MS / 60000),
            metrics: {
                totalCheckedIn: employees.length,
                recentGps: recentCount,
                staleOrUnavailable: staleOrUnavailableCount,
                checkedOutToday: parseInt(checkedOutRes.rows[0]?.count || '0', 10)
            },
            employees
        });
    } catch (error) {
        console.error('Live Tracking Fetch Error:', error);
        res.status(500).json({ message: 'Error fetching live employee tracking data.' });
    }
};

// Fetches raw historical logs (supports optional employee_id filter for Route History view)
export const getAttendanceHistoryLogs = async (req, res) => {
    try {
        const { start_date, end_date, company, branch, department, employee_id } = req.query;
        
        if (!isDateKey(start_date) || !isDateKey(end_date) || start_date > end_date) {
            return res.status(400).json({ message: 'A valid start and end date are required.' });
        }

        const params = [start_date, end_date];
        const predicates = [];
        for (const [column, value] of Object.entries({ company, branch, department, employee_id })) {
            if (value && value !== 'All') {
                params.push(value);
                predicates.push(`${column} = $${params.length}`);
            }
        }
        const scope = predicates.length ? `WHERE ${predicates.join(' AND ')}` : '';
        const punchFields = req.query.include_punch_times === '1'
            ? `, ${attendancePunchFields('a', `$${params.push(workTimeZone)}`)}` : '';
        const { rows } = await pool.query(`
            WITH members AS (SELECT employee_id FROM sa_employees ${scope}),
                 punches AS (
                    SELECT a.*${punchFields} FROM emp_attendance a JOIN members m USING(employee_id)
                    WHERE a.date BETWEEN $1 AND $2
                 ),
                 leave_days AS (
                    SELECT DISTINCT ON (l.employee_id, d.day) l.id, l.employee_id, d.day::date AS date, l.leave_type,
                        ${paidStatusSql('l.')} AS paid_status
                    FROM emp_leave_requests l JOIN members m USING(employee_id)
                    CROSS JOIN LATERAL generate_series(greatest(l.from_date,$1::date),
                        least(l.to_date,$2::date), interval '1 day') d(day)
                    WHERE l.status='Approved' AND l.applicant_role='employee'
                      AND l.from_date <= $2 AND l.to_date >= $1
                      AND NOT EXISTS (SELECT 1 FROM punches a WHERE a.employee_id=l.employee_id AND a.date=d.day::date AND a.clock_in IS NOT NULL)
                    ORDER BY l.employee_id, d.day, l.id
                 )
            SELECT date, clock_in, to_jsonb(punches) AS record FROM punches
            WHERE clock_in IS NOT NULL OR NOT EXISTS (
                SELECT 1 FROM leave_days l WHERE l.employee_id=punches.employee_id AND l.date=punches.date
            )
            UNION ALL
            SELECT date, NULL, jsonb_build_object('id', concat('leave-',id,'-',date), 'employee_id',employee_id,
                'date',date,'status','On Leave','leave_type',leave_type,'paid_status',paid_status) FROM leave_days
            ORDER BY date DESC,clock_in ASC NULLS LAST`, params);
        res.json(rows.map(row => row.record));
    } catch (error) {
        console.error('History Logs Error:', error);
        res.status(500).json({ message: 'Error fetching historical attendance logs.' });
    }
};

// Reused by both Attendance Logs and Live Tracking Route History
export const getSessionRoamingLogs = async (req, res) => {
    try {
        const { attendanceId } = req.params;

        const query = `
            SELECT id, attendance_id, employee_id, latitude, longitude, accuracy, recorded_at
            FROM emp_location_logs
            WHERE attendance_id = $1
            ORDER BY recorded_at ASC;
        `;
        const result = await pool.query(query, [attendanceId]);
        const rawLogs = result.rows;

        let totalDistanceKm = 0;
        const enrichedLogs = rawLogs.map((log, idx) => {
            const lat = parseFloat(log.latitude);
            const lng = parseFloat(log.longitude);
            let segmentKm = 0;

            if (idx > 0) {
                const prevLat = parseFloat(rawLogs[idx - 1].latitude);
                const prevLng = parseFloat(rawLogs[idx - 1].longitude);
                segmentKm = calcDistanceKm(prevLat, prevLng, lat, lng);
                totalDistanceKm += segmentKm;
            }

            return {
                ...log,
                latitude: lat,
                longitude: lng,
                segment_distance_km: Number(segmentKm.toFixed(3))
            };
        });

        res.status(200).json({
            attendanceId: Number(attendanceId),
            totalPoints: enrichedLogs.length,
            totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
            logs: enrichedLogs
        });
    } catch (error) {
        console.error('Fetch Roaming Logs Error:', error);
        res.status(500).json({ message: 'Error fetching live roaming location logs.' });
    }
};

export const adminApproveAttendance = async (req, res) => {
    try {
        const { recordId } = req.params;
        const updateQuery = `UPDATE emp_attendance SET status = 'Present' WHERE id = $1 RETURNING *;`;
        const result = await pool.query(updateQuery, [recordId]);
        if (result.rows.length === 0) return res.status(404).json({ message: 'Session not found.' });
        res.status(200).json({ message: 'Attendance late request approved successfully', record: result.rows[0] });
    } catch (error) {
        console.error('Approve Attendance Error:', error);
        res.status(500).json({ message: 'Error approving attendance request.' });
    }
};

export const adminRejectAttendance = async (req, res) => {
    try {
        const { recordId } = req.params;
        const deleteQuery = `DELETE FROM emp_attendance WHERE id = $1 RETURNING id`;
        const result = await pool.query(deleteQuery, [recordId]);
        if (result.rows.length === 0) return res.status(404).json({ message: 'Session not found.' });
        res.status(200).json({ message: 'Late request rejected and removed.' });
    } catch (error) {
        console.error('Reject Attendance Error:', error);
        res.status(500).json({ message: 'Error rejecting attendance request.' });
    }
};