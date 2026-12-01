import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
    FaUsers, FaSearch, FaUser, FaEye, FaBriefcase, FaFilter,
    FaBuilding, FaCodeBranch, FaIdBadge, FaTimes, FaHistory,
    FaClock, FaPlusCircle, FaMinusCircle, FaCheckCircle,
    FaUniversity, FaPhoneAlt, FaLaptop, FaMobileAlt, FaKey,
    FaBox, FaDownload, FaChevronDown, FaChevronUp,
    FaExclamationTriangle, FaSignInAlt, FaSignOutAlt,
    FaMapMarkerAlt, FaDesktop, FaCrown, FaUserTie, FaTasks
} from 'react-icons/fa';
import Button from '../../components/common/Button';

const getAssetIcon = (type) => {
    switch (type) {
        case 'Laptop': return <FaLaptop className="text-blue-500" />;
        case 'Mobile Phone': return <FaMobileAlt className="text-purple-500" />;
        case 'ID Card': return <FaIdBadge className="text-teal-500" />;
        case 'Access Key': return <FaKey className="text-orange-500" />;
        default: return <FaBox className="text-slate-500" />;
    }
};

const getAssetIconBg = (type) => {
    switch (type) {
        case 'Laptop': return 'bg-blue-50 border-blue-100';
        case 'Mobile Phone': return 'bg-purple-50 border-purple-100';
        case 'ID Card': return 'bg-teal-50 border-teal-100';
        case 'Access Key': return 'bg-orange-50 border-orange-100';
        default: return 'bg-slate-50 border-slate-100';
    }
};

const getStatusBadgeClasses = (status) => {
    if (status === 'Active') return 'text-teal-700 bg-teal-50 border-teal-200';
    if (status === 'Pending Activation') return 'text-orange-700 bg-orange-50 border-orange-200';
    if (status === 'Suspended') return 'text-red-700 bg-red-50 border-red-200';
    return 'text-slate-600 bg-slate-100 border-slate-200';
};

const getStatusDotClass = (status) => {
    if (status === 'Active') return 'bg-teal-500';
    if (status === 'Pending Activation') return 'bg-orange-500';
    if (status === 'Suspended') return 'bg-red-500';
    return 'bg-slate-400';
};

const getAuthConfig = () => {
    return {
        withCredentials: true,
        headers: {
            'Content-Type': 'application/json',
            ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
        }
    };
};

