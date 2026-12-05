import pool from '../config/db.js';
import { paidStatusSql } from './leaveService.js';
import { workDate } from '../utils/workDate.js';

export const payrollEmployeeQuery = `
    SELECT e.*, e.joining_date::text AS joining_date_key, s.shift_type
    FROM sa_employees e
    LEFT JOIN LATERAL (
        SELECT shift_type FROM sa_work_shifts
        WHERE lower(trim(shift_name)) = lower(trim(e.shift))
        ORDER BY id LIMIT 1
    ) s ON true`;

export function payrollPeriods(count, today = workDate()) {
    return Array.from({ length: count }, (_, offset) => {
        const year = Number(today.slice(0, 4));
        const month = Number(today.slice(5, 7)) - 1 - offset;
        const start = new Date(Date.UTC(year, month, 1));
        const end = new Date(Date.UTC(year, month + 1, 0));
        return {
            firstDay: start.toISOString().slice(0, 10),
            lastDay: end.toISOString().slice(0, 10),
            monthLabel: start.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
        };
    });
}

const groupByEmployee = (rows) => Map.groupBy(rows, row => row.employee_id);

export async function payrollInputs(employees, periods, db = pool) {
    const ids = employees.map(employee => employee.employee_id);
    const from = periods.at(-1).firstDay;
    const to = periods[0].lastDay;
    const args = [ids, from, to];
    const queries = [
        `SELECT employee_id, date::text FROM emp_attendance
            WHERE employee_id=ANY($1) AND date BETWEEN $2 AND $3 AND clock_in IS NOT NULL`,
        `SELECT employee_id, from_date::text, to_date::text, ${paidStatusSql()} AS paid_status
            FROM emp_leave_requests WHERE applicant_role='employee' AND status='Approved'
            AND employee_id=ANY($1) AND from_date <= $3 AND to_date >= $2`,
        `SELECT e.employee_id, h.holiday_date::text FROM sa_employees e
            JOIN sa_company_profiles c ON lower(trim(c.company_name))=lower(trim(e.company))
            JOIN sa_holidays h ON h.company_id=c.id
            LEFT JOIN sa_branches b ON b.id=h.branch_id AND b.company_id=c.id
            LEFT JOIN sa_departments d ON d.id=h.department_id
            WHERE e.employee_id=ANY($1) AND h.holiday_date BETWEEN $2 AND $3
            AND h.status='Active' AND h.type <> 'WEEKLY_OFF'
            AND (h.branch_id IS NULL OR lower(trim(b.branch_name))=lower(trim(e.branch)))
            AND (h.department_id IS NULL OR lower(trim(d.department_name))=lower(trim(e.department)))`
    ];
    const results = [];
    if (db === pool) results.push(...await Promise.all(queries.map(sql => pool.query(sql, args))));
    else {
        for (const sql of queries) results.push(await db.query(sql, args));
    }
    const [attendance, leave, holidays] = results;

    const punches = groupByEmployee(attendance.rows);
    const leaves = groupByEmployee(leave.rows);
    const holidaysByEmployee = groupByEmployee(holidays.rows);
    return new Map(ids.map(id => [id, {
        punches: new Set((punches.get(id) || []).map(row => row.date)),
        holidays: new Set((holidaysByEmployee.get(id) || []).map(row => row.holiday_date)),
        leave: leaves.get(id) || []
    }]));
}

const amount = (value) => Number(value) || 0;
const sum = (values) => Object.values(values).reduce((total, value) => total + value, 0);

