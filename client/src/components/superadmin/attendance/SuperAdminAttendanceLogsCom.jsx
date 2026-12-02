import { formatAttendancePunch, workdayPunches } from './attendanceLogPunches';
import { LeavePaymentBadge } from '../../leave/LeavePayment';
import { leaveRowsInPeriod } from '../../leave/leaveCalendar';
import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import {
    FaHistory, FaSearch, FaFilter, FaDownload, FaBuilding, FaSitemap,
    FaSignInAlt, FaSignOutAlt, FaMapMarkerAlt, FaDesktop,
    FaChevronDown, FaChevronUp, FaExclamationTriangle,
    FaCalendarDay, FaUserClock, FaTasks, FaCodeBranch,
    FaCrown, FaUserTie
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

const attendanceDate = log => log.work_date || log.date?.slice(0, 10) || '';

const getRoleBadgeStyle = (roleType) => {
    if (roleType === 'Coordinator Head') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (roleType === 'Coordinator') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    return 'bg-blue-50 text-[#0437cc] border-blue-200';
};

const SuperAdminAttendanceLogsCom = () => {
    const { user } = useAuth();
    const [attendanceLogs, setAttendanceLogs] = useState([]);
    const [coordinators, setCoordinators] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [apiError, setApiError] = useState('');
    const [expandedRows, setExpandedRows] = useState([]);

    const [expandedCompanies, setExpandedCompanies] = useState({});
    const [expandedBranches, setExpandedBranches] = useState({});
    const [expandedHeads, setExpandedHeads] = useState({});
    const [expandedCoords, setExpandedCoords] = useState({});

    const [companies, setCompanies] = useState([]);
    const [branches, setBranches] = useState([]);
    const [departments, setDepartments] = useState([]);

    const [filterCompany, setFilterCompany] = useState('All');
    const [filterBranch, setFilterBranch] = useState('All');
    const [filterDepartment, setFilterDepartment] = useState('All');
    const [filterRole, setFilterRole] = useState('All');
    const [filterStatus, setFilterStatus] = useState('All');
    const [searchTerm, setSearchTerm] = useState('');

    const [startDate, setStartDate] = useState(() => {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        return d.toLocaleDateString('en-CA');
    });
    const [endDate, setEndDate] = useState(() => new Date().toLocaleDateString('en-CA'));

    const fetchOrgData = async () => {
        try {
            const [compRes, branchRes, deptRes, coordRes] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-company-profile`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-branches`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-departments`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-coordinators`, getAuthConfig()).catch(() => ({ data: [] }))
            ]);
            setCompanies(compRes.data || []);
            setBranches(branchRes.data || []);
            setDepartments(deptRes.data || []);
            setCoordinators(coordRes.data || []);
        } catch (error) {
            console.error('Error fetching org data:', error);
        }
    };

    const fetchAttendanceLogs = async () => {
        setIsLoading(true);
        setApiError('');

        try {
            const params = new URLSearchParams({
                start_date: startDate,
                end_date: endDate,
                include_punch_times: '1'
            });
            if (filterCompany !== 'All') params.append('company', filterCompany);
            if (filterBranch !== 'All') params.append('branch', filterBranch);
            if (filterDepartment !== 'All') params.append('department', filterDepartment);

            const [empRes, coordRes, logRes] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-employees`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-coordinators`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-attendance/history?${params.toString()}`, getAuthConfig())
            ]);

            const employees = empRes.data || [];
            const coordsList = Array.isArray(coordRes.data) ? coordRes.data : [];
            setCoordinators(coordsList);

            const rawLogs = logRes.data || [];
            const groupedMap = {};

            rawLogs.forEach((log) => {
                const dateKey = attendanceDate(log);
                if (!dateKey) return;
                const empKey = log.employee_id;
                const compositeKey = `${dateKey}_EMP_${empKey}`;

                if (!groupedMap[compositeKey]) {
                    const empInfo = employees.find((e) => e.employee_id === empKey) || {};
                    groupedMap[compositeKey] = {
                        compositeKey,
                        date: dateKey,
                        dateStr: dateKey,
                        workTimeZone: log.work_time_zone,
                        employee_id: empKey,
                        first_name: empInfo.first_name || 'Unknown',
                        last_name: empInfo.last_name || '',
                        company: empInfo.company || 'Unassigned Company',
                        branch: empInfo.branch || 'Unassigned Branch',
                        department: empInfo.department || 'Unassigned',
                        shift: empInfo.shift || 'General Shift',
                        coordinator_head_id: empInfo.coordinator_head_id || null,
                        coordinator_head_name: empInfo.coordinator_head_name || null,
                        coordinator_id: empInfo.coordinator_id || null,
                        coordinator_name: empInfo.coordinator_name || null,
                        _roleType: 'Employee',
                        _isCoordinator: false,
                        _coordDbId: null,
                        sessions: [],
                        first_clock_in: null,
                        last_clock_out: null,
                        is_working: false,
                        total_late_minutes: 0,
                        total_mins: 0,
                        status: 'Present'
                    };
                }
                groupedMap[compositeKey].sessions.push(log);
            });

            const scopedCoords = coordsList.filter((c) => {
                const cComp = (c.company_name || c.company || '').trim();
                const cBranch = (c.branch_name || c.branch || '').trim();
                const cDept = (c.department_name || c.department || '').trim();
                if (filterCompany !== 'All' && cComp !== filterCompany) return false;
                if (filterBranch !== 'All' && cBranch !== filterBranch) return false;
                if (filterDepartment !== 'All' && cDept !== filterDepartment) return false;
                return true;
            });

            await Promise.all(
                scopedCoords.map(async (coord) => {
                    if (!coord.coordinator_id) return;
                    try {
                        const attRes = await axios.get(
                            `${import.meta.env.VITE_API_URL}/api/coordinator-attendance/${encodeURIComponent(coord.coordinator_id)}`,
                            { ...getAuthConfig(), params: { include_punch_times: '1' } }
                        );
                        const history = attRes.data?.history || [];
                        const approvedLeaveRows = leaveRowsInPeriod(attRes.data?.approved_leaves || [], startDate, endDate, history);
                        const isHead = coord.coordinator_level === 'Coordinator Head';

                        [...history, ...approvedLeaveRows].forEach((log) => {
                            const dateKey = attendanceDate(log);
                            if (!dateKey || dateKey < startDate || dateKey > endDate) return;

                            const compositeKey = `${dateKey}_COORD_${coord.coordinator_id}`;
                            if (!groupedMap[compositeKey]) {
                                groupedMap[compositeKey] = {
                                    compositeKey,
                                    date: dateKey,
                                    dateStr: dateKey,
                                    workTimeZone: log.work_time_zone,
                                    employee_id: coord.coordinator_id,
                                    first_name: coord.first_name || 'Unknown',
                                    last_name: coord.last_name || '',
                                    company: coord.company_name || coord.company || 'Unassigned Company',
                                    branch: coord.branch_name || coord.branch || 'Unassigned Branch',
                                    department: coord.department_name || coord.department || 'All Departments',
                                    shift: coord.shift_name || coord.shift || 'General Shift',
                                    coordinator_head_id: isHead ? coord.id : (coord.coordinator_head_id || null),
                                    coordinator_head_name: isHead
                                        ? `${coord.first_name || ''} ${coord.last_name || ''}`.trim()
                                        : (coord.coordinator_head_name || null),
                                    coordinator_id: isHead ? null : coord.id,
                                    coordinator_name: isHead ? null : `${coord.first_name || ''} ${coord.last_name || ''}`.trim(),
                                    _roleType: isHead ? 'Coordinator Head' : 'Coordinator',
                                    _isCoordinator: true,
                                    _coordDbId: coord.id,
                                    sessions: [],
                                    first_clock_in: null,
                                    last_clock_out: null,
                                    is_working: false,
                                    total_late_minutes: 0,
                                    total_mins: 0,
                                    status: 'Present'
                                };
                            }
                            groupedMap[compositeKey].sessions.push(log);
                        });
                    } catch {
                        return;
                    }
                })
            );

            const processedLogs = Object.values(groupedMap).map((group) => {
                const leave = group.sessions.find(session => session.status === 'On Leave');
                if (leave && !group.sessions.some(session => session.punch_in)) {
                    return { ...group, sessions: [], status: 'On Leave', leave_type: leave.leave_type, paid_status: leave.paid_status };
                }
                group.sessions.sort((a, b) => {
                    if (!a.punch_in) return b.punch_in ? 1 : 0;
                    if (!b.punch_in) return -1;
                    return Date.parse(a.punch_in) - Date.parse(b.punch_in);
                });
                Object.assign(group, workdayPunches(group.sessions));

                const lastSession = group.sessions[group.sessions.length - 1];
                group.is_working = Boolean(lastSession.punch_in && !lastSession.clock_out);

                let groupTotalMins = 0;
                let hasLate = false;

                group.sessions.forEach((s) => {
                    if (s.late_minutes > 0) {
                        group.total_late_minutes += s.late_minutes;
                        hasLate = true;
                    }
                    if (s.total_hours && s.total_hours !== 'In Progress' && s.total_hours !== 'Missed Checkout') {
                        const [h, m] = s.total_hours.replace(' Hrs', '').split(':').map(Number);
                        if (!isNaN(h)) {
                            groupTotalMins += (h * 60) + (m || 0);
                        }
                    }
                });

                group.total_mins = groupTotalMins;

                if (groupTotalMins > 0) {
                    const hrs = Math.floor(groupTotalMins / 60).toString().padStart(2, '0');
                    const mins = (groupTotalMins % 60).toString().padStart(2, '0');
                    group.calculated_total_hours = `${hrs}:${mins} Hrs`;
                }

                const pendingSession = group.sessions.find((s) => s.status?.includes('Pending'));
                if (pendingSession) {
                    group.status = pendingSession.status;
                } else if (hasLate) {
                    group.status = 'Late';
                }

                return group;
            });

            processedLogs.sort((a, b) => new Date(b.date) - new Date(a.date));
            setAttendanceLogs(processedLogs);
        } catch (error) {
            console.error('Failed to load history logs:', error);
            setApiError('Failed to retrieve historical logs.');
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
            fetchAttendanceLogs();
        }
    }, [user, filterCompany, filterBranch, filterDepartment]);

    const handleSearchClick = () => {
        fetchAttendanceLogs();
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

        const d = new Date();
        d.setDate(d.getDate() - 7);
        setStartDate(d.toLocaleDateString('en-CA'));
        setEndDate(new Date().toLocaleDateString('en-CA'));

        setTimeout(() => fetchAttendanceLogs(), 50);
    };

    const toggleRow = (key) => {
        setExpandedRows((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
    };

    const hasActiveFilter = Boolean(
        searchTerm.trim() ||
        filterCompany !== 'All' ||
        filterBranch !== 'All' ||
        filterDepartment !== 'All' ||
        filterRole !== 'All' ||
        filterStatus !== 'All'
    );

    const filteredLogs = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return attendanceLogs.filter((log) => {
            const searchStr = `${log.first_name || ''} ${log.last_name || ''} ${log.employee_id || ''} ${log._roleType || ''} ${log.coordinator_head_name || ''} ${log.coordinator_name || ''}`.toLowerCase();
            if (q && !searchStr.includes(q)) return false;

            if (filterRole !== 'All' && log._roleType !== filterRole) return false;

            if (filterStatus === 'Present' && log.status !== 'Present') return false;
            if (filterStatus === 'Late' && log.status !== 'Late') return false;
            if (filterStatus === 'Pending' && !log.status?.includes('Pending')) return false;

            return true;
        });
    }, [attendanceLogs, searchTerm, filterRole, filterStatus]);

    const metrics = useMemo(() => {
        let totalPunches = 0;
        let latePunches = 0;
        let totalMins = 0;

        filteredLogs.forEach((group) => {
            totalPunches += group.sessions.length;
            if (group.total_late_minutes > 0 || group.status === 'Late') latePunches += 1;
            totalMins += group.total_mins || 0;
        });

        return {
            totalPunches,
            latePunches,
            totalHours: Math.floor(totalMins / 60)
        };
    }, [filteredLogs]);

    const groupedLogs = useMemo(() => {
        const companyMap = new Map();

        filteredLogs.forEach((log) => {
            const companyName = log.company?.trim() || 'Unassigned Company';
            const branchName = log.branch?.trim() || 'Unassigned Branch';

            if (!companyMap.has(companyName)) {
                companyMap.set(companyName, {
                    companyName,
                    totalLogs: 0,
                    totalSessions: 0,
                    lateCount: 0,
                    pendingCount: 0,
                    branches: new Map()
                });
            }

            const compGroup = companyMap.get(companyName);
            compGroup.totalLogs += 1;
            compGroup.totalSessions += log.sessions.length;
            if (log.status === 'Late') compGroup.lateCount += 1;
            if (log.status?.includes('Pending')) compGroup.pendingCount += 1;

            if (!compGroup.branches.has(branchName)) {
                compGroup.branches.set(branchName, {
                    branchKey: `${companyName}::${branchName}`,
                    branchName,
                    totalLogs: 0,
                    totalSessions: 0,
                    lateCount: 0,
                    pendingCount: 0,
                    rawLogs: []
                });
            }

            const branchGroup = compGroup.branches.get(branchName);
            branchGroup.totalLogs += 1;
            branchGroup.totalSessions += log.sessions.length;
            if (log.status === 'Late') branchGroup.lateCount += 1;
            if (log.status?.includes('Pending')) branchGroup.pendingCount += 1;
            branchGroup.rawLogs.push(log);
        });

        const buildBranchHierarchy = (companyName, branchGroup) => {
            const headMap = new Map();
            const coordMap = new Map();
            const standaloneCoords = new Map();
            const generalStaff = [];

            const branchCoords = coordinators.filter((c) => {
                const cComp = (c.company_name || c.company || '').trim().toLowerCase();
                const cBranch = (c.branch_name || c.branch || '').trim().toLowerCase();
                return cComp === companyName.toLowerCase() && cBranch === branchGroup.branchName.toLowerCase();
            });

            branchCoords
                .filter((c) => c.coordinator_level === 'Coordinator Head')
                .forEach((h) => {
                    headMap.set(String(h.id), {
                        headKey: `${branchGroup.branchKey}::HEAD::${h.id}`,
                        name: `${h.first_name || ''} ${h.last_name || ''}`.trim(),
                        code: h.coordinator_id || '',
                        ownLogs: [],
                        coordinators: [],
                        directLogs: []
                    });
                });

            branchCoords
                .filter((c) => c.coordinator_level !== 'Coordinator Head')
                .forEach((c) => {
                    const coordNode = {
                        coordKey: `${branchGroup.branchKey}::COORD::${c.id}`,
                        name: `${c.first_name || ''} ${c.last_name || ''}`.trim(),
                        code: c.coordinator_id || '',
                        ownLogs: [],
                        logs: []
                    };
                    coordMap.set(String(c.id), coordNode);

                    const parentId = c.coordinator_head_id ? String(c.coordinator_head_id) : null;
                    if (parentId && headMap.has(parentId)) {
                        headMap.get(parentId).coordinators.push(coordNode);
                    } else if (parentId && c.coordinator_head_name) {
                        headMap.set(parentId, {
                            headKey: `${branchGroup.branchKey}::HEAD::${parentId}`,
                            name: c.coordinator_head_name,
                            code: '',
                            ownLogs: [],
                            coordinators: [coordNode],
                            directLogs: []
                        });
                    } else {
                        standaloneCoords.set(String(c.id), coordNode);
                    }
                });

            branchGroup.rawLogs.forEach((log) => {
                if (log._roleType === 'Coordinator Head') {
                    const hId = String(log._coordDbId);
                    if (!headMap.has(hId)) {
                        headMap.set(hId, {
                            headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                            name: `${log.first_name} ${log.last_name}`.trim(),
                            code: log.employee_id || '',
                            ownLogs: [],
                            coordinators: [],
                            directLogs: []
                        });
                    }
                    headMap.get(hId).ownLogs.push(log);
                    return;
                }

                if (log._roleType === 'Coordinator') {
                    const cId = String(log._coordDbId);
                    if (coordMap.has(cId)) {
                        coordMap.get(cId).ownLogs.push(log);
                    } else {
                        const coordNode = {
                            coordKey: `${branchGroup.branchKey}::COORD::${cId}`,
                            name: `${log.first_name} ${log.last_name}`.trim(),
                            code: log.employee_id || '',
                            ownLogs: [log],
                            logs: []
                        };
                        coordMap.set(cId, coordNode);
                        const parentId = log.coordinator_head_id ? String(log.coordinator_head_id) : null;
                        if (parentId && headMap.has(parentId)) {
                            headMap.get(parentId).coordinators.push(coordNode);
                        } else {
                            standaloneCoords.set(cId, coordNode);
                        }
                    }
                    return;
                }

                const cId = log.coordinator_id ? String(log.coordinator_id) : null;
                const hId = log.coordinator_head_id ? String(log.coordinator_head_id) : null;

                if (cId && coordMap.has(cId)) {
                    coordMap.get(cId).logs.push(log);
                } else if (cId && log.coordinator_name) {
                    const coordNode = {
                        coordKey: `${branchGroup.branchKey}::COORD::${cId}`,
                        name: log.coordinator_name,
                        code: '',
                        ownLogs: [],
                        logs: [log]
                    };
                    coordMap.set(cId, coordNode);

                    if (hId && headMap.has(hId)) {
                        headMap.get(hId).coordinators.push(coordNode);
                    } else if (hId && log.coordinator_head_name) {
                        headMap.set(hId, {
                            headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                            name: log.coordinator_head_name,
                            code: '',
                            ownLogs: [],
                            coordinators: [coordNode],
                            directLogs: []
                        });
                    } else {
                        standaloneCoords.set(cId, coordNode);
                    }
                } else if (hId && headMap.has(hId)) {
                    headMap.get(hId).directLogs.push(log);
                } else if (hId && log.coordinator_head_name) {
                    headMap.set(hId, {
                        headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                        name: log.coordinator_head_name,
                        code: '',
                        ownLogs: [],
                        coordinators: [],
                        directLogs: [log]
                    });
                } else {
                    generalStaff.push(log);
                }
            });

            const activeHeads = Array.from(headMap.values())
                .map((h) => ({
                    ...h,
                    coordinators: h.coordinators.filter((co) => co.ownLogs.length > 0 || co.logs.length > 0)
                }))
                .filter((h) => h.ownLogs.length > 0 || h.coordinators.length > 0 || h.directLogs.length > 0);

            const activeStandaloneCoords = Array.from(standaloneCoords.values()).filter(
                (co) => co.ownLogs.length > 0 || co.logs.length > 0
            );

            return {
                ...branchGroup,
                coordinatorHeads: activeHeads,
                standaloneCoordinators: activeStandaloneCoords,
                generalStaff
            };
        };

        return Array.from(companyMap.values())
            .sort((a, b) => a.companyName.localeCompare(b.companyName))
            .map((comp) => ({
                ...comp,
                branches: Array.from(comp.branches.values())
                    .sort((a, b) => a.branchName.localeCompare(b.branchName))
                    .map((branch) => buildBranchHierarchy(comp.companyName, branch))
            }));
    }, [filteredLogs, coordinators]);

    useEffect(() => {
        if (groupedLogs.length === 0) return;

        if (hasActiveFilter) {
            const nextComps = {};
            const nextBranches = {};
            const nextHeads = {};
            const nextCoords = {};

            groupedLogs.forEach((c) => {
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
            const firstComp = groupedLogs[0];
            const firstBranch = firstComp?.branches[0];
            setExpandedCompanies((prev) => (Object.keys(prev).length === 0 && firstComp ? { [firstComp.companyName]: true } : prev));
            setExpandedBranches((prev) => (Object.keys(prev).length === 0 && firstBranch ? { [firstBranch.branchKey]: true } : prev));
        }
    }, [groupedLogs, hasActiveFilter]);

    const toggleCompany = (companyName) => setExpandedCompanies((prev) => ({ ...prev, [companyName]: !prev[companyName] }));
    const toggleBranch = (branchKey) => setExpandedBranches((prev) => ({ ...prev, [branchKey]: !prev[branchKey] }));
    const toggleHead = (headKey) => setExpandedHeads((prev) => ({ ...prev, [headKey]: !prev[headKey] }));
    const toggleCoord = (coordKey) => setExpandedCoords((prev) => ({ ...prev, [coordKey]: !prev[coordKey] }));

    const areAllExpanded = useMemo(() => {
        if (groupedLogs.length === 0) return false;
        return groupedLogs.every(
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
    }, [groupedLogs, expandedCompanies, expandedBranches, expandedHeads, expandedCoords]);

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
            groupedLogs.forEach((c) => {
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

    const formatDate = date => new Date(date).toLocaleDateString('en-GB', {
        timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric'
    });

    const getStatusStyle = (status) => {
        if (status === 'Present') return 'text-teal-700 bg-teal-50 border-teal-200';
        if (status === 'Late') return 'text-red-700 bg-red-50 border-red-200';
        if (status?.includes('Pending')) return 'text-orange-700 bg-orange-50 border-orange-300';
        return 'text-slate-600 bg-slate-50 border-slate-200';
    };

    const getStatusDot = (status) => {
        if (status === 'Present') return 'bg-teal-500';
        if (status === 'Late') return 'bg-red-500';
        if (status?.includes('Pending')) return 'bg-orange-500';
        return 'bg-slate-400';
    };

    const handleExportExcel = () => {
        if (filteredLogs.length === 0) return;

        try {
            const exportData = [];
            filteredLogs.forEach((group) => {
                const sessions = group.sessions.length ? group.sessions : [null];
                sessions.forEach((session, idx) => {
                    exportData.push({
                        'Date': formatDate(group.date),
                        'ID': group.employee_id,
                        'Role': group._roleType,
                        'Name': `${group.first_name} ${group.last_name}`,
                        'Company': group.company,
                        'Branch': group.branch,
                        'Coordinator Head': group.coordinator_head_name || '—',
                        'Coordinator': group.coordinator_name || '—',
                        'Department': group.department,
                        'Session': session ? `Session ${idx + 1}` : '—',
                        'First In': formatAttendancePunch(group.first_clock_in, group.workTimeZone),
                        'Last Out': formatAttendancePunch(group.last_clock_out, group.workTimeZone),
                        'Clock In': formatAttendancePunch(session?.punch_in, group.workTimeZone),
                        'Clock Out': formatAttendancePunch(session?.punch_out, group.workTimeZone),
                        'Late Mins': session?.late_minutes || 0,
                        'Session Hours': session ? (session.total_hours || 'In Progress') : '—',
                        'In Location': session?.clock_in_location || 'N/A',
                        'Out Location': session?.clock_out_location || 'N/A',
                        'Status': session ? (session.status || 'Present') : group.status,
                        'EOD Update': session?.eod_update || 'N/A',
                        'Late Reason': session?.late_reason || 'N/A'
                    });
                });
            });

            const ws = XLSX.utils.json_to_sheet(exportData);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Attendance Logs');
            XLSX.writeFile(wb, `AVG_Attendance_Logs_${startDate}_to_${endDate}.xlsx`);
        } catch (error) {
            console.error('Export error:', error);
            alert('Failed to export data.');
        }
    };

    const renderLogsTable = (logs) => (
        <div className="avg-table-wrap overflow-x-auto w-full custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[860px]">
                <thead>
                    <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Member &amp; Date</th>
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Department &amp; Shift</th>
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">First In / Last Out</th>
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Total Hrs</th>
                        <th className="px-5 py-3.5 font-bold text-center whitespace-nowrap">Status</th>
                        <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Details</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {logs.map((group) => (
                        <React.Fragment key={group.compositeKey}>
                            <tr
                                className="hover:bg-slate-50/60 transition-colors cursor-pointer group"
                                onClick={() => toggleRow(group.compositeKey)}
                            >
                                <td className="px-5 py-3.5">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm ${
                                            group._roleType === 'Coordinator Head'
                                                ? 'bg-gradient-to-br from-[#f77704] to-amber-500'
                                                : group._roleType === 'Coordinator'
                                                    ? 'bg-gradient-to-br from-indigo-500 to-purple-600'
                                                    : 'bg-gradient-to-br from-[#0437cc] to-[#1f56d6]'
                                        }`}>
                                            {group.first_name.charAt(0)}{group.last_name.charAt(0)}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <p className="text-xs sm:text-[13px] font-bold text-[#010a1f] truncate">
                                                    {group.first_name} {group.last_name}
                                                </p>
                                                <span className={`text-[8.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${getRoleBadgeStyle(group._roleType)}`}>
                                                    {group._roleType}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                <span className="text-[10px] font-mono font-bold text-slate-500">{group.employee_id}</span>
                                                <span className="text-slate-300">•</span>
                                                <span className="text-[10px] font-semibold text-[#0437cc] flex items-center gap-1">
                                                    <FaCalendarDay className="text-[9px]" /> {formatDate(group.date)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-5 py-3.5 min-w-0">
                                    <p className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5 truncate mb-0.5">
                                        <FaSitemap className="text-slate-400 text-[10px] shrink-0" />
                                        <span className="truncate">{group.department}</span>
                                    </p>
                                    <p className="text-[10px] text-slate-500 truncate">{group.shift}</p>
                                </td>
                                <td className="px-5 py-3.5">
                                    <div className="space-y-1">
                                        <p className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                                            <FaSignInAlt className="text-green-500 text-[9px]" />
                                            {formatAttendancePunch(group.first_clock_in, group.workTimeZone)}
                                        </p>
                                        <p className={`text-[11px] font-bold flex items-center gap-1.5 ${group.last_clock_out ? 'text-slate-700' : 'text-green-600'}`}>
                                            <FaSignOutAlt className={`${group.last_clock_out ? 'text-red-400' : 'text-green-500'} text-[9px]`} />
                                            {formatAttendancePunch(group.last_clock_out, group.workTimeZone)}
                                        </p>
                                    </div>
                                </td>
                                <td className="px-5 py-3.5">
                                    <p className={`text-xs font-bold whitespace-nowrap tabular-nums ${group.calculated_total_hours || group.is_working ? 'text-[#0437cc]' : 'text-slate-400'}`}>
                                        {group.is_working ? (group.calculated_total_hours ? `${group.calculated_total_hours} (+)` : 'In Progress') : (group.calculated_total_hours || '—')}
                                    </p>
                                    {group.sessions.length > 1 && (
                                        <span className="text-[9px] text-[#0437cc] font-bold bg-blue-50 px-2 py-0.5 rounded-md mt-1 inline-block border border-blue-100">
                                            {group.sessions.length} Sessions
                                        </span>
                                    )}
                                </td>
                                <td className="px-5 py-3.5 text-center">
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold whitespace-nowrap border ${getStatusStyle(group.status)}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(group.status)}`}></span>
                                        {group.status}
                                    </span>
                                    {group.status === 'On Leave' && <div className="mt-1"><LeavePaymentBadge status="Approved" payment={group.paid_status} /></div>}
                                </td>
                                <td className="px-5 py-3.5 text-right">
                                    <button className={`avg-action w-7 h-7 rounded-lg inline-flex items-center justify-center transition-all ${expandedRows.includes(group.compositeKey) ? 'bg-[#0437cc] text-white' : 'bg-slate-50 text-slate-400 group-hover:bg-white group-hover:border group-hover:border-slate-200'}`}>
                                        {expandedRows.includes(group.compositeKey) ? <FaChevronUp size={9} /> : <FaChevronDown size={9} />}
                                    </button>
                                </td>
                            </tr>

                            {expandedRows.includes(group.compositeKey) && (
                                <tr>
                                    <td colSpan="6" className="bg-gradient-to-b from-slate-50/50 to-white border-b border-slate-100 px-5 py-5">
                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                                            {group.sessions.map((session, sIdx) => (
                                                <div key={sIdx} className="avg-panel relative bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
                                                    <span className="absolute -top-2.5 left-4 bg-gradient-to-r from-[#0437cc] to-[#1f56d6] text-white px-2.5 py-0.5 rounded-lg text-[9px] font-bold uppercase tracking-wider shadow-sm">
                                                        Session {sIdx + 1}
                                                    </span>

                                                    <div className="mt-1 grid grid-cols-2 gap-4">
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2 border-b border-slate-100 pb-2 mb-2">
                                                                <span className="w-5 h-5 rounded-md bg-green-50 flex items-center justify-center shrink-0">
                                                                    <FaSignInAlt className="text-green-500 text-[9px]" />
                                                                </span>
                                                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Clock In</p>
                                                                {session.late_minutes > 0 && (
                                                                    <span className="ml-auto text-[9px] font-bold bg-red-50 text-red-600 px-1.5 py-0.5 rounded border border-red-100 tabular-nums">
                                                                        {session.late_minutes}m Late
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="text-sm font-bold text-slate-800 tabular-nums">{formatAttendancePunch(session.punch_in, group.workTimeZone)}</p>
                                                            <p className="text-[10px] text-slate-500 mt-1.5 flex items-start gap-1.5 line-clamp-2" title={session.clock_in_location || session.location_in}>
                                                                <FaMapMarkerAlt className="shrink-0 text-slate-300 mt-0.5" />
                                                                {session.clock_in_location || session.location_in || 'N/A'}
                                                            </p>
                                                            <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1.5 truncate">
                                                                <FaDesktop className="shrink-0 text-slate-300" />
                                                                {session.clock_in_device || session.device_in || 'N/A'}
                                                            </p>
                                                        </div>

                                                        <div className="min-w-0 border-l border-slate-100 pl-4">
                                                            <div className="flex items-center gap-2 border-b border-slate-100 pb-2 mb-2">
                                                                <span className="w-5 h-5 rounded-md bg-red-50 flex items-center justify-center shrink-0">
                                                                    <FaSignOutAlt className="text-red-400 text-[9px]" />
                                                                </span>
                                                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Clock Out</p>
                                                            </div>
                                                            {session.clock_out ? (
                                                                <>
                                                                    <p className="text-sm font-bold text-slate-800 tabular-nums">{formatAttendancePunch(session.punch_out, group.workTimeZone)}</p>
                                                                    <p className="text-[10px] text-slate-500 mt-1.5 flex items-start gap-1.5 line-clamp-2" title={session.clock_out_location || session.location_out}>
                                                                        <FaMapMarkerAlt className="shrink-0 text-slate-300 mt-0.5" />
                                                                        {session.clock_out_location || session.location_out || 'N/A'}
                                                                    </p>
                                                                    <p className="text-[10px] text-slate-500 mt-1 flex items-center gap-1.5 truncate">
                                                                        <FaDesktop className="shrink-0 text-slate-300" />
                                                                        {session.clock_out_device || session.device_out || 'N/A'}
                                                                    </p>
                                                                </>
                                                            ) : (
                                                                <div className="h-full flex flex-col justify-center py-2">
                                                                    <p className="text-xs font-bold text-green-600 flex items-center gap-1.5">
                                                                        <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
                                                                        Active Session
                                                                    </p>
                                                                    <p className="text-[9px] text-slate-400 mt-1">Pending clock out action</p>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {(session.late_reason || session.eod_update) && (
                                                        <div className="mt-4 pt-3 border-t border-slate-100 space-y-3">
                                                            {session.late_reason && (
                                                                <div className="bg-orange-50/50 p-2.5 rounded-lg border border-orange-100 flex items-start gap-2">
                                                                    <FaExclamationTriangle className="text-orange-400 shrink-0 mt-0.5 text-[10px]" />
                                                                    <div>
                                                                        <span className="text-[9px] font-bold text-orange-800 uppercase tracking-wider block mb-0.5">Late Reason</span>
                                                                        <span className="text-[11px] text-slate-600 italic">&quot;{session.late_reason}&quot;</span>
                                                                    </div>
                                                                </div>
                                                            )}
                                                            {session.eod_update && (
                                                                <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 flex items-start gap-2">
                                                                    <FaTasks className="text-slate-400 shrink-0 mt-0.5 text-[10px]" />
                                                                    <div>
                                                                        <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block mb-0.5">EOD Report</span>
                                                                        <span className="text-[11px] text-slate-600 whitespace-pre-wrap">{session.eod_update}</span>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </React.Fragment>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const renderCoordinatorAccordion = (coordNode) => {
        const isCoordOpen = !!expandedCoords[coordNode.coordKey];
        const combinedCoordLogs = [...coordNode.ownLogs, ...coordNode.logs];
        const lateCount = combinedCoordLogs.filter((l) => l.status === 'Late').length;
        const pendingCount = combinedCoordLogs.filter((l) => l.status?.includes('Pending')).length;

        return (
            <div key={coordNode.coordKey} className="avg-panel border border-indigo-100 rounded-xl overflow-hidden bg-white shadow-xs">
                <button
                    type="button"
                    onClick={() => toggleCoord(coordNode.coordKey)}
                    className="avg-action w-full px-4 py-3 bg-indigo-50/40 hover:bg-indigo-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left"
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
                            <FaUserTie className="text-xs" />
                        </span>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{coordNode.name}</p>
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 border border-indigo-200">
                                    Coordinator
                                </span>
                                {coordNode.code && (
                                    <span className="text-[10px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                        {coordNode.code}
                                    </span>
                                )}
                            </div>
                            <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                {coordNode.ownLogs.length} Self {coordNode.ownLogs.length === 1 ? 'Log' : 'Logs'} • {coordNode.logs.length} Employee {coordNode.logs.length === 1 ? 'Log' : 'Logs'}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {lateCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-100">
                                {lateCount} Late
                            </span>
                        )}
                        {pendingCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-100">
                                {pendingCount} Pending
                            </span>
                        )}
                        <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 ml-1">
                            {isCoordOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                        </span>
                    </div>
                </button>

                {isCoordOpen && (
                    <div className="border-t border-indigo-100 p-3 bg-slate-50/40 space-y-3">
                        {coordNode.ownLogs.length > 0 && (
                            <div className="avg-panel border border-indigo-100 rounded-xl overflow-hidden bg-white">
                                <div className="px-4 py-2 bg-indigo-50/50 border-b border-indigo-100 text-[10px] font-bold text-indigo-700 uppercase tracking-wider">
                                    Coordinator Attendance Logs ({coordNode.ownLogs.length})
                                </div>
                                {renderLogsTable(coordNode.ownLogs)}
                            </div>
                        )}
                        {coordNode.logs.length > 0 && (
                            <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                    Assigned Employees Logs ({coordNode.logs.length})
                                </div>
                                {renderLogsTable(coordNode.logs)}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 relative w-full overflow-hidden">
            <div className="avg-panel avg-page-header relative bg-white p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-[#f77704]/[0.03] rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-lg shadow-[#0437cc]/25 shrink-0">
                            <FaHistory className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">System Logs</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Historical Attendance Logs</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Company → Branch → Coordinator Head → Coordinator → Employees
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto shrink-0">
                        <Button
                            variant="primary"
                            icon={FaDownload}
                            className="avg-action w-full sm:w-auto shadow-lg shadow-[#0437cc]/25 rounded-xl text-xs sm:text-sm py-2.5"
                            onClick={handleExportExcel}
                            disabled={isLoading || filteredLogs.length === 0}
                        >
                            Export to Excel
                        </Button>
                    </div>
                </div>
            </div>

            {apiError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-xs sm:text-sm font-semibold">
                    {apiError}
                </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 sm:gap-6">
                <div className="avg-panel xl:col-span-3 bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
                    <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                        <div className="flex items-center gap-2.5">
                            <FaFilter className="text-[#0437cc]" />
                            <h2 className="text-sm font-bold text-[#010a1f]">Log Parameters</h2>
                        </div>
                        <button
                            type="button"
                            onClick={clearFilters}
                            className="avg-action text-[11px] font-bold text-slate-500 hover:text-red-500 transition-colors"
                        >
                            Clear All
                        </button>
                    </div>
                    <div className="p-4 sm:p-5 flex-1 flex flex-col gap-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="grid min-w-0 grid-cols-1 items-center gap-2 min-[540px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] md:grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] bg-slate-50 border border-slate-200 p-1.5 rounded-xl">
                                <div className="min-w-0">
                                    <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="text-xs py-2 bg-white" />
                                </div>
                                <span className="text-slate-500 font-bold text-xs px-1">TO</span>
                                <div className="min-w-0">
                                    <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="text-xs py-2 bg-white" />
                                </div>
                                <Button variant="primary" onClick={handleSearchClick} className="avg-action py-2.5 px-4 rounded-lg shadow-sm text-xs self-stretch">
                                    Fetch
                                </Button>
                            </div>
                            <div>
                                <div className="relative h-full">
                                    <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                                    <input
                                        type="text"
                                        placeholder="Search Name, ID, or Coordinator..."
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        className="w-full h-full pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#0437cc] focus:ring-1 focus:ring-[#0437cc]/20 bg-slate-50/70 hover:border-slate-300 focus:bg-white transition-all"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                            <Select
                                value={filterCompany}
                                onChange={handleCompanyChange}
                                options={[{ value: 'All', label: 'All Companies' }, ...companies.map((c) => ({ value: c.company_name, label: c.company_name }))]}
                            />
                            <Select
                                value={filterBranch}
                                onChange={handleBranchChange}
                                disabled={filterCompany === 'All'}
                                options={[{ value: 'All', label: 'All Branches' }, ...branches.filter((b) => b.company_name === filterCompany).map((b) => ({ value: b.branch_name, label: b.branch_name }))]}
                            />
                            <Select
                                value={filterDepartment}
                                onChange={(e) => setFilterDepartment(e.target.value)}
                                disabled={filterBranch === 'All'}
                                options={[{ value: 'All', label: 'All Departments' }, ...departments.filter((d) => d.branch_name === filterBranch).map((d) => ({ value: d.department_name, label: d.department_name }))]}
                            />
                            <Select
                                value={filterRole}
                                onChange={(e) => setFilterRole(e.target.value)}
                                options={[
                                    { value: 'All', label: 'All Roles' },
                                    { value: 'Coordinator Head', label: 'Coordinator Head' },
                                    { value: 'Coordinator', label: 'Coordinator' },
                                    { value: 'Employee', label: 'Employee' }
                                ]}
                            />
                            <Select
                                value={filterStatus}
                                onChange={(e) => setFilterStatus(e.target.value)}
                                options={[
                                    { value: 'All', label: 'All Statuses' },
                                    { value: 'Present', label: 'Present' },
                                    { value: 'Late', label: 'Late' },
                                    { value: 'Pending', label: 'Pending Approval' }
                                ]}
                            />
                        </div>
                    </div>
                </div>

                <div className="xl:col-span-1 bg-gradient-to-br from-[#010a1f] to-slate-800 rounded-2xl shadow-lg border border-slate-700 p-5 sm:p-6 overflow-hidden relative flex flex-col justify-center">
                    <div className="absolute -top-10 -right-10 w-32 h-32 bg-[#0437cc]/30 rounded-full blur-3xl pointer-events-none"></div>
                    <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-[#f77704]/20 rounded-full blur-3xl pointer-events-none"></div>

                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-widest mb-5">Period Overview</h3>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-700/50 pb-3">
                            <div className="flex items-center gap-2 text-slate-300">
                                <FaSignInAlt className="text-blue-400" />
                                <span className="text-sm font-semibold">Total Logins</span>
                            </div>
                            <span className="text-xl font-black text-white tabular-nums">{metrics.totalPunches}</span>
                        </div>
                        <div className="flex items-center justify-between border-b border-slate-700/50 pb-3">
                            <div className="flex items-center gap-2 text-slate-300">
                                <FaExclamationTriangle className="text-orange-400" />
                                <span className="text-sm font-semibold">Late Incidents</span>
                            </div>
                            <span className="text-xl font-black text-orange-400 tabular-nums">{metrics.latePunches}</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-slate-300">
                                <FaUserClock className="text-green-400" />
                                <span className="text-sm font-semibold">Logged Hrs</span>
                            </div>
                            <span className="text-xl font-black text-green-400 tabular-nums">{metrics.totalHours}+</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40">
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">
                            Company &amp; Branch Attendance Logs
                        </h2>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {filteredLogs.length} {filteredLogs.length === 1 ? 'log' : 'logs'} across {groupedLogs.length} {groupedLogs.length === 1 ? 'company' : 'companies'}
                        </p>
                    </div>
                    {groupedLogs.length > 0 && (
                        <button
                            type="button"
                            onClick={handleToggleAll}
                            className="avg-action inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0437cc] hover:bg-blue-50 transition-colors px-3.5 py-2 rounded-xl border border-blue-200 bg-white w-full sm:w-auto shrink-0"
                        >
                            {areAllExpanded ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                            {areAllExpanded ? 'Collapse All' : 'Expand All'}
                        </button>
                    )}
                </div>

                <div className="p-4 sm:p-5 space-y-4 min-h-[400px]">
                    {isLoading ? (
                        <div className="p-16 text-center flex flex-col items-center justify-center">
                            <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mb-3"></div>
                            <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Fetching secure logs…</p>
                        </div>
                    ) : groupedLogs.length === 0 ? (
                        <div className="p-16 text-center flex flex-col items-center justify-center">
                            <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
                                <FaHistory className="text-xl text-slate-300" />
                            </div>
                            <p className="text-xs sm:text-sm font-semibold text-slate-500">No attendance logs found for the selected parameters.</p>
                        </div>
                    ) : (
                        groupedLogs.map((companyGroup) => {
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
                                                    {companyGroup.branches.length} {companyGroup.branches.length === 1 ? 'Branch' : 'Branches'} • {companyGroup.totalLogs} {companyGroup.totalLogs === 1 ? 'Log' : 'Logs'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-200">
                                                Sessions: {companyGroup.totalSessions}
                                            </span>
                                            {companyGroup.lateCount > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                                                    Late: {companyGroup.lateCount}
                                                </span>
                                            )}
                                            {companyGroup.pendingCount > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200">
                                                    Pending: {companyGroup.pendingCount}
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
                                                                    <p className="text-[10px] text-slate-400 font-semibold">
                                                                        {branchGroup.totalLogs} {branchGroup.totalLogs === 1 ? 'Log' : 'Logs'} • {branchGroup.totalSessions} {branchGroup.totalSessions === 1 ? 'Session' : 'Sessions'}
                                                                    </p>
                                                                </div>
                                                            </div>

                                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                                {branchGroup.lateCount > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-100">
                                                                        {branchGroup.lateCount} Late
                                                                    </span>
                                                                )}
                                                                {branchGroup.pendingCount > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-100">
                                                                        {branchGroup.pendingCount} Pending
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
                                                                    const allUnderHead = [
                                                                        ...headNode.ownLogs,
                                                                        ...headNode.directLogs,
                                                                        ...headNode.coordinators.flatMap((co) => [...co.ownLogs, ...co.logs])
                                                                    ];
                                                                    const headLate = allUnderHead.filter((l) => l.status === 'Late').length;
                                                                    const headPending = allUnderHead.filter((l) => l.status?.includes('Pending')).length;

                                                                    return (
                                                                        <div key={headNode.headKey} className="avg-panel border border-amber-200/80 rounded-xl overflow-hidden bg-white shadow-xs">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => toggleHead(headNode.headKey)}
                                                                                className="avg-action w-full px-4 py-3 bg-gradient-to-r from-amber-50/70 to-orange-50/30 hover:from-amber-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left"
                                                                            >
                                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                                    <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#f77704] to-amber-500 text-white flex items-center justify-center shrink-0">
                                                                                        <FaCrown className="text-xs" />
                                                                                    </span>
                                                                                    <div className="min-w-0">
                                                                                        <div className="flex items-center gap-2 flex-wrap">
                                                                                            <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{headNode.name}</p>
                                                                                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                                                                                Coordinator Head
                                                                                            </span>
                                                                                            {headNode.code && (
                                                                                                <span className="text-[10px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                                                                                    {headNode.code}
                                                                                                </span>
                                                                                            )}
                                                                                        </div>
                                                                                        <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                                                                            {headNode.ownLogs.length} Self {headNode.ownLogs.length === 1 ? 'Log' : 'Logs'} • {headNode.coordinators.length} {headNode.coordinators.length === 1 ? 'Coordinator' : 'Coordinators'} • {allUnderHead.length} Total {allUnderHead.length === 1 ? 'Log' : 'Logs'}
                                                                                        </p>
                                                                                    </div>
                                                                                </div>

                                                                                <div className="flex items-center gap-1.5 shrink-0">
                                                                                    {headLate > 0 && (
                                                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-100">
                                                                                            {headLate} Late
                                                                                        </span>
                                                                                    )}
                                                                                    {headPending > 0 && (
                                                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-100">
                                                                                            {headPending} Pending
                                                                                        </span>
                                                                                    )}
                                                                                    <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 ml-1">
                                                                                        {isHeadOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                                                                    </span>
                                                                                </div>
                                                                            </button>

                                                                            {isHeadOpen && (
                                                                                <div className="p-3 sm:p-4 border-t border-amber-100 bg-slate-50/40 space-y-3">
                                                                                    {headNode.ownLogs.length > 0 && (
                                                                                        <div className="avg-panel border border-amber-200/70 rounded-xl overflow-hidden bg-white">
                                                                                            <div className="px-4 py-2 bg-amber-50/60 border-b border-amber-100 text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                                                                                                Coordinator Head Attendance Logs ({headNode.ownLogs.length})
                                                                                            </div>
                                                                                            {renderLogsTable(headNode.ownLogs)}
                                                                                        </div>
                                                                                    )}

                                                                                    {headNode.coordinators.map((coordNode) => renderCoordinatorAccordion(coordNode))}

                                                                                    {headNode.directLogs.length > 0 && (
                                                                                        <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                                                                Direct Employees Under {headNode.name} ({headNode.directLogs.length})
                                                                                            </div>
                                                                                            {renderLogsTable(headNode.directLogs)}
                                                                                        </div>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                })}

                                                                {branchGroup.standaloneCoordinators.map((coordNode) => renderCoordinatorAccordion(coordNode))}

                                                                {branchGroup.generalStaff.length > 0 && (
                                                                    <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                                        {(branchGroup.coordinatorHeads.length > 0 || branchGroup.standaloneCoordinators.length > 0) && (
                                                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                                                Other Branch Staff ({branchGroup.generalStaff.length})
                                                                            </div>
                                                                        )}
                                                                        {renderLogsTable(branchGroup.generalStaff)}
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

export default SuperAdminAttendanceLogsCom;