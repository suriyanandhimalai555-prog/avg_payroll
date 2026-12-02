import { LeavePaymentBadge } from '../../leave/LeavePayment';
import { leaveOnDate } from '../../leave/leaveCalendar';
import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import {
    FaCalendarCheck, FaInfoCircle, FaSearch, FaFilter,
    FaUserCheck, FaUserTimes, FaLaptopHouse, FaHistory,
    FaBuilding, FaSitemap, FaClock, FaEye, FaTimes, FaDesktop,
    FaMobileAlt, FaMapMarkerAlt, FaMoneyBillWave, FaUmbrellaBeach,
    FaExclamationCircle, FaFileExcel, FaUsers, FaCheckCircle,
    FaTimesCircle, FaChevronDown, FaChevronUp, FaCodeBranch,
    FaCrown, FaUserTie, FaTasks
} from 'react-icons/fa';
import Button from '../../../components/common/Button';
import Select from '../../../components/common/Select';
import Input from '../../../components/common/Input';
import { useAuth } from '../../../context/AuthContext';

const getAuthConfig = () => ({
    headers: {
        'Content-Type': 'application/json',
        ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
    }
});

const getSafeDateStr = (dateVal) => {
    if (!dateVal) return '';
    if (typeof dateVal === 'string' && dateVal.includes('T')) return dateVal.split('T')[0];
    const d = new Date(dateVal);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
};

const dailySalaryExportColumn = 'Per-Day Salary (₹)';
const dailySalaryDecimal = new Intl.NumberFormat('en-IN', { useGrouping: false, maximumFractionDigits: 2 });
const dailySalaryUnavailable = {
    period_unavailable: 'No saved salary rate for this payroll period',
    not_configured: 'Salary is not configured',
    unsupported_role: 'This role has no calculated payroll rate'
};

function attendanceWorksheet(rows) {
    const sheet = XLSX.utils.json_to_sheet(rows);
    const column = Object.keys(rows[0]).indexOf(dailySalaryExportColumn);
    rows.forEach((row, index) => {
        if (!Number.isFinite(row[dailySalaryExportColumn])) return;
        const cell = sheet[XLSX.utils.encode_cell({ r:index + 1, c:column })];
        cell.z = '"₹"#,##0.00';
    });
    return sheet;
}