const SuperAdminEmployeeManagementCom = () => {
    const [employees, setEmployees] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [apiError, setApiError] = useState('');

    const [searchTerm, setSearchTerm] = useState('');
    const [roleFilter, setRoleFilter] = useState('All');
    const [companyFilter, setCompanyFilter] = useState('All');
    const [branchFilter, setBranchFilter] = useState('All');
    const [coordHeadFilter, setCoordHeadFilter] = useState('All');
    const [coordFilter, setCoordFilter] = useState('All');
    const [statusFilter, setStatusFilter] = useState('All');

    const [expandedCompanies, setExpandedCompanies] = useState({});
    const [expandedBranches, setExpandedBranches] = useState({});
    const [expandedHeads, setExpandedHeads] = useState({});
    const [expandedCoords, setExpandedCoords] = useState({});

    const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
    const [selectedEmp, setSelectedEmp] = useState(null);
    const [attendanceRecords, setAttendanceRecords] = useState([]);
    const [loadingAttendance, setLoadingAttendance] = useState(false);
    const [approvingId, setApprovingId] = useState(null);
    const [expandedDates, setExpandedDates] = useState([]);

    const [isDossierModalOpen, setIsDossierModalOpen] = useState(false);
    const [viewEmployee, setViewEmployee] = useState(null);

    const [isAssetModalOpen, setIsAssetModalOpen] = useState(false);
    const [selectedEmpForAssets, setSelectedEmpForAssets] = useState(null);
    const [empAssets, setEmpAssets] = useState([]);
    const [loadingAssets, setLoadingAssets] = useState(false);

    const [fullScreenImage, setFullScreenImage] = useState(null);

    const parseNum = (val) => (val && !isNaN(val) ? parseFloat(val) : 0);

    const fetchEmployees = async () => {
        setIsLoading(true);
        setApiError('');

        try {
            const [hrRes, mgrRes, coordRes, empRes] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-hr-users`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-managers`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-coordinators`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-employees`, getAuthConfig()).catch(() => ({ data: [] }))
            ]);

            const hrData = (hrRes.data || []).map((u) => ({
                ...u,
                _uid: `HR-${u.id}`,
                _roleType: 'HR Admin',
                _roleColor: 'text-purple-700 bg-purple-50 border-purple-200',
                _displayId: u.hr_id || `HR-${String(u.id).padStart(3, '0')}`,
                _joining: u.joining_date || u.created_at,
                _manager: u.md || 'Super Admin'
            }));

            const mgrData = (mgrRes.data || []).map((u) => ({
                ...u,
                _uid: `MGR-${u.id}`,
                _roleType: 'Manager',
                _roleColor: 'text-[#f77704] bg-orange-50 border-orange-200',
                _displayId: `MGR-${String(u.id).padStart(3, '0')}`,
                _joining: u.created_at,
                _manager: 'Super Admin / HR'
            }));

            const coordData = (coordRes.data || []).map((c) => {
                const isHead = c.coordinator_level === 'Coordinator Head';
                return {
                    ...c,
                    company: c.company_name || c.company || 'Unassigned Company',
                    branch: c.branch_name || c.branch || 'Unassigned Branch',
                    department: c.department_name || c.department || 'All Departments',
                    designation: c.designation_name || c.designation || (isHead ? 'Coordinator Head' : 'Coordinator'),
                    location: c.location_name || c.location || 'N/A',
                    shift: c.shift_name || c.shift || 'General Shift',
                    _uid: `COORD-${c.id}`,
                    _isCoordinator: true,
                    _isCoordHead: isHead,
                    _roleType: isHead ? 'Coordinator Head' : 'Coordinator',
                    _roleColor: isHead
                        ? 'text-amber-700 bg-amber-50 border-amber-200'
                        : 'text-indigo-700 bg-indigo-50 border-indigo-200',
                    _displayId: c.coordinator_id || `CRD-${String(c.id).padStart(3, '0')}`,
                    _joining: c.joining_date || c.created_at,
                    _manager: isHead ? 'Super Admin / HR' : (c.coordinator_head_name || 'Unassigned Head')
                };
            });

            const empData = (empRes.data || []).map((u) => ({
                ...u,
                _uid: `EMP-${u.id}`,
                _roleType: 'Employee',
                _roleColor: 'text-[#0437cc] bg-blue-50 border-blue-200',
                _displayId: u.employee_id,
                _joining: u.joining_date,
                _manager: u.coordinator_name || u.coordinator_head_name || u.manager || 'Unassigned'
            }));

            const combined = [...hrData, ...mgrData, ...coordData, ...empData].sort(
                (a, b) => new Date(b._joining || 0) - new Date(a._joining || 0)
            );
            setEmployees(combined);
        } catch (error) {
            console.error('Failed to load master employee directory', error);
            if (error.response?.status === 401 || error.response?.status === 403) {
                setApiError('Session expired or unauthorized. Please log in again.');
            } else {
                setApiError('Failed to load organizational records. Please try again later.');
            }
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchEmployees();
    }, []);

    const handleViewAttendance = async (emp) => {
        setSelectedEmp(emp);
        setIsAttendanceModalOpen(true);
        setLoadingAttendance(true);
        setExpandedDates([]);
        try {
            const targetId = emp._isCoordinator
                ? (emp.coordinator_id || emp._displayId)
                : (emp.employee_id || emp.hr_id || emp.email || emp._displayId);

            const endpoint = emp._isCoordinator
                ? `${import.meta.env.VITE_API_URL}/api/coordinator-attendance/${encodeURIComponent(targetId)}`
                : `${import.meta.env.VITE_API_URL}/api/attendance/${encodeURIComponent(targetId)}`;

            const res = await axios.get(endpoint, getAuthConfig());
            setAttendanceRecords(res.data.history || []);
        } catch (err) {
            console.error('Failed to fetch attendance', err);
            setAttendanceRecords([]);
        } finally {
            setLoadingAttendance(false);
        }
    };

    const groupedHistory = useMemo(() => {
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
                    status: record.status,
                    late_minutes: 0,
                    is_working: false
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
                    if (!isNaN(h)) totalMins += (h * 60) + (m || 0);
                }
            });

            if (totalMins > 0) {
                const hrs = Math.floor(totalMins / 60).toString().padStart(2, '0');
                const mins = (totalMins % 60).toString().padStart(2, '0');
                group.total_hours_sum = `${hrs}:${mins} Hrs`;
            } else {
                group.total_hours_sum = null;
            }

            const pendingSession = group.sessions.find((s) => s.status?.includes('Pending'));
            group.status = pendingSession ? pendingSession.status : (group.sessions[0].status || 'Present');
        });

        return Object.values(groups).sort((a, b) => new Date(b.dateStr) - new Date(a.dateStr));
    }, [attendanceRecords]);

    const toggleAccordion = (dateStr) => {
        setExpandedDates((prev) => (prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr]));
    };

    const handleApproveAttendance = async (recordId) => {
        setApprovingId(recordId);
        try {
            await axios.put(`${import.meta.env.VITE_API_URL}/api/attendance/approve/${recordId}`, {}, getAuthConfig());
            setAttendanceRecords((prev) => prev.map((rec) => (rec.id === recordId ? { ...rec, status: 'Present' } : rec)));
        } catch {
            alert('Failed to approve attendance. Please try again.');
        } finally {
            setApprovingId(null);
        }
    };

    const handleExportExcel = () => {
        if (!attendanceRecords || attendanceRecords.length === 0) return;

        let csvContent = 'Date,Session No,Clock In,Clock Out,Location In,Location Out,Device In,Device Out,Late Minutes,Total Hours,Status,Late Reason,EOD Update\n';

        groupedHistory.forEach((group) => {
            group.sessions.forEach((record, index) => {
                const date = new Date(record.date).toLocaleDateString('en-CA');
                const clockIn = record.clock_in ? new Date(record.clock_in).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : 'N/A';
                const clockOut = record.clock_out ? new Date(record.clock_out).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : 'In Progress';

                const locIn = (record.clock_in_location || record.location_in || 'N/A').replace(/,/g, ' ');
                const locOut = (record.clock_out_location || record.location_out || 'N/A').replace(/,/g, ' ');
                const devIn = (record.clock_in_device || record.device_in || 'N/A').replace(/,/g, ' ');
                const devOut = (record.clock_out_device || record.device_out || 'N/A').replace(/,/g, ' ');

                const lateMins = record.late_minutes || 0;
                const totalHrs = record.total_hours || 'N/A';
                const status = record.status || 'N/A';
                const lateReason = (record.late_reason || 'N/A').replace(/,/g, ';').replace(/\n/g, ' ');
                const eod = (record.eod_update || 'N/A').replace(/,/g, ';').replace(/\n/g, ' ');

                csvContent += `${date},${index + 1},${clockIn},${clockOut},${locIn},${locOut},${devIn},${devOut},${lateMins},${totalHrs},${status},${lateReason},${eod}\n`;
            });
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `Attendance_${selectedEmp.first_name}_${selectedEmp.last_name}_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleViewDossier = (emp) => {
        setViewEmployee(emp);
        setIsDossierModalOpen(true);
    };

    const handleViewAssets = async (emp) => {
        setSelectedEmpForAssets(emp);
        setIsAssetModalOpen(true);
        setLoadingAssets(true);
        try {
            const targetId = emp.employee_id || emp.coordinator_id || emp.hr_id || emp._displayId;
            const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/assets/${encodeURIComponent(targetId)}`, getAuthConfig());

            const parsedAssets = (res.data || []).map((asset) => {
                let photos = asset.asset_photos || [];
                if (typeof photos === 'string') photos = JSON.parse(photos);
                if (photos.length === 0 && asset.asset_photo) photos = [asset.asset_photo];
                return { ...asset, parsedPhotos: photos };
            });

            setEmpAssets(parsedAssets);
        } catch (err) {
            console.error('Failed to fetch assets', err);
            setEmpAssets([]);
        } finally {
            setLoadingAssets(false);
        }
    };

    const companyOptions = useMemo(() => {
        const set = new Set();
        employees.forEach((e) => {
            if (e.company?.trim()) set.add(e.company.trim());
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [employees]);

    const branchOptions = useMemo(() => {
        const set = new Set();
        employees.forEach((e) => {
            if (companyFilter !== 'All' && e.company?.trim() !== companyFilter) return;
            if (e.branch?.trim()) set.add(e.branch.trim());
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b));
    }, [employees, companyFilter]);

    const coordHeadOptions = useMemo(() => {
        return employees
            .filter((e) => {
                if (e._roleType !== 'Coordinator Head') return false;
                if (companyFilter !== 'All' && e.company?.trim() !== companyFilter) return false;
                if (branchFilter !== 'All' && e.branch?.trim() !== branchFilter) return false;
                return true;
            })
            .sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    }, [employees, companyFilter, branchFilter]);

    const coordOptions = useMemo(() => {
        return employees
            .filter((e) => {
                if (e._roleType !== 'Coordinator') return false;
                if (companyFilter !== 'All' && e.company?.trim() !== companyFilter) return false;
                if (branchFilter !== 'All' && e.branch?.trim() !== branchFilter) return false;
                if (coordHeadFilter !== 'All' && String(e.coordinator_head_id) !== String(coordHeadFilter)) return false;
                return true;
            })
            .sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`));
    }, [employees, companyFilter, branchFilter, coordHeadFilter]);

    const hasActiveFilters = Boolean(
        searchTerm.trim() ||
        roleFilter !== 'All' ||
        companyFilter !== 'All' ||
        branchFilter !== 'All' ||
        coordHeadFilter !== 'All' ||
        coordFilter !== 'All' ||
        statusFilter !== 'All'
    );

    const resetFilters = () => {
        setSearchTerm('');
        setRoleFilter('All');
        setCompanyFilter('All');
        setBranchFilter('All');
        setCoordHeadFilter('All');
        setCoordFilter('All');
        setStatusFilter('All');
    };

    const filteredEmployees = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return employees.filter((emp) => {
            if (roleFilter !== 'All' && emp._roleType !== roleFilter) return false;
            if (companyFilter !== 'All' && (emp.company?.trim() || 'Unassigned Company') !== companyFilter) return false;
            if (branchFilter !== 'All' && (emp.branch?.trim() || 'Unassigned Branch') !== branchFilter) return false;
            if (statusFilter !== 'All' && emp.status !== statusFilter) return false;

            if (coordHeadFilter !== 'All') {
                const isSelectedHead = emp._roleType === 'Coordinator Head' && String(emp.id) === String(coordHeadFilter);
                const reportsToHead = String(emp.coordinator_head_id) === String(coordHeadFilter);
                if (!isSelectedHead && !reportsToHead) return false;
            }

            if (coordFilter !== 'All') {
                const isSelectedCoord = emp._roleType === 'Coordinator' && String(emp.id) === String(coordFilter);
                const reportsToCoord = String(emp.coordinator_id) === String(coordFilter);
                if (!isSelectedCoord && !reportsToCoord) return false;
            }

            if (!q) return true;
            const searchString = `${emp.first_name || ''} ${emp.last_name || ''} ${emp._displayId || ''} ${emp.department || ''} ${emp.designation || ''} ${emp._roleType || ''} ${emp.branch || ''} ${emp.company || ''} ${emp.coordinator_head_name || ''} ${emp.coordinator_name || ''}`.toLowerCase();
            return searchString.includes(q);
        });
    }, [employees, searchTerm, roleFilter, companyFilter, branchFilter, coordHeadFilter, coordFilter, statusFilter]);

    const groupedEmployees = useMemo(() => {
        const companyMap = new Map();

        filteredEmployees.forEach((emp) => {
            const companyName = emp.company?.trim() || 'Unassigned Company';
            const branchName = emp.branch?.trim() || 'Unassigned Branch';

            if (!companyMap.has(companyName)) {
                companyMap.set(companyName, {
                    companyName,
                    total: 0,
                    hrCount: 0,
                    mgrCount: 0,
                    headCount: 0,
                    coordCount: 0,
                    empCount: 0,
                    branches: new Map()
                });
            }

            const compGroup = companyMap.get(companyName);
            compGroup.total += 1;
            if (emp._roleType === 'HR Admin') compGroup.hrCount += 1;
            else if (emp._roleType === 'Manager') compGroup.mgrCount += 1;
            else if (emp._roleType === 'Coordinator Head') compGroup.headCount += 1;
            else if (emp._roleType === 'Coordinator') compGroup.coordCount += 1;
            else compGroup.empCount += 1;

            if (!compGroup.branches.has(branchName)) {
                compGroup.branches.set(branchName, {
                    branchKey: `${companyName}::${branchName}`,
                    branchName,
                    total: 0,
                    hrCount: 0,
                    mgrCount: 0,
                    headCount: 0,
                    coordCount: 0,
                    empCount: 0,
                    rawRecords: []
                });
            }

            const branchGroup = compGroup.branches.get(branchName);
            branchGroup.total += 1;
            if (emp._roleType === 'HR Admin') branchGroup.hrCount += 1;
            else if (emp._roleType === 'Manager') branchGroup.mgrCount += 1;
            else if (emp._roleType === 'Coordinator Head') branchGroup.headCount += 1;
            else if (emp._roleType === 'Coordinator') branchGroup.coordCount += 1;
            else branchGroup.empCount += 1;
            branchGroup.rawRecords.push(emp);
        });

        const buildBranchHierarchy = (branchGroup) => {
            const headMap = new Map();
            const coordMap = new Map();
            const standaloneCoords = new Map();
            const generalStaff = [];

            const headsInBranch = branchGroup.rawRecords.filter((r) => r._roleType === 'Coordinator Head');
            const coordsInBranch = branchGroup.rawRecords.filter((r) => r._roleType === 'Coordinator');
            const empsInBranch = branchGroup.rawRecords.filter((r) => r._roleType === 'Employee');
            const othersInBranch = branchGroup.rawRecords.filter(
                (r) => r._roleType === 'HR Admin' || r._roleType === 'Manager'
            );

            generalStaff.push(...othersInBranch);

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
                            _displayId: 'HEAD',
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
                            _displayId: 'COORD',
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
                                _displayId: 'HEAD',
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
                            _displayId: 'HEAD',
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
    }, [filteredEmployees]);

    useEffect(() => {
        if (groupedEmployees.length === 0) return;

        if (hasActiveFilters) {
            const nextComps = {};
            const nextBranches = {};
            const nextHeads = {};
            const nextCoords = {};

            groupedEmployees.forEach((c) => {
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
            const firstComp = groupedEmployees[0];
            const firstBranch = firstComp?.branches[0];
            setExpandedCompanies((prev) => (Object.keys(prev).length === 0 && firstComp ? { [firstComp.companyName]: true } : prev));
            setExpandedBranches((prev) => (Object.keys(prev).length === 0 && firstBranch ? { [firstBranch.branchKey]: true } : prev));
        }
    }, [groupedEmployees, hasActiveFilters]);

    const toggleCompany = (companyName) => setExpandedCompanies((prev) => ({ ...prev, [companyName]: !prev[companyName] }));
    const toggleBranch = (branchKey) => setExpandedBranches((prev) => ({ ...prev, [branchKey]: !prev[branchKey] }));
    const toggleHead = (headKey) => setExpandedHeads((prev) => ({ ...prev, [headKey]: !prev[headKey] }));
    const toggleCoord = (coordKey) => setExpandedCoords((prev) => ({ ...prev, [coordKey]: !prev[coordKey] }));

    const areAllExpanded = useMemo(() => {
        if (groupedEmployees.length === 0) return false;
        return groupedEmployees.every(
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
    }, [groupedEmployees, expandedCompanies, expandedBranches, expandedHeads, expandedCoords]);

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
            groupedEmployees.forEach((c) => {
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
        if (amount === undefined || amount === null) return '₹0';
        return `₹${parseFloat(amount).toLocaleString('en-IN')}`;
    };

    const formatDate = (dateString) => {
        if (!dateString) return 'N/A';
        return new Date(dateString).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const formatTime = (timestamp) => {
        if (!timestamp) return '—';
        return new Date(timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    };

    const totalHR = employees.filter((e) => e._roleType === 'HR Admin').length;
    const totalManagers = employees.filter((e) => e._roleType === 'Manager').length;
    const totalCoordinators = employees.filter((e) => e._roleType === 'Coordinator Head' || e._roleType === 'Coordinator').length;
    const totalEmployees = employees.filter((e) => e._roleType === 'Employee').length;

    const renderMembersTable = (records) => (
        <div className="avg-table-wrap overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-[820px]">
                <thead>
                    <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                        <th className="px-5 py-3 font-bold whitespace-nowrap">Member Details</th>
                        <th className="px-5 py-3 font-bold whitespace-nowrap">Role &amp; Designation</th>
                        <th className="px-5 py-3 font-bold whitespace-nowrap">Department</th>
                        <th className="px-5 py-3 font-bold whitespace-nowrap">Compensation</th>
                        <th className="px-5 py-3 font-bold text-center whitespace-nowrap">Status</th>
                        <th className="px-5 py-3 font-bold text-right whitespace-nowrap">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {records.map((emp, i) => (
                        <tr key={emp._uid || i} className="transition-colors group hover:bg-slate-50/60">
                            <td className="px-5 py-3.5">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center font-bold text-xs shrink-0 border border-slate-200 overflow-hidden text-slate-600 shadow-sm">
                                        {emp.profile_photo ? (
                                            <img src={emp.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                                        ) : (
                                            <>{emp.first_name?.charAt(0)}{emp.last_name?.charAt(0)}</>
                                        )}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{emp.first_name} {emp.last_name}</p>
                                        <span className="inline-block mt-0.5 text-[10px] font-mono font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                                            {emp._displayId}
                                        </span>
                                    </div>
                                </div>
                            </td>
                            <td className="px-5 py-3.5 min-w-0">
                                <div className="mb-1">
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider border ${emp._roleColor}`}>
                                        {emp._roleType}
                                    </span>
                                </div>
                                <p className="text-xs font-bold text-slate-700 truncate">{emp.designation || 'Not Assigned'}</p>
                            </td>
                            <td className="px-5 py-3.5 min-w-0">
                                <p className="text-xs font-semibold text-slate-700 truncate">{emp.department || 'Not Assigned'}</p>
                                <p className="text-[10px] text-slate-500 mt-0.5 truncate">Reports to: {emp._manager}</p>
                            </td>
                            <td className="px-5 py-3.5">
                                <p className="text-xs font-bold text-green-700 flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                                    {formatCurrency(emp.basic_salary)}
                                    <span className="text-[9px] font-medium text-slate-400 uppercase">Basic</span>
                                </p>
                                <p className="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">
                                    Joined: {formatDate(emp._joining)}
                                </p>
                            </td>
                            <td className="px-5 py-3.5 text-center">
                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${getStatusBadgeClasses(emp.status)}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${getStatusDotClass(emp.status)}`}></span>
                                    {emp.status}
                                </span>
                            </td>
                            <td className="px-5 py-3.5 text-right">
                                <div className="flex gap-1 justify-end">
                                    <button
                                        type="button"
                                        onClick={() => handleViewAssets(emp)}
                                        className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-teal-600 transition-colors rounded-lg hover:bg-teal-50"
                                        title="View Assigned Assets"
                                    >
                                        <FaLaptop className="text-xs" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleViewDossier(emp)}
                                        className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-[#f77704] transition-colors rounded-lg hover:bg-orange-50"
                                        title="View Detailed Dossier"
                                    >
                                        <FaUser className="text-xs" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleViewAttendance(emp)}
                                        className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-[#0437cc] transition-colors rounded-lg hover:bg-blue-50"
                                        title="View Attendance & Login History"
                                    >
                                        <FaHistory className="text-xs" />
                                    </button>
                                </div>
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
                                <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">
                                    {coord.first_name} {coord.last_name}
                                </p>
                                <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 border border-indigo-200">
                                    Coordinator
                                </span>
                                {!coord._synthetic && (
                                    <>
                                        <span className="text-[10px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                            {coord._displayId}
                                        </span>
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${getStatusBadgeClasses(coord.status)}`}>
                                            <span className={`w-1.5 h-1.5 rounded-full ${getStatusDotClass(coord.status)}`}></span>
                                            {coord.status}
                                        </span>
                                    </>
                                )}
                            </div>
                            <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                {coordNode.employees.length} {coordNode.employees.length === 1 ? 'Employee' : 'Employees'} assigned
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {!coord._synthetic && (
                            <>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleViewDossier(coord); }}
                                    className="avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:text-[#f77704] hover:border-orange-200 transition-colors"
                                    title="View Coordinator Dossier"
                                >
                                    <FaUser className="text-[9px]" /> Dossier
                                </button>
                                <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); handleViewAttendance(coord); }}
                                    className="avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[10px] font-bold text-[#0437cc] hover:bg-blue-50 transition-colors"
                                    title="View Coordinator Attendance Logs"
                                >
                                    <FaHistory className="text-[9px]" /> Attendance Logs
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
                            renderMembersTable(coordNode.employees)
                        )}
                    </div>
                )}
            </div>
        );
    };

    if (isLoading) {
        return (
            <div className="space-y-5 sm:space-y-6 pb-10 w-full overflow-hidden relative animate-pulse">
                <div className="avg-panel bg-white p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100 h-28"></div>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="avg-panel bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 h-24"></div>
                    ))}
                </div>
                <div className="avg-panel bg-white rounded-2xl shadow-sm border border-slate-100 h-[400px]"></div>
            </div>
        );
    }

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 w-full overflow-hidden relative">
            {fullScreenImage && (
                <div
                    className="fixed inset-0 z-[200] flex items-center justify-center bg-[#010a1f]/95 backdrop-blur-md p-4 animate-in fade-in duration-200"
                    onClick={() => setFullScreenImage(null)}
                >
                    <button aria-label="Close"
                        onClick={() => setFullScreenImage(null)}
                        className="avg-action absolute top-4 right-4 sm:top-6 sm:right-6 w-10 h-10 flex items-center justify-center text-white/80 hover:text-white transition-colors bg-white/10 hover:bg-white/20 rounded-full backdrop-blur-sm"
                    >
                        <FaTimes className="text-lg" />
                    </button>
                    <img
                        src={fullScreenImage}
                        alt="Expanded Asset"
                        className="max-w-full max-h-[90vh] object-contain rounded-2xl shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            )}

            {isAssetModalOpen && selectedEmpForAssets && (
                <div className="avg-dialog-overlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-md overflow-y-auto">
                    <div role="dialog" aria-labelledby="superadminemployeemanagementcom-dialog-1" className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col my-auto max-h-[90vh]">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-500 via-emerald-500 to-[#0437cc]"></div>
                        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-teal-50 to-emerald-50/40 shrink-0 sticky top-0 z-10">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-teal-100">
                                    <FaLaptop className="text-teal-600 text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <h2 id="superadminemployeemanagementcom-dialog-1" className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Assigned Company Assets</h2>
                                    <p className="text-[10px] text-slate-500 font-medium truncate">
                                        {selectedEmpForAssets.first_name} {selectedEmpForAssets.last_name} • <span className="text-[#0437cc] font-mono font-bold">{selectedEmpForAssets._displayId}</span>
                                    </p>
                                </div>
                            </div>
                            <button aria-label="Close" onClick={() => setIsAssetModalOpen(false)} className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                <FaTimes className="text-sm" />
                            </button>
                        </div>

                        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 bg-white">
                            {loadingAssets ? (
                                <div className="py-16 text-center flex flex-col items-center justify-center">
                                    <div className="w-10 h-10 border-[3px] border-teal-500/20 border-t-teal-500 rounded-full animate-spin mb-3"></div>
                                    <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Loading assets…</p>
                                </div>
                            ) : empAssets.length === 0 ? (
                                <div className="py-16 text-center flex flex-col items-center justify-center">
                                    <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mb-3">
                                        <FaBox className="text-xl text-slate-300" />
                                    </div>
                                    <p className="text-xs sm:text-sm font-semibold text-slate-400">No assets have been declared or assigned.</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                                    {empAssets.map((asset, idx) => (
                                        <div key={idx} className="bg-gradient-to-br from-slate-50 to-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col shadow-sm">
                                            <div className="flex items-center gap-3 mb-4 pb-3 border-b border-slate-200">
                                                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-lg border ${getAssetIconBg(asset.asset_type)}`}>
                                                    {getAssetIcon(asset.asset_type)}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <h3 className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{asset.brand_model}</h3>
                                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mt-0.5">{asset.asset_type}</p>
                                                </div>
                                            </div>
                                            {asset.parsedPhotos?.length > 0 && (
                                                <div className="flex gap-2 overflow-x-auto custom-scrollbar pb-3 mb-3 border-b border-slate-100">
                                                    {asset.parsedPhotos.map((photo, pIdx) => (
                                                        <div key={pIdx} onClick={() => setFullScreenImage(photo)} className="w-16 h-16 rounded-xl border border-slate-200 overflow-hidden shrink-0 cursor-pointer relative group">
                                                            <img src={photo} alt="Asset" className="w-full h-full object-cover" />
                                                            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                                <FaEye className="text-white text-sm" />
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                            <div className="space-y-2 text-xs">
                                                <div className="flex justify-between"><span className="text-slate-400 font-bold uppercase text-[10px]">Serial</span><span className="font-mono font-bold text-[#0437cc]">{asset.serial_number}</span></div>
                                                <div className="flex justify-between"><span className="text-slate-400 font-bold uppercase text-[10px]">Received</span><span className="font-semibold text-slate-700">{formatDate(asset.assigned_date)}</span></div>
                                                <div className="flex justify-between"><span className="text-slate-400 font-bold uppercase text-[10px]">Condition</span><span className="font-bold text-teal-700">{asset.condition}</span></div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {isAttendanceModalOpen && selectedEmp && (
                <div className="avg-dialog-overlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-md overflow-y-auto">
                    <div role="dialog" aria-labelledby="superadminemployeemanagementcom-dialog-2" className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col my-auto max-h-[90vh]">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>
                        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50/40 shrink-0 sticky top-0 z-10">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100">
                                    <FaHistory className="text-[#0437cc] text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h2 id="superadminemployeemanagementcom-dialog-2" className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Attendance Logs</h2>
                                        <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase border ${selectedEmp._roleColor}`}>
                                            {selectedEmp._roleType}
                                        </span>
                                    </div>
                                    <p className="text-[10px] text-slate-500 font-medium truncate">
                                        {selectedEmp.first_name} {selectedEmp.last_name} • <span className="text-[#0437cc] font-mono font-bold">{selectedEmp._displayId}</span>
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                                <Button variant="outline" icon={FaDownload} onClick={handleExportExcel} className="avg-action border-[#0437cc] text-[#0437cc] hover:bg-[#0437cc] hover:text-white text-[11px] py-1.5 px-3 rounded-lg hidden sm:flex">
                                    Export CSV
                                </Button>
                                <button aria-label="Close" onClick={() => setIsAttendanceModalOpen(false)} className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                    <FaTimes className="text-sm" />
                                </button>
                            </div>
                        </div>

                        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 bg-white">
                            {loadingAttendance ? (
                                <div className="py-16 text-center flex flex-col items-center justify-center">
                                    <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mb-3"></div>
                                    <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Loading attendance logs…</p>
                                </div>
                            ) : groupedHistory.length === 0 ? (
                                <div className="py-16 text-center flex flex-col items-center justify-center">
                                    <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mb-3 border border-slate-100">
                                        <FaClock className="text-xl text-slate-300" />
                                    </div>
                                    <p className="text-xs sm:text-sm font-semibold text-slate-400">No attendance records found for this user.</p>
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
                                            {groupedHistory.map((group, i) => (
                                                <React.Fragment key={i}>
                                                    <tr className="hover:bg-slate-50/60 transition-colors cursor-pointer" onClick={() => toggleAccordion(group.dateStr)}>
                                                        <td className="px-5 py-3.5">
                                                            <p className="text-xs font-bold text-[#010a1f]">{formatDate(group.date)}</p>
                                                            {group.sessions.length > 1 && (
                                                                <span className="text-[9px] text-[#0437cc] font-bold bg-blue-50 px-1.5 py-0.5 rounded mt-0.5 inline-block border border-blue-100">
                                                                    {group.sessions.length} Sessions
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-5 py-3.5">
                                                            <p className="text-xs font-semibold text-slate-700">{formatTime(group.first_clock_in)}</p>
                                                            {group.late_minutes > 0 && (
                                                                <span className="inline-flex items-center gap-1 text-[9px] text-red-600 font-bold mt-1 bg-red-50 px-1.5 py-0.5 rounded border border-red-100">
                                                                    <FaExclamationTriangle className="text-[7px]" /> Late {group.late_minutes}m
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">
                                                            {group.is_working ? (
                                                                <span className="text-green-600 inline-flex items-center gap-1">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
                                                                    Working...
                                                                </span>
                                                            ) : formatTime(group.last_clock_out)}
                                                        </td>
                                                        <td className="px-5 py-3.5 text-xs font-bold text-[#0437cc] tabular-nums">{group.total_hours_sum || (group.is_working ? 'In Progress' : '—')}</td>
                                                        <td className="px-5 py-3.5 text-center">
                                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${group.status === 'Present' ? 'text-teal-700 bg-teal-50 border-teal-200' : group.status?.includes('Pending') ? 'text-orange-700 bg-orange-50 border-orange-200' : 'text-red-700 bg-red-50 border-red-200'}`}>
                                                                {group.status}
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-right">
                                                            <button className={`avg-action w-7 h-7 rounded-lg inline-flex items-center justify-center ${expandedDates.includes(group.dateStr) ? 'bg-[#0437cc] text-white' : 'bg-slate-50 text-slate-400'}`}>
                                                                {expandedDates.includes(group.dateStr) ? <FaChevronUp size={9} /> : <FaChevronDown size={9} />}
                                                            </button>
                                                        </td>
                                                    </tr>
                                                    {expandedDates.includes(group.dateStr) && (
                                                        <tr>
                                                            <td colSpan="6" className="bg-slate-50/70 px-5 py-4">
                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                                    {group.sessions.map((session, idx) => (
                                                                        <div key={idx} className="avg-panel bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                                                                            <div className="grid grid-cols-2 gap-3 text-xs">
                                                                                <div>
                                                                                    <p className="text-[9px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><FaSignInAlt className="text-green-500" /> In</p>
                                                                                    <p className="font-bold text-slate-700">{formatTime(session.clock_in)}</p>
                                                                                    <p className="text-[10px] text-slate-500 truncate mt-1" title={session.clock_in_location || session.location_in}><FaMapMarkerAlt className="inline mr-1" />{session.clock_in_location || session.location_in || 'No Location'}</p>
                                                                                    <p className="text-[10px] text-slate-500 truncate mt-0.5"><FaDesktop className="inline mr-1" />{session.clock_in_device || session.device_in || 'No Device'}</p>
                                                                                </div>
                                                                                <div className="border-l border-slate-100 pl-3">
                                                                                    <p className="text-[9px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><FaSignOutAlt className="text-red-400" /> Out</p>
                                                                                    <p className="font-bold text-slate-700">{session.clock_out ? formatTime(session.clock_out) : 'Working'}</p>
                                                                                    {session.clock_out && (
                                                                                        <>
                                                                                            <p className="text-[10px] text-slate-500 truncate mt-1" title={session.clock_out_location || session.location_out}><FaMapMarkerAlt className="inline mr-1" />{session.clock_out_location || session.location_out || 'No Location'}</p>
                                                                                            <p className="text-[10px] text-slate-500 truncate mt-0.5"><FaDesktop className="inline mr-1" />{session.clock_out_device || session.device_out || 'No Device'}</p>
                                                                                        </>
                                                                                    )}
                                                                                </div>
                                                                            </div>

                                                                            {session.late_reason && (
                                                                                <div className="bg-orange-50/70 border border-orange-100 rounded-lg p-2.5 text-[11px] text-orange-900">
                                                                                    <span className="text-[9px] font-bold uppercase tracking-wider text-orange-700 block mb-0.5">Late Reason</span>
                                                                                    &quot;{session.late_reason}&quot;
                                                                                </div>
                                                                            )}

                                                                            {session.eod_update && (
                                                                                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-700">
                                                                                    <span className="text-[9px] font-bold uppercase tracking-wider text-[#0437cc] flex items-center gap-1 mb-0.5">
                                                                                        <FaTasks className="text-[9px]" /> EOD Report
                                                                                    </span>
                                                                                    <p className="whitespace-pre-wrap">{session.eod_update}</p>
                                                                                </div>
                                                                            )}

                                                                            {session.status?.includes('Pending') && !selectedEmp._isCoordinator && (
                                                                                <div className="pt-2 border-t border-slate-100 flex justify-end">
                                                                                    <button
                                                                                        onClick={(e) => { e.stopPropagation(); handleApproveAttendance(session.id); }}
                                                                                        disabled={approvingId === session.id}
                                                                                        className="avg-action inline-flex items-center gap-1.5 text-[10px] font-bold bg-[#f77704] text-white px-3 py-1.5 rounded-lg"
                                                                                    >
                                                                                        <FaCheckCircle className="text-[9px]" />
                                                                                        {approvingId === session.id ? 'Approving...' : 'Approve Late In'}
                                                                                    </button>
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

            {isDossierModalOpen && viewEmployee && (
                <div className="avg-dialog-overlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#010a1f]/70 backdrop-blur-md overflow-y-auto">
                    <div role="dialog" aria-labelledby="superadminemployeemanagementcom-dialog-3" className="avg-dialog relative bg-white rounded-3xl shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col my-auto max-h-[90vh]">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>
                        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-blue-50 to-indigo-50/40 shrink-0 sticky top-0 z-10">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100">
                                    <FaUser className="text-[#0437cc] text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <h2 id="superadminemployeemanagementcom-dialog-3" className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Member Dossier</h2>
                                    <p className="text-[10px] text-slate-500 font-medium truncate">{viewEmployee._roleType}</p>
                                </div>
                            </div>
                            <button aria-label="Close" onClick={() => setIsDossierModalOpen(false)} className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                <FaTimes className="text-sm" />
                            </button>
                        </div>

                        <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-5">
                            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50/50 border border-blue-100">
                                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white font-black text-2xl shrink-0 overflow-hidden">
                                    {viewEmployee.profile_photo ? (
                                        <img src={viewEmployee.profile_photo} alt="Profile" className="w-full h-full object-cover" />
                                    ) : (
                                        <>{viewEmployee.first_name?.charAt(0)}{viewEmployee.last_name?.charAt(0)}</>
                                    )}
                                </div>
                                <div className="min-w-0 text-center sm:text-left flex-1">
                                    <h3 className="text-lg sm:text-xl font-bold text-[#010a1f] truncate">{viewEmployee.first_name} {viewEmployee.last_name}</h3>
                                    <span className="inline-block mt-1 text-[10px] font-mono font-bold text-[#0437cc] bg-white border border-blue-200 px-2 py-0.5 rounded-md">
                                        {viewEmployee._displayId}
                                    </span>
                                    <p className="text-xs sm:text-sm text-slate-500 mt-1 truncate">{viewEmployee.designation || 'Not Assigned'} — {viewEmployee.department || 'Not Assigned'}</p>
                                </div>
                                <div className="bg-gradient-to-br from-[#0437cc] to-[#1f56d6] rounded-2xl px-5 py-3 text-center text-white shrink-0">
                                    <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">Net Monthly Pay</p>
                                    <p className="text-lg font-black tabular-nums">
                                        {formatCurrency(
                                            (parseNum(viewEmployee.basic_salary) + parseNum(viewEmployee.hra) + parseNum(viewEmployee.conveyance) + parseNum(viewEmployee.medical) + parseNum(viewEmployee.special_allowance) + parseNum(viewEmployee.other_allowances)) -
                                            (parseNum(viewEmployee.epf) + parseNum(viewEmployee.esi) + parseNum(viewEmployee.health_insurance) + parseNum(viewEmployee.pt) + parseNum(viewEmployee.tds) + parseNum(viewEmployee.leaves))
                                        )}
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {[
                                    { label: 'Company & Branch', value: `${viewEmployee.company || 'N/A'} — ${viewEmployee.branch || 'N/A'}` },
                                    { label: 'Location & Shift', value: `${viewEmployee.location || 'N/A'} (${viewEmployee.shift || 'N/A'})` },
                                    { label: 'Email', value: viewEmployee.email },
                                    { label: 'Phone', value: viewEmployee.phone || 'N/A' },
                                    { label: 'UAN NO', value: viewEmployee.uan_no || 'N/A' },
                                    { label: 'Reports To', value: viewEmployee._manager || 'N/A' }
                                ].map((item, i) => (
                                    <div key={i} className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 min-w-0">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{item.label}</p>
                                        <p className="text-xs sm:text-sm font-semibold text-slate-700 truncate">{item.value}</p>
                                    </div>
                                ))}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-4 space-y-2">
                                    <p className="text-xs font-bold text-purple-800 uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-purple-100">
                                        <FaUniversity /> Bank Information
                                    </p>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Bank Name</span><span className="font-bold text-slate-700">{viewEmployee.bank_name || 'N/A'}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Account Holder</span><span className="font-bold text-slate-700">{viewEmployee.account_holder || 'N/A'}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Account No</span><span className="font-mono font-bold text-slate-700">{viewEmployee.account_number || 'N/A'}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">IFSC Code</span><span className="font-mono font-bold text-slate-700">{viewEmployee.ifsc || 'N/A'}</span></div>
                                </div>

                                <div className="bg-red-50/50 border border-red-100 rounded-2xl p-4 space-y-2">
                                    <p className="text-xs font-bold text-red-800 uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-red-100">
                                        <FaPhoneAlt /> Emergency Contact
                                    </p>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Contact Name</span><span className="font-bold text-slate-700">{viewEmployee.emergency_name || 'N/A'}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Relationship</span><span className="font-bold text-slate-700">{viewEmployee.emergency_relationship || 'N/A'}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Phone No</span><span className="font-mono font-bold text-slate-700">{viewEmployee.emergency_phone || 'N/A'}</span></div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="bg-green-50/60 border border-green-100 rounded-2xl p-4 space-y-2">
                                    <p className="text-xs font-bold text-green-800 uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-green-100">
                                        <FaPlusCircle /> Earnings
                                    </p>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">CTC (Annual)</span><span className="font-bold text-[#0437cc]">{formatCurrency(viewEmployee.ctc)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Basic Salary</span><span className="font-bold text-slate-700">{formatCurrency(viewEmployee.basic_salary)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">HRA</span><span className="font-bold text-slate-700">{formatCurrency(viewEmployee.hra)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Conveyance</span><span className="font-bold text-slate-700">{formatCurrency(viewEmployee.conveyance)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Medical</span><span className="font-bold text-slate-700">{formatCurrency(viewEmployee.medical)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Special Allowance</span><span className="font-bold text-slate-700">{formatCurrency(viewEmployee.special_allowance)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Other Allowances</span><span className="font-bold text-slate-700">{formatCurrency(viewEmployee.other_allowances)}</span></div>
                                </div>

                                <div className="bg-red-50/60 border border-red-100 rounded-2xl p-4 space-y-2">
                                    <p className="text-xs font-bold text-red-700 uppercase tracking-wider flex items-center gap-2 pb-2 border-b border-red-100">
                                        <FaMinusCircle /> Deductions
                                    </p>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">EPF</span><span className="font-bold text-red-600">{formatCurrency(viewEmployee.epf)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">ESI</span><span className="font-bold text-red-600">{formatCurrency(viewEmployee.esi)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Health Insurance</span><span className="font-bold text-red-600">{formatCurrency(viewEmployee.health_insurance)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Professional Tax</span><span className="font-bold text-red-600">{formatCurrency(viewEmployee.pt)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">TDS</span><span className="font-bold text-red-600">{formatCurrency(viewEmployee.tds)}</span></div>
                                    <div className="flex justify-between text-xs"><span className="text-slate-500">Leaves</span><span className="font-bold text-red-600">{formatCurrency(viewEmployee.leaves)}</span></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="avg-page-header relative bg-white/90 backdrop-blur-xl p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-lg shadow-[#0437cc]/25 shrink-0">
                            <FaUsers className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">Master Directory</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Employee Management</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Company → Branch → Coordinator Head → Coordinator → Employees hierarchy
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto shrink-0">
                        <Button
                            variant="outline"
                            icon={FaFilter}
                            onClick={fetchEmployees}
                            className="avg-action w-full sm:w-auto border-slate-200 text-slate-600 hover:bg-slate-50 text-xs sm:text-sm py-2 rounded-xl"
                        >
                            Refresh
                        </Button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                {[
                    { label: 'Total Records', count: employees.length, icon: FaUsers, gradient: 'from-[#0437cc] to-[#1f56d6]', glow: 'shadow-[#0437cc]/25' },
                    { label: 'HR Admins', count: totalHR, icon: FaIdBadge, gradient: 'from-purple-500 to-indigo-500', glow: 'shadow-purple-500/25' },
                    { label: 'Managers', count: totalManagers, icon: FaBriefcase, gradient: 'from-[#f77704] to-orange-500', glow: 'shadow-orange-500/25' },
                    { label: 'Coordinators', count: totalCoordinators, icon: FaCrown, gradient: 'from-amber-500 to-orange-500', glow: 'shadow-amber-500/25' },
                    { label: 'Employees', count: totalEmployees, icon: FaUser, gradient: 'from-teal-500 to-emerald-500', glow: 'shadow-teal-500/25' }
                ].map((stat, i) => {
                    const Icon = stat.icon;
                    return (
                        <div key={i} className={`avg-panel group relative bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between overflow-hidden transition-all duration-300 hover:shadow-md ${i === 4 ? 'col-span-2 sm:col-span-1' : ''}`}>
                            <div className="relative min-w-0 pr-2">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 truncate">{stat.label}</p>
                                <p className="text-xl sm:text-2xl font-black text-[#010a1f] tracking-tight tabular-nums">{stat.count}</p>
                            </div>
                            <div className={`relative shrink-0 w-10 h-10 rounded-2xl bg-gradient-to-br ${stat.gradient} flex items-center justify-center text-white shadow-md ${stat.glow}`}>
                                <Icon className="text-sm" />
                            </div>
                        </div>
                    );
                })}
            </div>

            {apiError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <FaTimes className="text-red-500 shrink-0" />
                    {apiError}
                </div>
            )}

            <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
                <div className="p-5 border-b border-slate-100 space-y-4 bg-slate-50/40">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                                <FaBriefcase className="text-sm" />
                            </span>
                            <div className="min-w-0">
                                <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Master Organizational Directory</h2>
                                <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                                    Showing {filteredEmployees.length} of {employees.length} records across {groupedEmployees.length} {groupedEmployees.length === 1 ? 'company' : 'companies'}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    className="avg-action inline-flex items-center gap-1.5 text-xs font-bold text-red-600 hover:bg-red-50 px-3 py-2 rounded-xl border border-red-200 bg-white transition-colors"
                                >
                                    <FaTimes className="text-[10px]" /> Clear Filters
                                </button>
                            )}
                            {groupedEmployees.length > 0 && (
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
                        <div className="relative">
                            <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search name, ID…"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium focus:outline-none focus:border-[#0437cc] focus:ring-2 focus:ring-[#0437cc]/20 bg-white"
                            />
                        </div>

                        <select
                            value={roleFilter}
                            onChange={(e) => setRoleFilter(e.target.value)}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Roles</option>
                            <option value="HR Admin">HR Admin</option>
                            <option value="Manager">Manager</option>
                            <option value="Coordinator Head">Coordinator Head</option>
                            <option value="Coordinator">Coordinator</option>
                            <option value="Employee">Employee</option>
                        </select>

                        <select
                            value={companyFilter}
                            onChange={(e) => {
                                setCompanyFilter(e.target.value);
                                setBranchFilter('All');
                                setCoordHeadFilter('All');
                                setCoordFilter('All');
                            }}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Companies</option>
                            {companyOptions.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>

                        <select
                            value={branchFilter}
                            onChange={(e) => {
                                setBranchFilter(e.target.value);
                                setCoordHeadFilter('All');
                                setCoordFilter('All');
                            }}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Branches</option>
                            {branchOptions.map((b) => (
                                <option key={b} value={b}>{b}</option>
                            ))}
                        </select>

                        <select
                            value={coordHeadFilter}
                            onChange={(e) => {
                                setCoordHeadFilter(e.target.value);
                                setCoordFilter('All');
                            }}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Coord. Heads</option>
                            {coordHeadOptions.map((h) => (
                                <option key={h.id} value={h.id}>
                                    {h.first_name} {h.last_name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={coordFilter}
                            onChange={(e) => setCoordFilter(e.target.value)}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Coordinators</option>
                            {coordOptions.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.first_name} {c.last_name}
                                </option>
                            ))}
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="px-3 py-2.5 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium outline-none focus:border-[#0437cc] bg-white cursor-pointer"
                        >
                            <option value="All">All Statuses</option>
                            <option value="Active">Active</option>
                            <option value="Pending Activation">Pending Activation</option>
                            <option value="Suspended">Suspended</option>
                            <option value="Inactive">Inactive</option>
                        </select>
                    </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                    {groupedEmployees.length === 0 ? (
                        <div className="p-12 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-3">
                                <FaUsers className="text-xl text-slate-300" />
                            </div>
                            <p className="text-xs sm:text-sm font-semibold text-slate-400">
                                {hasActiveFilters ? 'No members match your filter criteria.' : 'No records found in the organizational system.'}
                            </p>
                        </div>
                    ) : (
                        groupedEmployees.map((companyGroup) => {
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

                                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                            {companyGroup.headCount > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                                    Heads: {companyGroup.headCount}
                                                </span>
                                            )}
                                            {companyGroup.coordCount > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                    Coords: {companyGroup.coordCount}
                                                </span>
                                            )}
                                            {companyGroup.empCount > 0 && (
                                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-200">
                                                    Employees: {companyGroup.empCount}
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
                                                                {branchGroup.headCount > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-100">
                                                                        {branchGroup.headCount} Head
                                                                    </span>
                                                                )}
                                                                {branchGroup.coordCount > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">
                                                                        {branchGroup.coordCount} Coord
                                                                    </span>
                                                                )}
                                                                {branchGroup.empCount > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-100">
                                                                        {branchGroup.empCount} Emp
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
                                                                                                <>
                                                                                                    <span className="text-[10px] font-mono font-bold text-slate-600 bg-white border border-slate-200 px-1.5 py-0.5 rounded">
                                                                                                        {head._displayId}
                                                                                                    </span>
                                                                                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${getStatusBadgeClasses(head.status)}`}>
                                                                                                        <span className={`w-1.5 h-1.5 rounded-full ${getStatusDotClass(head.status)}`}></span>
                                                                                                        {head.status}
                                                                                                    </span>
                                                                                                </>
                                                                                            )}
                                                                                        </div>
                                                                                        <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                                                                                            {headNode.coordinators.length} {headNode.coordinators.length === 1 ? 'Coordinator' : 'Coordinators'} • {totalUnderHead} {totalUnderHead === 1 ? 'Employee' : 'Employees'}
                                                                                        </p>
                                                                                    </div>
                                                                                </div>

                                                                                <div className="flex items-center gap-1.5 shrink-0">
                                                                                    {!head._synthetic && (
                                                                                        <>
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={(e) => { e.stopPropagation(); handleViewDossier(head); }}
                                                                                                className="avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-600 hover:text-[#f77704] hover:border-orange-200 transition-colors"
                                                                                                title="View Head Dossier"
                                                                                            >
                                                                                                <FaUser className="text-[9px]" /> Dossier
                                                                                            </button>
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={(e) => { e.stopPropagation(); handleViewAttendance(head); }}
                                                                                                className="avg-action inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[10px] font-bold text-[#0437cc] hover:bg-blue-50 transition-colors"
                                                                                                title="View Head Attendance Logs"
                                                                                            >
                                                                                                <FaHistory className="text-[9px]" /> Attendance Logs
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
                                                                                    {headNode.coordinators.map((coordNode) => renderCoordinatorAccordion(coordNode))}

                                                                                    {headNode.directEmployees.length > 0 && (
                                                                                        <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                                                                Direct Employees Under {head.first_name} ({headNode.directEmployees.length})
                                                                                            </div>
                                                                                            {renderMembersTable(headNode.directEmployees)}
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

                                                                {branchGroup.standaloneCoordinators.map((coordNode) => renderCoordinatorAccordion(coordNode))}

                                                                {branchGroup.generalStaff.length > 0 && (
                                                                    <div className="avg-panel border border-slate-200 rounded-xl overflow-hidden bg-white">
                                                                        {(branchGroup.coordinatorHeads.length > 0 || branchGroup.standaloneCoordinators.length > 0) && (
                                                                            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                                                                                Other Branch Members ({branchGroup.generalStaff.length})
                                                                            </div>
                                                                        )}
                                                                        {renderMembersTable(branchGroup.generalStaff)}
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

export default SuperAdminEmployeeManagementCom;