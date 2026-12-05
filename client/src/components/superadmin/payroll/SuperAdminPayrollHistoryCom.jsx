import { useState } from 'react';
import * as XLSX from 'xlsx';
import toast from 'react-hot-toast';
import {
    FaArchive, FaCalendarAlt, FaDownload, FaFileInvoiceDollar,
    FaUsers, FaSearch, FaTimes, FaEye, FaFilter, FaHistory
} from 'react-icons/fa';
import Button from '../../common/Button';
import PayslipPreview from '../../common/PayslipPreview';
import {
    field, inr, months, orgDefaults, periodName,
    reportingAuth, reportingGet, reportingMessage, usePayrollQuery, when
} from './payrollReportingApi';
import {
    EmployeeRows, Facts, OrganizationFilters, Pagination, PayrollSelect,
    QueryFeedback, ReportDialog, ReportTable, SavedEmployeeDetails
} from './PayrollReportingUi';

const runColumns = [
    'Run / Cycle', 'Organization', 'Locked', 'Processed By', 'Employees',
    'Gross Earnings', 'Deductions', 'Net Payable', 'Status', 'Actions'
];
const employeeColumns = [
    'Employee', 'Organization', 'Gross earnings', 'Loss of pay',
    'Deductions', 'Net payable', 'Paid days', 'Actions'
];

const leftTableClass = '[&_th]:!text-left [&_td]:!text-left';