export function calculateEmployeePayroll(emp, period, { punches, holidays, leave }, today = workDate(), eligibleFrom = null) {
    const { firstDay, lastDay, monthLabel } = period;
    const daysInMonth = Number(lastDay.slice(8));
    const shiftName = (emp.shift || '').toLowerCase();
    const shiftType = emp.shift_type?.trim() ||
        (shiftName.includes('development') ? 'Development Fixed' : shiftName.includes('flex') ? 'Flexible' : 'Fixed');
    const isFlexibleShift = ['Flexible', 'Development Fixed'].includes(shiftType);
    const allowedUnpaidGraceDays = isFlexibleShift ? 2 : 0;
    const earnings = {
        basic: amount(emp.basic_salary),
        hra: amount(emp.hra),
        conveyance: amount(emp.conveyance),
        medical: amount(emp.medical),
        specialAllowance: amount(emp.special_allowance),
        otherAllowances: amount(emp.other_allowances)
    };
    const configuredDeductions = {
        epf: amount(emp.epf),
        esi: amount(emp.esi),
        healthInsurance: amount(emp.health_insurance),
        pt: amount(emp.pt),
        tds: amount(emp.tds),
        leaves: amount(emp.leaves)
    };

    let presentDays = 0;
    let paidLeaveDays = 0;
    let unpaidLeaveDays = 0;
    let unclassifiedLeaveDays = 0;
    let holidayDays = 0;
    let weekOffCount = 0;
    let absentDays = 0;
    let projectedDays = 0;

    const periodLeave = leave.filter(row => row.from_date <= lastDay && row.to_date >= firstDay);
    for (let day = 1; day <= daysInMonth; day++) {
        const date = `${firstDay.slice(0, 7)}-${String(day).padStart(2, '0')}`;
        const weekday = new Date(date).getUTCDay();
        if (date <= today && punches.has(date)) {
            presentDays++;
        } else if (weekday === 0 || (weekday === 6 && [2, 4].includes(Math.ceil(day / 7)))) {
            weekOffCount++;
        } else if (holidays.has(date)) {
            holidayDays++;
        } else if (!eligibleFrom || date >= eligibleFrom) {
            const matching = periodLeave.filter(row => row.from_date <= date && date <= row.to_date);
            const classifications = new Set(matching.map(row => row.paid_status).filter(Boolean));
            if (classifications.size === 1 && classifications.has('Paid')) paidLeaveDays++;
            else if (classifications.size === 1 && classifications.has('Unpaid')) unpaidLeaveDays++;
            else if (matching.length) unclassifiedLeaveDays++;
            else if (date <= today) absentDays++;
            else projectedDays++;
        }
    }

    const countableDays = daysInMonth - weekOffCount;
    const grossSalary = sum(earnings);
    const dailyRate = grossSalary / (countableDays || 1);
    const rawMissingDays = absentDays + unpaidLeaveDays;
    const forgivenDays = Math.min(rawMissingDays, allowedUnpaidGraceDays);
    const deductibleMissingDays = rawMissingDays - forgivenDays;
    // Allocate the existing combined grace to absences first to show the incremental leave cost.
    const deductibleAbsenceDays = Math.max(0, absentDays - allowedUnpaidGraceDays);
    const absenceDeduction = deductibleAbsenceDays * dailyRate;
    const unpaidLeaveDeduction = (deductibleMissingDays - deductibleAbsenceDays) * dailyRate;
    const totalAttendanceDeduction = absenceDeduction + unpaidLeaveDeduction;
    const otherDeductions = sum(configuredDeductions);
    const totalDeductions = otherDeductions + totalAttendanceDeduction;
    const netSalary = grossSalary - totalDeductions;

    return {
        monthLabel, daysInMonth, countableDays, presentDays, paidLeaveDays, unpaidLeaveDays,
        unclassifiedLeaveDays, holidayDays, weekOffCount, absentDays, projectedDays, rawMissingDays,
        forgivenDays, deductibleMissingDays, shiftType, isFlexibleShift, allowedUnpaidGraceDays,
        totalPaidDays: presentDays + paidLeaveDays + holidayDays + projectedDays + forgivenDays,
        dailyRate, grossSalary, otherDeductions, totalDeductions, netSalary, earnings,
        deductions: { ...configuredDeductions, absenceDeduction, unpaidLeaveDeduction, totalAttendanceDeduction }
    };
}
