import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
    FaCalculator, FaMoneyBillWave, FaToggleOn, FaToggleOff,
    FaCheckCircle, FaExclamationTriangle, FaUsers, FaSearch,
    FaBuilding, FaSitemap, FaTimes, FaEye, FaMagic, FaTasks,
    FaCogs, FaPlusCircle, FaMinusCircle, FaChevronDown,
    FaChevronUp, FaCodeBranch, FaCrown, FaUserTie, FaHistory,
    FaClock, FaSignInAlt, FaSignOutAlt, FaMapMarkerAlt, FaDesktop
} from 'react-icons/fa';
import Button from '../../common/Button';

const getAuthConfig = () => ({
    headers: {
        'Content-Type': 'application/json',
        ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
    }
});

const salaryApi = import.meta.env.VITE_API_URL + '/api/sa-salary-structure';
const versionColumns = {
    basic_salary: 'Basic salary', hra: 'HRA', conveyance: 'Conveyance', medical: 'Medical allowance',
    special_allowance: 'Special allowance', other_allowances: 'Other allowances', epf: 'EPF', esi: 'ESI',
    health_insurance: 'Health insurance', pt: 'Professional tax', tds: 'TDS', leaves: 'Configured leave deduction'
};
const earningsKeys = ['basic', 'hra', 'conveyance', 'medical', 'specialAllowance', 'otherAllowances'];
const monthLabel = period => period
    ? new Date(period.slice(0, 7) + '-01T00:00:00Z').toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    : '—';

