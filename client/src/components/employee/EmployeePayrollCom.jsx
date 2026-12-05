import { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import Select from '../common/Select';
import PayslipPreview from '../common/PayslipPreview';
import { fetchPayrollPdf, savePayrollPdf } from '../common/payrollPdf';
import {
    FaMoneyCheckAlt, FaFileInvoiceDollar, FaHistory,
    FaPercentage, FaDownload, FaEye, FaCalculator, FaCalendarDay,
    FaCheckCircle, FaTimesCircle, FaUmbrellaBeach, FaSyncAlt
} from 'react-icons/fa';
import Button from '../../components/common/Button';
import { useAuth } from '../../context/AuthContext';

const getAuthConfig = () => ({
    headers: {
        'Content-Type': 'application/json',
        ...(localStorage.getItem('token') ? { Authorization: `Bearer ${localStorage.getItem('token')}` } : {})
    }
});

const EmployeePayrollCom = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('salary_details');
    const [selection, setSelection] = useState('');
    const [requestError, setRequestError] = useState(null);
    const [revision, setRevision] = useState(0);
    const [downloading, setDownloading] = useState(null);
    const [preview, setPreview] = useState(null);
    const employeeCode = user?.employee_id;
    const [payrollData, setPayrollData] = useState(null);

    const tabs = [
        { id: 'salary_details', label: 'Salary Details', icon: FaMoneyCheckAlt },
        { id: 'payslips', label: 'Payslips', icon: FaFileInvoiceDollar },
        { id: 'salary_history', label: 'Salary History', icon: FaHistory },
        { id: 'tax_deductions', label: 'Tax / Deductions', icon: FaPercentage }
    ];

    const formatCurrency = (amount) => {
        if (amount === undefined || amount === null) return '0.00';
        return parseFloat(amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    useEffect(() => {
        if (!employeeCode) return;
        const controller = new AbortController();
        axios
            .get(import.meta.env.VITE_API_URL + '/api/payroll/' + encodeURIComponent(employeeCode), {
                ...getAuthConfig(),
                signal: controller.signal,
                params: selection ? { period: selection } : {}
            })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                setPayrollData(data);
                setRequestError(null);
            })
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setRequestError({ selection, message: error.response?.data?.message || 'Unable to load payroll.' });
                }
            });
        return () => controller.abort();
    }, [employeeCode, selection, revision]);

    const pathFor = (record) => '/api/payroll/' + encodeURIComponent(employeeCode) + '/payslips/' + record.id + '/pdf';

    const downloadPDF = async (record) => {
        if (!record?.official || downloading) return;
        setDownloading(record.id);
        try {
            savePayrollPdf(await fetchPayrollPdf(pathFor(record), getAuthConfig()), record);
        } catch {
            toast.error('Unable to download the official payslip.');
        } finally {
            setDownloading(null);
        }
    };

    if (!payrollData && requestError) {
        return (
            <div className="avg-panel rounded-2xl border border-slate-100 bg-white p-6 shadow-sm space-y-3">
                <h1 className="text-lg font-bold text-[#010a1f]">My Payroll</h1>
                <p role="alert" className="text-sm font-medium text-red-600">{requestError.message}</p>
                <Button variant="outline" icon={FaSyncAlt} className="avg-action rounded-xl text-xs" onClick={() => setRevision((value) => value + 1)}>
                    Retry
                </Button>
            </div>
        );
    }

    if (!payrollData) {
        return (
            <div className="space-y-5 sm:space-y-6 pb-10 w-full overflow-x-hidden animate-pulse">
                <div className="avg-panel bg-white p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-2 w-full md:w-1/3">
                            <div className="h-6 md:h-7 bg-slate-200 rounded-md w-3/4"></div>
                            <div className="h-3 md:h-4 bg-slate-200 rounded-md w-1/2"></div>
                        </div>
                        <div className="h-10 bg-slate-200 rounded-xl w-full md:w-48 shrink-0"></div>
                    </div>
                </div>

                <div className="avg-panel flex overflow-x-auto gap-2 p-1.5 bg-white rounded-xl shadow-sm border border-slate-100">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="h-10 w-32 sm:w-36 bg-slate-200 rounded-lg shrink-0"></div>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
                    <div className="lg:col-span-2">
                        <div className="avg-panel bg-white rounded-2xl shadow-sm border border-slate-100 p-5 space-y-5">
                            <div className="h-16 bg-slate-200 rounded-xl w-full"></div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 h-56"></div>
                                <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 h-56"></div>
                            </div>
                        </div>
                    </div>
                    <div className="space-y-5">
                        <div className="avg-panel bg-white rounded-2xl shadow-sm border border-slate-100 p-5 h-56"></div>
                        <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 h-32"></div>
                    </div>
                </div>
            </div>
        );
    }

    const { history, currentConfiguration } = payrollData;
    const selectedPeriod = selection || payrollData.selectedPeriod;
    const loaded = selectedPeriod === payrollData.selectedPeriod;
    const currentPayroll = loaded ? payrollData.currentPayroll : null;
    const official = loaded ? payrollData.officialPayslip : null;
    const selectionError = requestError?.selection === selection ? requestError.message : '';
    const safePercent = (val, total) => (total ? ((val / total) * 100).toFixed(4) : '0.0000');

    return (
        <div className="avg-payroll dm-sans-root space-y-5 sm:space-y-6 pb-10 w-full min-w-0 overflow-x-hidden">
            {preview && (
                <PayslipPreview
                    key={preview.id}
                    record={preview}
                    path={pathFor(preview)}
                    getAuthConfig={getAuthConfig}
                    onClose={() => setPreview(null)}
                />
            )}

            {/* ==================== PAGE HEADER ==================== */}
            <div
                data-tour="employee-payroll"
                className="avg-panel avg-page-header relative bg-white p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100 overflow-hidden"
            >
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-[#f77704]/[0.03] rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-lg shadow-[#0437cc]/25 shrink-0">
                            <FaMoneyCheckAlt className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[10px] font-bold text-[#0437cc] uppercase tracking-[0.1em]">Payroll</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">My Payroll</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                                View salary estimates and download official payslips after payroll is locked.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-end gap-2.5 w-full xl:w-auto shrink-0">
                        <div className="w-full sm:w-48">
                            <Select
                                label="Payroll Month"
                                name="employeePayrollPeriod"
                                value={selectedPeriod}
                                options={payrollData.periods}
                                onChange={(event) => setSelection(event.target.value)}
                            />
                        </div>
                        <div className="grid grid-cols-2 sm:flex gap-2 w-full sm:w-auto">
                            <Button
                                variant="outline"
                                icon={FaEye}
                                disabled={!official}
                                onClick={() => setPreview(official)}
                                className="avg-action w-full sm:w-auto rounded-xl text-xs sm:text-sm py-2.5 border-slate-200"
                            >
                                Preview
                            </Button>
                            <Button
                                onClick={() => downloadPDF(official)}
                                disabled={!official || downloading != null}
                                variant="primary"
                                icon={FaDownload}
                                className="avg-action w-full sm:w-auto shadow-lg shadow-[#0437cc]/25 text-xs sm:text-sm py-2.5 rounded-xl"
                            >
                                {downloading != null ? 'Downloading...' : 'Download PDF'}
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            {/* ==================== SALARY CONFIG STRIP ==================== */}
            <section className="avg-panel flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm">
                <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#010a1f]">Current Salary Configuration</p>
                    <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 break-words">
                        Monthly Gross <strong className="text-[#010a1f] tabular-nums">₹{formatCurrency(currentConfiguration.gross)}</strong> · Annual CTC{' '}
                        <strong className="text-[#010a1f] tabular-nums">₹{formatCurrency(currentConfiguration.annualCtc)}</strong> · Effective{' '}
                        {currentConfiguration.version.effectiveFrom}
                    </p>
                </div>
                <span
                    role="status"
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold border w-max shrink-0 ${
                        official
                            ? 'bg-teal-50 text-teal-700 border-teal-200'
                            : 'bg-blue-50 text-[#0437cc] border-blue-200'
                    }`}
                >
                    <span className={`w-1.5 h-1.5 rounded-full ${official ? 'bg-teal-500' : 'bg-[#0437cc]'}`}></span>
                    {official
                        ? selectedPeriod === payrollData.currentMonth
                            ? 'Official Locked Payroll'
                            : 'Historical Locked Payslip'
                        : currentPayroll
                            ? 'Live Payroll Estimate'
                            : 'Pending'}
                </span>
            </section>

            {selectionError && (
                <div role="alert" className="avg-panel rounded-2xl border border-red-200 bg-red-50 p-4 text-xs sm:text-sm font-semibold text-red-700 flex flex-wrap items-center justify-between gap-2">
                    <span>{selectionError}</span>
                    <Button size="sm" variant="outline" icon={FaSyncAlt} className="avg-action rounded-xl text-xs bg-white" onClick={() => setRevision((value) => value + 1)}>
                        Retry
                    </Button>
                </div>
            )}

            {!loaded && !selectionError && (
                <div role="status" className="avg-panel rounded-2xl border border-slate-100 bg-white p-4 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-slate-500">
                    <span className="w-4 h-4 border-2 border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin shrink-0"></span>
                    Loading selected payroll period…
                </div>
            )}

            {loaded && !official && (
                <div role="status" className="avg-panel rounded-2xl border border-orange-200/80 bg-orange-50/60 p-4 text-xs sm:text-sm font-medium text-orange-800">
                    Payroll has not been locked for the selected month. The official payslip is not available yet.
                </div>
            )}

            {/* ==================== TABS ==================== */}
            <div className="avg-panel flex overflow-x-auto gap-1.5 p-1.5 bg-white rounded-2xl shadow-sm border border-slate-100 custom-scrollbar">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`avg-action flex items-center gap-2 px-3.5 sm:px-4 py-2.5 rounded-xl text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 ${
                            activeTab === tab.id
                                ? 'bg-gradient-to-r from-[#0437cc] to-[#1f56d6] text-white shadow-md shadow-[#0437cc]/20'
                                : 'text-slate-500 hover:bg-slate-50 hover:text-[#010a1f]'
                        }`}
                    >
                        <tab.icon className={activeTab === tab.id ? 'text-white' : 'text-slate-400'} />
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* ==================== MAIN LAYOUT ==================== */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
                {/* ==================== LEFT: DYNAMIC CONTENT ==================== */}
                <div className="lg:col-span-2 space-y-5 sm:space-y-6 min-w-0">
                    {/* 1. SALARY DETAILS TAB */}
                    {activeTab === 'salary_details' && currentPayroll && (
                        <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
                            <div className="relative p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40">
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shrink-0 shadow-md shadow-[#0437cc]/20">
                                        <FaCalculator className="text-sm" />
                                    </span>
                                    <div className="min-w-0">
                                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Per-Day Salary Calculation Flow</h2>
                                        <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5 truncate">
                                            {official ? 'Saved payroll breakdown for ' : 'Estimated payroll breakdown for '}
                                            {currentPayroll.monthLabel}
                                        </p>
                                    </div>
                                </div>
                                <span className="inline-flex items-center gap-1.5 bg-white text-[#0437cc] text-[10px] font-bold px-2.5 py-1 rounded-lg border border-blue-100 shadow-xs uppercase tracking-wider shrink-0 w-max">
                                    <FaCalendarDay className="text-[9px]" /> Divisor: {currentPayroll.countableDays} Working Days
                                </span>
                            </div>

                            <div className="relative p-4 sm:p-5 flex-1 flex flex-col space-y-6">
                                {/* 1. Salary Percentages Per Day */}
                                <div>
                                    <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">
                                        1. Salary Percentages Per Day
                                    </h3>
                                    <div className="avg-table-wrap avg-financial-table border border-slate-200 rounded-xl overflow-x-auto shadow-xs custom-scrollbar">
                                        <table className="w-full min-w-[600px] text-left border-collapse">
                                            <thead>
                                                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] text-slate-500 uppercase tracking-wider">
                                                    <th className="px-4 py-3 font-bold whitespace-nowrap">Earnings</th>
                                                    <th className="px-4 py-3 font-bold whitespace-nowrap">Monthly %</th>
                                                    <th className="px-4 py-3 font-bold whitespace-nowrap">Monthly Amount</th>
                                                    <th className="px-4 py-3 font-bold whitespace-nowrap bg-blue-50/50 text-[#0437cc]">Per-Day Amount</th>
                                                    <th className="px-4 py-3 font-bold whitespace-nowrap bg-blue-50/50 text-[#0437cc]">Per-Day %</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {Object.entries({
                                                    'Basic Salary': currentPayroll.earnings.basic,
                                                    HRA: currentPayroll.earnings.hra,
                                                    Conveyance: currentPayroll.earnings.conveyance,
                                                    'Medical Allowance': currentPayroll.earnings.medical,
                                                    'Special Allowance': currentPayroll.earnings.specialAllowance,
                                                    'Other Allowances': currentPayroll.earnings.otherAllowances
                                                }).map(([label, val]) => (
                                                    <tr key={label} className="hover:bg-slate-50/60 transition-colors">
                                                        <td className="px-4 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap">{label}</td>
                                                        <td className="px-4 py-2.5 text-xs font-medium text-slate-500 tabular-nums">{safePercent(val, currentPayroll.grossSalary)}%</td>
                                                        <td className="px-4 py-2.5 text-xs font-bold text-[#010a1f] tabular-nums whitespace-nowrap">₹{formatCurrency(val)}</td>
                                                        <td className="px-4 py-2.5 text-xs font-bold text-[#0437cc] bg-blue-50/20 tabular-nums whitespace-nowrap">₹{formatCurrency(val / currentPayroll.countableDays)}</td>
                                                        <td className="px-4 py-2.5 text-xs font-bold text-[#0437cc] bg-blue-50/20 tabular-nums">{safePercent(val / currentPayroll.countableDays, currentPayroll.grossSalary)}%</td>
                                                    </tr>
                                                ))}
                                                <tr className="bg-slate-50/90">
                                                    <td className="px-4 py-3 text-xs font-black text-[#010a1f]">Total</td>
                                                    <td className="px-4 py-3 text-xs font-black text-slate-600">100%</td>
                                                    <td className="px-4 py-3 text-[13px] font-black text-green-700 tabular-nums whitespace-nowrap">₹{formatCurrency(currentPayroll.grossSalary)}</td>
                                                    <td className="px-4 py-3 text-[13px] font-black text-[#0437cc] tabular-nums whitespace-nowrap">₹{formatCurrency(currentPayroll.dailyRate)}</td>
                                                    <td className="px-4 py-3 text-xs font-black text-[#0437cc] tabular-nums">{(100 / currentPayroll.countableDays).toFixed(4)}%</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-2 italic">
                                        * The daily amount is calculated by dividing each monthly amount by {currentPayroll.countableDays} countable working days.
                                    </p>
                                </div>

                                {/* 2. Attendance & LOP Breakdown */}
                                <div>
                                    <h3 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-3">
                                        2. Attendance &amp; LOP Breakdown
                                    </h3>

                                    <div className={`mb-3 p-3.5 rounded-xl border ${currentPayroll.isFlexibleShift ? 'bg-green-50 border-green-200' : 'bg-orange-50 border-orange-200'} flex items-start sm:items-center gap-3`}>
                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${currentPayroll.isFlexibleShift ? 'bg-green-100 text-green-600' : 'bg-orange-100 text-orange-600'}`}>
                                            <FaUmbrellaBeach className="text-sm" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className={`text-xs font-bold ${currentPayroll.isFlexibleShift ? 'text-green-800' : 'text-orange-800'}`}>
                                                Shift Type: {currentPayroll.shiftType} {currentPayroll.isFlexibleShift && currentPayroll.shiftType !== 'Flexible' ? '' : 'Shift'}
                                            </p>
                                            <p className={`text-[10.5px] mt-0.5 leading-relaxed ${currentPayroll.isFlexibleShift ? 'text-green-700' : 'text-orange-700'}`}>
                                                {currentPayroll.isFlexibleShift
                                                    ? `You are allowed ${currentPayroll.allowedUnpaidGraceDays} paid unexcused absences per month.`
                                                    : 'No unexcused absences allowed. Every day missing directly incurs an LOP deduction.'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="avg-table-wrap border border-slate-200 rounded-xl overflow-x-auto shadow-xs custom-scrollbar">
                                        <table className="w-full min-w-[580px] text-left border-collapse">
                                            <thead>
                                                <tr className="bg-slate-50/80 border-b border-slate-200 text-[10px] text-slate-500 uppercase tracking-wider">
                                                    <th className="px-4 py-3 font-bold">Category</th>
                                                    <th className="px-4 py-3 font-bold text-center">Days</th>
                                                    <th className="px-4 py-3 font-bold">Rule Applied</th>
                                                    <th className="px-4 py-3 font-bold text-right">Amount Impact</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                <tr className="bg-slate-50/50">
                                                    <td className="px-4 py-2 text-[10px] font-bold text-slate-400 uppercase" colSpan="4">Payable Days</td>
                                                </tr>
                                                <tr className="hover:bg-slate-50/60">
                                                    <td className="px-4 py-3 text-xs font-bold text-green-700 flex items-center gap-2 whitespace-nowrap"><FaCheckCircle className="text-green-500 shrink-0" /> Present Days</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-[#010a1f] text-center tabular-nums">{currentPayroll.presentDays}</td>
                                                    <td className="px-4 py-3 text-[11px] font-medium text-slate-500">Punched in successfully</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-green-600 text-right tabular-nums whitespace-nowrap">+ ₹{formatCurrency(currentPayroll.presentDays * currentPayroll.dailyRate)}</td>
                                                </tr>
                                                <tr className="hover:bg-slate-50/60">
                                                    <td className="px-4 py-3 text-xs font-bold text-green-700 flex items-center gap-2 whitespace-nowrap"><FaCheckCircle className="text-green-500 shrink-0" /> Govt / Company Holidays</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-[#010a1f] text-center tabular-nums">{currentPayroll.holidayDays}</td>
                                                    <td className="px-4 py-3 text-[11px] font-medium text-slate-500">Fully Paid</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-green-600 text-right tabular-nums whitespace-nowrap">+ ₹{formatCurrency(currentPayroll.holidayDays * currentPayroll.dailyRate)}</td>
                                                </tr>
                                                <tr className="hover:bg-slate-50/60">
                                                    <td className="px-4 py-3 text-xs font-bold text-green-700 flex items-center gap-2 whitespace-nowrap"><FaCheckCircle className="text-green-500 shrink-0" /> Approved Paid Leave</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-[#010a1f] text-center tabular-nums">{currentPayroll.paidLeaveDays}</td>
                                                    <td className="px-4 py-3 text-[11px] font-medium text-slate-500">Payable workdays</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-green-600 text-right tabular-nums whitespace-nowrap">+ ₹{formatCurrency(currentPayroll.paidLeaveDays * currentPayroll.dailyRate)}</td>
                                                </tr>
                                                {currentPayroll.forgivenDays > 0 && (
                                                    <tr className="bg-green-50/30">
                                                        <td className="px-4 py-3 text-xs font-bold text-green-700 flex items-center gap-2 whitespace-nowrap"><FaCheckCircle className="text-green-500 shrink-0" /> Shift Grace Period</td>
                                                        <td className="px-4 py-3 text-sm font-bold text-[#010a1f] text-center tabular-nums">{currentPayroll.forgivenDays}</td>
                                                        <td className="px-4 py-3 text-[11px] font-bold text-green-700">Forgiven Absences</td>
                                                        <td className="px-4 py-3 text-xs font-bold text-green-600 text-right tabular-nums whitespace-nowrap">+ ₹{formatCurrency(currentPayroll.forgivenDays * currentPayroll.dailyRate)}</td>
                                                    </tr>
                                                )}
                                                <tr className="hover:bg-slate-50/60">
                                                    <td className="px-4 py-3 text-xs font-bold text-blue-700 flex items-center gap-2 whitespace-nowrap"><FaCalendarDay className="text-blue-500 shrink-0" /> Projected Working Days</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-[#010a1f] text-center tabular-nums">{currentPayroll.projectedDays}</td>
                                                    <td className="px-4 py-3 text-[11px] font-medium text-slate-500">Future days (Assumed Paid)</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-blue-600 text-right tabular-nums whitespace-nowrap">+ ₹{formatCurrency(currentPayroll.projectedDays * currentPayroll.dailyRate)}</td>
                                                </tr>

                                                <tr className="bg-red-50/30">
                                                    <td className="px-4 py-2 text-[10px] font-bold text-red-400 uppercase" colSpan="4">Loss of Pay</td>
                                                </tr>
                                                <tr className="hover:bg-red-50/20">
                                                    <td className="px-4 py-3 text-xs font-bold text-red-700 flex items-center gap-2 whitespace-nowrap"><FaTimesCircle className="text-red-500 shrink-0" /> Unexcused Absences</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-red-600 text-center tabular-nums">{currentPayroll.absentDays}</td>
                                                    <td className="px-4 py-3 text-[11px] font-medium text-slate-600">After applicable grace</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-red-600 text-right tabular-nums whitespace-nowrap">- ₹{formatCurrency(currentPayroll.deductions.absenceDeduction)}</td>
                                                </tr>
                                                <tr className="hover:bg-red-50/20">
                                                    <td className="px-4 py-3 text-xs font-bold text-red-700 whitespace-nowrap">Approved Unpaid Leave</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-red-600 text-center tabular-nums">{currentPayroll.unpaidLeaveDays}</td>
                                                    <td className="px-4 py-3 text-[11px] font-medium text-slate-600">After applicable grace</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-red-600 text-right tabular-nums whitespace-nowrap">- ₹{formatCurrency(currentPayroll.deductions.unpaidLeaveDeduction)}</td>
                                                </tr>
                                                {currentPayroll.unclassifiedLeaveDays > 0 && (
                                                    <tr>
                                                        <td className="px-4 py-3 text-xs font-bold text-slate-700">Approved Leave · Payment Unassigned</td>
                                                        <td className="px-4 py-3 text-sm font-bold text-center tabular-nums">{currentPayroll.unclassifiedLeaveDays}</td>
                                                        <td className="px-4 py-3 text-[11px] text-slate-500">Historical classification unavailable</td>
                                                        <td className="px-4 py-3 text-xs text-right">—</td>
                                                    </tr>
                                                )}

                                                <tr className="bg-slate-50/50">
                                                    <td className="px-4 py-2 text-[10px] font-bold text-slate-400 uppercase" colSpan="4">Non-Countable Days</td>
                                                </tr>
                                                <tr className="hover:bg-slate-50/60">
                                                    <td className="px-4 py-3 text-xs font-bold text-slate-600 flex items-center gap-2 whitespace-nowrap"><FaCalendarDay className="text-slate-400 shrink-0" /> Week Offs</td>
                                                    <td className="px-4 py-3 text-sm font-bold text-[#010a1f] text-center tabular-nums">{currentPayroll.weekOffCount}</td>
                                                    <td className="px-4 py-3 text-[11px] font-medium text-slate-500">Sundays &amp; Even Saturdays</td>
                                                    <td className="px-4 py-3 text-xs font-bold text-slate-400 text-right whitespace-nowrap">Not Counted</td>
                                                </tr>

                                                <tr className="bg-slate-100">
                                                    <td className="px-4 py-3 text-xs font-black text-[#010a1f]">Total Monthly Gross</td>
                                                    <td className="px-4 py-3 text-sm font-black text-[#010a1f] text-center tabular-nums">{currentPayroll.countableDays}</td>
                                                    <td className="px-4 py-3 text-[11px] font-bold text-slate-500 whitespace-nowrap">Per-Day Rate: ₹{formatCurrency(currentPayroll.dailyRate)}</td>
                                                    <td className="px-4 py-3 text-sm font-black text-[#010a1f] text-right tabular-nums whitespace-nowrap">₹{formatCurrency(currentPayroll.grossSalary)}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-2 leading-relaxed">
                                        * Note: Sundays and Even Saturdays are considered Non-Countable Week Offs. They are neither paid nor deducted. Your daily rate is calculated by dividing the Gross Salary by the total countable working days ({currentPayroll.countableDays}).
                                    </p>
                                </div>

                                {/* 3. Final Mathematical Equation */}
                                <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 sm:p-5">
                                    <h3 className="text-[11px] font-bold text-[#010a1f] uppercase tracking-wider mb-3.5 flex items-center gap-2">
                                        <FaCalculator className="text-[#0437cc]" /> Final Mathematical Equation
                                    </h3>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                                        <div className="bg-white border border-slate-200 rounded-xl p-3.5 text-center">
                                            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Gross Salary</span>
                                            <span className="text-sm sm:text-base font-black text-[#010a1f] tabular-nums mt-1 block">
                                                ₹{formatCurrency(currentPayroll.grossSalary)}
                                            </span>
                                        </div>
                                        <div className="bg-red-50/60 border border-red-100 rounded-xl p-3.5 text-center">
                                            <span className="text-[10px] text-red-600 font-bold uppercase tracking-wider block">Total Loss of Pay</span>
                                            <span className="text-sm sm:text-base font-black text-red-600 tabular-nums mt-1 block">
                                                - ₹{formatCurrency(currentPayroll.deductions.totalAttendanceDeduction)}
                                            </span>
                                            <span className="text-[9.5px] text-red-500 font-bold mt-0.5 block">({currentPayroll.deductibleMissingDays} Days)</span>
                                        </div>
                                        <div className="bg-orange-50/60 border border-orange-100 rounded-xl p-3.5 text-center">
                                            <span className="text-[10px] text-orange-600 font-bold uppercase tracking-wider block">Other Deductions</span>
                                            <span className="text-sm sm:text-base font-black text-orange-600 tabular-nums mt-1 block">
                                                - ₹{formatCurrency(currentPayroll.otherDeductions)}
                                            </span>
                                            <span className="text-[9.5px] text-orange-500 font-bold mt-0.5 block">Statutory &amp; Configured</span>
                                        </div>
                                        <div className="bg-green-50 border border-green-200 rounded-xl p-3.5 text-center shadow-xs">
                                            <span className="text-[10px] text-green-700 font-bold uppercase tracking-wider block">Final Net Pay</span>
                                            <span className="text-base sm:text-lg font-black text-green-700 tabular-nums mt-1 block">
                                                ₹{formatCurrency(currentPayroll.netSalary)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 2. PAYSLIPS & SALARY HISTORY */}
                    {(activeTab === 'payslips' || activeTab === 'salary_history') && (
                        <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex flex-col">
                            <div className="relative p-5 border-b border-slate-100 bg-slate-50/40">
                                <div className="flex items-center gap-3">
                                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#0437cc]/20">
                                        {activeTab === 'payslips'
                                            ? <FaFileInvoiceDollar className="text-sm" />
                                            : <FaHistory className="text-sm" />}
                                    </span>
                                    <div className="min-w-0">
                                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">
                                            {activeTab === 'payslips' ? 'Payslip Documents' : 'Salary History'}
                                        </h2>
                                        <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">Official locked payroll records</p>
                                    </div>
                                </div>
                            </div>

                            {!history.length ? (
                                <div className="p-12 text-center">
                                    <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-3">
                                        <FaFileInvoiceDollar className="text-xl text-slate-300" />
                                    </div>
                                    <p className="text-xs sm:text-sm font-semibold text-slate-400">No official payslips are available yet.</p>
                                </div>
                            ) : (
                                <>
                                    {/* Mobile Card View */}
                                    <div className="md:hidden divide-y divide-slate-100">
                                        {history.map((record) => (
                                            <div key={record.id} className="p-4 space-y-3">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#0437cc] flex items-center justify-center shrink-0">
                                                            <FaFileInvoiceDollar className="text-xs" />
                                                        </span>
                                                        <p className="text-sm font-bold text-[#010a1f] truncate">{record.monthLabel}</p>
                                                    </div>
                                                    <span className="inline-flex items-center text-[10px] font-bold text-green-700 bg-green-50 px-2 py-0.5 rounded-md border border-green-200 shrink-0">
                                                        {record.totalPaidDays} Days
                                                    </span>
                                                </div>

                                                <div className="grid grid-cols-2 gap-2.5">
                                                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                                                        <p className="text-[10px] font-bold uppercase text-slate-400">Gross</p>
                                                        <p className="text-xs font-bold text-slate-700 tabular-nums mt-0.5">₹{formatCurrency(record.grossSalary)}</p>
                                                    </div>
                                                    <div className="rounded-xl bg-teal-50/50 border border-teal-100 p-2.5">
                                                        <p className="text-[10px] font-bold uppercase text-teal-700/80">Net Salary</p>
                                                        <p className="text-xs font-black text-teal-700 tabular-nums mt-0.5">₹{formatCurrency(record.netSalary)}</p>
                                                    </div>
                                                </div>

                                                {activeTab === 'payslips' && (
                                                    <div className="grid grid-cols-2 gap-2 pt-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreview(record)}
                                                            className="avg-action inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#0437cc] bg-blue-50 border border-blue-200"
                                                        >
                                                            <FaEye className="text-[11px]" /> Preview
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => downloadPDF(record)}
                                                            disabled={downloading != null}
                                                            className="avg-action inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-white bg-[#0437cc] disabled:opacity-50"
                                                        >
                                                            <FaDownload className="text-[11px]" /> Download
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>

                                    {/* Desktop Table View */}
                                    <div className="hidden md:block avg-table-wrap overflow-x-auto flex-1 w-full custom-scrollbar">
                                        <table className="w-full text-left border-collapse min-w-[600px]">
                                            <thead>
                                                <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Month</th>
                                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Total Paid Days</th>
                                                    <th className="px-5 py-3.5 font-bold whitespace-nowrap">Gross</th>
                                                    <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Net Salary</th>
                                                    {activeTab === 'payslips' && <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Actions</th>}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {history.map((record) => (
                                                    <tr key={record.id} className="hover:bg-slate-50/60 transition-colors">
                                                        <td className="px-5 py-3.5">
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <span className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                                                                    <FaFileInvoiceDollar className="text-[#0437cc] text-[10px]" />
                                                                </span>
                                                                <p className="text-xs sm:text-[13px] font-bold text-[#010a1f] whitespace-nowrap">{record.monthLabel}</p>
                                                            </div>
                                                        </td>
                                                        <td className="px-5 py-3.5">
                                                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-green-700 whitespace-nowrap bg-green-50 px-2 py-0.5 rounded-md border border-green-200">
                                                                {record.totalPaidDays} Days
                                                            </span>
                                                        </td>
                                                        <td className="px-5 py-3.5">
                                                            <p className="text-xs font-bold text-slate-700 whitespace-nowrap tabular-nums">₹{formatCurrency(record.grossSalary)}</p>
                                                        </td>
                                                        <td className="px-5 py-3.5 text-right">
                                                            <p className="text-xs sm:text-[13px] font-black text-green-700 whitespace-nowrap tabular-nums">₹{formatCurrency(record.netSalary)}</p>
                                                        </td>
                                                        {activeTab === 'payslips' && (
                                                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                                                <div className="flex justify-end gap-1">
                                                                    <button
                                                                        type="button"
                                                                        title="Preview Payslip"
                                                                        onClick={() => setPreview(record)}
                                                                        className="avg-action w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-[#0437cc] hover:bg-blue-50 transition-colors"
                                                                    >
                                                                        <FaEye className="text-xs" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => downloadPDF(record)}
                                                                        disabled={downloading != null}
                                                                        className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-[#0437cc] transition-colors rounded-lg hover:bg-blue-50 disabled:opacity-50"
                                                                        title="Download"
                                                                    >
                                                                        <FaDownload className="text-xs" />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        )}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {/* 3. TAX DEDUCTIONS TAB */}
                    {activeTab === 'tax_deductions' && (
                        <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 p-6 md:p-10 flex flex-col items-center justify-center text-center overflow-hidden">
                            <div className="absolute -top-20 -right-20 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                            <div className="absolute -bottom-20 -left-20 w-56 h-56 bg-[#f77704]/[0.03] rounded-full blur-3xl pointer-events-none"></div>

                            <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 flex items-center justify-center mb-4 border border-blue-100">
                                <FaPercentage className="text-2xl text-[#0437cc]" />
                            </div>
                            <h2 className="relative text-base sm:text-lg font-bold text-[#010a1f] mb-2">Tax &amp; Deductions Portal</h2>
                            <p className="relative text-xs sm:text-sm max-w-md text-slate-500 leading-relaxed">
                                Submit your 80C, 80D, and HRA proofs to optimize your tax deductions before the financial year ends.
                            </p>
                            <Button
                                variant="outline"
                                size="sm"
                                className="avg-action relative mt-5 text-[#0437cc] border-[#0437cc] hover:bg-[#0437cc] hover:text-white w-full sm:w-auto text-xs sm:text-[13px] py-2 rounded-xl transition-all"
                            >
                                Upload Declarations
                            </Button>
                        </div>
                    )}
                </div>

                {/* ==================== RIGHT: SIDEBAR ==================== */}
                <div className="space-y-5 sm:space-y-6 flex flex-col min-w-0">
                    {/* Final Payout Card */}
                    {activeTab === 'salary_details' && currentPayroll && (
                        <div className="avg-panel avg-payroll-total relative bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white rounded-2xl p-5 shadow-lg shadow-[#0437cc]/25 overflow-hidden shrink-0">
                            <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none"></div>
                            <p className="relative text-[11px] font-bold uppercase tracking-wider text-blue-100">
                                {official ? 'Locked Net Payable' : 'Estimated Net Payable'}
                            </p>
                            <p className="relative avg-metric text-2xl sm:text-3xl font-black tracking-tight tabular-nums mt-1.5">
                                ₹{formatCurrency(currentPayroll.netSalary)}
                            </p>
                        </div>
                    )}

                    {/* Recent Payslips */}
                    <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden flex-1 flex flex-col">
                        <div className="relative p-5 border-b border-slate-100 bg-slate-50/40">
                            <div className="flex items-center gap-3">
                                <span className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
                                    <FaFileInvoiceDollar className="text-[#0437cc] text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <h2 className="text-sm font-bold text-[#010a1f] truncate">Recent Payslips</h2>
                                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">Your most recent locked payroll records</p>
                                </div>
                            </div>
                        </div>

                        <div className="p-3 sm:p-4 space-y-2 flex-1">
                            {history.length === 0 ? (
                                <p className="py-6 text-center text-xs font-medium text-slate-400">No locked payslips yet.</p>
                            ) : (
                                history.slice(0, 3).map((record) => (
                                    <div
                                        key={record.id}
                                        className="avg-panel flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:border-[#0437cc]/20 hover:shadow-sm transition-all group gap-2"
                                    >
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <div className="w-9 h-9 rounded-lg bg-white text-slate-500 flex items-center justify-center shrink-0 group-hover:bg-blue-50 group-hover:text-[#0437cc] transition-colors border border-slate-200 group-hover:border-blue-100">
                                                <FaFileInvoiceDollar className="text-xs" />
                                            </div>
                                            <div className="min-w-0">
                                                <span className="text-xs font-bold text-[#010a1f] truncate block">{record.monthLabel}</span>
                                                <span className="text-[10px] text-slate-500 font-semibold tabular-nums block">₹{formatCurrency(record.netSalary)}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => setPreview(record)}
                                                className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-[#0437cc] transition-colors rounded-lg hover:bg-blue-50"
                                                title="Preview"
                                            >
                                                <FaEye className="text-xs" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => downloadPDF(record)}
                                                disabled={downloading != null}
                                                className="avg-action w-8 h-8 flex items-center justify-center text-slate-400 hover:text-[#0437cc] transition-colors rounded-lg hover:bg-blue-50 disabled:opacity-50"
                                                title="Download"
                                            >
                                                <FaDownload className="text-xs" />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-100 shrink-0">
                            <Button
                                variant="ghost"
                                fullWidth
                                onClick={() => setActiveTab('payslips')}
                                className="avg-action text-[#0437cc] hover:bg-[#0437cc]/5 font-bold text-xs py-2 rounded-lg"
                            >
                                View All Payslips
                            </Button>
                        </div>
                    </div>

                    {/* Tax Overview */}
                    <div className="avg-panel relative bg-gradient-to-br from-slate-50 to-white rounded-2xl border border-slate-200 p-5 shrink-0 overflow-hidden">
                        <div className="absolute -bottom-10 -right-10 w-32 h-32 bg-blue-100/40 rounded-full blur-2xl pointer-events-none"></div>

                        <div className="relative flex items-center gap-2.5 mb-3">
                            <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-slate-200 shrink-0 shadow-sm">
                                <FaPercentage className="text-[#0437cc] text-xs" />
                            </span>
                            <h2 className="text-xs sm:text-sm font-bold text-[#010a1f]">Tax Overview</h2>
                        </div>

                        <p className="relative text-[11px] text-slate-500 leading-relaxed mb-4">
                            Ensure your investment declarations are up to date to optimize your tax deductions before the financial year ends.
                        </p>

                        <Button
                            variant="outline"
                            size="sm"
                            fullWidth
                            onClick={() => setActiveTab('tax_deductions')}
                            className="avg-action relative bg-white border-slate-200 text-slate-600 hover:text-[#0437cc] hover:border-[#0437cc]/30 text-xs py-2 rounded-xl transition-all"
                        >
                            Submit Declarations
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EmployeePayrollCom;