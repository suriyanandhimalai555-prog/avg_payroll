import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import { fetchPayrollPdf, savePayrollPdf } from '../../common/payrollPdf';
import PayslipPreview from '../../common/PayslipPreview';
import {
    FaFileInvoice, FaSearch, FaDownload,
    FaEye, FaEnvelope, FaFileInvoiceDollar, FaFilter, FaPaperPlane,
    FaTimes, FaCheckCircle, FaClock, FaCalendarAlt,
    FaChevronDown, FaChevronUp, FaBuilding, FaCodeBranch,
    FaCrown, FaUserTie, FaHistory, FaSignInAlt, FaSignOutAlt,
    FaMapMarkerAlt, FaDesktop, FaExclamationTriangle, FaTasks
} from 'react-icons/fa';
import Button from '../../../components/common/Button';

const getAuthConfig = () => ({
    headers: {
        'Content-Type': 'application/json',
        ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
    }
});

const api = import.meta.env.VITE_API_URL + '/api/sa-payslips';
const officialPdfPath = record => '/api/sa-payslips/' + record.id + '/pdf';
const uniqueNames = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

const getRoleBadgeStyle = (roleType) => {
    if (roleType === 'Coordinator Head') return 'bg-amber-50 text-amber-800 border-amber-200';
    if (roleType === 'Coordinator') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    return 'bg-blue-50 text-[#0437cc] border-blue-200';
};