const SuperAdminSalaryStructureCom = () => {
    const [loading, setLoading] = useState(true);
    const [structures, setStructures] = useState([]);

    const [searchTerm, setSearchTerm] = useState('');
    const [filterRole, setFilterRole] = useState('All');
    const [filterCompany, setFilterCompany] = useState('');
    const [filterBranch, setFilterBranch] = useState('');
    const [filterCoordHead, setFilterCoordHead] = useState('All');
    const [filterCoord, setFilterCoord] = useState('All');
    const [companies, setCompanies] = useState([]);
    const [branches, setBranches] = useState([]);

    const [selectedUids, setSelectedUids] = useState([]);
    const [expandedCompanies, setExpandedCompanies] = useState({});
    const [expandedBranches, setExpandedBranches] = useState({});
    const [expandedHeads, setExpandedHeads] = useState({});
    const [expandedCoords, setExpandedCoords] = useState({});

    const [actionLoadingId, setActionLoadingId] = useState(null);
    const [isBulkLoading, setIsBulkLoading] = useState(false);

    const [successMsg, setSuccessMsg] = useState('');
    const [apiError, setApiError] = useState('');
    const [confirmConfig, setConfirmConfig] = useState({ isOpen: false, title: '', message: '', onConfirm: null });

    const [grossInputs, setGrossInputs] = useState({});

    const [viewUser, setViewUser] = useState(null);
    const [currentMonth, setCurrentMonth] = useState('');
    const [effectiveFrom, setEffectiveFrom] = useState('');
    const [historyResult, setHistoryResult] = useState(null);
    const [isViewModalOpen, setIsViewModalOpen] = useState(false);

    const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
    const [selectedAttUser, setSelectedAttUser] = useState(null);
    const [attendanceRecords, setAttendanceRecords] = useState([]);
    const [loadingAttendance, setLoadingAttendance] = useState(false);
    const [expandedAttDates, setExpandedAttDates] = useState([]);

    const [previewGross, setPreviewGross] = useState(30000);

    const [earningsRules, setEarningsRules] = useState([
        { id: 'basic', name: 'Basic Salary', type: '%', rate: 50, basis: 'Gross' },
        { id: 'hra', name: 'HRA', type: '%', rate: 23.33, basis: 'Gross' },
        { id: 'conveyance', name: 'Conveyance', type: '%', rate: 6.67, basis: 'Gross' },
        { id: 'medical', name: 'Medical Allowance', type: '%', rate: 7.5, basis: 'Gross' },
        { id: 'specialAllowance', name: 'Special Allowance', type: '%', rate: 0, basis: 'Gross' },
        { id: 'otherAllowances', name: 'Other Allowances', type: '%', rate: 12.5, basis: 'Gross' }
    ]);

    const [deductionsRules, setDeductionsRules] = useState([
        { id: 'epf', name: 'Employee EPF', type: '%', rate: 12, basis: 'Basic', enabled: true },
        { id: 'esi', name: 'ESI', type: '%', rate: 0.75, basis: 'Gross', enabled: false },
        { id: 'healthInsurance', name: 'Health Insurance', type: 'Fixed', rate: 1500, basis: 'Fixed', enabled: false },
        { id: 'pt', name: 'Professional Tax', type: 'Fixed', rate: 200, basis: 'Fixed', enabled: false },
        { id: 'tds', name: 'TDS', type: '%', rate: 10, basis: 'Gross', enabled: false }
    ]);

    const parseNum = (val) => (val && !isNaN(val) ? parseFloat(val) : 0);

    const showSuccess = (msg) => {
        setSuccessMsg(msg);
        setTimeout(() => setSuccessMsg(''), 5000);
    };

    const showError = (msg) => {
        setApiError(msg);
        setTimeout(() => setApiError(''), 5000);
    };

    const fetchMasterData = async () => {
        setLoading(true);
        setApiError('');
        try {
            const [compRes, branchRes, hrRes, mgrRes, coordRes, empRes, salaryRes] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-company-profile`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-branches`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-hr-users`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-managers`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-coordinators`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-employees`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(salaryApi + '/current', getAuthConfig())
            ]);

            setCompanies(compRes.data || []);
            setBranches(branchRes.data || []);

            const hrList = (hrRes.data || []).map((u) => ({
                ...u,
                mappedRole: 'HR Admin',
                uid: `HR-${u.id}`,
                isCoordinator: false
            }));

            const mgrList = (mgrRes.data || []).map((u) => ({
                ...u,
                mappedRole: 'Manager',
                uid: `Manager-${u.id}`,
                isCoordinator: false
            }));

            const coordList = (coordRes.data || []).map((c) => {
                const isHead = c.coordinator_level === 'Coordinator Head';
                return {
                    ...c,
                    company: c.company_name || c.company || 'Unassigned Company',
                    branch: c.branch_name || c.branch || 'Unassigned Branch',
                    department: c.department_name || c.department || 'All Departments',
                    mappedRole: isHead ? 'Coordinator Head' : 'Coordinator',
                    uid: `Coord-${c.id}`,
                    isCoordinator: true,
                    isCoordHead: isHead
                };
            });

            setCurrentMonth(salaryRes.data.currentMonth);
            const byEmployee = new Map(salaryRes.data.versions.map(version => [version.employee_id, version]));
            const empList = (empRes.data || []).map((u) => {
                const version = byEmployee.get(u.id);
                const salary = version ? Object.fromEntries(
                    [...Object.keys(versionColumns), 'ctc', 'monthly_salary'].map(key => [key, version[key]])
                ) : {};
                return {
                    ...u,
                    ...salary,
                    salaryEffectiveDate: version?.effective_date,
                    mappedRole: 'Employee',
                    uid: `Employee-${u.id}`,
                    isCoordinator: false
                };
            });

            const combinedUsers = [...hrList, ...mgrList, ...coordList, ...empList].map((u) => {
                const gross =
                    parseNum(u.basic_salary) +
                    parseNum(u.hra) +
                    parseNum(u.conveyance) +
                    parseNum(u.medical) +
                    parseNum(u.special_allowance) +
                    parseNum(u.other_allowances);
                const deductions =
                    parseNum(u.epf) +
                    parseNum(u.esi) +
                    parseNum(u.health_insurance) +
                    parseNum(u.pt) +
                    parseNum(u.tds) +
                    parseNum(u.leaves);

                return {
                    id: u.id,
                    uid: u.uid,
                    originalData: { ...u, firstName: u.first_name || u.firstName, lastName: u.last_name || u.lastName },
                    userName: `${u.first_name || u.firstName || ''} ${u.last_name || u.lastName || ''}`.trim(),
                    displayId: u.employee_id || u.coordinator_id || u.hr_id || u.manager_id || `ID-${u.id}`,
                    profilePhoto: u.profile_photo || null,
                    role: u.mappedRole,
                    isCoordinator: u.isCoordinator,
                    isCoordHead: Boolean(u.isCoordHead),
                    company: u.company || 'Unassigned Company',
                    branch: u.branch || 'Unassigned Branch',
                    department: u.department || 'All Departments',
                    coordinator_head_id: u.coordinator_head_id || null,
                    coordinator_head_name: u.coordinator_head_name || null,
                    coordinator_id: u.isCoordinator ? null : (u.coordinator_id || null),
                    coordinator_name: u.isCoordinator ? null : (u.coordinator_name || null),
                    status: u.status || 'Active',
                    monthlySalary: parseNum(u.monthly_salary) > 0 ? parseNum(u.monthly_salary) : gross,
                    currentGross: gross,
                    currentDeductions: deductions,
                    currentNet: gross - deductions
                };
            });

            setStructures(combinedUsers);
        } catch (error) {
            console.error('Failed to load master data', error);
            showError('Failed to load organizational records. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMasterData();
    }, []);

    const handleViewAttendance = async (struct) => {
        setSelectedAttUser(struct);
        setIsAttendanceModalOpen(true);
        setLoadingAttendance(true);
        setExpandedAttDates([]);

        try {
            const endpoint = struct.isCoordinator
                ? `${import.meta.env.VITE_API_URL}/api/coordinator-attendance/${encodeURIComponent(struct.displayId)}`
                : `${import.meta.env.VITE_API_URL}/api/attendance/${encodeURIComponent(struct.displayId)}`;

            const res = await axios.get(endpoint, getAuthConfig());
            setAttendanceRecords(res.data?.history || []);
        } catch (err) {
            console.error('Failed to load attendance logs:', err);
            setAttendanceRecords([]);
        } finally {
            setLoadingAttendance(false);
        }
    };

    const groupedAttHistory = useMemo(() => {
        const groups = {};
        attendanceRecords.forEach((record) => {
            const dateStr = new Date(record.date).toLocaleDateString('en-CA');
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

    const calculateForUser = (grossInput) => {
        const gross = parseNum(grossInput) || 0;
        let basic = 0;

        const computedEarnings = {};
        earningsRules.forEach((rule) => {
            const amt = rule.type === '%' ? (gross * parseNum(rule.rate)) / 100 : parseNum(rule.rate);
            computedEarnings[rule.id] = Math.round(amt);
            if (rule.id === 'basic') basic = Math.round(amt);
        });

        const computedDeductions = {};
        deductionsRules.forEach((rule) => {
            if (!rule.enabled) {
                computedDeductions[rule.id] = 0;
                return;
            }
            const baseAmt = rule.basis === 'Basic' ? basic : gross;
            const amt = rule.type === '%' ? (baseAmt * parseNum(rule.rate)) / 100 : parseNum(rule.rate);
            computedDeductions[rule.id] = Math.round(amt);
        });

        return {
            ctc: gross * 12,
            monthlySalary: gross,
            basic: computedEarnings.basic || 0,
            hra: computedEarnings.hra || 0,
            conveyance: computedEarnings.conveyance || 0,
            medical: computedEarnings.medical || 0,
            specialAllowance: computedEarnings.specialAllowance || 0,
            otherAllowances: computedEarnings.otherAllowances || 0,
            epf: computedDeductions.epf || 0,
            esi: computedDeductions.esi || 0,
            healthInsurance: computedDeductions.healthInsurance || 0,
            pt: computedDeductions.pt || 0,
            tds: computedDeductions.tds || 0,
            leaves: computedDeductions.leaves || 0
        };
    };

    const livePreview = useMemo(() => calculateForUser(previewGross), [previewGross, earningsRules, deductionsRules]);
    const livePreviewTotalEarnings = livePreview.basic + livePreview.hra + livePreview.conveyance + livePreview.medical + livePreview.specialAllowance + livePreview.otherAllowances;
    const livePreviewTotalDeductions = livePreview.epf + livePreview.esi + livePreview.healthInsurance + livePreview.pt + livePreview.tds + livePreview.leaves;
    const livePreviewNet = livePreviewTotalEarnings - livePreviewTotalDeductions;
    const totalEarningPercent = earningsRules.reduce((acc, curr) => (curr.type === '%' && curr.basis === 'Gross' ? acc + parseNum(curr.rate) : acc), 0);

    const applyToDatabase = async (emp, calculatedStruct, month) => {
        const payload = {
            role: emp.role,
            id: emp.id,
            ...(emp.role === 'Employee' && { effectiveFrom: month }),
            ctc: calculatedStruct.ctc,
            monthlySalary: calculatedStruct.monthlySalary,
            basic: calculatedStruct.basic,
            hra: calculatedStruct.hra,
            conveyance: calculatedStruct.conveyance,
            medical: calculatedStruct.medical,
            specialAllowance: calculatedStruct.specialAllowance,
            otherAllowances: calculatedStruct.otherAllowances,
            epf: calculatedStruct.epf,
            esi: calculatedStruct.esi,
            healthInsurance: calculatedStruct.healthInsurance,
            pt: calculatedStruct.pt,
            tds: calculatedStruct.tds,
            leaves: calculatedStruct.leaves
        };

        return axios.put(salaryApi + '/update', payload, getAuthConfig());
    };

    const handleApplySingle = async (uid) => {
        const emp = structures.find(s => s.uid === uid);
        const targetGross = grossInputs[uid] ?? emp.monthlySalary;
        if (!(Number(targetGross) > 0)) return showError('Target Gross Salary must be greater than zero.');

        const calculated = calculateForUser(targetGross);
        const save = async month => {
            setConfirmConfig(previous => ({ ...previous, isOpen: false }));
            setActionLoadingId(uid);
            try {
                const { data } = await applyToDatabase(emp, calculated, month);
                const message = emp.role === 'Employee'
                    ? 'Salary revision saved for ' + emp.userName + ', effective ' + monthLabel(month) + '.'
                    : data.message;
                showSuccess(message);
                toast.success(message);
                await fetchMasterData();
            } catch (error) {
                const message = error.response?.data?.message || 'Unable to save the salary structure.';
                showError(message);
                toast.error(message);
            } finally {
                setActionLoadingId(null);
            }
        };

        if (emp.role !== 'Employee') return save();
        setEffectiveFrom(currentMonth);
        setConfirmConfig({
            isOpen: true, title: 'Confirm Salary Revision', monthRequired: true, onConfirm: save,
            salary: { employee: emp.userName, current: emp.currentGross, calculated,
                next: earningsKeys.reduce((total, key) => total + calculated[key], 0) },
            message: 'The revision applies from the selected payroll month. Previously locked payslips keep their saved values.'
        });
    };

    const viewEmployeeId = isViewModalOpen && viewUser?.role === 'Employee' ? viewUser.id : null;
    useEffect(() => {
        if (!viewEmployeeId) return;
        const controller = new AbortController();
        axios.get(salaryApi + '/employees/' + viewEmployeeId + '/history', { ...getAuthConfig(), signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setHistoryResult({ id: viewEmployeeId, rows: data.versions }); })
            .catch(error => {
                if (!controller.signal.aborted) setHistoryResult({ id: viewEmployeeId, error: error.response?.data?.message || 'Unable to load revision history.' });
            });
        return () => controller.abort();
    }, [viewEmployeeId]);

    const coordHeadOptions = useMemo(() => {
        return structures
            .filter((s) => {
                if (s.role !== 'Coordinator Head') return false;
                if (filterCompany && s.company !== filterCompany) return false;
                if (filterBranch && s.branch !== filterBranch) return false;
                return true;
            })
            .sort((a, b) => a.userName.localeCompare(b.userName));
    }, [structures, filterCompany, filterBranch]);

    const coordOptions = useMemo(() => {
        return structures
            .filter((s) => {
                if (s.role !== 'Coordinator') return false;
                if (filterCompany && s.company !== filterCompany) return false;
                if (filterBranch && s.branch !== filterBranch) return false;
                if (filterCoordHead !== 'All' && String(s.coordinator_head_id) !== String(filterCoordHead)) return false;
                return true;
            })
            .sort((a, b) => a.userName.localeCompare(b.userName));
    }, [structures, filterCompany, filterBranch, filterCoordHead]);

    const hasActiveFilter = Boolean(
        searchTerm.trim() ||
        filterRole !== 'All' ||
        filterCompany !== '' ||
        filterBranch !== '' ||
        filterCoordHead !== 'All' ||
        filterCoord !== 'All'
    );

    const clearFilters = () => {
        setSearchTerm('');
        setFilterRole('All');
        setFilterCompany('');
        setFilterBranch('');
        setFilterCoordHead('All');
        setFilterCoord('All');
    };

    const filteredStructures = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return structures.filter((struct) => {
            if (filterRole !== 'All' && struct.role !== filterRole) return false;
            if (filterCompany && struct.company !== filterCompany) return false;
            if (filterBranch && struct.branch !== filterBranch) return false;

            if (filterCoordHead !== 'All') {
                const isSelectedHead = struct.role === 'Coordinator Head' && String(struct.id) === String(filterCoordHead);
                const reportsToHead = String(struct.coordinator_head_id) === String(filterCoordHead);
                if (!isSelectedHead && !reportsToHead) return false;
            }

            if (filterCoord !== 'All') {
                const isSelectedCoord = struct.role === 'Coordinator' && String(struct.id) === String(filterCoord);
                const reportsToCoord = String(struct.coordinator_id) === String(filterCoord);
                if (!isSelectedCoord && !reportsToCoord) return false;
            }

            if (!q) return true;
            return `${struct.userName} ${struct.displayId} ${struct.department} ${struct.role} ${struct.coordinator_head_name || ''} ${struct.coordinator_name || ''}`
                .toLowerCase()
                .includes(q);
        });
    }, [structures, searchTerm, filterRole, filterCompany, filterBranch, filterCoordHead, filterCoord]);

    const groupedStructures = useMemo(() => {
        const companyMap = new Map();

        filteredStructures.forEach((struct) => {
            const companyName = struct.company?.trim() || 'Unassigned Company';
            const branchName = struct.branch?.trim() || 'Unassigned Branch';

            if (!companyMap.has(companyName)) {
                companyMap.set(companyName, {
                    companyName,
                    totalUsers: 0,
                    totalNet: 0,
                    uids: [],
                    branches: new Map()
                });
            }

            const compGroup = companyMap.get(companyName);
            compGroup.totalUsers += 1;
            compGroup.totalNet += struct.currentNet || 0;
            compGroup.uids.push(struct.uid);

            if (!compGroup.branches.has(branchName)) {
                compGroup.branches.set(branchName, {
                    branchKey: `${companyName}::${branchName}`,
                    branchName,
                    totalUsers: 0,
                    totalNet: 0,
                    uids: [],
                    rawUsers: []
                });
            }

            const branchGroup = compGroup.branches.get(branchName);
            branchGroup.totalUsers += 1;
            branchGroup.totalNet += struct.currentNet || 0;
            branchGroup.uids.push(struct.uid);
            branchGroup.rawUsers.push(struct);
        });

        const buildBranchHierarchy = (branchGroup) => {
            const headMap = new Map();
            const coordMap = new Map();
            const standaloneCoords = new Map();
            const generalStaff = [];

            const headsInBranch = branchGroup.rawUsers.filter((u) => u.role === 'Coordinator Head');
            const coordsInBranch = branchGroup.rawUsers.filter((u) => u.role === 'Coordinator');
            const empsInBranch = branchGroup.rawUsers.filter((u) => u.role === 'Employee');
            const othersInBranch = branchGroup.rawUsers.filter((u) => u.role === 'HR Admin' || u.role === 'Manager');

            generalStaff.push(...othersInBranch);

            headsInBranch.forEach((h) => {
                headMap.set(String(h.id), {
                    headKey: `${branchGroup.branchKey}::HEAD::${h.id}`,
                    head: h,
                    coordinators: [],
                    directEmployees: [],
                    uids: [h.uid]
                });
            });

            coordsInBranch.forEach((c) => {
                const coordNode = {
                    coordKey: `${branchGroup.branchKey}::COORD::${c.id}`,
                    coordinator: c,
                    employees: [],
                    uids: [c.uid]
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
                            userName: c.coordinator_head_name,
                            displayId: 'HEAD',
                            role: 'Coordinator Head',
                            _synthetic: true
                        },
                        coordinators: [coordNode],
                        directEmployees: [],
                        uids: []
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
                    coordMap.get(cId).uids.push(e.uid);
                } else if (cId && e.coordinator_name) {
                    const coordNode = {
                        coordKey: `${branchGroup.branchKey}::COORD::${cId}`,
                        coordinator: {
                            id: cId,
                            userName: e.coordinator_name,
                            displayId: 'COORD',
                            role: 'Coordinator',
                            _synthetic: true
                        },
                        employees: [e],
                        uids: [e.uid]
                    };
                    coordMap.set(cId, coordNode);

                    if (hId && headMap.has(hId)) {
                        headMap.get(hId).coordinators.push(coordNode);
                    } else if (hId && e.coordinator_head_name) {
                        headMap.set(hId, {
                            headKey: `${branchGroup.branchKey}::HEAD::${hId}`,
                            head: {
                                id: hId,
                                userName: e.coordinator_head_name,
                                displayId: 'HEAD',
                                role: 'Coordinator Head',
                                _synthetic: true
                            },
                            coordinators: [coordNode],
                            directEmployees: [],
                            uids: []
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
                            userName: e.coordinator_head_name,
                            displayId: 'HEAD',
                            role: 'Coordinator Head',
                            _synthetic: true
                        },
                        coordinators: [],
                        directEmployees: [e],
                        uids: []
                    });
                } else {
                    generalStaff.push(e);
                }
            });

            const coordinatorHeads = Array.from(headMap.values()).map((h) => {
                const allUids = [
                    ...(h.head._synthetic ? [] : [h.head.uid]),
                    ...h.directEmployees.map((e) => e.uid),
                    ...h.coordinators.flatMap((co) => co.uids)
                ];
                return { ...h, uids: Array.from(new Set(allUids)) };
            });

            return {
                ...branchGroup,
                coordinatorHeads,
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
    }, [filteredStructures]);

    useEffect(() => {
        if (groupedStructures.length === 0) return;

        if (hasActiveFilter) {
            const nextComps = {};
            const nextBranches = {};
            const nextHeads = {};
            const nextCoords = {};
            groupedStructures.forEach((c) => {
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
            const firstComp = groupedStructures[0];
            const firstBranch = firstComp?.branches[0];
            setExpandedCompanies((prev) => (Object.keys(prev).length === 0 && firstComp ? { [firstComp.companyName]: true } : prev));
            setExpandedBranches((prev) => (Object.keys(prev).length === 0 && firstBranch ? { [firstBranch.branchKey]: true } : prev));
        }
    }, [groupedStructures, hasActiveFilter]);

    const toggleCompany = (companyName) => setExpandedCompanies((prev) => ({ ...prev, [companyName]: !prev[companyName] }));
    const toggleBranch = (branchKey) => setExpandedBranches((prev) => ({ ...prev, [branchKey]: !prev[branchKey] }));
    const toggleHead = (headKey) => setExpandedHeads((prev) => ({ ...prev, [headKey]: !prev[headKey] }));
    const toggleCoord = (coordKey) => setExpandedCoords((prev) => ({ ...prev, [coordKey]: !prev[coordKey] }));

    const areAllExpanded = useMemo(() => {
        if (groupedStructures.length === 0) return false;
        return groupedStructures.every(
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
    }, [groupedStructures, expandedCompanies, expandedBranches, expandedHeads, expandedCoords]);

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
            groupedStructures.forEach((c) => {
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

    const handleSelectGroup = (groupUids, e) => {
        e.stopPropagation();
        const allSelected = groupUids.length > 0 && groupUids.every((uid) => selectedUids.includes(uid));
        if (allSelected) {
            setSelectedUids((prev) => prev.filter((uid) => !groupUids.includes(uid)));
        } else {
            setSelectedUids((prev) => Array.from(new Set([...prev, ...groupUids])));
        }
    };

    const handleSelectOne = (uid) => {
        setSelectedUids((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
    };

    const executeBulkApply = async month => {
        setConfirmConfig(previous => ({ ...previous, isOpen: false }));
        setIsBulkLoading(true);
        try {
            const targets = filteredStructures.filter(s => selectedUids.includes(s.uid));
            const outcomes = await Promise.allSettled(targets.map(async emp => {
                const gross = Number(grossInputs[emp.uid] ?? emp.monthlySalary);
                if (!(gross > 0)) throw new Error('Target Gross Salary must be greater than zero.');
                return applyToDatabase(emp, calculateForUser(gross), month);
            }));
            const failed = outcomes.filter(outcome => outcome.status === 'rejected');
            const saved = targets.length - failed.length;
            if (saved) toast.success(saved + ' salary configurations saved.');
            setSelectedUids([]);
            await fetchMasterData();
            if (failed.length) {
                const message = failed[0].reason?.response?.data?.message || failed[0].reason?.message || 'Unable to save salary.';
                showError(failed.length + ' updates failed. ' + message);
            }
        } catch (error) {
            showError(error.message);
        } finally {
            setIsBulkLoading(false);
        }
    };

    const initiateBulkApply = () => {
        const targets = filteredStructures.filter(s => selectedUids.includes(s.uid));
        if (!targets.length) return showError('Select at least one user to apply the formula.');
        setEffectiveFrom(currentMonth);
        setConfirmConfig({
            isOpen: true, title: 'Confirm Salary Updates',
            message: 'Apply the formula to ' + targets.length + ' selected accounts. Employee revisions use the selected effective month.',
            monthRequired: targets.some(emp => emp.role === 'Employee'), onConfirm: executeBulkApply
        });
    };

    const updateEarning = (id, field, value) => setEarningsRules((prev) => prev.map((e) => (e.id === id ? { ...e, [field]: value } : e)));
    const updateDeduction = (id, field, value) => setDeductionsRules((prev) => prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)));
    const toggleDeduction = (id) => setDeductionsRules((prev) => prev.map((d) => (d.id === id ? { ...d, enabled: !d.enabled } : d)));

    const formatCurrency = (val) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(val || 0);
    const formatDate = (dateString) => (!dateString ? 'N/A' : new Date(dateString).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }));
    const formatTime = (timestamp) => (!timestamp ? '—' : new Date(timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));

    const getRoleBadgeStyle = (role) => {
        if (role === 'HR Admin') return 'text-purple-700 bg-purple-50 border-purple-200';
        if (role === 'Manager') return 'text-[#f77704] bg-orange-50 border-orange-200';
        if (role === 'Coordinator Head') return 'text-amber-800 bg-amber-50 border-amber-200';
        if (role === 'Coordinator') return 'text-indigo-700 bg-indigo-50 border-indigo-200';
        return 'text-[#0437cc] bg-blue-50 border-blue-200';
    };

    const renderUsersTable = (users) => (
        <div className="avg-table-wrap overflow-x-auto w-full custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                        <th className="px-5 py-3 w-10"></th>
                        <th className="px-2 py-3 whitespace-nowrap">Member Info</th>
                        <th className="px-5 py-3 whitespace-nowrap">Target Monthly Gross (Edit)</th>
                        <th className="px-5 py-3 whitespace-nowrap">Current Setup</th>
                        <th className="px-5 py-3 text-right whitespace-nowrap">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {users.map((struct) => (
                        <tr key={struct.uid} className={`transition-colors group ${selectedUids.includes(struct.uid) ? 'bg-[#0437cc]/5' : 'hover:bg-blue-50/30'}`}>
                            <td className="px-5 py-3.5">
                                <input
                                    type="checkbox"
                                    checked={selectedUids.includes(struct.uid)}
                                    onChange={() => handleSelectOne(struct.uid)}
                                    className="w-4 h-4 rounded border-slate-300 text-[#0437cc] focus:ring-[#0437cc] cursor-pointer"
                                />
                            </td>
                            <td className="px-2 py-3.5">
                                <div className="flex items-center gap-3 min-w-0">
                                    {struct.profilePhoto ? (
                                        <img src={struct.profilePhoto} alt={struct.userName} className="w-9 h-9 rounded-xl object-cover shrink-0 border border-slate-200 shadow-sm" />
                                    ) : (
                                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 shadow-sm text-white ${
                                            struct.role === 'HR Admin'
                                                ? 'bg-gradient-to-br from-purple-500 to-indigo-500'
                                                : struct.role === 'Manager'
                                                    ? 'bg-gradient-to-br from-[#f77704] to-orange-500'
                                                    : struct.role === 'Coordinator Head'
                                                        ? 'bg-gradient-to-br from-[#f77704] to-amber-500'
                                                        : struct.role === 'Coordinator'
                                                            ? 'bg-gradient-to-br from-indigo-500 to-purple-600'
                                                            : 'bg-gradient-to-br from-[#0437cc] to-[#1f56d6]'
                                        }`}>
                                            {struct.userName?.charAt(0)}
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate flex items-center gap-1.5">
                                            {struct.userName}
                                            <span className={`px-1.5 py-0.5 rounded text-[8px] uppercase tracking-wider border ${getRoleBadgeStyle(struct.role)}`}>{struct.role}</span>
                                        </p>
                                        <p className="text-[10px] text-slate-500 font-medium mt-0.5 flex items-center gap-1.5 truncate">
                                            {struct.displayId} <span className="text-slate-300">•</span> {struct.department || 'All Depts'}
                                        </p>
                                    </div>
                                </div>
                            </td>
                            <td className="px-5 py-3.5">
                                <div className="relative flex items-center w-36">
                                    <span className="absolute left-3 text-xs font-bold text-slate-400">₹</span>
                                    <input
                                        type="number"
                                        value={grossInputs[struct.uid] !== undefined ? grossInputs[struct.uid] : struct.monthlySalary}
                                        onChange={(e) => setGrossInputs({ ...grossInputs, [struct.uid]: e.target.value })}
                                        className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-bold text-[#0437cc] focus:border-[#0437cc] focus:ring-2 focus:ring-[#0437cc]/20 outline-none tabular-nums shadow-inner transition-all"
                                    />
                                </div>
                            </td>
                            <td className="px-5 py-3.5">
                                <div className="flex items-center gap-3">
                                    <div className="flex flex-col">
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Current Net</span>
                                        <span className="text-xs font-bold text-green-700 tabular-nums">{formatCurrency(struct.currentNet)}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => { setHistoryResult(null); setViewUser(struct); setIsViewModalOpen(true); }}
                                        className="avg-action w-7 h-7 flex items-center justify-center bg-slate-50 border border-slate-200 rounded-lg text-slate-500 hover:text-[#0437cc] hover:bg-blue-50 hover:border-blue-200 transition-all"
                                        title="View Detailed Current Breakdown"
                                    >
                                        <FaEye size={12} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleViewAttendance(struct)}
                                        className="avg-action w-7 h-7 flex items-center justify-center bg-slate-50 border border-slate-200 rounded-lg text-slate-500 hover:text-[#f77704] hover:bg-orange-50 hover:border-orange-200 transition-all"
                                        title="View Attendance Logs"
                                    >
                                        <FaHistory size={11} />
                                    </button>
                                </div>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                                <Button
                                    variant="primary"
                                    onClick={() => handleApplySingle(struct.uid)}
                                    disabled={actionLoadingId === struct.uid}
                                    className="avg-action text-[11px] py-1.5 px-3 rounded-lg shadow-sm"
                                >
                                    {actionLoadingId === struct.uid ? 'Applying...' : 'Apply Formula'}
                                </Button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const renderCoordinatorAccordion = (coordNode) => {
        const isCoordOpen = !!expandedCoords[coordNode.coordKey];
        const coord = coordNode.coordinator;
        const coordAllSelected = coordNode.uids.length > 0 && coordNode.uids.every((uid) => selectedUids.includes(uid));

        return (
            <div key={coordNode.coordKey} className="avg-panel border border-indigo-100 rounded-xl overflow-hidden bg-white shadow-xs">
                <div
                    onClick={() => toggleCoord(coordNode.coordKey)}
                    className="w-full px-4 py-3 bg-indigo-50/40 hover:bg-indigo-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer"
                >
                    <div className="flex items-center gap-2.5 min-w-0">
                        {coordNode.uids.length > 0 && (
                            <input
                                type="checkbox"
                                checked={coordAllSelected}
                                onChange={(e) => handleSelectGroup(coordNode.uids, e)}
                                onClick={(e) => e.stopPropagation()}
                                className="w-4 h-4 rounded border-slate-300 text-[#0437cc] focus:ring-[#0437cc] cursor-pointer shrink-0"
                            />
                        )}
                        <span className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center shrink-0">
                            <FaUserTie className="text-xs" />
                        </span>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{coord.userName}</p>
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 border border-indigo-200">
                                    Coordinator
                                </span>
                                {!coord._synthetic && (
                                    <span className="text-[10px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                        {coord.displayId}
                                    </span>
                                )}
                            </div>
                            <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                {coordNode.employees.length} {coordNode.employees.length === 1 ? 'Employee' : 'Employees'} assigned
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {!coord._synthetic && (
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); handleViewAttendance(coord); }}
                                className="avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[10px] font-bold text-[#0437cc] hover:bg-blue-50 transition-colors"
                                title="View Coordinator Attendance Logs"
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
                    <div className="border-t border-indigo-100">
                        {renderUsersTable([
                            ...(!coord._synthetic ? [coord] : []),
                            ...coordNode.employees
                        ])}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 w-full overflow-hidden relative">
            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
                .dm-sans-root, .dm-sans-root *:not(code):not(pre):not(.font-mono) {
                    font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                }
                .custom-scrollbar::-webkit-scrollbar { height: 6px; width: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 4px; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
            `}</style>

            <div className="fixed top-6 right-6 z-[1000] flex flex-col gap-3 pointer-events-none">
                {successMsg && (
                    <div className="avg-panel bg-white border-l-4 border-green-500 text-slate-700 px-5 py-4 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] font-medium text-sm flex items-center gap-3 pointer-events-auto max-w-md">
                        <span className="w-8 h-8 rounded-full bg-green-50 flex items-center justify-center shrink-0">
                            <FaCheckCircle className="text-green-600 text-lg" />
                        </span>
                        <p className="leading-relaxed">{successMsg}</p>
                        <button aria-label="Close" onClick={() => setSuccessMsg('')} className="ml-auto pl-2 text-slate-400 hover:text-slate-600"><FaTimes /></button>
                    </div>
                )}
                {apiError && (
                    <div className="avg-panel bg-white border-l-4 border-red-500 text-slate-700 px-5 py-4 rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.12)] font-medium text-sm flex items-center gap-3 pointer-events-auto max-w-md">
                        <span className="w-8 h-8 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                            <FaExclamationTriangle className="text-red-600 text-lg" />
                        </span>
                        <p className="leading-relaxed">{apiError}</p>
                        <button aria-label="Close" onClick={() => setApiError('')} className="ml-auto pl-2 text-slate-400 hover:text-slate-600"><FaTimes /></button>
                    </div>
                )}
            </div>

            {confirmConfig.isOpen && (
                <div className="avg-dialog-overlay fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-sm">
                    <div role="dialog" aria-labelledby="superadminsalarystructurecom-dialog-1" className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-y-auto flex flex-col">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-orange-400 to-red-500"></div>
                        <div className="p-6 sm:p-8 text-center space-y-4">
                            <div className="w-16 h-16 rounded-full bg-orange-50 flex items-center justify-center mx-auto mb-2">
                                <FaExclamationTriangle className="text-3xl text-orange-500" />
                            </div>
                            <h2 id="superadminsalarystructurecom-dialog-1" className="text-xl font-bold text-[#010a1f]">{confirmConfig.title}</h2>
                            <p className="text-sm text-slate-500 leading-relaxed">{confirmConfig.message}</p>
                            {confirmConfig.salary && <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-left text-sm text-[#010a1f]">
                                <p className="font-bold">{confirmConfig.salary.employee}</p>
                                <p>Current gross {formatCurrency(confirmConfig.salary.current)}</p>
                                <p>Updated gross {formatCurrency(confirmConfig.salary.next)}</p>
                                <details>
                                    <summary className="cursor-pointer text-xs font-semibold">Updated components</summary>
                                    <dl className="grid grid-cols-1 gap-1 pt-2 text-xs sm:grid-cols-2">
                                        {Object.entries(confirmConfig.salary.calculated).filter(([key]) => !['ctc', 'monthlySalary'].includes(key)).map(([key, value]) => (
                                            <div key={key} className="flex justify-between gap-2">
                                                <dt className="capitalize">{key.replace(/([A-Z])/g, ' $1')}</dt><dd>{formatCurrency(value)}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                </details>
                            </div>}
                            {confirmConfig.monthRequired && <label className="block text-left text-sm font-bold text-[#010a1f]">
                                Effective From
                                <input type="month" name="effectiveFrom" min={currentMonth} value={effectiveFrom}
                                    onChange={event => setEffectiveFrom(event.target.value)}
                                    className="mt-1 block w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2" required />
                                <span className="mt-1 block text-xs font-normal text-slate-500">{monthLabel(effectiveFrom)}</span>
                            </label>}
                            <div className="flex items-center gap-3 pt-4">
                                <Button variant="ghost" className="avg-action flex-1 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl py-2.5" onClick={() => setConfirmConfig({ ...confirmConfig, isOpen: false })}>
                                    Cancel
                                </Button>
                                <Button variant="primary" className="avg-action flex-1 bg-gradient-to-r from-[#f77704] to-orange-500 border-none shadow-lg shadow-orange-500/30 rounded-xl py-2.5" disabled={confirmConfig.monthRequired && (!effectiveFrom || effectiveFrom < currentMonth)}
                                    onClick={() => confirmConfig.onConfirm(effectiveFrom)}>
                                    {confirmConfig.monthRequired ? 'Save revision' : 'Confirm Deploy'}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {isAttendanceModalOpen && selectedAttUser && (
                <div className="avg-dialog-overlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-md overflow-y-auto">
                    <div role="dialog" aria-labelledby="superadminsalarystructurecom-dialog-2" className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col my-auto max-h-[90vh]">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50/40 shrink-0 sticky top-0 z-10">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100">
                                    <FaHistory className="text-[#0437cc] text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h2 id="superadminsalarystructurecom-dialog-2" className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Attendance Logs</h2>
                                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase border ${getRoleBadgeStyle(selectedAttUser.role)}`}>
                                            {selectedAttUser.role}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 font-medium truncate">
                                        {selectedAttUser.userName} • <span className="text-[#0437cc] font-mono font-bold">{selectedAttUser.displayId}</span>
                                    </p>
                                </div>
                            </div>
                            <button aria-label="Close" onClick={() => setIsAttendanceModalOpen(false)} className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                <FaTimes className="text-sm" />
                            </button>
                        </div>

                        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 bg-white">
                            {loadingAttendance ? (
                                <div className="py-16 text-center flex flex-col items-center justify-center">
                                    <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mb-3"></div>
                                    <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Loading attendance logs…</p>
                                </div>
                            ) : groupedAttHistory.length === 0 ? (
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
                                                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">{formatTime(group.first_clock_in)}</td>
                                                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">{group.is_working ? 'Working...' : formatTime(group.last_clock_out)}</td>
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
                                                                                    <p className="font-bold text-slate-700">{session.clock_out ? formatTime(session.clock_out) : 'Working'}</p>
                                                                                    {session.clock_out && (
                                                                                        <>
                                                                                            <p className="text-[10px] text-slate-500 truncate mt-1"><FaMapMarkerAlt className="inline mr-1" />{session.clock_out_location || session.location_out || 'No Location'}</p>
                                                                                            <p className="text-[10px] text-slate-500 truncate mt-0.5"><FaDesktop className="inline mr-1" />{session.clock_out_device || session.device_out || 'No Device'}</p>
                                                                                        </>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                            {session.eod_update && (
                                                                                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-700">
                                                                                    <span className="text-[9px] font-bold uppercase text-[#0437cc] block mb-0.5">EOD Report</span>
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

            {isViewModalOpen && viewUser && (
                <div className="avg-dialog-overlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-md overflow-y-auto">
                    <div role="dialog" aria-labelledby="superadminsalarystructurecom-dialog-3" className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col my-auto max-h-[90vh]">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50/40 sticky top-0 z-10">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white font-bold shadow-md">
                                    <FaMoneyBillWave />
                                </div>
                                <div className="min-w-0">
                                    <h2 id="superadminsalarystructurecom-dialog-3" className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Current Salary Breakdown</h2>
                                    <p className="text-[10px] font-bold text-[#0437cc]">{viewUser.userName} • {viewUser.displayId}</p>
                                </div>
                            </div>
                            <button aria-label="Close" onClick={() => setIsViewModalOpen(false)} className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                <FaTimes className="text-sm" />
                            </button>
                        </div>

                        <div className="min-h-0 overflow-y-auto p-5 sm:p-6 space-y-5">
                            <div className="bg-gradient-to-br from-[#010a1f] to-slate-800 rounded-2xl p-5 shadow-lg flex justify-between items-center">
                                <div>
                                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Target Monthly Gross</p>
                                    <p className="text-2xl font-black text-white tabular-nums">{formatCurrency(viewUser.currentGross)}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Current Net Payout</p>
                                    <p className="text-2xl font-black text-green-400 tabular-nums">{formatCurrency(viewUser.currentNet)}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                                    <h3 className="text-[11px] font-bold text-green-700 uppercase tracking-wider mb-3 border-b border-slate-200 pb-2 flex items-center gap-1.5"><FaPlusCircle /> Earnings</h3>
                                    <div className="space-y-2.5">
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">Basic Salary</span><span className="font-bold text-slate-700 tabular-nums">{formatCurrency(viewUser.originalData.basic_salary)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">HRA</span><span className="font-bold text-slate-700 tabular-nums">{formatCurrency(viewUser.originalData.hra)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">Conveyance</span><span className="font-bold text-slate-700 tabular-nums">{formatCurrency(viewUser.originalData.conveyance)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">Medical</span><span className="font-bold text-slate-700 tabular-nums">{formatCurrency(viewUser.originalData.medical)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">Special Allow.</span><span className="font-bold text-slate-700 tabular-nums">{formatCurrency(viewUser.originalData.special_allowance)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">Other Allow.</span><span className="font-bold text-slate-700 tabular-nums">{formatCurrency(viewUser.originalData.other_allowances)}</span></div>
                                    </div>
                                </div>

                                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                                    <h3 className="text-[11px] font-bold text-red-600 uppercase tracking-wider mb-3 border-b border-slate-200 pb-2 flex items-center gap-1.5"><FaMinusCircle /> Deductions</h3>
                                    <div className="space-y-2.5">
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">EPF</span><span className="font-bold text-red-600 tabular-nums">-{formatCurrency(viewUser.originalData.epf)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">ESI</span><span className="font-bold text-red-600 tabular-nums">-{formatCurrency(viewUser.originalData.esi)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">Health Ins.</span><span className="font-bold text-red-600 tabular-nums">-{formatCurrency(viewUser.originalData.health_insurance)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">Prof. Tax</span><span className="font-bold text-red-600 tabular-nums">-{formatCurrency(viewUser.originalData.pt)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">TDS</span><span className="font-bold text-red-600 tabular-nums">-{formatCurrency(viewUser.originalData.tds)}</span></div>
                                        <div className="flex justify-between text-xs"><span className="text-slate-500">Leaves</span><span className="font-bold text-red-600 tabular-nums">-{formatCurrency(viewUser.originalData.leaves)}</span></div>
                                    </div>
                                </div>
                            </div>
                            {viewEmployeeId && <section className="space-y-3 border-t border-slate-100 pt-4">
                                <h3 className="font-bold text-[#010a1f]">Salary Revision History</h3>
                                <p className="text-xs text-slate-500">{viewUser.originalData.salaryEffectiveDate ? 'Current version effective ' + monthLabel(viewUser.originalData.salaryEffectiveDate) + '.' : 'Current configuration is recorded when the first revision is saved.'}</p>
                                {historyResult?.id !== viewEmployeeId ? <p role="status" className="text-xs text-slate-500">Loading salary history…</p>
                                    : historyResult.error ? <p role="alert" className="text-xs text-red-600">{historyResult.error}</p>
                                    : !historyResult.rows.length ? <p className="text-xs text-slate-500">No recorded revisions. The current configuration is shown above.</p>
                                    : <div className="avg-table-wrap max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label="Salary revision history">
                                        <table className="w-full min-w-[640px] text-left text-xs">
                                            <thead><tr>{['Effective From', 'Previous Gross', 'Gross', 'Increment', 'Annual CTC', 'Updated By', 'Recorded', 'Components']
                                                .map(label => <th scope="col" className="p-2 text-slate-500" key={label}>{label}</th>)}</tr></thead>
                                            <tbody className="divide-y divide-slate-100">{historyResult.rows.map((row, index) => {
                                                const previous = historyResult.rows[index + 1];
                                                return <tr key={row.id} className="align-top">
                                                    <td className="p-2 font-semibold">{monthLabel(row.effective_date)}{row.source === 'Baseline' && <span className="block text-slate-500">Known configuration</span>}</td>
                                                    <td className="p-2">{previous ? formatCurrency(previous.gross) : '—'}</td>
                                                    <td className="p-2">{formatCurrency(row.gross)}</td>
                                                    <td className="p-2">{previous ? formatCurrency(row.gross - previous.gross) : '—'}</td>
                                                    <td className="p-2">{formatCurrency(row.ctc)}</td>
                                                    <td className="p-2">{row.author_name || 'Baseline'}</td>
                                                    <td className="p-2">{formatDate(row.created_at)}</td>
                                                    <td className="p-2"><details><summary className="cursor-pointer font-semibold">View</summary>
                                                        <dl className="space-y-1 pt-1">{Object.entries(versionColumns).map(([key, label]) =>
                                                            <div className="flex justify-between gap-2" key={key}><dt>{label}</dt><dd>{formatCurrency(row[key])}</dd></div>)}</dl>
                                                    </details></td>
                                                </tr>;
                                            })}</tbody>
                                        </table>
                                    </div>}
                            </section>}
                        </div>
                    </div>
                </div>
            )}

            <div className="avg-panel avg-page-header dm-sans-root relative bg-white p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="relative min-w-0">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-2">
                        <FaCogs className="text-[9px] text-[#0437cc]" />
                        <span className="text-[10px] font-bold text-[#0437cc] uppercase tracking-[0.1em]">Financial Core</span>
                    </div>
                    <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Master Salary Engine</h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1 truncate">
                        Company → Branch → Coordinator Head → Coordinator → Employees formula deployment
                    </p>
                </div>
            </div>

            <div className="dm-sans-root grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
                <div className="lg:col-span-2 space-y-5 sm:space-y-6">
                    <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                        <div className="p-5 border-b border-slate-100 flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-green-500 flex items-center justify-center text-white shrink-0 shadow-md">
                                    <FaPlusCircle className="text-sm" />
                                </span>
                                <div>
                                    <h2 className="text-sm sm:text-base font-bold text-[#010a1f]">Global Earnings Rules</h2>
                                    <p className="text-[10px] text-slate-500 mt-0.5">Define percentage mapping across Gross Pay</p>
                                </div>
                            </div>
                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${Math.abs(totalEarningPercent - 100) < 0.1 ? 'bg-green-50 text-green-700 border-green-200' : 'bg-orange-50 text-orange-700 border-orange-200'}`}>
                                {Math.abs(totalEarningPercent - 100) < 0.1 ? <FaCheckCircle className="text-[9px]" /> : <FaExclamationTriangle className="text-[9px]" />}
                                Total: {totalEarningPercent.toFixed(2)}%
                            </span>
                        </div>

                        <div className="avg-table-wrap overflow-x-auto w-full custom-scrollbar">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50/70 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                        <th className="px-5 py-3.5">Component Name</th>
                                        <th className="px-3 py-3.5 w-24">Type</th>
                                        <th className="px-3 py-3.5 w-28">Multiplier</th>
                                        <th className="px-3 py-3.5 w-28">Basis</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                    {earningsRules.map((item) => (
                                        <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                                            <td className="px-5 py-2.5"><span className="text-xs sm:text-sm font-bold text-[#010a1f]">{item.name}</span></td>
                                            <td className="px-3 py-2.5">
                                                <select value={item.type} onChange={(e) => updateEarning(item.id, 'type', e.target.value)} className="w-full text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-1.5 outline-none focus:border-[#0437cc]">
                                                    <option value="%">Percent (%)</option>
                                                    <option value="Fixed">Fixed (₹)</option>
                                                </select>
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <input type="number" value={item.rate} onChange={(e) => updateEarning(item.id, 'rate', e.target.value)} className="w-full text-[11px] font-bold text-[#0437cc] bg-blue-50 border border-blue-100 rounded-lg pl-3 pr-2 py-1.5 outline-none tabular-nums" />
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <select value={item.basis} disabled={item.type === 'Fixed'} className="w-full text-[11px] font-bold text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1.5 outline-none disabled:opacity-60">
                                                    <option value="Gross">Gross Pay</option>
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                        <div className="p-5 border-b border-slate-100 flex items-center gap-3">
                            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-500 to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md">
                                <FaMinusCircle className="text-sm" />
                            </span>
                            <div>
                                <h2 className="text-sm sm:text-base font-bold text-[#010a1f]">Statutory Deductions</h2>
                                <p className="text-[10px] text-slate-500 mt-0.5">Toggle active deductions and define mapping</p>
                            </div>
                        </div>

                        <div className="avg-table-wrap overflow-x-auto w-full custom-scrollbar">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="bg-slate-50/70 border-b border-slate-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                        <th className="px-5 py-3.5 w-12 text-center">Status</th>
                                        <th className="px-3 py-3.5">Component Name</th>
                                        <th className="px-3 py-3.5 w-24">Type</th>
                                        <th className="px-3 py-3.5 w-28">Multiplier</th>
                                        <th className="px-3 py-3.5 w-28">Basis</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50">
                                    {deductionsRules.map((item) => (
                                        <tr key={item.id} className={`transition-colors ${item.enabled ? 'hover:bg-slate-50/50' : 'bg-slate-50/30 opacity-70'}`}>
                                            <td className="px-5 py-2.5 text-center">
                                                <button onClick={() => toggleDeduction(item.id)} className={`text-xl ${item.enabled ? 'text-green-500' : 'text-slate-300'}`}>
                                                    {item.enabled ? <FaToggleOn /> : <FaToggleOff />}
                                                </button>
                                            </td>
                                            <td className="px-3 py-2.5"><span className={`text-xs sm:text-sm font-bold ${item.enabled ? 'text-[#010a1f]' : 'text-slate-400'}`}>{item.name}</span></td>
                                            <td className="px-3 py-2.5">
                                                <select value={item.type} onChange={(e) => updateDeduction(item.id, 'type', e.target.value)} disabled={!item.enabled} className="w-full text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2 py-1.5 outline-none disabled:bg-transparent disabled:border-transparent">
                                                    <option value="%">Percent (%)</option>
                                                    <option value="Fixed">Fixed (₹)</option>
                                                </select>
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <input type="number" value={item.rate} onChange={(e) => updateDeduction(item.id, 'rate', e.target.value)} disabled={!item.enabled} className="w-full text-[11px] font-bold text-red-600 bg-red-50 border border-red-100 rounded-lg pl-3 pr-2 py-1.5 outline-none tabular-nums disabled:bg-transparent disabled:border-transparent disabled:text-slate-400" />
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <select value={item.basis} onChange={(e) => updateDeduction(item.id, 'basis', e.target.value)} disabled={!item.enabled || item.type === 'Fixed'} className="w-full text-[11px] font-bold text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-2 py-1.5 outline-none disabled:opacity-60">
                                                    <option value="Gross">Gross Pay</option>
                                                    <option value="Basic">Basic Pay</option>
                                                </select>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-1">
                    <div className="bg-gradient-to-br from-[#010a1f] to-slate-800 rounded-2xl shadow-xl overflow-hidden relative border border-slate-700 h-full flex flex-col">
                        <div className="absolute top-0 right-0 w-48 h-48 bg-[#0437cc]/30 rounded-full blur-3xl pointer-events-none"></div>
                        <div className="px-5 py-5 border-b border-slate-700/50 relative z-10">
                            <h2 className="text-sm font-bold text-white flex items-center gap-2"><FaCalculator className="text-[#0437cc]" /> Dynamic Formula Preview</h2>
                            <p className="text-[10px] text-slate-400 mt-0.5">Mathematical impact simulation</p>
                        </div>
                        <div className="p-5 flex-1 flex flex-col relative z-10">
                            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-4 mb-5">
                                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Simulate Monthly Gross Target</label>
                                <div className="flex items-center gap-2">
                                    <span className="text-xl font-black text-slate-500">₹</span>
                                    <input type="number" value={previewGross} onChange={(e) => setPreviewGross(Number(e.target.value))} className="w-full text-2xl font-black text-white bg-transparent border-none p-0 focus:ring-0 outline-none tabular-nums" />
                                </div>
                            </div>

                            <div className="space-y-3 mb-5 border-b border-slate-700/50 pb-5">
                                <div className="flex justify-between items-center"><span className="text-xs font-semibold text-slate-400">Calculated Basic (For EPF)</span><span className="text-sm font-bold text-slate-200 tabular-nums">{formatCurrency(livePreview.basic)}</span></div>
                                <div className="flex justify-between items-center"><span className="text-xs font-semibold text-slate-400">Total Sum of Earnings</span><span className={`text-sm font-bold tabular-nums ${livePreviewTotalEarnings === previewGross ? 'text-green-400' : 'text-orange-400'}`}>{formatCurrency(livePreviewTotalEarnings)}</span></div>
                                <div className="flex justify-between items-center"><span className="text-xs font-semibold text-slate-400">Total Standard Deductions</span><span className="text-sm font-bold text-red-400 tabular-nums">-{formatCurrency(livePreviewTotalDeductions)}</span></div>
                            </div>

                            <div className="mt-auto bg-slate-900/50 p-4 rounded-xl border border-slate-700/50 text-center">
                                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Standard Net Take-Home</p>
                                <p className="text-3xl font-black text-emerald-400 tabular-nums tracking-tight">{formatCurrency(livePreviewNet)}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div className="avg-panel dm-sans-root relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col mt-8">
                <div className="p-5 border-b border-slate-100 space-y-4 bg-slate-50/40">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#010a1f] to-slate-800 flex items-center justify-center text-white shrink-0 shadow-md">
                                <FaTasks className="text-sm" />
                            </span>
                            <div className="min-w-0">
                                <h2 className="text-base font-bold text-[#010a1f] truncate">Workforce Formula Deployment</h2>
                                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                    {filteredStructures.length} {filteredStructures.length === 1 ? 'user' : 'users'} across {groupedStructures.length} {groupedStructures.length === 1 ? 'company' : 'companies'}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {hasActiveFilter && (
                                <button
                                    type="button"
                                    onClick={clearFilters}
                                    className="avg-action inline-flex items-center gap-1.5 text-xs font-bold text-red-600 hover:bg-red-50 px-3 py-2 rounded-xl border border-red-200 bg-white"
                                >
                                    <FaTimes className="text-[10px]" /> Clear Filters
                                </button>
                            )}
                            {groupedStructures.length > 0 && (
                                <button
                                    type="button"
                                    onClick={handleToggleAll}
                                    className="avg-action inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0437cc] hover:bg-blue-50 transition-colors px-3 py-2 rounded-xl border border-blue-200 bg-white"
                                >
                                    {areAllExpanded ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                    {areAllExpanded ? 'Collapse All' : 'Expand All'}
                                </button>
                            )}
                            <Button
                                variant="primary"
                                icon={FaMagic}
                                onClick={initiateBulkApply}
                                disabled={isBulkLoading || selectedUids.length === 0}
                                className="avg-action text-sm py-2 px-4 shadow-lg shadow-[#0437cc]/25 rounded-xl border-none whitespace-nowrap"
                            >
                                {isBulkLoading ? 'Deploying...' : `Bulk Apply (${selectedUids.length})`}
                            </Button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
                        <div className="relative">
                            <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search user, ID…"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#0437cc]"
                            />
                        </div>

                        <select
                            value={filterRole}
                            onChange={(e) => setFilterRole(e.target.value)}
                            className="px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl outline-none focus:border-[#0437cc] cursor-pointer"
                        >
                            <option value="All">All Roles</option>
                            <option value="HR Admin">HR Admin</option>
                            <option value="Manager">Manager</option>
                            <option value="Coordinator Head">Coordinator Head</option>
                            <option value="Coordinator">Coordinator</option>
                            <option value="Employee">Employee</option>
                        </select>

                        <select
                            value={filterCompany}
                            onChange={(e) => {
                                setFilterCompany(e.target.value);
                                setFilterBranch('');
                                setFilterCoordHead('All');
                                setFilterCoord('All');
                            }}
                            className="px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl outline-none focus:border-[#0437cc] cursor-pointer"
                        >
                            <option value="">All Companies</option>
                            {companies.map((c, i) => <option key={i} value={c.company_name}>{c.company_name}</option>)}
                        </select>

                        <select
                            value={filterBranch}
                            onChange={(e) => {
                                setFilterBranch(e.target.value);
                                setFilterCoordHead('All');
                                setFilterCoord('All');
                            }}
                            disabled={!filterCompany}
                            className="px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl outline-none focus:border-[#0437cc] cursor-pointer disabled:opacity-50"
                        >
                            <option value="">All Branches</option>
                            {branches.filter((b) => !filterCompany || b.company_name === filterCompany).map((b, i) => (
                                <option key={i} value={b.branch_name}>{b.branch_name}</option>
                            ))}
                        </select>

                        <select
                            value={filterCoordHead}
                            onChange={(e) => {
                                setFilterCoordHead(e.target.value);
                                setFilterCoord('All');
                            }}
                            className="px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl outline-none focus:border-[#0437cc] cursor-pointer"
                        >
                            <option value="All">All Coord. Heads</option>
                            {coordHeadOptions.map((h) => (
                                <option key={h.id} value={h.id}>{h.userName}</option>
                            ))}
                        </select>

                        <select
                            value={filterCoord}
                            onChange={(e) => setFilterCoord(e.target.value)}
                            className="px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl outline-none focus:border-[#0437cc] cursor-pointer"
                        >
                            <option value="All">All Coordinators</option>
                            {coordOptions.map((c) => (
                                <option key={c.id} value={c.id}>{c.userName}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4 min-h-[300px]">
                    {loading ? (
                        <div className="p-16 text-center">
                            <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mx-auto mb-3"></div>
                            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Loading directory…</p>
                        </div>
                    ) : groupedStructures.length === 0 ? (
                        <div className="p-16 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-3">
                                <FaUsers className="text-xl text-slate-300" />
                            </div>
                            <p className="text-xs font-semibold text-slate-400">No users match your criteria.</p>
                        </div>
                    ) : (
                        groupedStructures.map((companyGroup) => {
                            const isCompanyOpen = !!expandedCompanies[companyGroup.companyName];
                            const compAllSelected = companyGroup.uids.length > 0 && companyGroup.uids.every((uid) => selectedUids.includes(uid));
                            const compSelectedCount = companyGroup.uids.filter((uid) => selectedUids.includes(uid)).length;

                            return (
                                <div key={companyGroup.companyName} className="avg-panel border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-sm">
                                    <div
                                        onClick={() => toggleCompany(companyGroup.companyName)}
                                        className="w-full px-4 sm:px-5 py-4 bg-gradient-to-r from-slate-50 via-blue-50/30 to-white hover:from-blue-50/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <input
                                                type="checkbox"
                                                checked={compAllSelected}
                                                onChange={(e) => handleSelectGroup(companyGroup.uids, e)}
                                                onClick={(e) => e.stopPropagation()}
                                                className="w-4 h-4 rounded border-slate-300 text-[#0437cc] focus:ring-[#0437cc] cursor-pointer shrink-0"
                                            />
                                            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white flex items-center justify-center shrink-0 shadow-sm">
                                                <FaBuilding className="text-sm" />
                                            </span>
                                            <div className="min-w-0">
                                                <h3 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">{companyGroup.companyName}</h3>
                                                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                                    {companyGroup.branches.length} {companyGroup.branches.length === 1 ? 'Branch' : 'Branches'} • {companyGroup.totalUsers} {companyGroup.totalUsers === 1 ? 'Member' : 'Members'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            {compSelectedCount > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-200">
                                                    {compSelectedCount} Selected
                                                </span>
                                            )}
                                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-200 tabular-nums">
                                                Net Pool: {formatCurrency(companyGroup.totalNet)}
                                            </span>
                                            <span className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-500 ml-1">
                                                {isCompanyOpen ? <FaChevronUp className="text-xs" /> : <FaChevronDown className="text-xs" />}
                                            </span>
                                        </div>
                                    </div>

                                    {isCompanyOpen && (
                                        <div className="p-3 sm:p-4 bg-slate-50/50 border-t border-slate-100 space-y-3">
                                            {companyGroup.branches.map((branchGroup) => {
                                                const isBranchOpen = !!expandedBranches[branchGroup.branchKey];
                                                const branchAllSelected = branchGroup.uids.length > 0 && branchGroup.uids.every((uid) => selectedUids.includes(uid));
                                                const branchSelectedCount = branchGroup.uids.filter((uid) => selectedUids.includes(uid)).length;

                                                return (
                                                    <div key={branchGroup.branchKey} className="avg-panel border border-slate-200/80 rounded-xl overflow-hidden bg-white shadow-xs">
                                                        <div
                                                            onClick={() => toggleBranch(branchGroup.branchKey)}
                                                            className="w-full px-4 py-3 bg-white hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer"
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={branchAllSelected}
                                                                    onChange={(e) => handleSelectGroup(branchGroup.uids, e)}
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="w-4 h-4 rounded border-slate-300 text-[#0437cc] focus:ring-[#0437cc] cursor-pointer shrink-0"
                                                                />
                                                                <span className="w-8 h-8 rounded-lg bg-orange-50 text-[#f77704] border border-orange-100 flex items-center justify-center shrink-0">
                                                                    <FaCodeBranch className="text-xs" />
                                                                </span>
                                                                <div className="min-w-0">
                                                                    <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{branchGroup.branchName}</p>
                                                                    <p className="text-[10px] text-slate-400 font-semibold">{branchGroup.totalUsers} Members</p>
                                                                </div>
                                                            </div>

                                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                                {branchSelectedCount > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-100">
                                                                        {branchSelectedCount} Selected
                                                                    </span>
                                                                )}
                                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-50 text-green-700 border border-green-100 tabular-nums">
                                                                    Net: {formatCurrency(branchGroup.totalNet)}
                                                                </span>
                                                                <span className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-500 ml-1">
                                                                    {isBranchOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {isBranchOpen && (
                                                            <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50/40 space-y-3">
                                                                {branchGroup.coordinatorHeads.map((headNode) => {
                                                                    const isHeadOpen = !!expandedHeads[headNode.headKey];
                                                                    const head = headNode.head;
                                                                    const headAllSelected = headNode.uids.length > 0 && headNode.uids.every((uid) => selectedUids.includes(uid));
                                                                    const totalUnderHead =
                                                                        headNode.directEmployees.length +
                                                                        headNode.coordinators.reduce((sum, co) => sum + co.employees.length, 0);

                                                                    return (
                                                                        <div key={headNode.headKey} className="avg-panel border border-amber-200/80 rounded-xl overflow-hidden bg-white shadow-xs">
                                                                            <div
                                                                                onClick={() => toggleHead(headNode.headKey)}
                                                                                className="w-full px-4 py-3 bg-gradient-to-r from-amber-50/70 to-orange-50/30 hover:from-amber-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 cursor-pointer"
                                                                            >
                                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                                    {headNode.uids.length > 0 && (
                                                                                        <input
                                                                                            type="checkbox"
                                                                                            checked={headAllSelected}
                                                                                            onChange={(e) => handleSelectGroup(headNode.uids, e)}
                                                                                            onClick={(e) => e.stopPropagation()}
                                                                                            className="w-4 h-4 rounded border-slate-300 text-[#0437cc] focus:ring-[#0437cc] cursor-pointer shrink-0"
                                                                                        />
                                                                                    )}
                                                                                    <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#f77704] to-amber-500 text-white flex items-center justify-center shrink-0">
                                                                                        <FaCrown className="text-xs" />
                                                                                    </span>
                                                                                    <div className="min-w-0">
                                                                                        <div className="flex items-center gap-2 flex-wrap">
                                                                                            <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{head.userName}</p>
                                                                                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                                                                                Coordinator Head
                                                                                            </span>
                                                                                            {!head._synthetic && (
                                                                                                <span className="text-[10px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                                                                                    {head.displayId}
                                                                                                </span>
                                                                                            )}
                                                                                        </div>
                                                                                        <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                                                                            {headNode.coordinators.length} {headNode.coordinators.length === 1 ? 'Coordinator' : 'Coordinators'} • {totalUnderHead} {totalUnderHead === 1 ? 'Employee' : 'Employees'}
                                                                                        </p>
                                                                                    </div>
                                                                                </div>

                                                                                <div className="flex items-center gap-1.5 shrink-0">
                                                                                    {!head._synthetic && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={(e) => { e.stopPropagation(); handleViewAttendance(head); }}
                                                                                            className="avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[10px] font-bold text-[#0437cc] hover:bg-blue-50 transition-colors"
                                                                                            title="View Head Attendance Logs"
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
                                                                                    {!head._synthetic && (
                                                                                        <div className="avg-panel border border-amber-200/70 rounded-xl overflow-hidden bg-white">
                                                                                            <div className="px-4 py-2 bg-amber-50/60 border-b border-amber-100 text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                                                                                                Coordinator Head Salary Structure
                                                                                            </div>
                                                                                            {renderUsersTable([head])}
                                                                                        </div>
                                                                                    )}

                                                                                    {headNode.coordinators.map((coordNode) => renderCoordinatorAccordion(coordNode))}

                                                                                    {headNode.directEmployees.length > 0 && (
                                                                                        <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                                                                Direct Employees Under {head.userName} ({headNode.directEmployees.length})
                                                                                            </div>
                                                                                            {renderUsersTable(headNode.directEmployees)}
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
                                                                                Other Branch Members ({branchGroup.generalStaff.length})
                                                                            </div>
                                                                        )}
                                                                        {renderUsersTable(branchGroup.generalStaff)}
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

export default SuperAdminSalaryStructureCom;