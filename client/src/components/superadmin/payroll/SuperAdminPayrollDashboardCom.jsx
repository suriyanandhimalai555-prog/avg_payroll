import axios from 'axios';
import * as XLSX from 'xlsx';
import { useState, useEffect } from 'react';
import {
    FaMoneyCheckAlt, FaInfoCircle, FaFileInvoiceDollar,
    FaUsers, FaBuilding, FaDownload, FaArrowUp, FaArrowDown
} from 'react-icons/fa';
import Button from '../../common/Button';

const SuperAdminPayrollDashboardCom = () => {
    const [isLoading, setIsLoading] = useState(true);
    const [payrollData, setPayrollData] = useState(null);
    const [loadError, setLoadError] = useState('');

    useEffect(() => {
        let active = true;
        const token = localStorage.getItem('token');
        axios.get(`${import.meta.env.VITE_API_URL}/api/sa-payslips`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {}
        }).then(({ data }) => {
            if (!active) return;
            const totals = () => ({ employees: 0, gross: 0, deductions: 0, net: 0, unpaidLeave: 0 });
            const metrics = totals();
            const departments = new Map();
            const add = (target, record) => {
                target.employees++;
                target.gross += record.grossSalary;
                target.deductions += record.totalDeductions;
                target.net += record.netSalary;
                target.unpaidLeave += record.deductions.unpaidLeaveDeduction;
            };
            for (const record of data) {
                const name = record.department || 'Unassigned';
                if (!departments.has(name)) departments.set(name, { name, ...totals() });
                add(departments.get(name), record);
                add(metrics, record);
            }
            setPayrollData({ month: data[0]?.monthLabel, metrics, departments: [...departments.values()] });
        }).catch(() => {
            if (active) setLoadError('Unable to load employee payroll previews.');
        }).finally(() => {
            if (active) setIsLoading(false);
        });
        return () => { active = false; };
    }, []);

    const exportReport = () => {
        const rows = payrollData.departments.map(department => ({
            Department: department.name,
            Employees: department.employees,
            'Gross salary': department.gross,
            'Total deductions': department.deductions,
            'Unpaid leave deduction': department.unpaidLeave,
            'Net pay': department.net
        }));
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Payroll preview');
        XLSX.writeFile(workbook, `Payroll_Preview_${payrollData.month.replaceAll(' ', '_')}.xlsx`);
    };

    const formatCurrency = (amount) => {
        if (amount === undefined || amount === null) return '₹0';
        return `₹${parseFloat(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
    };

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 relative w-full overflow-hidden">

            {/* ==================== STICKY HEADER ==================== */}
            <div className="avg-page-header relative sticky top-0 z-30 bg-white/90 backdrop-blur-xl p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-emerald-100/40 rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-green-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/25 shrink-0">
                            <FaMoneyCheckAlt className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                <span className="text-[9px] font-bold text-emerald-700 uppercase tracking-[0.12em]">Payroll Operations</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Payroll Dashboard</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Employee payroll preview{payrollData?.month && ` · ${payrollData.month}`}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto shrink-0">
                        <Button
                            variant="primary"
                            icon={FaDownload}
                            onClick={exportReport}
                            disabled={!payrollData?.departments.length}
                            className="avg-action w-full sm:w-auto shadow-lg shadow-[#0437cc]/25 rounded-xl"
                        >
                            Export Report
                        </Button>
                    </div>
                </div>
            </div>

            {/* ==================== INFO BANNER ==================== */}
            <div className="relative bg-gradient-to-br from-blue-50 to-indigo-50/50 border border-blue-100 rounded-2xl p-4 sm:p-5 flex gap-3 sm:gap-4 items-start shadow-sm overflow-hidden">
                <div className="absolute -top-8 -right-8 w-32 h-32 bg-blue-200/30 rounded-full blur-3xl pointer-events-none"></div>

                <span className="relative w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100 mt-0.5">
                    <FaInfoCircle className="text-blue-500 text-sm" />
                </span>
                <div className="relative min-w-0">
                    <p className="text-sm font-bold text-[#010a1f]">Payroll Overview Scope</p>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                        Current-month figures come from Employee Payslips and include approved unpaid leave. Net pay is a preview.
                    </p>
                </div>
            </div>

            {/* ==================== LOADING ==================== */}
            {loadError ? <p role="alert" className="avg-panel rounded-xl border p-5 text-sm text-red-600">{loadError}</p> : isLoading || !payrollData ? (
                <div className="avg-panel p-12 text-center bg-white rounded-2xl border border-slate-100 shadow-sm">
                    <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mx-auto mb-3"></div>
                    <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Calculating Payroll Metrics…</p>
                </div>
            ) : (
                <>
                    {/* ==================== METRIC CARDS ==================== */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">

                        <div className="avg-panel rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                            <p className="text-xs font-semibold text-slate-500">Unpaid Leave Deduction</p>
                            <p className="mt-2 text-2xl font-black text-red-600">{formatCurrency(payrollData.metrics.unpaidLeave)}</p>
                        </div>

                        {/* Gross Earnings */}
                        <div className="avg-panel group relative bg-white rounded-2xl shadow-sm border border-slate-100 p-5 flex flex-col justify-between overflow-hidden transition-all duration-300 hover:shadow-md hover:-translate-y-0.5">
                            <div className="absolute -top-8 -right-8 w-24 h-24 bg-blue-100/50 rounded-full blur-2xl pointer-events-none"></div>

                            <div className="relative flex items-start justify-between mb-4">
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Gross Earnings</p>
                                    <h3 className="text-xl sm:text-2xl font-black text-[#010a1f] tabular-nums truncate">{formatCurrency(payrollData.metrics.gross)}</h3>
                                </div>
                                <span className="shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-md shadow-[#0437cc]/25 group-hover:scale-105 transition-transform">
                                    <FaArrowUp className="text-sm" />
                                </span>
                            </div>

                            <p className="relative text-[10px] sm:text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                                <FaUsers className="text-slate-400 text-[9px]" />
                                Across {payrollData.metrics.employees} Employees
                            </p>
                        </div>

                        {/* Total Deductions */}
                        <div className="avg-panel group relative bg-white rounded-2xl shadow-sm border border-slate-100 p-5 flex flex-col justify-between overflow-hidden transition-all duration-300 hover:shadow-md hover:-translate-y-0.5">
                            <div className="absolute -top-8 -right-8 w-24 h-24 bg-red-100/50 rounded-full blur-2xl pointer-events-none"></div>

                            <div className="relative flex items-start justify-between mb-4">
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Total Deductions</p>
                                    <h3 className="text-xl sm:text-2xl font-black text-red-600 tabular-nums truncate">{formatCurrency(payrollData.metrics.deductions)}</h3>
                                </div>
                                <span className="shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 to-rose-500 flex items-center justify-center text-white shadow-md shadow-red-500/25 group-hover:scale-105 transition-transform">
                                    <FaArrowDown className="text-sm" />
                                </span>
                            </div>

                            <p className="relative text-[10px] sm:text-[11px] font-bold text-slate-500 truncate">
                                PF, ESI, PT & Other Deductions
                            </p>
                        </div>

                        {/* Net Payroll — green gradient */}
                        <div className="relative bg-gradient-to-br from-emerald-500 to-green-500 rounded-2xl p-5 overflow-hidden shadow-lg shadow-emerald-500/25">
                            <div className="absolute -top-10 -right-10 w-32 h-32 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>
                            <div className="absolute -bottom-12 -left-12 w-32 h-32 bg-white/5 rounded-full blur-3xl pointer-events-none"></div>

                            <div className="relative flex items-start justify-between mb-4">
                                <div className="min-w-0">
                                    <p className="text-[10px] font-bold text-white/80 uppercase tracking-wider mb-1.5">Net Payroll</p>
                                    <h3 className="text-xl sm:text-2xl font-black text-white tabular-nums truncate">{formatCurrency(payrollData.metrics.net)}</h3>
                                </div>
                                <span className="shrink-0 w-10 h-10 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white">
                                    <FaFileInvoiceDollar className="text-sm" />
                                </span>
                            </div>

                            <p className="relative text-[10px] sm:text-[11px] font-bold text-white/90 truncate">
                                Projected Net Pay
                            </p>
                        </div>
                    </div>

                    {/* ==================== DEPARTMENT TABLE ==================== */}
                    <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                        <div className="absolute -top-24 -right-24 w-56 h-56 bg-[#f77704]/[0.03] rounded-full blur-3xl pointer-events-none"></div>

                        <div className="relative p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                                    <FaBuilding className="text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Department Payroll Breakdown</h2>
                                    <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                                        {payrollData.departments.length} {payrollData.departments.length === 1 ? 'department' : 'departments'} · {payrollData.month || "Current month"}
                                    </p>
                                </div>
                            </div>
                            <span className="bg-[#0437cc]/10 text-[#0437cc] text-[10px] sm:text-[11px] font-bold px-3 py-1.5 rounded-full border border-[#0437cc]/20 shrink-0 w-max">
                                {payrollData.departments.length} Departments
                            </span>
                        </div>

                        <div className="avg-table-wrap relative overflow-x-auto custom-scrollbar">
                            <table className="w-full text-left border-collapse min-w-[820px]">
                                <thead>
                                    <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Department</th>
                                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Employees</th>
                                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Gross Salary</th>
                                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Deductions</th>
                                        <th className="px-5 py-3.5 font-bold whitespace-nowrap">Net Payout</th>
                                        <th className="px-5 py-3.5 font-bold text-right whitespace-nowrap">Unpaid Leave Deduction</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {payrollData.departments.map((dept, i) => (
                                        <tr key={i} className="transition-colors group hover:bg-slate-50/60">
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                                                        {dept.name.charAt(0)}
                                                    </span>
                                                    <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{dept.name}</p>
                                                </div>
                                            </td>
                                            <td className="px-5 py-4">
                                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg whitespace-nowrap">
                                                    <FaUsers className="text-slate-400 text-[9px]" /> {dept.employees}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="text-xs sm:text-sm font-bold text-slate-700 tabular-nums whitespace-nowrap">{formatCurrency(dept.gross)}</p>
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="text-xs sm:text-sm font-bold text-red-600 tabular-nums whitespace-nowrap">-{formatCurrency(dept.deductions)}</p>
                                            </td>
                                            <td className="px-5 py-4">
                                                <p className="text-xs sm:text-sm font-black text-green-700 tabular-nums whitespace-nowrap">{formatCurrency(dept.net)}</p>
                                            </td>
                                            <td className="px-5 py-4 text-right">
                                                <span className="text-xs font-bold text-red-600 tabular-nums">
                                                    {formatCurrency(dept.unpaidLeave)}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default SuperAdminPayrollDashboardCom;