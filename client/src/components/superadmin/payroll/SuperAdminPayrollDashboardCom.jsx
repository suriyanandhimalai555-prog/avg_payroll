import { useState } from 'react';
import * as XLSX from 'xlsx';
import {
    FaArrowDown, FaArrowUp, FaDownload, FaFileInvoiceDollar,
    FaMoneyCheckAlt, FaUsers, FaSearch, FaChartLine,
    FaFilter, FaBuilding, FaListUl
} from 'react-icons/fa';
import Button from '../../common/Button';
import PayslipPreview from '../../common/PayslipPreview';
import {
    reportingAuth, usePayrollQuery, field, inr, months,
    orgDefaults, periodName, statusText
} from './payrollReportingApi';
import {
    EmployeeRows, OrganizationFilters, Pagination, PayrollBreakdown, PayrollSelect,
    QueryFeedback, ReportDialog, ReportTable, SavedEmployeeDetails
} from './PayrollReportingUi';

const employeeColumns = [
    'Employee', 'Organization', 'Gross earnings', 'Loss of pay',
    'Total deductions', 'Net payable', 'Paid days', 'Status', 'Actions'
];

const leftTableClass = '[&_th]:!text-left [&_td]:!text-left';

function LockedTrend({ trend }) {
    const max = Math.max(1, ...trend.map((item) => Math.abs(item.totals?.net || 0)));
    return (
        <section className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/40">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shrink-0 shadow-md shadow-[#0437cc]/20">
                    <FaChartLine className="text-sm" />
                </span>
                <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Locked Payroll Trend</h2>
                    <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                        {periodName(trend[0]?.period)} through {periodName(trend.at(-1)?.period)} · Net payable
                    </p>
                </div>
            </div>

            <div className="space-y-3.5 p-4 sm:p-5">
                {trend.map(({ period, totals }) => (
                    <div
                        key={period}
                        className="grid grid-cols-1 items-center gap-x-4 gap-y-1.5 text-xs sm:grid-cols-[9rem_1fr_9rem]"
                    >
                        <span className="font-bold text-[#010a1f] flex items-center gap-2">
                            <FaChartLine className="text-[10px] text-[#0437cc] shrink-0" />
                            {periodName(period)}
                        </span>
                        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                            {totals && (
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#0437cc] to-[#1f56d6] transition-all duration-500"
                                    style={{ width: `${(Math.abs(totals.net) / max) * 100}%` }}
                                />
                            )}
                        </div>
                        <span className="font-bold text-slate-700 tabular-nums text-left">
                            {totals ? inr(totals.net) : <span className="font-normal text-slate-400">No locked payroll</span>}
                        </span>
                    </div>
                ))}
            </div>
        </section>
    );
}

