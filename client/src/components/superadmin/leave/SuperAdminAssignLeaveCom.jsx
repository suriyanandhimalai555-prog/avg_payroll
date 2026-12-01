import { LeavePaymentBadge, LeavePaymentSelect } from '../../leave/LeavePayment';
import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
    FaUserShield, FaPlaneDeparture, FaBuilding,
    FaCalendarCheck, FaCheckCircle, FaTimesCircle, FaPaperPlane,
    FaInfoCircle, FaSearch, FaListUl, FaUsers,
    FaChevronDown, FaChevronUp, FaCodeBranch
} from 'react-icons/fa';
import Button from '../../common/Button';
import Select from '../../common/Select';
import Input from '../../common/Input';
import { useAuth } from '../../../context/AuthContext';

const FieldWrapper = ({ error, children }) => (
    <div className="flex flex-col gap-1 w-full min-w-0">
        {children}
        {error && (
            <span className="text-red-500 text-[10px] sm:text-xs font-semibold flex items-center gap-1.5 pl-1 animate-in fade-in">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0"></span>
                {error}
            </span>
        )}
    </div>
);

const getAuthConfig = () => ({
    headers: {
        'Content-Type': 'application/json',
        ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
    }
});

const SuperAdminAssignLeaveCom = () => {
    const { user } = useAuth();

    const INITIAL_FORM_STATE = {
        companyId: '',
        branchId: '',
        departmentId: '',
        employeeId: '',
        leaveType: '',
        paid_status: '',
        fromDate: '',
        toDate: '',
        reason: 'Leave assigned manually by Super Admin.',
    };

    const [formData, setFormData] = useState(INITIAL_FORM_STATE);
    const [loading, setLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState({});
    const [successMsg, setSuccessMsg] = useState('');
    const [apiError, setApiError] = useState('');
    const [searchTerm, setSearchTerm] = useState('');

    const [companies, setCompanies] = useState([]);
    const [branches, setBranches] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [assignedHistory, setAssignedHistory] = useState([]);

    const [expandedCompanies, setExpandedCompanies] = useState({});
    const [expandedBranches, setExpandedBranches] = useState({});

    const standardLeaveTypes = [
        'Casual Leave',
        'Sick Leave',
    ];

    const fetchInitialData = async () => {
        setLoading(true);
        try {
            const [compRes, branchRes, deptRes, empRes, histRes] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-company-profile`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-branches`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-departments`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/sa-employees`, getAuthConfig()).catch(() => ({ data: [] })),
                axios.get(`${import.meta.env.VITE_API_URL}/api/leave/all`, getAuthConfig()).catch(() => ({ data: [] }))
            ]);

            const companyData = compRes.data || [];
            const branchData = branchRes.data || [];
            const deptData = deptRes.data || [];
            const rawEmployees = empRes.data || [];

            const empLookup = new Map();
            const empData = rawEmployees.map(e => {
                if (e.employee_id) empLookup.set(String(e.employee_id), e);
                const c = companyData.find(comp => comp.company_name === e.company);
                const b = branchData.find(br => br.branch_name === e.branch);
                const d = deptData.find(dp => dp.department_name === e.department);

                return {
                    id: e.id,
                    employee_id: e.employee_id,
                    name: `${e.first_name} ${e.last_name}`,
                    company_id: c ? c.id : null,
                    branch_id: b ? b.id : null,
                    department_id: d ? d.id : null
                };
            });

            setCompanies(companyData);
            setBranches(branchData);
            setDepartments(deptData);
            setEmployees(empData);

            if (histRes.data) {
                const adminAssigned = histRes.data
                    .filter(req => req.reason && req.reason.includes('Super Admin'))
                    .map(req => {
                        const empInfo = empLookup.get(String(req.employee_id)) || {};
                        return {
                            id: req.id,
                            emp_name: `${req.first_name || empInfo.first_name || ''} ${req.last_name || empInfo.last_name || ''}`.trim() || 'Employee',
                            emp_id: req.employee_id,
                            company: req.company || empInfo.company || 'Unassigned Company',
                            branch: req.branch || empInfo.branch || 'Unassigned Branch',
                            leave_type: req.leave_type,
                            paid_status: req.paid_status,
                            dates: `${new Date(req.from_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} to ${new Date(req.to_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`,
                            assigned_by: 'Super Admin',
                            status: req.status
                        };
                    });
                setAssignedHistory(adminAssigned);
            }
        } catch (error) {
            console.error('Error fetching data:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (user && localStorage.getItem('token')) {
            fetchInitialData();
        } else {
            setLoading(false);
        }
    }, [user]);

    const allLeaveTypeOptions = standardLeaveTypes.map(type => ({
        value: type,
        label: type
    }));

    const filteredBranches = branches.filter(b => b.company_id === parseInt(formData.companyId));
    const filteredDepartments = departments.filter(d =>
        (formData.branchId ? d.branch_id === parseInt(formData.branchId) : true) &&
        (formData.companyId ? d.company_id === parseInt(formData.companyId) : true)
    );
    const filteredEmployees = employees.filter(e =>
        (formData.companyId ? e.company_id === parseInt(formData.companyId) : true) &&
        (formData.branchId ? e.branch_id === parseInt(formData.branchId) : true) &&
        (formData.departmentId ? e.department_id === parseInt(formData.departmentId) : true)
    );

    const filteredHistory = useMemo(() => {
        const q = searchTerm.toLowerCase();
        return assignedHistory.filter(h =>
            `${h.emp_name} ${h.emp_id} ${h.company} ${h.branch} ${h.leave_type}`.toLowerCase().includes(q)
        );
    }, [assignedHistory, searchTerm]);

    const groupedHistory = useMemo(() => {
        const companyMap = new Map();

        filteredHistory.forEach(record => {
            const companyName = record.company?.trim() || 'Unassigned Company';
            const branchName = record.branch?.trim() || 'Unassigned Branch';

            if (!companyMap.has(companyName)) {
                companyMap.set(companyName, {
                    companyName,
                    total: 0,
                    branches: new Map()
                });
            }

            const compGroup = companyMap.get(companyName);
            compGroup.total += 1;

            if (!compGroup.branches.has(branchName)) {
                compGroup.branches.set(branchName, {
                    branchKey: `${companyName}::${branchName}`,
                    branchName,
                    total: 0,
                    records: []
                });
            }

            const branchGroup = compGroup.branches.get(branchName);
            branchGroup.total += 1;
            branchGroup.records.push(record);
        });

        return Array.from(companyMap.values())
            .sort((a, b) => a.companyName.localeCompare(b.companyName))
            .map(comp => ({
                ...comp,
                branches: Array.from(comp.branches.values()).sort((a, b) => a.branchName.localeCompare(b.branchName))
            }));
    }, [filteredHistory]);

    useEffect(() => {
        if (groupedHistory.length === 0) return;

        if (searchTerm.trim() !== '') {
            const nextComps = {};
            const nextBranches = {};
            groupedHistory.forEach(c => {
                nextComps[c.companyName] = true;
                c.branches.forEach(b => {
                    nextBranches[b.branchKey] = true;
                });
            });
            setExpandedCompanies(nextComps);
            setExpandedBranches(nextBranches);
        } else {
            const firstComp = groupedHistory[0];
            const firstBranch = firstComp?.branches[0];
            setExpandedCompanies(prev => (Object.keys(prev).length === 0 && firstComp ? { [firstComp.companyName]: true } : prev));
            setExpandedBranches(prev => (Object.keys(prev).length === 0 && firstBranch ? { [firstBranch.branchKey]: true } : prev));
        }
    }, [groupedHistory, searchTerm]);

    const toggleCompany = (companyName) => {
        setExpandedCompanies(prev => ({ ...prev, [companyName]: !prev[companyName] }));
    };

    const toggleBranch = (branchKey) => {
        setExpandedBranches(prev => ({ ...prev, [branchKey]: !prev[branchKey] }));
    };

    const areAllExpanded = useMemo(() => {
        if (groupedHistory.length === 0) return false;
        return groupedHistory.every(
            c => expandedCompanies[c.companyName] && c.branches.every(b => expandedBranches[b.branchKey])
        );
    }, [groupedHistory, expandedCompanies, expandedBranches]);

    const handleToggleAll = () => {
        if (areAllExpanded) {
            setExpandedCompanies({});
            setExpandedBranches({});
        } else {
            const nextComps = {};
            const nextBranches = {};
            groupedHistory.forEach(c => {
                nextComps[c.companyName] = true;
                c.branches.forEach(b => {
                    nextBranches[b.branchKey] = true;
                });
            });
            setExpandedCompanies(nextComps);
            setExpandedBranches(nextBranches);
        }
    };

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        let updates = { [name]: value };

        if (name === 'companyId') {
            updates.branchId = '';
            updates.departmentId = '';
            updates.employeeId = '';
        } else if (name === 'branchId') {
            updates.departmentId = '';
            updates.employeeId = '';
        } else if (name === 'departmentId') {
            updates.employeeId = '';
        }

        setFormData(prev => ({ ...prev, ...updates }));
        if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
        if (apiError) setApiError('');
        if (successMsg) setSuccessMsg('');
    };

    const validateForm = () => {
        let newErrors = {};
        if (!formData.companyId) newErrors.companyId = 'Company is required';
        if (!formData.employeeId) newErrors.employeeId = 'Employee selection is required';
        if (!formData.paid_status) newErrors.paid_status = 'Select a leave payment type';
        if (!formData.leaveType) newErrors.leaveType = 'Leave type is required';
        if (!formData.fromDate) newErrors.fromDate = 'Start date is required';
        if (!formData.toDate) newErrors.toDate = 'End date is required';

        if (formData.fromDate && formData.toDate) {
            if (new Date(formData.toDate) < new Date(formData.fromDate)) {
                newErrors.toDate = 'End date cannot be before start date';
            }
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleAssignLeave = async (e) => {
        e.preventDefault();
        if (!validateForm()) return;

        setIsSubmitting(true);
        setSuccessMsg('');
        setApiError('');

        try {
            const payload = {
                companyId: formData.companyId,
                branchId: formData.branchId,
                departmentId: formData.departmentId,
                employeeId: formData.employeeId,
                leaveType: formData.leaveType,
                paid_status: formData.paid_status,
                fromDate: formData.fromDate,
                toDate: formData.toDate,
                reason: formData.reason
            };

            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/leave/admin-assign`, payload, getAuthConfig());

            let empName = '';
            if (formData.employeeId === 'ALL') {
                empName = `${response.data.count} Employee(s) via Bulk Assign`;
            } else {
                const selectedEmp = employees.find(emp => emp.id === parseInt(formData.employeeId));
                empName = selectedEmp?.name || formData.employeeId;
            }

            setSuccessMsg(`Successfully assigned ${formData.leaveType} to ${empName}.`);
            fetchInitialData();
            setFormData(prev => ({ ...prev, fromDate: '', toDate: '', leaveType: '', paid_status: '', reason: 'Leave assigned manually by Super Admin.' }));
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (error) {
            setApiError(error.response?.data?.message || 'Failed to assign leave. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    if (loading && companies.length === 0) {
        return (
            <div className="space-y-6 pb-10 w-full overflow-hidden animate-pulse">
                <div className="avg-panel bg-white p-6 rounded-2xl border border-slate-100 h-28"></div>
                <div className="avg-panel bg-white p-6 rounded-2xl border border-slate-100 h-96"></div>
            </div>
        );
    }

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 w-full overflow-hidden">
            <style>
                {`
                    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap');
                    .dm-sans-root, .dm-sans-root *:not(code):not(pre):not(.font-mono) {
                        font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    }
                    .custom-scrollbar::-webkit-scrollbar { height: 6px; width: 6px; }
                    .custom-scrollbar::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 4px; }
                    .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
                `}
            </style>

            <div className="avg-panel avg-page-header dm-sans-root relative bg-white p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#f77704]/[0.05] rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="min-w-0">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-orange-50 border border-orange-100 mb-2">
                            <FaUserShield className="text-[9px] text-[#f77704]" />
                            <span className="text-[10px] font-bold text-[#f77704] uppercase tracking-[0.1em]">Admin Override</span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Assign Leave Manually</h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1 truncate">Directly grant and record time-off for employees bypassing standard workflows.</p>
                    </div>
                </div>
            </div>

            {successMsg && (
                <div className="dm-sans-root relative bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 text-green-700 px-4 py-3.5 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-3 overflow-hidden shadow-sm animate-in slide-in-from-top-2">
                    <span className="w-8 h-8 rounded-xl bg-white flex items-center justify-center border border-green-200 shrink-0 shadow-sm">
                        <FaCheckCircle className="text-green-600 text-sm" />
                    </span>
                    <p className="leading-relaxed">{successMsg}</p>
                </div>
            )}

            {apiError && (
                <div className="dm-sans-root relative bg-gradient-to-r from-red-50 to-orange-50 border border-red-200 text-red-700 px-4 py-3.5 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-3 overflow-hidden shadow-sm animate-in slide-in-from-top-2">
                    <span className="w-8 h-8 rounded-xl bg-white flex items-center justify-center border border-red-200 shrink-0 shadow-sm">
                        <FaTimesCircle className="text-red-600 text-sm" />
                    </span>
                    <p className="leading-relaxed">{apiError}</p>
                </div>
            )}

            <form onSubmit={handleAssignLeave} className="dm-sans-root space-y-5 sm:space-y-6">
                <div className="relative bg-gradient-to-br from-[#0437cc]/5 to-blue-50/50 border border-blue-100 rounded-2xl p-4 sm:p-5 flex gap-3 sm:gap-4 items-start shadow-sm overflow-hidden">
                    <div className="absolute -top-8 -right-8 w-32 h-32 bg-[#0437cc]/10 rounded-full blur-3xl pointer-events-none"></div>
                    <span className="relative w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100 mt-0.5">
                        <FaInfoCircle className="text-[#0437cc] text-sm" />
                    </span>
                    <div className="relative min-w-0">
                        <p className="text-sm font-bold text-[#010a1f]">Super Admin Privileges Active</p>
                        <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                            Leaves submitted through this console are <strong className="text-[#0437cc]">instantly approved</strong> and will immediately reflect on the selected employee's attendance dashboard and payroll calculations. You can select "All Employees" to bulk assign a forced company/department leave.
                        </p>
                    </div>
                </div>

                <div className="avg-panel relative bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
                    <div className="absolute -top-20 -right-20 w-64 h-64 bg-[#0437cc]/[0.02] rounded-full blur-[80px] pointer-events-none"></div>

                    <div className="p-5 sm:p-7 border-b border-slate-100 bg-slate-50/30">
                        <div className="flex items-center gap-2 mb-5">
                            <span className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center border border-blue-100 shadow-sm">
                                <FaBuilding className="text-[#0437cc] text-[11px]" />
                            </span>
                            <h3 className="text-sm font-bold text-[#010a1f] uppercase tracking-wider">Step 1: Select Target Audience</h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                            <FieldWrapper error={errors.companyId}>
                                <Select
                                    label="Company *"
                                    name="companyId"
                                    value={formData.companyId}
                                    onChange={handleInputChange}
                                    options={[{ value: '', label: 'Select Company' }, ...companies.map(c => ({ value: c.id, label: c.company_name }))]}
                                />
                            </FieldWrapper>

                            <FieldWrapper>
                                <Select
                                    label="Branch (Optional Filter)"
                                    name="branchId"
                                    value={formData.branchId}
                                    onChange={handleInputChange}
                                    disabled={!formData.companyId}
                                    options={[{ value: '', label: 'All Branches' }, ...filteredBranches.map(b => ({ value: b.id, label: b.branch_name }))]}
                                />
                            </FieldWrapper>

                            <FieldWrapper>
                                <Select
                                    label="Department (Optional Filter)"
                                    name="departmentId"
                                    value={formData.departmentId}
                                    onChange={handleInputChange}
                                    disabled={!formData.companyId}
                                    options={[{ value: '', label: 'All Departments' }, ...filteredDepartments.map(d => ({ value: d.id, label: d.department_name }))]}
                                />
                            </FieldWrapper>

                            <FieldWrapper error={errors.employeeId}>
                                <Select
                                    label="Target Employee(s) *"
                                    name="employeeId"
                                    value={formData.employeeId}
                                    onChange={handleInputChange}
                                    disabled={!formData.companyId}
                                    options={[
                                        { value: '', label: 'Select Target' },
                                        { value: 'ALL', label: '--- ALL EMPLOYEES (Bulk Assign) ---' },
                                        ...filteredEmployees.map(e => ({ value: e.id, label: `${e.name} (${e.employee_id})` }))
                                    ]}
                                />
                            </FieldWrapper>
                        </div>
                    </div>

                    <div className="p-5 sm:p-7 relative z-10">
                        <div className="flex items-center gap-2 mb-5">
                            <span className="w-7 h-7 rounded-lg bg-orange-50 flex items-center justify-center border border-orange-100 shadow-sm">
                                <FaCalendarCheck className="text-[#f77704] text-[11px]" />
                            </span>
                            <h3 className="text-sm font-bold text-[#010a1f] uppercase tracking-wider">Step 2: Leave Configuration</h3>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
                            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                                <div className="sm:col-span-2">
                                    <FieldWrapper error={errors.leaveType}>
                                        <Select
                                            label="Leave Policy Type *"
                                            name="leaveType"
                                            value={formData.leaveType}
                                            onChange={handleInputChange}
                                            options={[
                                                { value: '', label: 'Select Leave Category' },
                                                ...allLeaveTypeOptions
                                            ]}
                                        />
                                    </FieldWrapper>
                                </div>
                                <div className="sm:col-span-2">
                                    <FieldWrapper error={errors.paid_status}>
                                        <LeavePaymentSelect value={formData.paid_status}
                                            onChange={value => handleInputChange({ target: { name: 'paid_status', value } })} />
                                    </FieldWrapper>
                                </div>
                                <FieldWrapper error={errors.fromDate}>
                                    <Input
                                        label="Start Date *"
                                        type="date"
                                        name="fromDate"
                                        value={formData.fromDate}
                                        onChange={handleInputChange}
                                    />
                                </FieldWrapper>
                                <FieldWrapper error={errors.toDate}>
                                    <Input
                                        label="End Date *"
                                        type="date"
                                        name="toDate"
                                        value={formData.toDate}
                                        onChange={handleInputChange}
                                    />
                                </FieldWrapper>
                            </div>

                            <div className="lg:col-span-1 h-full flex flex-col">
                                <FieldWrapper error={errors.reason}>
                                    <div className="flex flex-col gap-1 w-full h-full">
                                        <label className="text-[11px] sm:text-xs font-bold text-[#010a1f] uppercase tracking-wider pl-1">
                                            Admin Justification / Notes
                                        </label>
                                        <textarea
                                            name="reason"
                                            value={formData.reason}
                                            onChange={handleInputChange}
                                            placeholder="Enter reason for manual override..."
                                            className="w-full h-full min-h-[110px] bg-slate-50 border border-slate-200 rounded-xl text-[13px] sm:text-sm font-medium transition-all outline-none p-3.5 focus:border-[#0437cc] focus:ring-2 focus:ring-[#0437cc]/20 focus:bg-white text-[#010a1f] resize-none shadow-inner"
                                        ></textarea>
                                    </div>
                                </FieldWrapper>
                            </div>
                        </div>

                        <div className="pt-6 mt-6 border-t border-slate-100 flex justify-end">
                            <Button
                                type="submit"
                                variant="primary"
                                icon={FaPaperPlane}
                                disabled={isSubmitting}
                                className="avg-action w-full sm:w-auto sm:px-8 shadow-lg shadow-[#0437cc]/25 text-sm py-3 rounded-xl"
                            >
                                {isSubmitting ? 'Processing Assignment...' : (formData.employeeId === 'ALL' ? 'Bulk Assign Leave' : 'Confirm & Assign Leave')}
                            </Button>
                        </div>
                    </div>
                </div>
            </form>

            <div className="avg-panel dm-sans-root bg-white rounded-3xl shadow-[0_8px_30px_-10px_rgba(0,0,0,0.06)] border border-slate-100 overflow-hidden flex flex-col mt-8">
                <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white flex flex-col md:flex-row justify-between md:items-center gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-indigo-50 flex items-center justify-center shrink-0 border border-indigo-100">
                            <FaListUl className="text-indigo-600 text-sm" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="text-base font-bold text-[#010a1f] truncate">Recent Admin Overrides</h2>
                            <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                {filteredHistory.length} {filteredHistory.length === 1 ? 'override' : 'overrides'} across {groupedHistory.length} {groupedHistory.length === 1 ? 'company' : 'companies'}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto shrink-0">
                        <div className="relative w-full sm:w-64">
                            <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search employee, ID, branch..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-4 py-2.5 border border-slate-200 rounded-xl text-[13px] font-medium focus:outline-none focus:border-[#0437cc] focus:ring-2 focus:ring-[#0437cc]/20 bg-white transition-all shadow-sm"
                            />
                        </div>
                        {groupedHistory.length > 0 && (
                            <button
                                type="button"
                                onClick={handleToggleAll}
                                className="avg-action inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#0437cc] hover:bg-blue-50 transition-colors px-3.5 py-2.5 rounded-xl border border-blue-200 bg-white shrink-0"
                            >
                                {areAllExpanded ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                {areAllExpanded ? 'Collapse All' : 'Expand All'}
                            </button>
                        )}
                    </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                    {groupedHistory.length === 0 ? (
                        <div className="p-12 text-center">
                            <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-3">
                                <FaCalendarCheck className="text-xl text-slate-300" />
                            </div>
                            <p className="text-sm font-semibold text-slate-400">
                                {searchTerm ? 'No assigned leaves match your search.' : 'No leaves have been manually assigned yet.'}
                            </p>
                        </div>
                    ) : (
                        groupedHistory.map((companyGroup) => {
                            const isCompanyOpen = !!expandedCompanies[companyGroup.companyName];

                            return (
                                <div
                                    key={companyGroup.companyName}
                                    className="avg-panel border border-slate-200/90 rounded-2xl overflow-hidden bg-white shadow-sm"
                                >
                                    <button
                                        type="button"
                                        onClick={() => toggleCompany(companyGroup.companyName)}
                                        className="avg-action w-full px-4 sm:px-5 py-4 bg-gradient-to-r from-slate-50 via-blue-50/30 to-white hover:from-blue-50/60 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#0437cc]/20">
                                                <FaBuilding className="text-sm" />
                                            </span>
                                            <div className="min-w-0">
                                                <h3 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">
                                                    {companyGroup.companyName}
                                                </h3>
                                                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                                    {companyGroup.branches.length} {companyGroup.branches.length === 1 ? 'Branch' : 'Branches'} • {companyGroup.total} {companyGroup.total === 1 ? 'Override' : 'Overrides'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                                                {companyGroup.total} Assigned
                                            </span>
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
                                                    <div
                                                        key={branchGroup.branchKey}
                                                        className="avg-panel border border-slate-200/80 rounded-xl overflow-hidden bg-white shadow-xs"
                                                    >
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
                                                                    <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">
                                                                        {branchGroup.branchName}
                                                                    </p>
                                                                    <p className="text-[10px] text-slate-400 font-semibold">
                                                                        {branchGroup.total} {branchGroup.total === 1 ? 'Override' : 'Overrides'}
                                                                    </p>
                                                                </div>
                                                            </div>

                                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-100">
                                                                    {branchGroup.total} Assigned
                                                                </span>
                                                                <span className="w-7 h-7 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-500 ml-1">
                                                                    {isBranchOpen ? <FaChevronUp className="text-[10px]" /> : <FaChevronDown className="text-[10px]" />}
                                                                </span>
                                                            </div>
                                                        </button>

                                                        {isBranchOpen && (
                                                            <div className="avg-table-wrap border-t border-slate-100 overflow-x-auto custom-scrollbar">
                                                                <table className="w-full text-left border-collapse min-w-[760px]">
                                                                    <thead>
                                                                        <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                                                                            <th className="px-6 py-3.5 font-bold whitespace-nowrap">Employee Info</th>
                                                                            <th className="px-6 py-3.5 font-bold whitespace-nowrap">Leave Type</th>
                                                                            <th className="px-6 py-3.5 font-bold whitespace-nowrap">Dates Granted</th>
                                                                            <th className="px-6 py-3.5 font-bold text-center whitespace-nowrap">Assigned By</th>
                                                                            <th className="px-6 py-3.5 font-bold text-right whitespace-nowrap">Status</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody className="divide-y divide-slate-100">
                                                                        {branchGroup.records.map((record, i) => (
                                                                            <tr key={record.id || i} className="hover:bg-slate-50/60 transition-colors group">
                                                                                <td className="px-6 py-4">
                                                                                    <div className="flex items-center gap-3">
                                                                                        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-md ${record.emp_id === 'BULK-ASSIGN' ? 'bg-gradient-to-br from-[#f77704] to-orange-500' : 'bg-gradient-to-br from-[#0437cc] to-[#1f56d6]'}`}>
                                                                                            {record.emp_id === 'BULK-ASSIGN' ? <FaUsers size={16} /> : record.emp_name.charAt(0)}
                                                                                        </div>
                                                                                        <div>
                                                                                            <p className={`text-[13px] font-bold ${record.emp_id === 'BULK-ASSIGN' ? 'text-[#f77704]' : 'text-[#010a1f]'}`}>{record.emp_name}</p>
                                                                                            <p className="text-[10px] font-mono font-bold text-slate-500">{record.emp_id}</p>
                                                                                        </div>
                                                                                    </div>
                                                                                </td>
                                                                                <td className="px-6 py-4">
                                                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 border border-purple-100 rounded-md text-[11px] font-bold text-purple-700 uppercase tracking-wide">
                                                                                        <FaPlaneDeparture className="text-[9px]" />
                                                                                        {record.leave_type} <LeavePaymentBadge status={record.status} payment={record.paid_status} />
                                                                                    </span>
                                                                                </td>
                                                                                <td className="px-6 py-4">
                                                                                    <p className="text-[12px] font-semibold text-slate-600 whitespace-nowrap bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100 inline-block">
                                                                                        {record.dates}
                                                                                    </p>
                                                                                </td>
                                                                                <td className="px-6 py-4 text-center">
                                                                                    <span className="text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-full shadow-sm">
                                                                                        {record.assigned_by}
                                                                                    </span>
                                                                                </td>
                                                                                <td className="px-6 py-4 text-right">
                                                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border text-teal-700 bg-teal-50 border-teal-200 justify-end">
                                                                                        <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                                                                                        {record.status}
                                                                                    </span>
                                                                                </td>
                                                                            </tr>
                                                                        ))}
                                                                    </tbody>
                                                                </table>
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

export default SuperAdminAssignLeaveCom;