const SuperAdminPayslipsCom = () => {
    const [payslipData, setPayslipData] = useState(null);
    const [scopes, setScopes] = useState([]);
    const [scopeError, setScopeError] = useState('');
    const [loadError, setLoadError] = useState(null);
    const [revision, setRevision] = useState(0);
    const [isEmailing, setIsEmailing] = useState(false);

    const [searchTerm, setSearchTerm] = useState('');
    const [filterRole, setFilterRole] = useState('All');
    const [filterCompany, setFilterCompany] = useState('All');
    const [filterBranch, setFilterBranch] = useState('All');
    const [filterCoordHead, setFilterCoordHead] = useState('All');
    const [filterCoord, setFilterCoord] = useState('All');
    const [filterMonth, setFilterMonth] = useState('');
    const [filterDepartment, setFilterDepartment] = useState('All');
    const [filterStatus, setFilterStatus] = useState('All');

    const [apiError, setApiError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');

    const [expandedCompanies, setExpandedCompanies] = useState({});
    const [expandedBranches, setExpandedBranches] = useState({});
    const [expandedHeads, setExpandedHeads] = useState({});
    const [expandedCoords, setExpandedCoords] = useState({});

    const [preview, setPreview] = useState(null);
    const [mailSelection, setMailSelection] = useState(null);
    const [isBuildingPdf, setIsBuildingPdf] = useState(false);

    const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
    const [selectedAttUser, setSelectedAttUser] = useState(null);
    const [attendanceRecords, setAttendanceRecords] = useState([]);

    const [expandedAttDates, setExpandedAttDates] = useState([]);

    const requestKey = JSON.stringify([filterMonth, filterCompany, filterBranch, filterDepartment, revision]);
    const displayedError = loadError?.key === requestKey ? loadError.message : '';
    const isLoading = payslipData?.key !== requestKey && !displayedError;
    const payslips = useMemo(() => payslipData?.key === requestKey ? payslipData.rows : [], [payslipData, requestKey]);
    const coordinators = useMemo(() => {
        const assigned = new Map();
        for (const record of payslips) {
            const { company, branch } = record;
            const key = company + '#' + branch + '#';
            if (record.coordinator_head_id) assigned.set(key + record.coordinator_head_id, {
                id: record.coordinator_head_id, first_name: record.coordinator_head_name || 'Coordinator Head',
                last_name: '', company, branch, coordinator_level: 'Coordinator Head'
            });
            if (record.coordinator_id) assigned.set(key + record.coordinator_id, {
                id: record.coordinator_id, first_name: record.coordinator_name || 'Coordinator', last_name: '',
                company, branch, coordinator_level: 'Coordinator', coordinator_head_id: record.coordinator_head_id,
                coordinator_head_name: record.coordinator_head_name
            });
        }
        return [...assigned.values()];
    }, [payslips]);

    useEffect(() => {
        const controller = new AbortController();
        axios.get(api + '/options', { ...getAuthConfig(), signal: controller.signal }).then(({ data }) => {
            if (controller.signal.aborted) return;
            setScopes(data);
            setScopeError('');
        }).catch(error => {
            if (!controller.signal.aborted) setScopeError(error.response?.data?.message || 'Could not load payslip filters.');
        });
        return () => controller.abort();
    }, [revision]);

    useEffect(() => {
        const controller = new AbortController();
        const params = {
            ...(filterMonth && { period: filterMonth }),
            ...(filterCompany !== 'All' && { company: filterCompany }),
            ...(filterBranch !== 'All' && { branch: filterBranch }),
            ...(filterDepartment !== 'All' && { department: filterDepartment })
        };
        axios.get(api, { ...getAuthConfig(), params, signal: controller.signal }).then(({ data }) => {
            if (controller.signal.aborted) return;
            setPayslipData({ key: requestKey, rows: data.map(record => ({ ...record, _roleType: 'Employee' })) });
            setLoadError(null);
        }).catch(error => {
            if (!controller.signal.aborted) setLoadError({ key: requestKey, message: error.response?.data?.message || 'Unable to load official payslips.' });
        });
        return () => controller.abort();
    }, [requestKey, filterMonth, filterCompany, filterBranch, filterDepartment]);

    const handleViewAttendance = record => {
        setSelectedAttUser({ id: record.employee_id, name: record.employee_name, role: record._roleType });
        setIsAttendanceModalOpen(true);
        setExpandedAttDates([]);
        setAttendanceRecords(record.attendance || []);
    };

    const groupedAttHistory = useMemo(() => {
        const groups = {};
        attendanceRecords.forEach((record) => {
            const dateStr = String(record.date).slice(0, 10);
            if (!groups[dateStr]) {
                groups[dateStr] = {
                    date: record.date,
                    dateStr,
                    sessions: [],
                    first_clock_in: null,
                    last_clock_out: null,
                    status: record.status || 'Present',
                    late_minutes: 0,
                    is_working: false,
                    total_hours_sum: null
                };
            }
            groups[dateStr].sessions.push(record);
        });

        Object.values(groups).forEach((group) => {
            group.sessions.sort((a, b) => new Date(a.clock_in) - new Date(b.clock_in));
            group.first_clock_in = group.sessions[0].clock_in;
            const lastSession = group.sessions[group.sessions.length - 1];
            group.last_clock_out = lastSession.clock_out;
            group.is_working = !lastSession.clock_out;
            group.late_minutes = group.sessions.reduce((acc, s) => acc + (s.late_minutes || 0), 0);

            let totalMins = 0;
            group.sessions.forEach((s) => {
                if (s.total_hours && s.total_hours !== 'In Progress' && s.total_hours !== 'Missed Checkout') {
                    const [h, m] = s.total_hours.replace(' Hrs', '').split(':').map(Number);
                    if (!isNaN(h)) totalMins += h * 60 + (m || 0);
                }
            });

            if (totalMins > 0) {
                group.total_hours_sum = `${String(Math.floor(totalMins / 60)).padStart(2, '0')}:${String(totalMins % 60).padStart(2, '0')} Hrs`;
            }

            const pendingSession = group.sessions.find((s) => s.status?.includes('Pending'));
            group.status = pendingSession ? pendingSession.status : (group.sessions[0].status || 'Present');
        });

        return Object.values(groups).sort((a, b) => new Date(b.dateStr) - new Date(a.dateStr));
    }, [attendanceRecords]);

    const toggleAttDate = (dateStr) => {
        setExpandedAttDates((prev) => (prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr]));
    };

    const companyOptions = uniqueNames(scopes.map(scope => scope.company?.trim()));
    const scopedBranches = scopes.filter(scope => filterCompany === 'All' || scope.company?.trim() === filterCompany);
    const branchOptions = uniqueNames(scopedBranches.map(scope => scope.branch?.trim()));
    const departmentOptions = uniqueNames(scopedBranches
        .filter(scope => filterBranch === 'All' || scope.branch?.trim() === filterBranch)
        .map(scope => scope.department?.trim()));

    const coordHeadOptions = useMemo(() => {
        return coordinators
            .filter((c) => {
                if (c.coordinator_level !== 'Coordinator Head') return false;
                if (filterCompany !== 'All' && (c.company_name || c.company) !== filterCompany) return false;
                if (filterBranch !== 'All' && (c.branch_name || c.branch) !== filterBranch) return false;
                return true;
            })
            .sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    }, [coordinators, filterCompany, filterBranch]);

    const coordOptions = useMemo(() => {
        return coordinators
            .filter((c) => {
                if (c.coordinator_level === 'Coordinator Head') return false;
                if (filterCompany !== 'All' && (c.company_name || c.company) !== filterCompany) return false;
                if (filterBranch !== 'All' && (c.branch_name || c.branch) !== filterBranch) return false;
                if (filterCoordHead !== 'All' && String(c.coordinator_head_id) !== String(filterCoordHead)) return false;
                return true;
            })
            .sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    }, [coordinators, filterCompany, filterBranch, filterCoordHead]);

    const hasActiveFilter = Boolean(
        searchTerm.trim() ||
        filterRole !== 'All' ||
        filterCompany !== 'All' ||
        filterBranch !== 'All' ||
        filterCoordHead !== 'All' ||
        filterCoord !== 'All' ||
        filterMonth || filterDepartment !== 'All' ||
        filterStatus !== 'All'
    );

    const clearFilters = () => {
        setSearchTerm('');
        setFilterRole('All');
        setFilterCompany('All');
        setFilterBranch('All');
        setFilterCoordHead('All');
        setFilterCoord('All');
        setFilterMonth('');
        setFilterDepartment('All');
        setFilterStatus('All');
    };

    const filteredPayslips = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return payslips.filter((record) => {
            if (filterRole !== 'All' && record._roleType !== filterRole) return false;
            if (filterCompany !== 'All' && (record.company?.trim() || 'Unassigned Company') !== filterCompany) return false;
            if (filterBranch !== 'All' && (record.branch?.trim() || 'Unassigned Branch') !== filterBranch) return false;
            if (filterStatus !== 'All' && record.status !== filterStatus) return false;

            if (filterCoordHead !== 'All') {
                const isSelectedHead = record._roleType === 'Coordinator Head' && String(record._coordDbId) === String(filterCoordHead);
                const reportsToHead = String(record.coordinator_head_id) === String(filterCoordHead);
                if (!isSelectedHead && !reportsToHead) return false;
            }

            if (filterCoord !== 'All') {
                const isSelectedCoord = record._roleType === 'Coordinator' && String(record._coordDbId) === String(filterCoord);
                const reportsToCoord = String(record.coordinator_id) === String(filterCoord);
                if (!isSelectedCoord && !reportsToCoord) return false;
            }

            if (!q) return true;
            const searchString = `${record.employee_name || ''} ${record.employee_id || ''} ${record.monthLabel || ''} ${record.pay_month || ''} ${record.company || ''} ${record.branch || ''} ${record.status || ''} ${record._roleType || ''} ${record.coordinator_head_name || ''} ${record.coordinator_name || ''}`.toLowerCase();
            return searchString.includes(q);
        });
    }, [payslips, searchTerm, filterRole, filterCompany, filterBranch, filterCoordHead, filterCoord, filterStatus]);

    const groupedPayslips = useMemo(() => {
        const companyMap = new Map();

        filteredPayslips.forEach((record) => {
            const companyName = record.company?.trim() || 'Unassigned Company';
            const branchName = record.branch?.trim() || 'Unassigned Branch';
            const netVal = parseFloat(record.netSalary) || 0;

            if (!companyMap.has(companyName)) {
                companyMap.set(companyName, {
                    companyName,
                    total: 0,
                    sent: 0,
                    viewed: 0,
                    generated: 0,
                    totalNet: 0,
                    branches: new Map()
                });
            }

            const compGroup = companyMap.get(companyName);
            compGroup.total += 1;
            compGroup.totalNet += netVal;
            if (record.status === 'Sent') compGroup.sent += 1;
            else if (record.status === 'Viewed') compGroup.viewed += 1;
            else if (record.status === 'Locked') compGroup.generated += 1;

            if (!compGroup.branches.has(branchName)) {
                compGroup.branches.set(branchName, {
                    branchKey: `${companyName}::${branchName}`,
                    branchName,
                    total: 0,
                    sent: 0,
                    viewed: 0,
                    generated: 0,
                    totalNet: 0,
                    rawRecords: []
                });
            }

            const branchGroup = compGroup.branches.get(branchName);
            branchGroup.total += 1;
            branchGroup.totalNet += netVal;
            if (record.status === 'Sent') branchGroup.sent += 1;
            else if (record.status === 'Viewed') branchGroup.viewed += 1;
            else if (record.status === 'Locked') branchGroup.generated += 1;
            branchGroup.rawRecords.push(record);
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
                        ownRecords: [],
                        coordinators: [],
                        directRecords: []
                    });
                });

            branchCoords
                .filter((c) => c.coordinator_level !== 'Coordinator Head')
                .forEach((c) => {
                    const coordNode = {
                        coordKey: `${branchGroup.branchKey}::COORD::${c.id}`,
                        name: `${c.first_name || ''} ${c.last_name || ''}`.trim(),
                        code: c.coordinator_id || '',
                        ownRecords: [],
                        records: []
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
                            ownRecords: [],
                            coordinators: [coordNode],
                            directRecords: []
                        });
                    } else {
                        standaloneCoords.set(String(c.id), coordNode);
                    }
                });

            branchGroup.rawRecords.forEach((rec) => {
                if (rec._roleType === 'Coordinator Head') {
                    const hId = String(rec._coordDbId);
                    if (!headMap.has(hId)) {
                        headMap.set(hId, {
                            headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                            name: rec.employee_name || 'Coordinator Head',
                            code: rec.employee_id || '',
                            ownRecords: [],
                            coordinators: [],
                            directRecords: []
                        });
                    }
                    headMap.get(hId).ownRecords.push(rec);
                    return;
                }

                if (rec._roleType === 'Coordinator') {
                    const cId = String(rec._coordDbId);
                    if (coordMap.has(cId)) {
                        coordMap.get(cId).ownRecords.push(rec);
                    } else {
                        const coordNode = {
                            coordKey: `${branchGroup.branchKey}::COORD::${cId}`,
                            name: rec.employee_name || 'Coordinator',
                            code: rec.employee_id || '',
                            ownRecords: [rec],
                            records: []
                        };
                        coordMap.set(cId, coordNode);
                        const parentId = rec.coordinator_head_id ? String(rec.coordinator_head_id) : null;
                        if (parentId && headMap.has(parentId)) {
                            headMap.get(parentId).coordinators.push(coordNode);
                        } else {
                            standaloneCoords.set(cId, coordNode);
                        }
                    }
                    return;
                }

                const cId = rec.coordinator_id ? String(rec.coordinator_id) : null;
                const hId = rec.coordinator_head_id ? String(rec.coordinator_head_id) : null;

                if (cId && coordMap.has(cId)) {
                    coordMap.get(cId).records.push(rec);
                } else if (cId && rec.coordinator_name) {
                    const coordNode = {
                        coordKey: `${branchGroup.branchKey}::COORD::${cId}`,
                        name: rec.coordinator_name,
                        code: '',
                        ownRecords: [],
                        records: [rec]
                    };
                    coordMap.set(cId, coordNode);

                    if (hId && headMap.has(hId)) {
                        headMap.get(hId).coordinators.push(coordNode);
                    } else if (hId && rec.coordinator_head_name) {
                        headMap.set(hId, {
                            headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                            name: rec.coordinator_head_name,
                            code: '',
                            ownRecords: [],
                            coordinators: [coordNode],
                            directRecords: []
                        });
                    } else {
                        standaloneCoords.set(cId, coordNode);
                    }
                } else if (hId && headMap.has(hId)) {
                    headMap.get(hId).directRecords.push(rec);
                } else if (hId && rec.coordinator_head_name) {
                    headMap.set(hId, {
                        headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                        name: rec.coordinator_head_name,
                        code: '',
                        ownRecords: [],
                        coordinators: [],
                        directRecords: [rec]
                    });
                } else {
                    generalStaff.push(rec);
                }
            });

            const activeHeads = Array.from(headMap.values())
                .map((h) => ({
                    ...h,
                    coordinators: h.coordinators.filter((co) => co.ownRecords.length > 0 || co.records.length > 0)
                }))
                .filter((h) => h.ownRecords.length > 0 || h.coordinators.length > 0 || h.directRecords.length > 0);

            const activeStandaloneCoords = Array.from(standaloneCoords.values()).filter(
                (co) => co.ownRecords.length > 0 || co.records.length > 0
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
    }, [filteredPayslips, coordinators]);

    useEffect(() => {
        if (groupedPayslips.length === 0) return;

        if (hasActiveFilter) {
            const nextComps = {};
            const nextBranches = {};
            const nextHeads = {};
            const nextCoords = {};
            groupedPayslips.forEach((c) => {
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
            const firstComp = groupedPayslips[0];
            const firstBranch = firstComp?.branches[0];
            setExpandedCompanies((prev) => (Object.keys(prev).length === 0 && firstComp ? { [firstComp.companyName]: true } : prev));
            setExpandedBranches((prev) => (Object.keys(prev).length === 0 && firstBranch ? { [firstBranch.branchKey]: true } : prev));
        }
    }, [groupedPayslips, hasActiveFilter]);

    const toggleCompany = (companyName) => setExpandedCompanies((prev) => ({ ...prev, [companyName]: !prev[companyName] }));
    const toggleBranch = (branchKey) => setExpandedBranches((prev) => ({ ...prev, [branchKey]: !prev[branchKey] }));
    const toggleHead = (headKey) => setExpandedHeads((prev) => ({ ...prev, [headKey]: !prev[headKey] }));
    const toggleCoord = (coordKey) => setExpandedCoords((prev) => ({ ...prev, [coordKey]: !prev[coordKey] }));

    const areAllExpanded = useMemo(() => {
        if (groupedPayslips.length === 0) return false;
        return groupedPayslips.every(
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
    }, [groupedPayslips, expandedCompanies, expandedBranches, expandedHeads, expandedCoords]);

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
            groupedPayslips.forEach((c) => {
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

    const formatCurrency = (amount) => {
        if (amount === undefined || amount === null) return '—';
        return `${parseFloat(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const formatCompactCurrency = (amount) => {
        if (amount === undefined || amount === null) return '₹0';
        return `₹${Math.round(parseFloat(amount) || 0).toLocaleString('en-IN')}`;
    };

    const formatDate = (dateString) => (!dateString ? 'N/A' : new Date(dateString).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }));
    const formatTime = (timestamp) => (!timestamp ? '—' : new Date(timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));

    const getStatusStyle = (status) => {
        switch (status) {
            case 'Locked': return 'text-slate-700 bg-slate-100 border-slate-200';
            case 'Sent': return 'text-[#0437cc] bg-blue-50 border-blue-200';
            case 'Viewed': return 'text-teal-700 bg-teal-50 border-teal-200';
            default: return 'text-slate-600 bg-slate-50 border-slate-200';
        }
    };

    const getStatusDot = (status) => {
        switch (status) {
            case 'Locked': return 'bg-slate-400';
            case 'Sent': return 'bg-[#0437cc]';
            case 'Viewed': return 'bg-teal-500';
            default: return 'bg-slate-400';
        }
    };

    const getStatusIcon = (status) => {
        switch (status) {
            case 'Locked': return FaClock;
            case 'Sent': return FaPaperPlane;
            case 'Viewed': return FaCheckCircle;
            default: return FaClock;
        }
    };

    const sendMail = async () => {
        if (!mailSelection?.length || isEmailing) return;
        const ids = mailSelection.map(record => record.id);
        setIsEmailing(true);
        setApiError('');
        try {
            const { data } = await axios.post(api + (ids.length === 1 ? '/send' : '/send-bulk'),
                ids.length === 1 ? { id: ids[0] } : { ids }, getAuthConfig());
            const sent = new Set(data.sentIds);
            setPayslipData(previous => previous && {
                ...previous, rows: previous.rows.map(record => sent.has(record.id) ? { ...record, status: 'Sent' } : record)
            });
            setMailSelection(null);
            if (sent.size) {
                setSuccessMsg(data.message);
                toast.success(data.message);
            }
            if (data.failedIds?.length) {
                setApiError(data.message);
                toast.error(data.message);
            }
        } catch (error) {
            const message = error.response?.data?.message || 'Unable to send the official payslip.';
            setApiError(message);
            toast.error(message);
            setMailSelection(null);
        } finally {
            setIsEmailing(false);
        }
    };

    const handleDownload = async record => {
        try {
            setIsBuildingPdf(true);
            savePayrollPdf(await fetchPayrollPdf(officialPdfPath(record), getAuthConfig()), record);
        } catch {
            toast.error('Unable to download the official payslip.');
        } finally {
            setIsBuildingPdf(false);
        }
    };

    const pendingRecords = filteredPayslips.filter(record => record.status === 'Locked' && record.canEmail);
    const requestBulkEmail = () => {
        if (pendingRecords.length > 500) return toast.error('Narrow the filters to send up to 500 payslips at a time.');
        setMailSelection(pendingRecords);
    };
    const totalSent = filteredPayslips.filter(record => record.status === 'Sent').length;
    const statCards = [
        { label: 'Official Payslips', value: filteredPayslips.length, icon: FaFileInvoiceDollar, gradient: 'from-[#0437cc] to-[#1f56d6]', glow: 'shadow-[#0437cc]/25' },
        { label: 'Pending Email', value: pendingRecords.length, icon: FaClock, gradient: 'from-slate-500 to-slate-600', glow: 'shadow-slate-500/25' },
        { label: 'Sent', value: totalSent, icon: FaPaperPlane, gradient: 'from-[#f77704] to-orange-500', glow: 'shadow-orange-500/25' }
    ];

    const exportPayslips = () => {
        try {
            const rows = filteredPayslips.map(record => ({
                'Employee ID': record.employee_id, 'Employee': record.employee_name, 'Period': record.period,
                'Company': record.company, 'Branch': record.branch, 'Department': record.department,
                'Gross': record.grossSalary, 'Paid Days': record.totalPaidDays, 'Per-Day Rate': record.dailyRate,
                'Paid Leave': record.paidLeaveDays, 'Unpaid Leave': record.unpaidLeaveDays,
                'Loss of Pay': record.deductions.totalAttendanceDeduction, 'Deductions': record.totalDeductions, 'Net Payable': record.netSalary
            }));
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Locked payroll');
            XLSX.writeFile(workbook, 'Locked_Payslips_' + (filterMonth || 'all') + '.xlsx');
        } catch {
            toast.error('Unable to export official payslips.');
        }
    };

    const renderPayslipsTable = (records) => (
        <div className="avg-table-wrap overflow-x-auto bg-white custom-scrollbar">
            <table className="avg-admin-payslips w-full text-left border-collapse min-w-[920px]">
                <thead>
                    <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Member</th>
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Pay Month</th>
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Gross Salary</th>
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Deductions</th>
                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Net Salary</th>
                        <th className="px-5 py-3.5 font-bold text-center whitespace-nowrap">Status</th>
                        <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {records.map((record, i) => {
                        const StatusIcon = getStatusIcon(record.status);
                        return (
                            <tr key={record.id || i} className="transition-colors group hover:bg-slate-50/60">
                                <td className="px-5 py-4">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-md ${
                                            record._roleType === 'Coordinator Head'
                                                ? 'bg-gradient-to-br from-[#f77704] to-amber-500'
                                                : record._roleType === 'Coordinator'
                                                    ? 'bg-gradient-to-br from-indigo-500 to-purple-600'
                                                    : 'bg-gradient-to-br from-[#0437cc] to-[#1f56d6]'
                                        }`}>
                                            {record.employee_name?.charAt(0)}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{record.employee_name}</p>
                                                <span className={`text-[8.5px] font-bold uppercase px-1.5 py-0.5 rounded border ${getRoleBadgeStyle(record._roleType)}`}>
                                                    {record._roleType}
                                                </span>
                                            </div>
                                            <span className="inline-block mt-1 text-[10px] font-mono font-bold text-[#0437cc] bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md tracking-wide">
                                                {record.employee_id}
                                            </span>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-5 py-4">
                                    <div className="flex items-center gap-2">
                                        <span className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                                            <FaCalendarAlt className="text-slate-500 text-[10px]" />
                                        </span>
                                        <p className="text-xs sm:text-sm font-bold text-slate-700 whitespace-nowrap">{record.pay_month || record.monthLabel}</p>
                                    </div>
                                </td>
                                <td className="px-5 py-4">
                                    <p className="text-xs sm:text-sm font-bold text-slate-700 tabular-nums whitespace-nowrap">{formatCurrency(record.grossSalary)}</p>
                                </td>
                                <td className="px-5 py-4">
                                    <p className="text-xs sm:text-sm font-bold text-red-600 tabular-nums whitespace-nowrap">-{formatCurrency(record.totalDeductions)}</p>
                                    {record.unpaidLeaveDays !== undefined && (
                                        <p className="mt-0.5 text-[10px] text-slate-500 whitespace-nowrap">
                                            {record.paidLeaveDays} paid / {record.unpaidLeaveDays} unpaid · LOP {record.deductibleMissingDays} days
                                            <br />Unpaid leave deduction ₹{formatCurrency(record.deductions.unpaidLeaveDeduction)}
                                        </p>
                                    )}
                                </td>
                                <td className="px-5 py-4">
                                    <p className="text-xs sm:text-sm font-black text-green-700 tabular-nums whitespace-nowrap">{formatCurrency(record.netSalary)}</p>
                                </td>
                                <td className="px-5 py-4 text-center">
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${getStatusStyle(record.status)}`}>
                                        <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(record.status)}`}></span>
                                        <StatusIcon className="text-[9px]" />
                                        {record.status}
                                    </span>
                                </td>
                                <td className="px-5 py-4 text-right">
                                    <div className="flex gap-1 justify-end">
                                        <button
                                            type="button"
                                            onClick={() => handleViewAttendance(record)}
                                            className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-indigo-600 transition-colors rounded-lg hover:bg-indigo-50"
                                            title="View Attendance Logs"
                                        >
                                            <FaHistory className="text-xs" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPreview(record)}
                                            disabled={isBuildingPdf || isEmailing}
                                            className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-[#0437cc] transition-colors rounded-lg hover:bg-blue-50 disabled:opacity-50"
                                            title="Preview Payslip"
                                        >
                                            <FaEye className="text-xs" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDownload(record)}
                                            disabled={isBuildingPdf || isEmailing}
                                            className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-green-600 transition-colors rounded-lg hover:bg-green-50 disabled:opacity-50"
                                            title="Download PDF"
                                        >
                                            <FaDownload className="text-xs" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMailSelection([record])}
                                            disabled={isEmailing || !record.canEmail}
                                            className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-[#f77704] transition-colors rounded-lg hover:bg-orange-50 disabled:opacity-50"
                                            title="Email Payslip"
                                        >
                                            <FaEnvelope className="text-xs" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );

    const renderCoordinatorAccordion = (coordNode) => {
        const isCoordOpen = !!expandedCoords[coordNode.coordKey];
        const totalNet = [...coordNode.ownRecords, ...coordNode.records].reduce((sum, r) => sum + (parseFloat(r.netSalary) || 0), 0);

        return (
            <div key={coordNode.coordKey} className="avg-panel border border-indigo-100 rounded-xl overflow-hidden bg-white shadow-xs">
                <div
                    onClick={() => toggleCoord(coordNode.coordKey)}
                    className="w-full px-4 py-3 bg-indigo-50/40 hover:bg-indigo-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer"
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
                                {coordNode.ownRecords.length} Self • {coordNode.records.length} Employee {coordNode.records.length === 1 ? 'Payslip' : 'Payslips'}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-100 tabular-nums">
                            Net: {formatCompactCurrency(totalNet)}
                        </span>
                        {coordNode.code && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleViewAttendance({
                                        id: coordNode.code,
                                        name: coordNode.name,
                                        role: 'Coordinator',
                                        isCoordinator: true
                                    });
                                }}
                                className="avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[10px] font-bold text-[#0437cc] hover:bg-blue-50 transition-colors"
                            >
                                <FaHistory className="text-[9px]" /> Attendance Logs
                            </button>
                        )}
                        <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500">
                            {isCoordOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                        </span>
                    </div>
                </div>

                {isCoordOpen && (
                    <div className="border-t border-indigo-100 p-3 bg-slate-50/40 space-y-3">
                        {coordNode.ownRecords.length > 0 && (
                            <div className="avg-panel border border-indigo-100 rounded-xl overflow-hidden bg-white">
                                <div className="px-4 py-2 bg-indigo-50/50 border-b border-indigo-100 text-[10px] font-bold text-indigo-700 uppercase tracking-wider">
                                    Coordinator Payslips ({coordNode.ownRecords.length})
                                </div>
                                {renderPayslipsTable(coordNode.ownRecords)}
                            </div>
                        )}
                        {coordNode.records.length > 0 && (
                            <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                    Assigned Employees Payslips ({coordNode.records.length})
                                </div>
                                {renderPayslipsTable(coordNode.records)}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 relative w-full overflow-hidden">
            {isAttendanceModalOpen && selectedAttUser && (
                <div className="avg-dialog-overlay fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-md overflow-y-auto">
                    <div role="dialog" aria-labelledby="superadminpayslipscom-dialog-1" className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col my-auto max-h-[90vh]">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50/40 shrink-0 sticky top-0 z-10">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100">
                                    <FaHistory className="text-[#0437cc] text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h2 id="superadminpayslipscom-dialog-1" className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Attendance Logs</h2>
                                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase border ${getRoleBadgeStyle(selectedAttUser.role)}`}>
                                            {selectedAttUser.role}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 font-medium truncate">
                                        {selectedAttUser.name} • <span className="text-[#0437cc] font-mono font-bold">{selectedAttUser.id}</span>
                                    </p>
                                </div>
                            </div>
                            <button aria-label="Close" onClick={() => setIsAttendanceModalOpen(false)} className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                <FaTimes className="text-sm" />
                            </button>
                        </div>

                        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 bg-white">
                            {groupedAttHistory.length === 0 ? (
                                <div className="py-16 text-center flex flex-col items-center justify-center">
                                    <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mb-3 border border-slate-100">
                                        <FaClock className="text-xl text-slate-300" />
                                    </div>
                                    <p className="text-xs sm:text-sm font-semibold text-slate-400">No attendance logs found for this user.</p>
                                </div>
                            ) : (
                                <div className="avg-table-wrap border border-slate-200 rounded-2xl overflow-x-auto shadow-sm custom-scrollbar">
                                    <table className="w-full text-left border-collapse min-w-[650px]">
                                        <thead>
                                            <tr className="border-b border-slate-200 text-[10px] text-slate-500 uppercase tracking-wider bg-slate-50/70">
                                                <th className="px-5 py-3.5 font-bold">Date</th>
                                                <th className="px-5 py-3.5 font-bold">First In</th>
                                                <th className="px-5 py-3.5 font-bold">Last Out</th>
                                                <th className="px-5 py-3.5 font-bold">Total Hours</th>
                                                <th className="px-5 py-3.5 font-bold text-center">Status</th>
                                                <th className="px-5 py-3.5 font-bold text-right">Details</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {groupedAttHistory.map((group, idx) => (
                                                <React.Fragment key={idx}>
                                                    <tr className="hover:bg-slate-50/60 transition-colors cursor-pointer" onClick={() => toggleAttDate(group.dateStr)}>
                                                        <td className="px-5 py-3.5 text-xs font-bold text-[#010a1f]">{formatDate(group.date)}</td>
                                                        <td className="px-5 py-3.5">
                                                            <p className="text-xs font-semibold text-slate-700">{formatTime(group.first_clock_in)}</p>
                                                            {group.late_minutes > 0 && (
                                                                <span className="inline-flex items-center gap-1 text-[9px] text-red-600 font-bold mt-1 bg-red-50 px-1.5 py-0.5 rounded border border-red-100">
                                                                    <FaExclamationTriangle className="text-[7px]" /> Late {group.late_minutes}m
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">{group.is_working ? 'No recorded checkout' : formatTime(group.last_clock_out)}</td>
                                                        <td className="px-5 py-3.5 text-xs font-bold text-[#0437cc] tabular-nums">{group.total_hours_sum || (group.is_working ? 'In Progress' : '—')}</td>
                                                        <td className="px-5 py-3.5 text-center">
                                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold border ${group.status === 'Present' ? 'text-teal-700 bg-teal-50 border-teal-200' : group.status?.includes('Pending') ? 'text-orange-700 bg-orange-50 border-orange-200' : 'text-red-700 bg-red-50 border-red-200'}`}>
                                                                {group.status}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-right">
                                                            <button className={`avg-action w-7 h-7 rounded-lg inline-flex items-center justify-center ${expandedAttDates.includes(group.dateStr) ? 'bg-[#0437cc] text-white' : 'bg-slate-50 text-slate-400'}`}>
                                                                {expandedAttDates.includes(group.dateStr) ? <FaChevronUp size={9} /> : <FaChevronDown size={9} />}
                                                            </button>
                                                        </td>
                                                    </tr>
                                                    {expandedAttDates.includes(group.dateStr) && (
                                                        <tr>
                                                            <td colSpan="6" className="bg-slate-50/70 px-5 py-4">
                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                                    {group.sessions.map((session, sIdx) => (
                                                                        <div key={sIdx} className="avg-panel bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-2.5">
                                                                            <div className="grid grid-cols-2 gap-3 text-xs">
                                                                                <div>
                                                                                    <p className="text-[9px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><FaSignInAlt className="text-green-500" /> In</p>
                                                                                    <p className="font-bold text-slate-700">{formatTime(session.clock_in)}</p>
                                                                                    <p className="text-[10px] text-slate-500 truncate mt-1"><FaMapMarkerAlt className="inline mr-1" />{session.clock_in_location || session.location_in || 'No Location'}</p>
                                                                                    <p className="text-[10px] text-slate-500 truncate mt-0.5"><FaDesktop className="inline mr-1" />{session.clock_in_device || session.device_in || 'No Device'}</p>
                                                                                </div>
                                                                                <div className="border-l border-slate-100 pl-3">
                                                                                    <p className="text-[9px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><FaSignOutAlt className="text-red-400" /> Out</p>
                                                                                    <p className="font-bold text-slate-700">{session.clock_out ? formatTime(session.clock_out) : 'No recorded checkout'}</p>
                                                                                    {session.clock_out && (
                                                                                        <>
                                                                                            <p className="text-[10px] text-slate-500 truncate mt-1"><FaMapMarkerAlt className="inline mr-1" />{session.clock_out_location || session.location_out || 'No Location'}</p>
                                                                                            <p className="text-[10px] text-slate-500 truncate mt-0.5"><FaDesktop className="inline mr-1" />{session.clock_out_device || session.device_out || 'No Device'}</p>
                                                                                        </>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                            {session.late_reason && (
                                                                                <div className="bg-orange-50/70 border border-orange-100 rounded-lg p-2.5 text-[11px] text-orange-900">
                                                                                    <span className="text-[9px] font-bold uppercase text-orange-700 block mb-0.5">Late Reason</span>
                                                                                    &quot;{session.late_reason}&quot;
                                                                                </div>
                                                                            )}
                                                                            {session.eod_update && (
                                                                                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-700">
                                                                                    <span className="text-[9px] font-bold uppercase text-[#0437cc] flex items-center gap-1 mb-0.5">
                                                                                        <FaTasks className="text-[9px]" /> EOD Report
                                                                                    </span>
                                                                                    <p className="whitespace-pre-wrap">{session.eod_update}</p>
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
                            )}
                        </div>
                    </div>
                </div>
            )}

            {mailSelection && <div className="avg-dialog-overlay fixed inset-0 z-[200] flex items-center justify-center p-4">
                <div role="dialog" aria-modal="true" aria-labelledby="official-email-confirmation" className="avg-panel avg-dialog w-full max-w-md space-y-4 overflow-y-auto p-5">
                    <h2 id="official-email-confirmation" className="text-lg font-bold text-[#010a1f]">Email official payslips</h2>
                    <p className="text-sm text-slate-600">Send {mailSelection.length} locked payslip{mailSelection.length === 1 ? '' : 's'} to the employees’ registered email addresses.</p>
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="ghost" disabled={isEmailing} onClick={() => setMailSelection(null)}>Cancel</Button>
                        <Button loading={isEmailing} onClick={sendMail}>Send payslips</Button>
                    </div>
                </div>
            </div>}

            {preview && <PayslipPreview key={preview.id} record={preview} path={officialPdfPath(preview)}
                getAuthConfig={getAuthConfig} onClose={() => setPreview(null)} />}

            <div className="avg-page-header relative sticky top-0 z-30 bg-white/90 backdrop-blur-xl p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-lg shadow-[#0437cc]/25 shrink-0">
                            <FaFileInvoice className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">Payroll Documents</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Payslip Management</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Company → Branch → Coordinator Head → Coordinator → Employees
                            </p>
                        </div>
                    </div>

                    <div className="flex w-full flex-wrap gap-2.5 lg:w-auto lg:shrink-0">
                        <Button
                            variant="outline"
                            icon={FaFilter}
                            onClick={() => setRevision(value => value + 1)}
                            className="avg-action border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs sm:text-sm py-2"
                        >
                            Refresh
                        </Button>
                        <Button variant="outline" icon={FaDownload} disabled={isLoading || !filteredPayslips.length}
                            onClick={exportPayslips} className="avg-action">Export Excel</Button>
                        <Button
                            variant="primary"
                            icon={FaPaperPlane}
                            onClick={requestBulkEmail}
                            disabled={isEmailing || isLoading || !pendingRecords.length}
                            className="avg-action shadow-lg shadow-[#0437cc]/25 rounded-xl text-xs sm:text-sm py-2"
                        >
                            {isEmailing ? 'Dispatching...' : 'Email Filtered Pending'}
                        </Button>
                    </div>
                </div>
            </div>

            {!isLoading && payslips.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 lg:gap-5">
                    {statCards.map((stat, i) => {
                        const Icon = stat.icon;
                        return (
                            <div key={i} className="avg-panel group relative bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between overflow-hidden transition-all duration-300 hover:shadow-md">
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

            {successMsg && (
                <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 text-green-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-green-200 shrink-0">
                        <FaCheckCircle className="text-green-600 text-xs" />
                    </span>
                    {successMsg}
                </div>
            )}

            {(apiError || displayedError || scopeError) && (
                <div className="bg-gradient-to-r from-red-50 to-orange-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-red-200 shrink-0">
                        <FaTimes className="text-red-600 text-xs" />
                    </span>
                    <span role="alert">{apiError || displayedError || scopeError}</span>
                </div>
            )}

            <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="p-5 border-b border-slate-100 space-y-4 bg-slate-50/40">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                                <FaFileInvoiceDollar className="text-sm" />
                            </span>
                            <div className="min-w-0">
                                <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Official Payslips Directory</h2>
                                <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                                    {filteredPayslips.length} of {payslips.length} records across {groupedPayslips.length} {groupedPayslips.length === 1 ? 'company' : 'companies'}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            {hasActiveFilter && (
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="avg-action inline-flex items-center gap-1.5 text-xs font-bold text-red-600 hover:bg-red-50 px-3 py-2 rounded-xl border border-red-200 bg-white"
                                >
                                    <FaTimes className="text-[10px]" /> Clear Filters
                                </button>
                            )}
                            {groupedPayslips.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleToggleAll}
                                    className="avg-action inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0437cc] hover:bg-blue-50 transition-colors px-3.5 py-2 rounded-xl border border-blue-200 bg-white"
                                >
                                    {areAllExpanded ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                    {areAllExpanded ? 'Collapse All' : 'Expand All'}
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div className="relative">
                            <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search member, ID, coordinator…"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-[#0437cc] bg-white"
                            />
                        </div>

                        <select
                            value={filterRole}
                            onChange={(e) => setFilterRole(e.target.value)}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Roles</option>
                            <option value="Coordinator Head">Coordinator Head</option>
                            <option value="Coordinator">Coordinator</option>
                            <option value="Employee">Employee</option>
                        </select>

                        <select
                            value={filterCompany}
                            onChange={(e) => {
                                setFilterCompany(e.target.value);
                                setFilterBranch('All');
                                setFilterDepartment('All');
                                setFilterCoordHead('All');
                                setFilterCoord('All');
                            }}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Companies</option>
                            {companyOptions.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>

                        <select
                            value={filterBranch}
                            onChange={(e) => {
                                setFilterBranch(e.target.value);
                                setFilterDepartment('All');
                                setFilterCoordHead('All');
                                setFilterCoord('All');
                            }}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Branches</option>
                            {branchOptions.map((b) => (
                                <option key={b} value={b}>{b}</option>
                            ))}
                        </select>

                        <select
                            value={filterCoordHead}
                            onChange={(e) => {
                                setFilterCoordHead(e.target.value);
                                setFilterCoord('All');
                            }}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Coord. Heads</option>
                            {coordHeadOptions.map((h) => (
                                <option key={h.id} value={h.id}>{h.first_name} {h.last_name}</option>
                            ))}
                        </select>

                        <select
                            value={filterCoord}
                            onChange={(e) => setFilterCoord(e.target.value)}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Coordinators</option>
                            {coordOptions.map((c) => (
                                <option key={c.id} value={c.id}>{c.first_name} {c.last_name}</option>
                            ))}
                        </select>

                        <select aria-label="Department" value={filterDepartment} onChange={event => setFilterDepartment(event.target.value)}
                            className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm">
                            <option value="All">All Departments</option>
                            {departmentOptions.map(department => <option key={department}>{department}</option>)}
                        </select>
                        <label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-[#010a1f]">
                            Pay Month
                            <input type="month" name="payslipMonth" value={filterMonth} onChange={event => setFilterMonth(event.target.value)}
                                className="min-w-0 flex-1 rounded-md bg-white px-1 py-1 text-sm" />
                        </label>

                        <select
                            value={filterStatus}
                            onChange={(e) => setFilterStatus(e.target.value)}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Statuses</option>
                            <option value="Locked">Locked</option>
                            <option value="Sent">Sent</option>
                        </select>
                    </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                    {isLoading ? (
                        <div className="p-12 text-center">
                            <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mx-auto mb-3"></div>
                            <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Loading payslip records…</p>
                        </div>
                    ) : groupedPayslips.length === 0 ? (
                        <div className="p-12 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-3">
                                <FaFileInvoice className="text-xl text-slate-300" />
                            </div>
                            <p className="text-xs sm:text-sm font-semibold text-slate-400">
                                Payroll has not been locked for the selected employees and month, or no official payslips match these filters.
                            </p>
                        </div>
                    ) : (
                        groupedPayslips.map((companyGroup) => {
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
                                                    {companyGroup.branches.length} {companyGroup.branches.length === 1 ? 'Branch' : 'Branches'} • {companyGroup.total} {companyGroup.total === 1 ? 'Payslip' : 'Payslips'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-200 tabular-nums">
                                                Net Pool: {formatCompactCurrency(companyGroup.totalNet)}
                                            </span>
                                            {companyGroup.sent > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-200">
                                                    Sent: {companyGroup.sent}
                                                </span>
                                            )}
                                            {companyGroup.generated > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                                    Pending: {companyGroup.generated}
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
                                                                    <p className="text-[10px] text-slate-400 font-semibold">{branchGroup.total} Payslips</p>
                                                                </div>
                                                            </div>

                                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-100 tabular-nums">
                                                                    Net: {formatCompactCurrency(branchGroup.totalNet)}
                                                                </span>
                                                                {branchGroup.sent > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-100">
                                                                        {branchGroup.sent} Sent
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
                                                                        ...headNode.ownRecords,
                                                                        ...headNode.directRecords,
                                                                        ...headNode.coordinators.flatMap((co) => [...co.ownRecords, ...co.records])
                                                                    ];
                                                                    const headTotalNet = allUnderHead.reduce((sum, r) => sum + (parseFloat(r.netSalary) || 0), 0);

                                                                    return (
                                                                        <div key={headNode.headKey} className="avg-panel border border-amber-200/80 rounded-xl overflow-hidden bg-white shadow-xs">
                                                                            <div
                                                                                onClick={() => toggleHead(headNode.headKey)}
                                                                                className="w-full px-4 py-3 bg-gradient-to-r from-amber-50/70 to-orange-50/30 hover:from-amber-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer"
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
                                                                                            {headNode.coordinators.length} {headNode.coordinators.length === 1 ? 'Coordinator' : 'Coordinators'} • {allUnderHead.length} {allUnderHead.length === 1 ? 'Payslip' : 'Payslips'}
                                                                                        </p>
                                                                                    </div>
                                                                                </div>

                                                                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-100 tabular-nums">
                                                                                        Net: {formatCompactCurrency(headTotalNet)}
                                                                                    </span>
                                                                                    {headNode.code && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={(e) => {
                                                                                                e.stopPropagation();
                                                                                                handleViewAttendance({
                                                                                                    id: headNode.code,
                                                                                                    name: headNode.name,
                                                                                                    role: 'Coordinator Head',
                                                                                                    isCoordinator: true
                                                                                                });
                                                                                            }}
                                                                                            className="avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[10px] font-bold text-[#0437cc] hover:bg-blue-50 transition-colors"
                                                                                        >
                                                                                            <FaHistory className="text-[9px]" /> Attendance Logs
                                                                                        </button>
                                                                                    )}
                                                                                    <span className="w-7 h-7 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500">
                                                                                        {isHeadOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                                                                    </span>
                                                                                </div>
                                                                            </div>

                                                                            {isHeadOpen && (
                                                                                <div className="p-3 sm:p-4 border-t border-amber-100 bg-slate-50/40 space-y-3">
                                                                                    {headNode.ownRecords.length > 0 && (
                                                                                        <div className="avg-panel border border-amber-200/70 rounded-xl overflow-hidden bg-white">
                                                                                            <div className="px-4 py-2 bg-amber-50/60 border-b border-amber-100 text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                                                                                                Coordinator Head Payslips ({headNode.ownRecords.length})
                                                                                            </div>
                                                                                            {renderPayslipsTable(headNode.ownRecords)}
                                                                                        </div>
                                                                                    )}

                                                                                    {headNode.coordinators.map((coordNode) => renderCoordinatorAccordion(coordNode))}

                                                                                    {headNode.directRecords.length > 0 && (
                                                                                        <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                                                                Direct Employees Under {headNode.name} ({headNode.directRecords.length})
                                                                                            </div>
                                                                                            {renderPayslipsTable(headNode.directRecords)}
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
                                                                                Other Branch Employees ({branchGroup.generalStaff.length})
                                                                            </div>
                                                                        )}
                                                                        {renderPayslipsTable(branchGroup.generalStaff)}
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

export default SuperAdminPayslipsCom;