function RunDetails({ activeRun, filters, onClose }) {
    const [page, setPage] = useState(1);
    const [employee, setEmployee] = useState(null);
    const [payslip, setPayslip] = useState(null);
    const query = usePayrollQuery('/history/' + activeRun, { ...filters, page });
    const details = usePayrollQuery('/history/' + activeRun + '/employees/' + employee?.recordId, filters, Boolean(employee));
    const run = query.data?.run;

    return (
        <>
            <ReportDialog title={'Locked Payroll Run #' + activeRun} onClose={onClose}>
                <QueryFeedback query={query} label="locked run" />
                {run && (
                    <>
                        <div className="p-4 sm:p-5">
                            <p className="mb-3 text-xs text-slate-500">
                                Employee records and financial totals reflect the active archive filters.
                            </p>
                            <Facts
                                entries={[
                                    ['Payroll period', periodName(run.period)],
                                    ['Company', run.company],
                                    ['Branch', run.branch],
                                    ['Employee records', run.employees],
                                    ['Generated', when(run.createdAt)],
                                    ['Locked', when(run.lockedAt)],
                                    ['Processed by', run.processedBy],
                                    ['Status', 'Locked'],
                                    ['Gross earnings', inr(run.gross)],
                                    ['Loss of pay', inr(run.lop)],
                                    ['Other deductions', inr(run.other)],
                                    ['Total deductions', inr(run.deductions)],
                                    ['Net payable', inr(run.net)]
                                ]}
                            />
                        </div>
                        <div className={leftTableClass}>
                            <ReportTable label="Locked run employee records" columns={employeeColumns}>
                                <EmployeeRows rows={query.data.rows} onOpen={setEmployee} />
                            </ReportTable>
                        </div>
                        <Pagination data={query.data} setPage={setPage} />
                    </>
                )}
            </ReportDialog>

            {employee && (
                <ReportDialog title={employee.employeeName || 'Employee payroll breakdown'} onClose={() => setEmployee(null)}>
                    <SavedEmployeeDetails query={details} onPayslip={setPayslip} />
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
        </>
    );
}

const initial = { ...orgDefaults, month: '', year: '', from: '', to: '', search: '' };

export default function SuperAdminPayrollHistoryCom() {
    const options = usePayrollQuery('/reporting/options');
    const [filters, setFilters] = useState(initial);
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [active, setActive] = useState(null);
    const [exporting, setExporting] = useState(false);

    const query = usePayrollQuery('/history', { ...filters, page });
    const data = query.data;

    const update = (value) => {
        setFilters((previous) => ({ ...previous, ...value }));
        setPage(1);
    };

    const clear = () => {
        setSearch('');
        setFilters(initial);
        setPage(1);
    };

    async function exportArchive() {
        setExporting(true);
        try {
            const { data: records } = await reportingGet('/history/export', filters);
            const rows = records.map((row) => ({
                'Payroll run': row.runId,
                'Payroll period': row.period.slice(0, 7),
                Company: row.company,
                Branch: row.branch,
                Department: row.department,
                'Employee ID': row.employeeCode,
                Employee: row.employeeName,
                'Salary effective from': row.salaryVersion?.effectiveFrom,
                'Gross earnings': row.gross,
                'Loss of pay': row.lop,
                Deductions: row.deductions,
                'Net payable': row.net,
                Status: 'Locked',
                Generated: row.createdAt,
                Locked: row.lockedAt,
                'Processed by': row.processedBy
            }));
            const book = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), 'Locked payroll');
            XLSX.writeFile(book, 'Locked_Payroll_Archive.xlsx');
        } catch (error) {
            toast.error(reportingMessage(error));
        } finally {
            setExporting(false);
        }
    }

    const statCards = data ? [
        {
            label: 'Payroll Cycles',
            value: data.summary.cycles,
            detail: data.summary.latest ? 'Latest · ' + periodName(data.summary.latest) : 'No cycles yet',
            icon: FaCalendarAlt,
            gradient: 'from-[#0437cc] to-[#1f56d6]',
            glow: 'shadow-[#0437cc]/25'
        },
        {
            label: 'Locked Runs',
            value: data.summary.runs,
            detail: 'Completed runs in this scope',
            icon: FaArchive,
            gradient: 'from-slate-500 to-slate-600',
            glow: 'shadow-slate-500/25'
        },
        {
            label: 'Employee Records',
            value: data.summary.employees,
            detail: 'Gross ' + inr(data.summary.gross),
            icon: FaUsers,
            gradient: 'from-[#f77704] to-orange-500',
            glow: 'shadow-orange-500/25'
        },
        {
            label: 'Net Payable',
            value: inr(data.summary.net),
            detail: 'Deductions ' + inr(data.summary.deductions),
            icon: FaFileInvoiceDollar,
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
                            <FaArchive className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">Payroll Archive</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Payroll History</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Immutable archive of all completed and locked payroll cycles
                            </p>
                        </div>
                    </div>

                    <div className="flex w-full flex-wrap gap-2.5 lg:w-auto lg:shrink-0">
                        <Button
                            variant="primary"
                            icon={FaDownload}
                            loading={exporting}
                            disabled={!data?.total}
                            onClick={exportArchive}
                            className="avg-action w-full sm:w-auto shadow-lg shadow-[#0437cc]/25 rounded-xl text-xs sm:text-sm py-2"
                        >
                            Export Archive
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

            {/* ==================== ARCHIVE FILTERS ==================== */}
            <section className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/40">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                        <FaFilter className="text-sm" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Archive Filters</h2>
                        <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                            Filter by payroll cycle, saved organization, or lock date.
                        </p>
                    </div>
                </div>

                <QueryFeedback query={options} label="archive filters" />
                {options.data && (
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            update({ search: search.trim() });
                        }}
                        className="grid grid-cols-1 gap-3.5 p-4 sm:p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 items-end"
                    >
                        <PayrollSelect label="Month" value={filters.month} options={months} all="All months" onChange={(month) => update({ month })} />
                        <PayrollSelect
                            label="Year"
                            value={filters.year}
                            options={options.data.years.map((item) => [String(item), item])}
                            all="All years"
                            onChange={(year) => update({ year })}
                        />
                        <OrganizationFilters options={options.data} filters={filters} update={update} />
                        <label className="min-w-0 text-xs font-semibold text-slate-600">
                            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500">Locked From</span>
                            <input
                                type="date"
                                className={field}
                                value={filters.from}
                                max={filters.to || undefined}
                                onChange={(event) => update({ from: event.target.value })}
                            />
                        </label>
                        <label className="min-w-0 text-xs font-semibold text-slate-600">
                            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500">Locked To</span>
                            <input
                                type="date"
                                className={field}
                                value={filters.to}
                                min={filters.from || undefined}
                                onChange={(event) => update({ to: event.target.value })}
                            />
                        </label>
                        <label className="min-w-0 text-xs font-semibold text-slate-600">
                            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-500">Archive Search</span>
                            <input
                                type="search"
                                className={field}
                                value={search}
                                maxLength={120}
                                placeholder="Run ID, employee, or processed by"
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                    if (!event.target.value) update({ search: '' });
                                }}
                            />
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2 sm:col-span-2 lg:col-span-1">
                            <Button
                                type="submit"
                                variant="primary"
                                icon={FaSearch}
                                className="avg-action w-full sm:w-auto rounded-xl text-xs py-2.5 shadow-md shadow-[#0437cc]/20"
                            >
                                Search
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                icon={FaTimes}
                                onClick={clear}
                                className="avg-action w-full sm:w-auto rounded-xl text-xs py-2.5 border-slate-200 text-slate-600 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                            >
                                Clear
                            </Button>
                        </div>
                    </form>
                )}
            </section>

            {/* ==================== COMPLETED PAYROLL RUNS ==================== */}
            <section className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="p-5 border-b border-slate-100 flex items-center gap-3 bg-slate-50/40">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shrink-0 shadow-md shadow-[#0437cc]/20">
                        <FaHistory className="text-sm" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Completed Payroll Runs</h2>
                        <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">
                            Each row represents one immutable locked run.
                        </p>
                    </div>
                </div>

                <QueryFeedback query={query} label="payroll history" />
                {data && (
                    <>
                        {data.rows.length ? (
                            <>
                                {/* Mobile Card View */}
                                <div className="md:hidden divide-y divide-slate-100">
                                    {data.rows.map((row) => (
                                        <div key={row.id} className="p-4 space-y-3">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-bold text-[#010a1f]">
                                                        <span className="font-mono text-[#0437cc]">#{row.id}</span> · {periodName(row.period)}
                                                    </p>
                                                    <p className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                                                        {row.company || '—'} · {row.branch || '—'}
                                                    </p>
                                                </div>
                                                <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-teal-50 text-teal-700 border border-teal-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                                                    Locked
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
                                                <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                                                    <p className="text-[10px] font-bold uppercase text-slate-400">Employees</p>
                                                    <p className="text-xs font-bold text-slate-700 tabular-nums mt-0.5">{row.employees}</p>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                                                <span className="truncate">Locked: {when(row.lockedAt)}</span>
                                                <span className="truncate">By: {row.processedBy || '—'}</span>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => setActive(row.id)}
                                                className="avg-action w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#0437cc] bg-blue-50 hover:bg-[#0437cc] hover:text-white border border-blue-200 transition-all"
                                            >
                                                <FaEye className="text-[11px]" /> View Details
                                            </button>
                                        </div>
                                    ))}
                                </div>

                                {/* Desktop Table View */}
                                <div className={`hidden md:block ${leftTableClass}`}>
                                    <ReportTable label="Completed payroll runs" columns={runColumns}>
                                        {data.rows.map((row) => (
                                            <tr key={row.id} className="hover:bg-slate-50/60 transition-colors">
                                                <th scope="row" className="whitespace-nowrap px-5 py-3.5 text-left font-bold text-[#010a1f]">
                                                    <span className="font-mono text-[#0437cc]">#{row.id}</span>
                                                    <span className="block text-xs font-medium text-slate-500">{periodName(row.period)}</span>
                                                </th>
                                                <td className="px-5 py-3.5 text-left">
                                                    <span className="font-semibold text-[#010a1f]">{row.company || '—'}</span>
                                                    <span className="block text-xs text-slate-500">{row.branch || '—'}</span>
                                                </td>
                                                <td className="whitespace-nowrap px-5 py-3.5 text-left text-slate-600">{when(row.lockedAt)}</td>
                                                <td className="px-5 py-3.5 text-left text-slate-700">{row.processedBy || '—'}</td>
                                                <td className="px-5 py-3.5 text-left font-bold text-slate-700 tabular-nums">{row.employees}</td>
                                                <td className="px-5 py-3.5 text-left whitespace-nowrap tabular-nums font-bold text-[#010a1f]">{inr(row.gross)}</td>
                                                <td className="px-5 py-3.5 text-left whitespace-nowrap tabular-nums font-semibold text-red-600">{inr(row.deductions)}</td>
                                                <td className="px-5 py-3.5 text-left whitespace-nowrap tabular-nums font-black text-teal-700">{inr(row.net)}</td>
                                                <td className="px-5 py-3.5 text-left">
                                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[10px] font-bold text-teal-700">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                                                        Locked
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5 text-left whitespace-nowrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => setActive(row.id)}
                                                        className="avg-action inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#0437cc] bg-blue-50 hover:bg-[#0437cc] hover:text-white border border-blue-200 transition-all"
                                                    >
                                                        <FaEye className="text-[10px]" /> View Details
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </ReportTable>
                                </div>
                            </>
                        ) : (
                            <div className="p-12 text-center">
                                <div className="w-12 h-12 rounded-2xl bg-slate-50 flex items-center justify-center mx-auto mb-3">
                                    <FaArchive className="text-lg text-slate-300" />
                                </div>
                                <p className="text-xs sm:text-sm font-semibold text-slate-400">
                                    No completed payroll runs match these filters.
                                </p>
                            </div>
                        )}
                        <Pagination data={data} setPage={setPage} />
                    </>
                )}
            </section>

            {active != null && (
                <RunDetails key={active} activeRun={active} filters={filters} onClose={() => setActive(null)} />
            )}
        </div>
    );
}