function DepartmentBreakdown({ data }) {
    return (
        <section className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/40">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                    <FaBuilding className="text-sm" />
                </span>
                <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Department Payroll Breakdown</h2>
                    <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                        Locked totals and live estimates are listed separately.
                    </p>
                </div>
            </div>

            {data.length ? (
                <>
                    {/* Mobile Card View */}
                    <div className="md:hidden divide-y divide-slate-100">
                        {data.map((row) => (
                            <div key={row.status + ':' + row.name} className="p-4 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-[#010a1f] truncate">
                                            {row.name || 'Unassigned department'}
                                        </p>
                                        <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                                            {row.employees} {row.employees === 1 ? 'Employee' : 'Employees'}
                                        </p>
                                    </div>
                                    <span className="shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-200">
                                        {statusText[row.status]}
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2.5">
                                    <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                                        <p className="text-[10px] font-bold uppercase text-slate-400">Gross Earnings</p>
                                        <p className="text-xs font-bold text-[#010a1f] tabular-nums mt-0.5">{inr(row.gross)}</p>
                                    </div>
                                    <div className="rounded-xl bg-teal-50/60 border border-teal-100 p-2.5">
                                        <p className="text-[10px] font-bold uppercase text-teal-700/80">Net Payable</p>
                                        <p className="text-xs font-black text-teal-700 tabular-nums mt-0.5">{inr(row.net)}</p>
                                    </div>
                                    <div className="rounded-xl bg-red-50/50 border border-red-100 p-2.5">
                                        <p className="text-[10px] font-bold uppercase text-red-500">Deductions</p>
                                        <p className="text-xs font-bold text-red-600 tabular-nums mt-0.5">{inr(row.deductions)}</p>
                                    </div>
                                    <div className="rounded-xl bg-orange-50/50 border border-orange-100 p-2.5">
                                        <p className="text-[10px] font-bold uppercase text-orange-600">Unpaid Leave Ded.</p>
                                        <p className="text-xs font-bold text-orange-700 tabular-nums mt-0.5">{inr(row.unpaid)}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Desktop Table View */}
                    <div className={`hidden md:block ${leftTableClass}`}>
                        <ReportTable
                            label="Department payroll breakdown"
                            columns={[
                                'Department', 'Basis', 'Employees', 'Gross earnings',
                                'Deductions', 'Net payable', 'Unpaid leave deduction'
                            ]}
                        >
                            {data.map((row) => (
                                <tr key={row.status + ':' + row.name} className="hover:bg-slate-50/60 transition-colors">
                                    <th className="px-5 py-3.5 text-left font-bold text-[#010a1f]" scope="row">
                                        {row.name || 'Unassigned department'}
                                    </th>
                                    <td className="whitespace-nowrap px-5 py-3.5 text-left">
                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0437cc] border border-blue-200">
                                            {statusText[row.status]}
                                        </span>
                                    </td>
                                    <td className="px-5 py-3.5 text-left font-semibold text-slate-700 tabular-nums">
                                        {row.employees}
                                    </td>
                                    <td className="px-5 py-3.5 text-left whitespace-nowrap tabular-nums font-bold text-[#010a1f]">
                                        {inr(row.gross)}
                                    </td>
                                    <td className="px-5 py-3.5 text-left whitespace-nowrap tabular-nums font-semibold text-red-600">
                                        {inr(row.deductions)}
                                    </td>
                                    <td className="px-5 py-3.5 text-left whitespace-nowrap tabular-nums font-black text-teal-700">
                                        {inr(row.net)}
                                    </td>
                                    <td className="px-5 py-3.5 text-left whitespace-nowrap tabular-nums font-semibold text-orange-600">
                                        {inr(row.unpaid)}
                                    </td>
                                </tr>
                            ))}
                        </ReportTable>
                    </div>
                </>
            ) : (
                <div className="p-12 text-center">
                    <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-3">
                        <FaBuilding className="text-lg text-slate-300" />
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-400">
                        No department payroll figures match these filters.
                    </p>
                </div>
            )}
        </section>
    );
}

export default function SuperAdminPayrollDashboardCom() {
    const options = usePayrollQuery('/reporting/options');
    const [filters, setFilters] = useState({ ...orgDefaults, month: '', year: '', search: '', status: '', page: 1 });
    const [search, setSearch] = useState('');
    const [selection, setSelection] = useState(null);
    const [payslip, setPayslip] = useState(null);

    const year = filters.year || options.data?.current.slice(0, 4) || '';
    const month = filters.month || options.data?.current.slice(5) || '';
    const period = year && month ? year + '-' + month : '';

    const report = usePayrollQuery(
        '/dashboard',
        {
            period,
            companyId: filters.companyId,
            branchId: filters.branchId,
            departmentId: filters.departmentId,
            status: filters.status,
            search: filters.search,
            page: filters.page
        },
        Boolean(options.data && period)
    );

    const breakdown = usePayrollQuery(
        '/history/' + selection?.runId + '/employees/' + selection?.recordId,
        {},
        Boolean(selection?.recordId)
    );

    const data = report.data;
    const update = (partial) => setFilters((previous) => ({ ...previous, page: 1, ...partial }));

    function exportReport() {
        const rows = data.departments.map((row) => ({
            Department: row.name || 'Unassigned department',
            Basis: statusText[row.status],
            Employees: row.employees,
            'Gross salary': row.gross,
            'Total deductions': row.deductions,
            'Unpaid leave deduction': row.unpaid,
            'Net payable': row.net
        }));
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Department payroll');
        XLSX.writeFile(book, 'Payroll_Overview_' + period + '.xlsx');
    }

    const periodDetail = data?.mode === 'future'
        ? 'Live payroll estimates are unavailable for future periods.'
        : data?.mode === 'historical'
            ? 'Only saved records are available for this historical period.'
            : data?.counts.locked && data?.counts.pending
                ? 'Partially generated · Locked payroll and pending employees'
                : data?.counts.locked
                    ? 'Locked payroll in this scope'
                    : 'Current period · Pending payroll estimates';

    const statCards = data ? [
        {
            label: 'Eligible Employees',
            value: data.counts.eligible ?? '—',
            detail: data.counts.pending == null
                ? 'Historical roster unavailable'
                : `${data.counts.pending} pending · ${data.counts.configuration} ${data.counts.configuration === 1 ? 'needs config' : 'need config'}`,
            icon: FaUsers,
            gradient: 'from-[#0437cc] to-[#1f56d6]',
            glow: 'shadow-[#0437cc]/25'
        },
        {
            label: 'Official Payslips',
            value: data.counts.locked,
            detail: `${data.locked.runs} ${data.locked.runs === 1 ? 'completed run' : 'completed runs'}`,
            icon: FaFileInvoiceDollar,
            gradient: 'from-slate-500 to-slate-600',
            glow: 'shadow-slate-500/25'
        },
        {
            label: 'Locked Gross Earnings',
            value: data.locked.employees ? inr(data.locked.gross) : '—',
            detail: data.locked.employees ? 'Deductions ' + inr(data.locked.deductions) : 'No locked gross yet',
            icon: FaArrowUp,
            gradient: 'from-[#f77704] to-orange-500',
            glow: 'shadow-orange-500/25'
        },
        {
            label: 'Locked Net Payable',
            value: data.locked.employees ? inr(data.locked.net) : '—',
            detail: data.locked.employees ? 'Loss of pay ' + inr(data.locked.lop) : 'No locked net yet',
            icon: FaArrowDown,
            gradient: 'from-teal-500 to-emerald-500',
            glow: 'shadow-teal-500/25'
        }
    ] : [];

    return (
        <div className="w-full min-w-0 space-y-5 sm:space-y-6 pb-10 overflow-x-hidden relative">
            {/* ==================== HERO HEADER ==================== */}
            <div className="avg-page-header relative bg-white/90 backdrop-blur-xl p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-lg shadow-[#0437cc]/25 shrink-0">
                            <FaMoneyCheckAlt className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">Payroll Analytics</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Payroll Dashboard</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Employee payroll preview, department breakdown, and locked trend
                            </p>
                        </div>
                    </div>

                    <div className="flex w-full flex-wrap gap-2.5 lg:w-auto lg:shrink-0">
                        <Button
                            variant="primary"
                            icon={FaDownload}
                            disabled={!data?.departments.length}
                            onClick={exportReport}
                            className="avg-action w-full sm:w-auto shadow-lg shadow-[#0437cc]/25 rounded-xl text-xs sm:text-sm py-2"
                        >
                            Export Report
                        </Button>
                    </div>
                </div>
            </div>

            {/* ==================== STAT CARDS ==================== */}
            {data && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
                    {statCards.map((stat, i) => {
                        const Icon = stat.icon;
                        return (
                            <div
                                key={i}
                                className="avg-panel group relative bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between overflow-hidden transition-all duration-300 hover:shadow-md"
                            >
                                <div className="relative min-w-0 pr-2">
                                    <p className="text-[10px] sm:text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1 truncate">
                                        {stat.label}
                                    </p>
                                    <p className="text-lg sm:text-xl lg:text-2xl font-black text-[#010a1f] tracking-tight tabular-nums truncate">
                                        {stat.value}
                                    </p>
                                    {stat.detail && (
                                        <p className="text-[10px] font-medium text-slate-400 mt-1 truncate">
                                            {stat.detail}
                                        </p>
                                    )}
                                </div>
                                <div className={`relative shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br ${stat.gradient} flex items-center justify-center text-white shadow-md ${stat.glow}`}>
                                    <Icon className="text-sm sm:text-base" />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* ==================== FILTER PANEL ==================== */}
            <section className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/40">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                        <FaFilter className="text-sm" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Payroll Overview Scope</h2>
                        <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                            Filter by cycle, organization, payroll status, or employee
                        </p>
                    </div>
                </div>

                <QueryFeedback query={options} label="payroll filters" />
                {options.data && (
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            update({ search: search.trim() });
                        }}
                        className="grid grid-cols-1 gap-3.5 p-4 sm:p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-end"
                    >
                        <PayrollSelect label="Month" value={month} options={months} onChange={(m) => update({ month: m })} />
                        <PayrollSelect
                            label="Year"
                            value={year}
                            options={options.data.years.map((item) => [String(item), item])}
                            onChange={(y) => update({ year: y })}
                        />
                        <OrganizationFilters options={options.data} filters={filters} update={update} />
                        <PayrollSelect
                            label="Payroll Status"
                            value={filters.status}
                            options={Object.entries(statusText)}
                            all="All statuses"
                            onChange={(status) => update({ status })}
                        />
                        <label className="min-w-0 text-xs font-semibold text-slate-600">
                            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Employee Search
                            </span>
                            <input
                                type="search"
                                className={field}
                                value={search}
                                maxLength={120}
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                    if (!event.target.value) update({ search: '' });
                                }}
                                placeholder="Name or employee ID"
                            />
                        </label>
                        <div className="flex items-end">
                            <Button
                                type="submit"
                                variant="primary"
                                icon={FaSearch}
                                className="avg-action w-full sm:w-auto rounded-xl text-xs py-2.5 shadow-md shadow-[#0437cc]/20"
                            >
                                Search
                            </Button>
                        </div>
                    </form>
                )}
            </section>

            <QueryFeedback query={report} label="payroll overview" />

            {data && (
                <>
                    {/* ==================== EMPLOYEE PAYROLL PREVIEW ==================== */}
                    <section className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                        <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/40">
                            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shrink-0 shadow-md shadow-[#0437cc]/20">
                                <FaListUl className="text-sm" />
                            </span>
                            <div className="min-w-0">
                                <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">
                                    Employee Payroll Preview · {periodName(period)}
                                </h2>
                                <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">{periodDetail}</p>
                            </div>
                        </div>

                        {!!data.estimates.employees && (
                            <p className="border-b border-slate-100 bg-blue-50/40 px-4 sm:px-5 py-3 text-xs font-semibold text-slate-700">
                                Live estimates for <strong className="text-[#0437cc]">{data.estimates.employees}</strong> unlocked employees · Gross{' '}
                                <strong className="tabular-nums">{inr(data.estimates.gross)}</strong> · Deductions{' '}
                                <strong className="text-red-600 tabular-nums">{inr(data.estimates.deductions)}</strong> · Estimated Net{' '}
                                <strong className="text-teal-700 tabular-nums">{inr(data.estimates.net)}</strong>
                            </p>
                        )}

                        {data.rows.length ? (
                            <div className={leftTableClass}>
                                <ReportTable label="Employee payroll preview" columns={employeeColumns}>
                                    <EmployeeRows rows={data.rows} onOpen={setSelection} status />
                                </ReportTable>
                            </div>
                        ) : (
                            <div className="p-12 text-center">
                                <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-3">
                                    <FaFileInvoiceDollar className="text-lg text-slate-300" />
                                </div>
                                <p className="text-xs sm:text-sm font-semibold text-slate-400">
                                    {data.mode === 'historical'
                                        ? 'No locked payroll matches these filters. Historical estimates are unavailable.'
                                        : data.mode === 'future'
                                            ? 'There are no available payroll records for this future period.'
                                            : 'No eligible payroll records match these filters.'}
                                </p>
                            </div>
                        )}
                        <Pagination data={data} setPage={(page) => update({ page })} />
                    </section>

                    <DepartmentBreakdown data={data.departments} />
                    <LockedTrend trend={data.trend} />
                </>
            )}

            {selection && (
                <ReportDialog title={selection.employeeName || 'Payroll details'} onClose={() => setSelection(null)}>
                    {selection.recordId ? (
                        <SavedEmployeeDetails query={breakdown} onPayslip={setPayslip} />
                    ) : (
                        <PayrollBreakdown
                            status={selection.status}
                            row={{
                                ...selection.detail,
                                employee_name: selection.employeeName,
                                employee_id: selection.employeeCode,
                                company: selection.company,
                                branch: selection.branch,
                                department: selection.department,
                                designation: selection.designation,
                                period,
                                salaryVersion: selection.salaryVersion
                            }}
                        />
                    )}
                </ReportDialog>
            )}

            {payslip && (
                <PayslipPreview
                    record={{ ...payslip, monthLabel: payslip.monthLabel || periodName(payslip.period) }}
                    path={'/api/sa-payslips/' + payslip.recordId + '/pdf'}
                    getAuthConfig={reportingAuth}
                    onClose={() => setPayslip(null)}
                />
            )}
        </div>
    );
}