const SuperAdminAttendanceOverviewCom = () => {
    const { user } = useAuth();
    const [attendanceData, setAttendanceData] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [apiError, setApiError] = useState('');

    const [viewLog, setViewLog] = useState(null);
    const [isActionLoading, setIsActionLoading] = useState(null);

    const [companies, setCompanies] = useState([]);
    const [branches, setBranches] = useState([]);
    const [departments, setDepartments] = useState([]);

    const [filterDate, setFilterDate] = useState(new Date().toLocaleDateString('en-CA'));
    const [filterCompany, setFilterCompany] = useState('All');
    const [filterBranch, setFilterBranch] = useState('All');
    const [filterDepartment, setFilterDepartment] = useState('All');
    const [filterRole, setFilterRole] = useState('All');
    const [filterStatus, setFilterStatus] = useState('All');
    const [searchTerm, setSearchTerm] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const [expandedCompanies, setExpandedCompanies] = useState({});
    const [expandedBranches, setExpandedBranches] = useState({});
    const [expandedHeads, setExpandedHeads] = useState({});
    const [expandedCoords, setExpandedCoords] = useState({});

    const fetchOrgData = async () => {
        try {
            const [compRes, branchRes, deptRes] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-company-profile`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-branches`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-departments`, getAuthConfig()).catch(() => ({ data: [] }))
            ]);
            setCompanies(compRes.data || []);
            setBranches(branchRes.data || []);
            setDepartments(deptRes.data || []);
        } catch (error) {
            console.error('Error fetching org data:', error);
        }
    };

    const fetchAttendanceData = async () => {
        setIsLoading(true);
        setApiError('');

        try {
            const [overviewRes, coordRes, empRes] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-attendance/overview`, {
                    params: { date: filterDate },
                    ...getAuthConfig()
                }),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-coordinators`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-employees`, getAuthConfig()).catch(() => ({ data: [] }))
            ]);

            const empLookup = new Map();
            (empRes.data || []).forEach((e) => {
                if (e.employee_id) empLookup.set(String(e.employee_id).toUpperCase(), e);
            });

            const empRecords = (overviewRes.data?.records || []).map((rec) => {
                const matched = empLookup.get(String(rec.employee_id || '').toUpperCase());
                return {
                    ...rec,
                    _uid: `EMP-${rec.employee_id}`,
                    _roleType: 'Employee',
                    _isCoordinator: false,
                    coordinator_head_id: rec.coordinator_head_id ?? matched?.coordinator_head_id ?? null,
                    coordinator_head_name: rec.coordinator_head_name ?? matched?.coordinator_head_name ?? null,
                    coordinator_id: rec.coordinator_id ?? matched?.coordinator_id ?? null,
                    coordinator_name: rec.coordinator_name ?? matched?.coordinator_name ?? null
                };
            });

            const coordinatorsList = Array.isArray(coordRes.data) ? coordRes.data : [];

            const coordRecords = await Promise.all(
                coordinatorsList.map(async (coord) => {
                    const isHead = coord.coordinator_level === 'Coordinator Head';
                    let sessions = [];
                    let approvedLeaves = [];

                    try {
                        const attRes = await axios.get(
                            `${import.meta.env.VITE_API_URL}/api/coordinator-attendance/${encodeURIComponent(coord.coordinator_id)}`,
                            getAuthConfig()
                        );
                        const history = attRes.data?.history || [];
                        approvedLeaves = attRes.data?.approved_leaves || [];
                        sessions = history
                            .filter((log) => getSafeDateStr(log.date) === filterDate)
                            .sort((a, b) => new Date(a.clock_in) - new Date(b.clock_in));
                    } catch {
                        sessions = [];
                    }

                    let firstClockIn = null;
                    let lastClockOut = null;
                    let isWorking = false;
                    let totalMins = 0;
                    const leave = leaveOnDate(approvedLeaves, filterDate);
                    let status = leave ? 'On Leave' : 'Absent';

                    if (sessions.length > 0 && (!leave || sessions.some(session => session.clock_in))) {
                        firstClockIn = sessions[0].clock_in;
                        const lastSession = sessions[sessions.length - 1];
                        lastClockOut = lastSession.clock_out;
                        isWorking = !lastSession.clock_out;

                        const pendingSession = sessions.find((s) => s.status?.includes('Pending Approval'));
                        status = pendingSession ? 'Absent (Pending Approval)' : (sessions[0].status || 'Present');

                        sessions.forEach((s) => {
                            if (s.total_hours && s.total_hours !== 'In Progress' && s.total_hours !== 'Missed Checkout') {
                                const [h, m] = s.total_hours.replace(' Hrs', '').split(':').map(Number);
                                if (!isNaN(h)) totalMins += h * 60 + (m || 0);
                            }
                        });
                    }

                    const totalHoursStr = totalMins > 0
                        ? `${String(Math.floor(totalMins / 60)).padStart(2, '0')}:${String(totalMins % 60).padStart(2, '0')} Hrs`
                        : null;

                    return {
                        id: coord.id,
                        employee_id: coord.coordinator_id,
                        first_name: coord.first_name,
                        last_name: coord.last_name,
                        company: coord.company_name || 'Unassigned Company',
                        branch: coord.branch_name || 'Unassigned Branch',
                        department: coord.department_name || 'All Departments',
                        location: coord.location_name || 'N/A',
                        shift: coord.shift_name || 'General Shift',
                        first_clock_in: firstClockIn,
                        last_clock_out: lastClockOut,
                        is_working: isWorking,
                        total_hours: totalHoursStr,
                        per_day_salary: null,
                        per_day_salary_status: 'unsupported_role',
                        status,
                        paid_status: leave?.paid_status,
                        daily_logs: sessions,
                        coordinator_head_id: coord.coordinator_head_id || null,
                        coordinator_head_name: coord.coordinator_head_name || null,
                        _uid: `COORD-${coord.id}`,
                        _roleType: isHead ? 'Coordinator Head' : 'Coordinator',
                        _isCoordinator: true,
                        _isCoordHead: isHead
                    };
                })
            );

            setAttendanceData([...coordRecords, ...empRecords]);
        } catch (error) {
            console.error('Failed to load attendance data', error);
            setApiError('Failed to load attendance records. Please check your connection.');
            setAttendanceData([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (user) {
            fetchOrgData();
        }
    }, [user]);

    useEffect(() => {
        if (user) {
            fetchAttendanceData();
        }
    }, [filterDate, user]);

    const handleAction = async (action, recordId) => {
        setIsActionLoading(recordId);
        try {
            if (action === 'approve') {
                await axios.put(`${import.meta.env.VITE_API_URL}/api/sa-attendance/approve/${recordId}`, {}, getAuthConfig());
                setSuccessMsg('Late request approved successfully.');
            } else {
                await axios.delete(`${import.meta.env.VITE_API_URL}/api/sa-attendance/reject/${recordId}`, getAuthConfig());
                setSuccessMsg('Late request rejected and removed.');
            }
            setViewLog(null);
            fetchAttendanceData();
            setTimeout(() => setSuccessMsg(''), 4000);
        } catch {
            alert('Failed to process request. Please try again.');
        } finally {
            setIsActionLoading(null);
        }
    };

    const handleCompanyChange = (e) => {
        setFilterCompany(e.target.value);
        setFilterBranch('All');
        setFilterDepartment('All');
    };

    const handleBranchChange = (e) => {
        setFilterBranch(e.target.value);
        setFilterDepartment('All');
    };

    const clearFilters = () => {
        setFilterCompany('All');
        setFilterBranch('All');
        setFilterDepartment('All');
        setFilterRole('All');
        setFilterStatus('All');
        setSearchTerm('');
    };

    const hasActiveFilter = Boolean(
        searchTerm.trim() ||
        filterCompany !== 'All' ||
        filterBranch !== 'All' ||
        filterDepartment !== 'All' ||
        filterRole !== 'All' ||
        filterStatus !== 'All'
    );

    const filteredRecords = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return attendanceData.filter((record) => {
            const matchSearch = !q || `${record.first_name || ''} ${record.last_name || ''} ${record.employee_id || ''} ${record.coordinator_head_name || ''} ${record.coordinator_name || ''}`.toLowerCase().includes(q);
            const matchCompany = filterCompany === 'All' ? true : record.company === filterCompany;
            const matchBranch = filterBranch === 'All' ? true : record.branch === filterBranch;
            const matchDepartment = filterDepartment === 'All' ? true : record.department === filterDepartment;
            const matchRole = filterRole === 'All' ? true : record._roleType === filterRole;
            const matchStatus = filterStatus === 'All' ? true : record.status === filterStatus;

            return matchSearch && matchCompany && matchBranch && matchDepartment && matchRole && matchStatus;
        });
    }, [attendanceData, searchTerm, filterCompany, filterBranch, filterDepartment, filterRole, filterStatus]);

    const metrics = useMemo(() => {
        const total = filteredRecords.length;
        const present = filteredRecords.filter((r) => r.status === 'Present').length;
        const absent = filteredRecords.filter((r) => r.status === 'Absent').length;
        const pendingApproval = filteredRecords.filter((r) => r.status === 'Absent (Pending Approval)').length;
        const onLeave = filteredRecords.filter((r) => r.status === 'On Leave').length;
        const wfh = filteredRecords.filter((r) => r.status === 'WFH').length;
        return { total, present, absent, pendingApproval, onLeave, wfh };
    }, [filteredRecords]);

    const groupedAttendance = useMemo(() => {
        const companyMap = new Map();

        filteredRecords.forEach((record) => {
            const companyName = record.company?.trim() || 'Unassigned Company';
            const branchName = record.branch?.trim() || 'Unassigned Branch';

            if (!companyMap.has(companyName)) {
                companyMap.set(companyName, {
                    companyName,
                    total: 0,
                    present: 0,
                    absent: 0,
                    pending: 0,
                    onLeave: 0,
                    wfh: 0,
                    branches: new Map()
                });
            }

            const compGroup = companyMap.get(companyName);
            compGroup.total += 1;
            if (record.status === 'Present') compGroup.present += 1;
            else if (record.status === 'Absent') compGroup.absent += 1;
            else if (record.status === 'Absent (Pending Approval)') compGroup.pending += 1;
            else if (record.status === 'On Leave') compGroup.onLeave += 1;
            else if (record.status === 'WFH') compGroup.wfh += 1;

            if (!compGroup.branches.has(branchName)) {
                compGroup.branches.set(branchName, {
                    branchKey: `${companyName}::${branchName}`,
                    branchName,
                    total: 0,
                    present: 0,
                    absent: 0,
                    pending: 0,
                    onLeave: 0,
                    wfh: 0,
                    rawRecords: []
                });
            }

            const branchGroup = compGroup.branches.get(branchName);
            branchGroup.total += 1;
            if (record.status === 'Present') branchGroup.present += 1;
            else if (record.status === 'Absent') branchGroup.absent += 1;
            else if (record.status === 'Absent (Pending Approval)') branchGroup.pending += 1;
            else if (record.status === 'On Leave') branchGroup.onLeave += 1;
            else if (record.status === 'WFH') branchGroup.wfh += 1;
            branchGroup.rawRecords.push(record);
        });

        const buildBranchHierarchy = (branchGroup) => {
            const headMap = new Map();
            const coordMap = new Map();
            const standaloneCoords = new Map();
            const generalStaff = [];

            const headsInBranch = branchGroup.rawRecords.filter((r) => r._roleType === 'Coordinator Head');
            const coordsInBranch = branchGroup.rawRecords.filter((r) => r._roleType === 'Coordinator');
            const empsInBranch = branchGroup.rawRecords.filter((r) => r._roleType === 'Employee');

            headsInBranch.forEach((h) => {
                headMap.set(String(h.id), {
                    headKey: `${branchGroup.branchKey}::HEAD::${h.id}`,
                    head: h,
                    coordinators: [],
                    directEmployees: []
                });
            });

            coordsInBranch.forEach((c) => {
                const coordNode = {
                    coordKey: `${branchGroup.branchKey}::COORD::${c.id}`,
                    coordinator: c,
                    employees: []
                };
                coordMap.set(String(c.id), coordNode);

                const parentHeadKey = c.coordinator_head_id ? String(c.coordinator_head_id) : null;
                if (parentHeadKey && headMap.has(parentHeadKey)) {
                    headMap.get(parentHeadKey).coordinators.push(coordNode);
                } else if (parentHeadKey && c.coordinator_head_name) {
                    headMap.set(parentHeadKey, {
                        headKey: `${branchGroup.branchKey}::HEAD::${parentHeadKey}`,
                        head: {
                            id: parentHeadKey,
                            first_name: c.coordinator_head_name,
                            last_name: '',
                            employee_id: 'HEAD',
                            _roleType: 'Coordinator Head',
                            _synthetic: true
                        },
                        coordinators: [coordNode],
                        directEmployees: []
                    });
                } else {
                    standaloneCoords.set(String(c.id), coordNode);
                }
            });

            empsInBranch.forEach((e) => {
                const cId = e.coordinator_id ? String(e.coordinator_id) : null;
                const hId = e.coordinator_head_id ? String(e.coordinator_head_id) : null;

                if (cId && coordMap.has(cId)) {
                    coordMap.get(cId).employees.push(e);
                } else if (cId && e.coordinator_name) {
                    const coordNode = {
                        coordKey: `${branchGroup.branchKey}::COORD::${cId}`,
                        coordinator: {
                            id: cId,
                            first_name: e.coordinator_name,
                            last_name: '',
                            employee_id: 'COORD',
                            _roleType: 'Coordinator',
                            _synthetic: true
                        },
                        employees: [e]
                    };
                    coordMap.set(cId, coordNode);

                    if (hId && headMap.has(hId)) {
                        headMap.get(hId).coordinators.push(coordNode);
                    } else if (hId && e.coordinator_head_name) {
                        headMap.set(hId, {
                            headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                            head: {
                                id: hId,
                                first_name: e.coordinator_head_name,
                                last_name: '',
                                employee_id: 'HEAD',
                                _roleType: 'Coordinator Head',
                                _synthetic: true
                            },
                            coordinators: [coordNode],
                            directEmployees: []
                        });
                    } else {
                        standaloneCoords.set(cId, coordNode);
                    }
                } else if (hId && headMap.has(hId)) {
                    headMap.get(hId).directEmployees.push(e);
                } else if (hId && e.coordinator_head_name) {
                    headMap.set(hId, {
                        headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                        head: {
                            id: hId,
                            first_name: e.coordinator_head_name,
                            last_name: '',
                            employee_id: 'HEAD',
                            _roleType: 'Coordinator Head',
                            _synthetic: true
                        },
                        coordinators: [],
                        directEmployees: [e]
                    });
                } else {
                    generalStaff.push(e);
                }
            });

            return {
                ...branchGroup,
                coordinatorHeads: Array.from(headMap.values()),
                standaloneCoordinators: Array.from(standaloneCoords.values()),
                generalStaff
            };
        };

        return Array.from(companyMap.values())
            .sort((a, b) => a.companyName.localeCompare(b.companyName))
            .map((comp) => ({
                ...comp,
                branches: Array.from(comp.branches.values())
                    .sort((a, b) => a.branchName.localeCompare(b.branchName))
                    .map(buildBranchHierarchy)
            }));
    }, [filteredRecords]);

    useEffect(() => {
        if (groupedAttendance.length === 0) return;

        if (hasActiveFilter) {
            const nextComps = {};
            const nextBranches = {};
            const nextHeads = {};
            const nextCoords = {};
            groupedAttendance.forEach((c) => {
                nextComps[c.companyName] = true;
                c.branches.forEach((b) => {
                    nextBranches[b.branchKey] = true;
                    b.coordinatorHeads.forEach((h) => {
                        nextHeads[h.headKey] = true;
                        h.coordinators.forEach((co) => {
                            nextCoords[co.coordKey] = true;
                        });
                    });
                    b.standaloneCoordinators.forEach((co) => {
                        nextCoords[co.coordKey] = true;
                    });
                });
            });
            setExpandedCompanies(nextComps);
            setExpandedBranches(nextBranches);
            setExpandedHeads(nextHeads);
            setExpandedCoords(nextCoords);
        } else {
            const firstComp = groupedAttendance[0];
            const firstBranch = firstComp?.branches[0];
            setExpandedCompanies((prev) => (Object.keys(prev).length === 0 && firstComp ? { [firstComp.companyName]: true } : prev));
            setExpandedBranches((prev) => (Object.keys(prev).length === 0 && firstBranch ? { [firstBranch.branchKey]: true } : prev));
        }
    }, [groupedAttendance, hasActiveFilter]);

    const toggleCompany = (companyName) => setExpandedCompanies((prev) => ({ ...prev, [companyName]: !prev[companyName] }));
    const toggleBranch = (branchKey) => setExpandedBranches((prev) => ({ ...prev, [branchKey]: !prev[branchKey] }));
    const toggleHead = (headKey) => setExpandedHeads((prev) => ({ ...prev, [headKey]: !prev[headKey] }));
    const toggleCoord = (coordKey) => setExpandedCoords((prev) => ({ ...prev, [coordKey]: !prev[coordKey] }));

    const areAllExpanded = useMemo(() => {
        if (groupedAttendance.length === 0) return false;
        return groupedAttendance.every(
            (c) =>
                expandedCompanies[c.companyName] &&
                c.branches.every(
                    (b) =>
                        expandedBranches[b.branchKey] &&
                        b.coordinatorHeads.every(
                            (h) => expandedHeads[h.headKey] && h.coordinators.every((co) => expandedCoords[co.coordKey])
                        ) &&
                        b.standaloneCoordinators.every((co) => expandedCoords[co.coordKey])
                )
        );
    }, [groupedAttendance, expandedCompanies, expandedBranches, expandedHeads, expandedCoords]);

    const handleToggleAll = () => {
        if (areAllExpanded) {
            setExpandedCompanies({});
            setExpandedBranches({});
            setExpandedHeads({});
            setExpandedCoords({});
        } else {
            const nextComps = {};
            const nextBranches = {};
            const nextHeads = {};
            const nextCoords = {};
            groupedAttendance.forEach((c) => {
                nextComps[c.companyName] = true;
                c.branches.forEach((b) => {
                    nextBranches[b.branchKey] = true;
                    b.coordinatorHeads.forEach((h) => {
                        nextHeads[h.headKey] = true;
                        h.coordinators.forEach((co) => {
                            nextCoords[co.coordKey] = true;
                        });
                    });
                    b.standaloneCoordinators.forEach((co) => {
                        nextCoords[co.coordKey] = true;
                    });
                });
            });
            setExpandedCompanies(nextComps);
            setExpandedBranches(nextBranches);
            setExpandedHeads(nextHeads);
            setExpandedCoords(nextCoords);
        }
    };

    const formatTime = (timestamp) => {
        if (!timestamp) return '—';
        return new Date(timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    };

    const formatCurrency = (amount) => amount.toLocaleString('en-IN', {
        style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2
    });

    const getStatusStyle = (status) => {
        switch (status) {
            case 'Present': return 'text-teal-700 bg-teal-50 border-teal-200';
            case 'Absent': return 'text-red-700 bg-red-50 border-red-200';
            case 'Absent (Pending Approval)': return 'text-orange-700 bg-orange-50 border-orange-300';
            case 'On Leave': return 'text-purple-700 bg-purple-50 border-purple-200';
            case 'WFH': return 'text-blue-700 bg-blue-50 border-blue-200';
            default: return 'text-slate-600 bg-slate-50 border-slate-200';
        }
    };

    const getStatusDot = (status) => {
        switch (status) {
            case 'Present': return 'bg-teal-500';
            case 'Absent': return 'bg-red-500';
            case 'Absent (Pending Approval)': return 'bg-orange-500';
            case 'On Leave': return 'bg-purple-500';
            case 'WFH': return 'bg-blue-500';
            default: return 'bg-slate-400';
        }
    };

    const buildExportRow = (record) => ({
        'ID': record.employee_id || '—',
        'Role': record._roleType || 'Employee',
        'First Name': record.first_name || '—',
        'Last Name': record.last_name || '—',
        'Company': record.company || '—',
        'Branch': record.branch || '—',
        'Department': record.department || '—',
        'Location': record.location || '—',
        'Shift': record.shift || '—',
        'Check In': record.first_clock_in ? formatTime(record.first_clock_in) : 'Not Clocked In',
        'Check Out': record.is_working ? 'Working...' : (record.last_clock_out ? formatTime(record.last_clock_out) : 'Not Clocked Out'),
        'Total Hours': record.is_working ? 'Working...' : (record.total_hours || '0:00 Hrs'),
        [dailySalaryExportColumn]: Number.isFinite(record.per_day_salary) ? Number(dailySalaryDecimal.format(record.per_day_salary)) : '—',
        'Status': record.status
    });

    const sanitizeSheetName = (name) => {
        if (!name) return 'Sheet';
        let sanitized = name.replace(/[\\/?*\[\]:]/g, '').trim();
        if (sanitized.length === 0) sanitized = 'Sheet';
        return sanitized.substring(0, 31);
    };

    const buildSummaryTotals = (rows) => {
        const presentCount = rows.filter((r) => r.status === 'Present').length;
        const wfhCount = rows.filter((r) => r.status === 'WFH').length;
        const absentCount = rows.filter((r) => r.status === 'Absent').length;
        const pendingCount = rows.filter((r) => r.status === 'Absent (Pending Approval)').length;
        const leaveCount = rows.filter((r) => r.status === 'On Leave').length;

        return {
            'ID': 'SUMMARY',
            'Role': '',
            'First Name': '',
            'Last Name': '',
            'Company': '',
            'Branch': '',
            'Department': '',
            'Location': '',
            'Shift': '',
            'Check In': '',
            'Check Out': '',
            'Total Hours': `${presentCount + wfhCount} Present / ${absentCount} Absent / ${pendingCount} Pending / ${leaveCount} Leave`,
            [dailySalaryExportColumn]: '',
            'Status': `Total Records: ${rows.length}`
        };
    };

    const handleExportExcel = () => {
        if (filteredRecords.length === 0) return;

        try {
            const wb = XLSX.utils.book_new();
            const overallRows = filteredRecords.map(buildExportRow);
            overallRows.push(buildSummaryTotals(filteredRecords));
            const overallSheet = attendanceWorksheet(overallRows);
            XLSX.utils.book_append_sheet(wb, overallSheet, 'Overall Summary');

            const uniqueCompanies = [...new Set(filteredRecords.map((r) => r.company).filter(Boolean))];
            uniqueCompanies.forEach((company) => {
                const companyRows = filteredRecords.filter((r) => r.company === company);
                if (companyRows.length === 0) return;
                const rows = companyRows.map(buildExportRow);
                rows.push(buildSummaryTotals(companyRows));
                const ws = attendanceWorksheet(rows);
                let sheetName = sanitizeSheetName(company);
                let suffix = 1;
                while (wb.SheetNames.includes(sheetName)) {
                    sheetName = sanitizeSheetName(company).substring(0, 28) + `_${suffix}`;
                    suffix++;
                }
                XLSX.utils.book_append_sheet(wb, ws, sheetName);
            });

            const exportDateClean = new Date(filterDate).toISOString().split('T')[0];
            XLSX.writeFile(wb, `AVG_Attendance_Report_${exportDateClean}.xlsx`);
            setSuccessMsg(`Excel report exported successfully (${1 + uniqueCompanies.length} sheets).`);
            setTimeout(() => setSuccessMsg(''), 5000);
        } catch (error) {
            console.error('Excel export failed:', error);
            setApiError('Failed to export Excel report. Please try again.');
            setTimeout(() => setApiError(''), 5000);
        }
    };

    const statCards = [
        { label: 'Total Staff', value: metrics.total, icon: FaUsers, gradient: 'from-slate-500 to-slate-600', glow: 'shadow-slate-500/25' },
        { label: 'Present', value: metrics.present, icon: FaUserCheck, gradient: 'from-teal-500 to-emerald-500', glow: 'shadow-teal-500/25' },
        { label: 'Absent', value: metrics.absent, icon: FaUserTimes, gradient: 'from-red-500 to-rose-500', glow: 'shadow-red-500/25' },
        { label: 'Pending Approval', value: metrics.pendingApproval, icon: FaExclamationCircle, gradient: 'from-[#f77704] to-orange-500', glow: 'shadow-orange-500/25' },
        { label: 'On Leave', value: metrics.onLeave, icon: FaUmbrellaBeach, gradient: 'from-purple-500 to-indigo-500', glow: 'shadow-purple-500/25' },
        { label: 'WFH', value: metrics.wfh, icon: FaLaptopHouse, gradient: 'from-[#0437cc] to-[#1f56d6]', glow: 'shadow-[#0437cc]/25' }
    ];

    const renderAttendanceTable = (records) => (
        <div className="avg-table-wrap overflow-x-auto w-full custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[860px]">
                <thead>
                    <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                        <th className="px-5 py-3 font-bold whitespace-nowrap">Employee</th>
                        <th className="px-5 py-3 font-bold whitespace-nowrap">Department &amp; Shift</th>
                        <th className="px-5 py-3 font-bold whitespace-nowrap">Time Log</th>
                        <th className="px-5 py-3 font-bold text-right whitespace-nowrap">Per-Day Salary</th>
                        <th className="px-5 py-3 font-bold text-center whitespace-nowrap">Status</th>
                        <th className="px-5 py-3 font-bold text-right whitespace-nowrap">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {records.map((record, i) => (
                        <tr key={record._uid || record.employee_id || i} className="transition-colors group hover:bg-slate-50/60">
                            <td className="px-5 py-3.5">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-md shadow-[#0437cc]/20">
                                        {record.first_name?.charAt(0)}{record.last_name?.charAt(0)}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">
                                            {record.first_name} {record.last_name}
                                        </p>
                                        <span className="inline-block mt-0.5 text-[10px] font-mono font-bold text-[#0437cc] bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md">
                                            {record.employee_id}
                                        </span>
                                    </div>
                                </div>
                            </td>
                            <td className="px-5 py-3.5 min-w-0">
                                <p className="text-xs sm:text-sm font-bold text-slate-700 flex items-center gap-1.5 truncate">
                                    <FaSitemap className="text-slate-400 text-[10px] shrink-0" />
                                    <span className="truncate">{record.department || '—'}</span>
                                </p>
                                <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 flex items-center gap-1.5 truncate">
                                    <FaClock className="text-slate-400 text-[9px] shrink-0" />
                                    <span className="truncate">{record.shift || 'General Shift'}</span>
                                </p>
                            </td>
                            <td className="px-5 py-3.5">
                                <div className="space-y-1">
                                    <div className="flex justify-between w-32 gap-2">
                                        <span className="text-[11px] font-bold text-slate-500">In:</span>
                                        <span className={`text-[11px] font-bold ${record.first_clock_in ? 'text-slate-700' : 'text-slate-300'}`}>
                                            {formatTime(record.first_clock_in)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between w-32 gap-2">
                                        <span className="text-[11px] font-bold text-slate-500">Out:</span>
                                        <span className={`text-[11px] font-bold ${record.last_clock_out ? 'text-slate-700' : (record.is_working ? 'text-green-600 flex items-center gap-1' : 'text-slate-300')}`}>
                                            {record.is_working && <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>}
                                            {record.is_working ? 'Working...' : formatTime(record.last_clock_out)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between w-32 gap-2 pt-1 border-t border-slate-100">
                                        <span className="text-[11px] font-bold text-slate-500">Hrs:</span>
                                        <span className="text-[11px] font-bold text-[#0437cc] tabular-nums">
                                            {record.is_working ? 'Working...' : (record.total_hours || '—')}
                                        </span>
                                    </div>
                                </div>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                                {!Number.isFinite(record.per_day_salary) ? (
                                    <span className="text-sm font-semibold text-slate-500"
                                        title={dailySalaryUnavailable[record.per_day_salary_status]}>—</span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-black text-green-700 bg-green-50 px-2.5 py-1 rounded-lg border border-green-200 whitespace-nowrap tabular-nums">
                                        <FaMoneyBillWave className="text-[10px] text-green-600" />
                                        {formatCurrency(record.per_day_salary)}
                                    </span>
                                )}
                            </td>
                            <td className="px-5 py-3.5 text-center">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${getStatusStyle(record.status)}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(record.status)}`}></span>
                                    {record.status}
                                </span>
                                {record.status === 'On Leave' && <div className="mt-1"><LeavePaymentBadge status="Approved" payment={record.paid_status} /></div>}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                                <button
                                    type="button"
                                    onClick={() => setViewLog(record)}
                                    disabled={!record.daily_logs || record.daily_logs.length === 0}
                                    className={`avg-action w-8 h-8 inline-flex items-center justify-center transition-colors rounded-lg ${
                                        record.daily_logs && record.daily_logs.length > 0
                                            ? 'text-slate-400 hover:text-[#0437cc] hover:bg-blue-50'
                                            : 'text-slate-300 cursor-not-allowed'
                                    }`}
                                    title="View Full Log"
                                >
                                    <FaEye className="text-xs" />
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const renderCoordinatorAttendanceAccordion = (coordNode) => {
        const isCoordOpen = !!expandedCoords[coordNode.coordKey];
        const coord = coordNode.coordinator;
        const hasLogs = coord.daily_logs && coord.daily_logs.length > 0;

        return (
            <div key={coordNode.coordKey} className="avg-panel border border-indigo-100 rounded-xl overflow-hidden bg-white shadow-xs">
                <div
                    onClick={() => toggleCoord(coordNode.coordKey)}
                    className="w-full px-4 py-3 bg-indigo-50/40 hover:bg-indigo-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer"
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
                            <FaUserTie className="text-xs" />
                        </span>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">
                                    {coord.first_name} {coord.last_name}
                                </p>
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 border border-indigo-200">
                                    Coordinator
                                </span>
                                {!coord._synthetic && (
                                    <span className="text-[10px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                        {coord.employee_id}
                                    </span>
                                )}
                            </div>
                            <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                {coordNode.employees.length} {coordNode.employees.length === 1 ? 'Employee' : 'Employees'} assigned
                                {!coord._synthetic && coord.first_clock_in && (
                                    <span className="ml-2 text-slate-600">
                                        • In: <strong>{formatTime(coord.first_clock_in)}</strong> / Out: <strong>{coord.is_working ? 'Working...' : formatTime(coord.last_clock_out)}</strong>
                                    </span>
                                )}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!coord._synthetic && (
                            <>
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusStyle(coord.status)}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(coord.status)}`}></span>
                                    {coord.status}
                                </span>
                                <button
                                    type="button"
                                    disabled={!hasLogs}
                                    onClick={(e) => { e.stopPropagation(); setViewLog(coord); }}
                                    className={`avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                                        hasLogs
                                            ? 'bg-white text-[#0437cc] border-blue-200 hover:bg-blue-50'
                                            : 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                                    }`}
                                    title="View Coordinator Attendance Log"
                                >
                                    <FaEye className="text-[10px]" /> Log
                                </button>
                            </>
                        )}
                        <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500">
                            {isCoordOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                        </span>
                    </div>
                </div>

                {isCoordOpen && (
                    <div className="border-t border-indigo-100">
                        {coordNode.employees.length === 0 ? (
                            <p className="text-xs font-semibold text-slate-400 text-center py-5">
                                No employees assigned under this coordinator.
                            </p>
                        ) : (
                            renderAttendanceTable(coordNode.employees)
                        )}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 relative w-full overflow-hidden">
            {viewLog && (
                <div className="avg-dialog-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-md overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
                    <div role="dialog" aria-labelledby="superadminattendanceoverviewcom-dialog-1" className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col my-auto max-h-[90vh]">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>

                        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50/40 shrink-0 sticky top-0 z-10 backdrop-blur-sm">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100">
                                    <FaHistory className="text-[#0437cc] text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h2 id="superadminattendanceoverviewcom-dialog-1" className="text-sm sm:text-base font-bold text-[#010a1f] truncate">
                                            Daily Log: {viewLog.first_name} {viewLog.last_name}
                                        </h2>
                                        <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-white border border-blue-200 text-[#0437cc] shrink-0">
                                            {viewLog._roleType}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 font-medium truncate">
                                        {viewLog.employee_id} • {new Date(filterDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}
                                    </p>
                                </div>
                            </div>
                            <button aria-label="Close"
                                onClick={() => setViewLog(null)}
                                className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                            >
                                <FaTimes className="text-sm" />
                            </button>
                        </div>

                        <div className="p-5 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
                            {!viewLog.daily_logs || viewLog.daily_logs.length === 0 ? (
                                <div className="py-16 text-center flex flex-col items-center justify-center">
                                    <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mb-3">
                                        <FaClock className="text-xl text-slate-300" />
                                    </div>
                                    <p className="text-xs sm:text-sm font-semibold text-slate-400">No active sessions found for this date.</p>
                                </div>
                            ) : (
                                viewLog.daily_logs.map((log, idx) => (
                                    <div key={idx} className="avg-panel relative bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm overflow-hidden">
                                        <div className="relative flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                                            <span className="font-bold text-[#010a1f] bg-slate-100 px-3 py-1 rounded-lg text-[10px] sm:text-xs uppercase tracking-wider">
                                                Session {idx + 1}
                                            </span>
                                            {log.status?.includes('Pending Approval') && !viewLog._isCoordinator ? (
                                                <div className="flex gap-2">
                                                    <button
                                                        onClick={() => handleAction('approve', log.id)}
                                                        disabled={isActionLoading === log.id}
                                                        className="avg-action inline-flex items-center gap-1.5 text-[10px] bg-green-500 hover:bg-green-600 text-white font-bold px-3 py-1 rounded-full shadow-md"
                                                    >
                                                        <FaCheckCircle /> {isActionLoading === log.id ? '...' : 'Approve Late In'}
                                                    </button>
                                                    <button
                                                        onClick={() => handleAction('reject', log.id)}
                                                        disabled={isActionLoading === log.id}
                                                        className="avg-action inline-flex items-center gap-1.5 text-[10px] bg-red-500 hover:bg-red-600 text-white font-bold px-3 py-1 rounded-full shadow-md"
                                                    >
                                                        <FaTimesCircle /> {isActionLoading === log.id ? '...' : 'Reject'}
                                                    </button>
                                                </div>
                                            ) : log.late_minutes > 0 ? (
                                                <span className="inline-flex items-center gap-1.5 text-[10px] bg-red-50 border border-red-200 text-red-700 font-bold px-2.5 py-1 rounded-full">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                                                    Late {log.late_minutes} Mins
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 text-[10px] bg-green-50 border border-green-200 text-green-700 font-bold px-2.5 py-1 rounded-full">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span>
                                                    On Time
                                                </span>
                                            )}
                                        </div>

                                        {log.late_reason && (
                                            <div className="mt-2 mb-4 flex items-start gap-2 bg-orange-50 border border-orange-100 p-3 rounded-xl">
                                                <FaExclamationCircle className="text-orange-500 text-xs shrink-0 mt-0.5" />
                                                <div>
                                                    <p className="text-[10px] font-bold text-orange-800 uppercase tracking-wider">Late Check-in Reason</p>
                                                    <p className="text-xs text-orange-900 font-medium mt-1">&quot;{log.late_reason}&quot;</p>
                                                </div>
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
                                                <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200">
                                                    <span className="w-7 h-7 rounded-lg bg-green-100 flex items-center justify-center shrink-0">
                                                        <FaUserCheck className="text-green-600 text-xs" />
                                                    </span>
                                                    <p className="text-[11px] font-bold text-green-800 uppercase tracking-wider">Check In</p>
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Time</p>
                                                    <p className="text-xs sm:text-sm font-bold text-[#0437cc]">{formatTime(log.clock_in)}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1.5">
                                                        <FaMapMarkerAlt className="text-slate-300" /> Location
                                                    </p>
                                                    <p className="text-[11px] sm:text-xs font-medium text-slate-600 leading-snug">{log.clock_in_location || 'Not Recorded'}</p>
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1.5">
                                                        {log.clock_in_device?.includes('iOS') || log.clock_in_device?.includes('Android') ? <FaMobileAlt className="text-slate-300" /> : <FaDesktop className="text-slate-300" />} Device
                                                    </p>
                                                    <p className="text-[11px] sm:text-xs font-medium text-slate-600">{log.clock_in_device || 'Not Recorded'}</p>
                                                </div>
                                            </div>

                                            <div className="space-y-3 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
                                                <div className="flex items-center gap-2.5 pb-2.5 border-b border-slate-200">
                                                    <span className="w-7 h-7 rounded-lg bg-red-100 flex items-center justify-center shrink-0">
                                                        <FaUserTimes className="text-red-500 text-xs" />
                                                    </span>
                                                    <p className="text-[11px] font-bold text-red-800 uppercase tracking-wider">Check Out</p>
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Time</p>
                                                    {log.clock_out ? (
                                                        <p className="text-xs sm:text-sm font-bold text-slate-700">{formatTime(log.clock_out)}</p>
                                                    ) : (
                                                        <p className="text-xs sm:text-sm font-bold text-green-600 flex items-center gap-1.5">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
                                                            Working...
                                                        </p>
                                                    )}
                                                </div>
                                                {log.clock_out && (
                                                    <>
                                                        <div>
                                                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1.5">
                                                                <FaMapMarkerAlt className="text-slate-300" /> Location
                                                            </p>
                                                            <p className="text-[11px] sm:text-xs font-medium text-slate-600 leading-snug">{log.clock_out_location || 'Not Recorded'}</p>
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1.5">
                                                                {log.clock_out_device?.includes('iOS') || log.clock_out_device?.includes('Android') ? <FaMobileAlt className="text-slate-300" /> : <FaDesktop className="text-slate-300" />} Device
                                                            </p>
                                                            <p className="text-[11px] sm:text-xs font-medium text-slate-600">{log.clock_out_device || 'Not Recorded'}</p>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {log.eod_update && (
                                            <div className="mt-4 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                                                <p className="text-[10px] font-bold text-[#0437cc] uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                                                    <FaTasks /> End of Day Report
                                                </p>
                                                <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{log.eod_update}</p>
                                            </div>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            <div className="avg-page-header relative sticky top-0 z-30 bg-white/90 backdrop-blur-xl p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-lg shadow-[#0437cc]/25 shrink-0">
                            <FaCalendarCheck className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">Real-Time Tracking</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Attendance Overview</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Company → Branch → Coordinator Head → Coordinator → Employees attendance logs
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto shrink-0">
                        <Button
                            variant="outline"
                            icon={FaFilter}
                            className="avg-action w-full sm:w-auto border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs sm:text-sm py-2"
                            onClick={fetchAttendanceData}
                        >
                            Refresh Data
                        </Button>
                        <Button
                            variant="primary"
                            icon={FaFileExcel}
                            className="avg-action w-full sm:w-auto shadow-lg shadow-green-600/25 bg-gradient-to-r from-green-600 to-emerald-500 hover:from-green-700 hover:to-emerald-600 rounded-xl text-xs sm:text-sm py-2"
                            onClick={handleExportExcel}
                            disabled={isLoading || filteredRecords.length === 0}
                        >
                            Export Excel
                        </Button>
                    </div>
                </div>
            </div>

            {successMsg && (
                <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 text-green-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-green-200 shrink-0">
                        <FaFileExcel className="text-green-600 text-xs" />
                    </span>
                    {successMsg}
                </div>
            )}

            {apiError && (
                <div className="bg-gradient-to-r from-red-50 to-orange-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-red-200 shrink-0">
                        <FaTimes className="text-red-600 text-xs" />
                    </span>
                    {apiError}
                </div>
            )}

            {!isLoading && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 lg:gap-5">
                    {statCards.map((stat, i) => {
                        const Icon = stat.icon;
                        return (
                            <div
                                key={i}
                                className="avg-panel group relative bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between overflow-hidden transition-all duration-300 hover:shadow-md hover:-translate-y-0.5"
                            >
                                <div className="relative min-w-0 pr-2">
                                    <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 truncate">{stat.label}</p>
                                    <p className="text-xl sm:text-2xl lg:text-[28px] font-black text-[#010a1f] tracking-tight tabular-nums">{stat.value}</p>
                                </div>
                                <div className={`relative shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br ${stat.gradient} flex items-center justify-center text-white shadow-md ${stat.glow}`}>
                                    <Icon className="text-sm sm:text-base" />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="relative p-5 border-b border-slate-100">
                    <div className="flex flex-col sm:flex-row justify-between sm:items-center mb-4 gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                                <FaFilter className="text-sm" />
                            </span>
                            <div className="min-w-0">
                                <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Filter Directory</h2>
                                <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                                    {filteredRecords.length} of {attendanceData.length} records across {groupedAttendance.length} {groupedAttendance.length === 1 ? 'company' : 'companies'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                            {groupedAttendance.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleToggleAll}
                                    className="avg-action inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0437cc] hover:bg-blue-50 transition-colors px-3 py-2 rounded-xl border border-blue-200 bg-white flex-1 sm:flex-none"
                                >
                                    {areAllExpanded ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                    {areAllExpanded ? 'Collapse All' : 'Expand All'}
                                </button>
                            )}
                            <button
                                onClick={clearFilters}
                                disabled={!hasActiveFilter}
                                className="avg-action inline-flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-red-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors px-3 py-2 rounded-xl border border-slate-200 hover:bg-red-50 hover:border-red-200 flex-1 sm:flex-none"
                            >
                                <FaTimes className="text-[10px]" /> Clear Filters
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
                        <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Date</label>
                            <Input
                                type="date"
                                name="filterDate"
                                value={filterDate}
                                onChange={(e) => setFilterDate(e.target.value)}
                                className="bg-slate-50/70 focus:bg-white"
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Company</label>
                            <Select
                                name="filterCompany"
                                value={filterCompany}
                                onChange={handleCompanyChange}
                                options={[
                                    { value: 'All', label: 'All Companies' },
                                    ...companies.map((c) => ({ value: c.company_name, label: c.company_name }))
                                ]}
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Branch</label>
                            <Select
                                name="filterBranch"
                                value={filterBranch}
                                onChange={handleBranchChange}
                                disabled={filterCompany === 'All'}
                                options={[
                                    { value: 'All', label: 'All Branches' },
                                    ...branches.filter((b) => b.company_name === filterCompany).map((b) => ({ value: b.branch_name, label: b.branch_name }))
                                ]}
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Department</label>
                            <Select
                                name="filterDepartment"
                                value={filterDepartment}
                                onChange={(e) => setFilterDepartment(e.target.value)}
                                disabled={filterBranch === 'All'}
                                options={[
                                    { value: 'All', label: 'All Departments' },
                                    ...departments.filter((d) => d.branch_name === filterBranch).map((d) => ({ value: d.department_name, label: d.department_name }))
                                ]}
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Role</label>
                            <Select
                                name="filterRole"
                                value={filterRole}
                                onChange={(e) => setFilterRole(e.target.value)}
                                options={[
                                    { value: 'All', label: 'All Roles' },
                                    { value: 'Coordinator Head', label: 'Coordinator Head' },
                                    { value: 'Coordinator', label: 'Coordinator' },
                                    { value: 'Employee', label: 'Employee' }
                                ]}
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Status</label>
                            <Select
                                name="filterStatus"
                                value={filterStatus}
                                onChange={(e) => setFilterStatus(e.target.value)}
                                options={[
                                    { value: 'All', label: 'All Statuses' },
                                    { value: 'Present', label: 'Present' },
                                    { value: 'Absent', label: 'Absent' },
                                    { value: 'Absent (Pending Approval)', label: 'Pending Approval' },
                                    { value: 'On Leave', label: 'On Leave' },
                                    { value: 'WFH', label: 'WFH' }
                                ]}
                            />
                        </div>
                        <div>
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 block">Search</label>
                            <div className="relative">
                                <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                                <input
                                    type="text"
                                    placeholder="Name or ID..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-8 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm font-medium focus:outline-none focus:border-[#0437cc] focus:ring-2 focus:ring-[#0437cc]/20 bg-slate-50/70 focus:bg-white transition-all"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                    {isLoading ? (
                        <div className="p-12 text-center">
                            <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mx-auto mb-3"></div>
                            <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Calculating real-time data…</p>
                        </div>
                    ) : groupedAttendance.length === 0 ? (
                        <div className="p-12 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-3">
                                <FaCalendarCheck className="text-xl text-slate-300" />
                            </div>
                            <p className="text-xs sm:text-sm font-semibold text-slate-400">
                                No attendance records match your current filters.
                            </p>
                        </div>
                    ) : (
                        groupedAttendance.map((companyGroup) => {
                            const isCompanyOpen = !!expandedCompanies[companyGroup.companyName];

                            return (
                                <div key={companyGroup.companyName} className="avg-panel border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-sm">
                                    <button
                                        type="button"
                                        onClick={() => toggleCompany(companyGroup.companyName)}
                                        className="avg-action w-full px-4 sm:px-5 py-4 bg-gradient-to-r from-slate-50 via-blue-50/30 to-white hover:from-blue-50/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white flex items-center justify-center shrink-0 shadow-sm">
                                                <FaBuilding className="text-sm" />
                                            </span>
                                            <div className="min-w-0">
                                                <h3 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">{companyGroup.companyName}</h3>
                                                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                                    {companyGroup.branches.length} {companyGroup.branches.length === 1 ? 'Branch' : 'Branches'} • {companyGroup.total} {companyGroup.total === 1 ? 'Member' : 'Members'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                                                Present: {companyGroup.present + companyGroup.wfh}
                                            </span>
                                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                                Absent: {companyGroup.absent}
                                            </span>
                                            {companyGroup.pending > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                                                    Pending: {companyGroup.pending}
                                                </span>
                                            )}
                                            <span className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 ml-1">
                                                {isCompanyOpen ? <FaChevronUp className="text-xs" /> : <FaChevronDown className="text-xs" />}
                                            </span>
                                        </div>
                                    </button>

                                    {isCompanyOpen && (
                                        <div className="p-3 sm:p-4 bg-slate-50/50 border-t border-slate-100 space-y-3">
                                            {companyGroup.branches.map((branchGroup) => {
                                                const isBranchOpen = !!expandedBranches[branchGroup.branchKey];

                                                return (
                                                    <div key={branchGroup.branchKey} className="avg-panel border border-slate-200/80 rounded-xl overflow-hidden bg-white shadow-xs">
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleBranch(branchGroup.branchKey)}
                                                            className="avg-action w-full px-4 py-3 bg-white hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left"
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <span className="w-8 h-8 rounded-lg bg-orange-50 text-[#f77704] border border-orange-100 flex items-center justify-center shrink-0">
                                                                    <FaCodeBranch className="text-xs" />
                                                                </span>
                                                                <div className="min-w-0">
                                                                    <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{branchGroup.branchName}</p>
                                                                    <p className="text-[10px] text-slate-400 font-semibold">{branchGroup.total} Members</p>
                                                                </div>
                                                            </div>

                                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-100">
                                                                    {branchGroup.present + branchGroup.wfh} Present
                                                                </span>
                                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-100">
                                                                    {branchGroup.absent} Absent
                                                                </span>
                                                                {branchGroup.pending > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-100">
                                                                        {branchGroup.pending} Pending
                                                                    </span>
                                                                )}
                                                                <span className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-500 ml-1">
                                                                    {isBranchOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                                                </span>
                                                            </div>
                                                        </button>

                                                        {isBranchOpen && (
                                                            <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50/40 space-y-3">
                                                                {branchGroup.coordinatorHeads.map((headNode) => {
                                                                    const isHeadOpen = !!expandedHeads[headNode.headKey];
                                                                    const head = headNode.head;
                                                                    const hasHeadLogs = head.daily_logs && head.daily_logs.length > 0;
                                                                    const totalUnderHead =
                                                                        headNode.directEmployees.length +
                                                                        headNode.coordinators.reduce((sum, co) => sum + co.employees.length, 0);

                                                                    return (
                                                                        <div key={headNode.headKey} className="avg-panel border border-amber-200/80 rounded-xl overflow-hidden bg-white shadow-xs">
                                                                            <div
                                                                                onClick={() => toggleHead(headNode.headKey)}
                                                                                className="w-full px-4 py-3 bg-gradient-to-r from-amber-50/70 to-orange-50/30 hover:from-amber-50 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer"
                                                                            >
                                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                                    <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#f77704] to-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                                                                                        <FaCrown className="text-xs" />
                                                                                    </span>
                                                                                    <div className="min-w-0">
                                                                                        <div className="flex items-center gap-2 flex-wrap">
                                                                                            <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">
                                                                                                {head.first_name} {head.last_name}
                                                                                            </p>
                                                                                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                                                                                Coordinator Head
                                                                                            </span>
                                                                                            {!head._synthetic && (
                                                                                                <span className="text-[10px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                                                                                    {head.employee_id}
                                                                                                </span>
                                                                                            )}
                                                                                        </div>
                                                                                        <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                                                                            {headNode.coordinators.length} {headNode.coordinators.length === 1 ? 'Coordinator' : 'Coordinators'} • {totalUnderHead} {totalUnderHead === 1 ? 'Employee' : 'Employees'}
                                                                                            {!head._synthetic && head.first_clock_in && (
                                                                                                <span className="ml-2 text-slate-600">
                                                                                                    • In: <strong>{formatTime(head.first_clock_in)}</strong> / Out: <strong>{head.is_working ? 'Working...' : formatTime(head.last_clock_out)}</strong>
                                                                                                </span>
                                                                                            )}
                                                                                        </p>
                                                                                    </div>
                                                                                </div>

                                                                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                                                                    {!head._synthetic && (
                                                                                        <>
                                                                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusStyle(head.status)}`}>
                                                                                                <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(head.status)}`}></span>
                                                                                                {head.status}
                                                                                            </span>
                                                                                            <button
                                                                                                type="button"
                                                                                                disabled={!hasHeadLogs}
                                                                                                onClick={(e) => { e.stopPropagation(); setViewLog(head); }}
                                                                                                className={`avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                                                                                                    hasHeadLogs
                                                                                                        ? 'bg-white text-[#0437cc] border-blue-200 hover:bg-blue-50'
                                                                                                        : 'bg-slate-50 text-slate-300 border-slate-200 cursor-not-allowed'
                                                                                                }`}
                                                                                                title="View Coordinator Head Attendance Log"
                                                                                            >
                                                                                                <FaEye className="text-[10px]" /> Log
                                                                                            </button>
                                                                                        </>
                                                                                    )}
                                                                                    <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500">
                                                                                        {isHeadOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                                                                    </span>
                                                                                </div>
                                                                            </div>

                                                                            {isHeadOpen && (
                                                                                <div className="p-3 sm:p-4 border-t border-amber-100 bg-slate-50/40 space-y-3">
                                                                                    {headNode.coordinators.map((coordNode) => renderCoordinatorAttendanceAccordion(coordNode))}

                                                                                    {headNode.directEmployees.length > 0 && (
                                                                                        <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                                                                Direct Employees Under {head.first_name} ({headNode.directEmployees.length})
                                                                                            </div>
                                                                                            {renderAttendanceTable(headNode.directEmployees)}
                                                                                        </div>
                                                                                    )}

                                                                                    {headNode.coordinators.length === 0 && headNode.directEmployees.length === 0 && (
                                                                                        <p className="text-xs font-semibold text-slate-400 text-center py-4">
                                                                                            No coordinators or employees assigned under this Coordinator Head.
                                                                                        </p>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })}

                                                                {branchGroup.standaloneCoordinators.map((coordNode) => renderCoordinatorAttendanceAccordion(coordNode))}

                                                                {branchGroup.generalStaff.length > 0 && (
                                                                    <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                                        {(branchGroup.coordinatorHeads.length > 0 || branchGroup.standaloneCoordinators.length > 0) && (
                                                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                                                Other Branch Employees ({branchGroup.generalStaff.length})
                                                                            </div>
                                                                        )}
                                                                        {renderAttendanceTable(branchGroup.generalStaff)}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default SuperAdminAttendanceOverviewCom;