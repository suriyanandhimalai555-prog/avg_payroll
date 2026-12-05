import { useEffect, useId, useRef, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import {
    FaCogs, FaInfoCircle, FaCheck, FaTimes, FaCalculator,
    FaListUl, FaLock, FaClipboardCheck, FaFileAlt, FaPlay,
    FaArrowRight, FaSearch, FaUsers, FaEye, FaSyncAlt,
    FaExclamationTriangle, FaMoneyBillWave, FaFileInvoiceDollar
} from 'react-icons/fa';
import Button from '../../common/Button';
import Select from '../../common/Select';
import Input from '../../common/Input';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL + '/api/sa-payroll' });
const auth = () => ({ headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } });
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const formatCurrency = (value) => (value == null ? '—' : money.format(value));
const messageOf = (error) => error.response?.data?.message || 'Unable to reach payroll. Please retry.';

const panel = 'avg-panel relative min-w-0 rounded-2xl border border-slate-100 bg-white shadow-sm overflow-hidden';
const tableWrap = 'avg-table-wrap w-full max-w-full overflow-x-auto custom-scrollbar';
const heading = 'border-b border-slate-100 bg-slate-50/70 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400';
const cell = 'px-4 py-3.5 align-middle';

const stageLabels = ['Draft', 'Calculate', 'Review', 'Approve', 'Lock'];
const stageIcons = [FaFileAlt, FaCalculator, FaClipboardCheck, FaCheck, FaLock];
const emptyScope = { period: '', companyId: '', branchId: '', departmentId: '' };
const pickerOptions = (rows) => (rows || []).map((row) => ({ value: String(row.id), label: row.name }));

const displayName = {
    basic: 'Basic salary',
    hra: 'HRA',
    conveyance: 'Conveyance',
    medical: 'Medical',
    specialAllowance: 'Special allowance',
    otherAllowances: 'Other allowances',
    epf: 'EPF',
    esi: 'ESI',
    healthInsurance: 'Health insurance',
    pt: 'Professional tax',
    tds: 'TDS',
    leaves: 'Configured leave deduction',
    absenceDeduction: 'Absence loss of pay',
    unpaidLeaveDeduction: 'Unpaid leave loss of pay',
    totalAttendanceDeduction: 'Total loss of pay'
};

function PayrollDialog({ title, subtitle, onClose, children }) {
    const ref = useRef(null);
    const titleId = useId();

    useEffect(() => {
        const dialog = ref.current;
        const previous = document.activeElement;
        dialog.showModal();
        return () => {
            dialog.close();
            if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
        };
    }, []);

    return (
        <dialog
            ref={ref}
            aria-labelledby={titleId}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            className="avg-panel avg-dialog fixed inset-0 m-auto w-[calc(100%-24px)] max-w-3xl rounded-3xl border border-slate-200 bg-white p-0 shadow-2xl overflow-hidden text-[var(--avg-text)] backdrop:bg-[#010a1f]/70 backdrop:backdrop-blur-md"
        >
            <div className="h-1 w-full bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704]"></div>
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-blue-50 to-indigo-50/40 px-5 sm:px-6 py-4">
                <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-white border border-blue-100 flex items-center justify-center text-[#0437cc] shadow-sm shrink-0">
                        <FaFileInvoiceDollar className="text-sm" />
                    </span>
                    <div className="min-w-0">
                        <h2 id={titleId} className="text-sm sm:text-base font-bold text-[#010a1f] truncate">{title}</h2>
                        {subtitle && <p className="text-[10px] text-slate-500 font-medium truncate">{subtitle}</p>}
                    </div>
                </div>
                <button
                    type="button"
                    className="avg-action w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0"
                    aria-label="Close dialog"
                    onClick={onClose}
                >
                    <FaTimes className="text-sm" />
                </button>
            </div>
            <div className="max-h-[78vh] overflow-y-auto custom-scrollbar p-5 sm:p-6">
                {children}
            </div>
        </dialog>
    );
}

function Facts({ rows }) {
    return (
        <dl className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2">
            {rows.map(([label, value]) => (
                <div key={label} className="bg-slate-50/80 border border-slate-100 rounded-xl p-3 flex items-baseline justify-between gap-3 min-w-0">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400 shrink-0">{label}</dt>
                    <dd className="min-w-0 break-words text-right text-xs sm:text-sm font-bold text-[#010a1f] tabular-nums">{value ?? '—'}</dd>
                </div>
            ))}
        </dl>
    );
}

function ResultsTable({ records, onDetails }) {
    const columns = [
        'Employee', 'Working', 'Present', 'Absent', 'Paid Leave', 'Unpaid Leave',
        'Payable Days', 'Per-Day Salary', 'Gross', 'Loss of Pay', 'Other Ded.',
        'Total Ded.', 'Net Payable', 'Status', 'Actions'
    ];

    return (
        <div className={tableWrap} tabIndex={0} role="region" aria-label="Employee payroll results">
            <table className="w-full min-w-[1220px] text-left text-xs border-collapse">
                <thead className={heading}>
                    <tr>
                        {columns.map((label) => (
                            <th scope="col" key={label} className={`${cell} whitespace-nowrap ${label === 'Actions' ? 'text-right' : ''}`}>
                                {label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {records.map((row) => {
                        const hasBlocker = Boolean(row.blockers?.length);
                        const hasWarning = Boolean(row.warnings?.length);
                        return (
                            <tr key={row.employee_account_id} className="hover:bg-slate-50/60 transition-colors">
                                <th scope="row" className={`${cell} text-left`}>
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white flex items-center justify-center font-bold text-[11px] shrink-0">
                                            {(row.employee_name || 'E').charAt(0)}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="font-bold text-[#010a1f] truncate">{row.employee_name}</p>
                                            <span className="font-mono text-[10px] font-semibold text-slate-500">{row.employee_id}</span>
                                        </div>
                                    </div>
                                </th>
                                {[row.countableDays, row.presentDays, row.absentDays, row.paidLeaveDays, row.unpaidLeaveDays, row.totalPaidDays].map((value, index) => (
                                    <td key={index} className={`${cell} font-semibold text-slate-700 tabular-nums`}>{value ?? '—'}</td>
                                ))}
                                {[
                                    { val: row.dailyRate, cls: 'text-slate-700' },
                                    { val: row.grossSalary, cls: 'font-bold text-[#010a1f]' },
                                    { val: row.deductions?.totalAttendanceDeduction, cls: 'text-red-600 font-semibold' },
                                    { val: row.otherDeductions, cls: 'text-red-600 font-semibold' },
                                    { val: row.totalDeductions, cls: 'text-red-700 font-bold' },
                                    { val: row.netSalary, cls: 'text-teal-700 font-black' }
                                ].map((item, index) => (
                                    <td key={index} className={`${cell} whitespace-nowrap tabular-nums ${item.cls}`}>
                                        {formatCurrency(item.val)}
                                    </td>
                                ))}
                                <td className={cell}>
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                                        hasBlocker
                                            ? 'bg-red-50 text-red-700 border-red-200'
                                            : hasWarning
                                                ? 'bg-orange-50 text-orange-700 border-orange-200'
                                                : 'bg-teal-50 text-teal-700 border-teal-200'
                                    }`}>
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                            hasBlocker ? 'bg-red-500' : hasWarning ? 'bg-orange-500' : 'bg-teal-500'
                                        }`}></span>
                                        <span className="max-w-[180px] truncate">
                                            {hasBlocker ? row.blockers.join(' ') : hasWarning ? row.warnings.join(' ') : 'Calculated'}
                                        </span>
                                    </span>
                                </td>
                                <td className={`${cell} text-right`}>
                                    <button
                                        type="button"
                                        onClick={() => onDetails(row)}
                                        className="avg-action inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#0437cc] bg-blue-50 hover:bg-[#0437cc] hover:text-white border border-blue-200 transition-all whitespace-nowrap"
                                    >
                                        <FaEye className="text-[10px]" /> Details
                                    </button>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

function RecordDetails({ row }) {
    const monetaryRows = (items) =>
        Object.entries(items || {})
            .filter(([, value]) => value !== 0)
            .map(([key, value]) => [displayName[key] || key, formatCurrency(value)]);

    return (
        <div className="space-y-5">
            <Facts
                rows={[
                    ['Employee ID', row.employee_id],
                    ['Company', row.company],
                    ['Branch', row.branch],
                    ['Department', row.department],
                    ['Designation', row.designation],
                    ['Payroll Period', row.period],
                    ['Assigned Shift', row.shift],
                    ['Salary Config', row.salaryVersion?.source],
                    ['Revision Ref', row.salaryVersion?.id ? '#' + row.salaryVersion.id : null],
                    ['Effective From', row.salaryVersion?.effectiveFrom],
                    ['Annual CTC', formatCurrency(row.annualCtc)]
                ]}
            />

            {!!row.blockers?.length && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-red-700 mb-2 flex items-center gap-1.5">
                        <FaExclamationTriangle /> Blockers Requiring Resolution
                    </p>
                    <ul className="list-disc space-y-1 pl-5 text-xs font-medium text-red-700">
                        {row.blockers.map((issue) => <li key={issue}>{issue}</li>)}
                    </ul>
                </div>
            )}

            {!!row.warnings?.length && (
                <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-orange-700 mb-2">Warnings</p>
                    <ul className="list-disc space-y-1 pl-5 text-xs font-medium text-orange-800">
                        {row.warnings.map((issue) => <li key={issue}>{issue}</li>)}
                    </ul>
                </div>
            )}

            {row.grossSalary != null && (
                <>
                    <section className="space-y-3 border-t border-slate-100 pt-4">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700">Earnings</h3>
                        <Facts rows={[...monetaryRows(row.earnings), ['Gross Earnings', formatCurrency(row.grossSalary)]]} />
                    </section>

                    <section className="space-y-3 border-t border-slate-100 pt-4">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#0437cc]">Attendance &amp; Leave</h3>
                        <Facts
                            rows={[
                                ['Working Days', row.countableDays],
                                ['Present', row.presentDays],
                                ['Absent', row.absentDays],
                                ['Paid Leave', row.paidLeaveDays],
                                ['Unpaid Leave', row.unpaidLeaveDays],
                                ['Unclassified Leave', row.unclassifiedLeaveDays],
                                ['Weekly Offs', row.weekOffCount],
                                ['Holidays', row.holidayDays],
                                ['Projected Days', row.projectedDays],
                                ['Payable Days', row.totalPaidDays],
                                ['Per-Day Salary', formatCurrency(row.dailyRate)]
                            ]}
                        />
                        {!!row.attendance?.length && (
                            <details className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
                                <summary className="cursor-pointer font-bold text-[#010a1f]">
                                    Recorded Attendance ({row.attendance.length})
                                </summary>
                                <ul className="space-y-1.5 pt-2.5">
                                    {row.attendance.map((day, index) => (
                                        <li key={index} className="break-words font-mono text-[11px]">
                                            {day.date} · {day.status || 'Recorded'} · {day.clock_in || '—'} to {day.clock_out || '—'}
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        )}
                        {!!row.approvedLeave?.length && (
                            <details className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
                                <summary className="cursor-pointer font-bold text-[#010a1f]">
                                    Approved Leave Periods ({row.approvedLeave.length})
                                </summary>
                                <ul className="space-y-1.5 pt-2.5">
                                    {row.approvedLeave.map((leave, index) => (
                                        <li key={index} className="font-mono text-[11px]">
                                            {leave.from_date} to {leave.to_date} · {leave.paid_status || 'Unclassified'}
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        )}
                    </section>

                    <section className="space-y-3 border-t border-slate-100 pt-4">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-red-600">Deductions &amp; Net Payable</h3>
                        <Facts
                            rows={[
                                ...monetaryRows(row.deductions),
                                ['Total Deductions', formatCurrency(row.totalDeductions)],
                                ['Net Payable', formatCurrency(row.netSalary)]
                            ]}
                        />
                    </section>
                </>
            )}
        </div>
    );
}

const SuperAdminGeneratePayrollCom = () => {
    const [scope, setScope] = useState(emptyScope);
    const [options, setOptions] = useState(null);
    const [loadedScope, setLoadedScope] = useState(null);
    const [selected, setSelected] = useState([]);
    const [search, setSearch] = useState('');
    const [runs, setRuns] = useState({ period: '', rows: [] });
    const [optionsError, setOptionsError] = useState(null);
    const [runsError, setRunsError] = useState(null);
    const [revision, setRevision] = useState(0);
    const [preview, setPreview] = useState(null);
    const [step, setStep] = useState(0);
    const [busy, setBusy] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [apiError, setApiError] = useState('');
    const [dialog, setDialog] = useState(null);
    const [acceptIncomplete, setAcceptIncomplete] = useState(false);
    const operation = useRef(false);
    const review = useRef(null);

    const currentPeriod = scope.period || options?.periods[0]?.value || '';
    const effectiveScope = { ...scope, period: currentPeriod };
    const scopeKey = JSON.stringify(scope);
    const optionsLoading = loadedScope?.key !== scopeKey || loadedScope?.revision !== revision;
    const isProcessing = busy === 'preview';
    const employees = optionsLoading ? [] : options?.employees || [];
    const availableIds = new Set(employees.filter((employee) => !employee.finalized).map((employee) => employee.id));
    const selectedIds = selected.filter((id) => availableIds.has(id));
    const selectedSet = new Set(selectedIds);
    const selectionCount = selectedIds.length;
    const searchTerm = search.trim().toLowerCase();
    const visibleEmployees = employees.filter((employee) =>
        [employee.name, employee.code, employee.branch, employee.department, employee.designation].some((value) =>
            value?.toLowerCase().includes(searchTerm)
        )
    );
    const visibleIds = visibleEmployees.filter((employee) => !employee.finalized).map((employee) => employee.id);
    const stageIndex = isProcessing ? 1 : step;
    const stages = stageLabels.map((label, i) => ({
        label,
        icon: stageIcons[i],
        active: i === stageIndex,
        done: i < stageIndex || stageIndex === 4,
        highlight: i === 2 ? 'orange' : ''
    }));
    const payrollHistory = runs.period === currentPeriod ? runs.rows : [];
    const isLoading = runs.period !== currentPeriod;

    useEffect(() => {
        const controller = new AbortController();
        const params = Object.fromEntries(Object.entries(scope).filter(([, value]) => value !== ''));
        api.get('/options', { ...auth(), params, signal: controller.signal })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                setOptions(data);
                setOptionsError(null);
                setLoadedScope({ key: scopeKey, revision });
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                setOptionsError({ key: scopeKey, revision, message: messageOf(error) });
            });
        return () => controller.abort();
    }, [scope, scopeKey, revision]);

    useEffect(() => {
        if (!currentPeriod) return;
        const controller = new AbortController();
        api.get('/generate/runs', { ...auth(), params: { period: currentPeriod }, signal: controller.signal })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                setRuns({ period: currentPeriod, rows: data });
                setRunsError(null);
            })
            .catch((error) => {
                if (!controller.signal.aborted) setRunsError({ period: currentPeriod, message: messageOf(error) });
            });
        return () => controller.abort();
    }, [currentPeriod, revision]);

    function invalidate() {
        setPreview(null);
        setStep(0);
        setApiError('');
        setSuccessMsg('');
    }

    function changeScope(event) {
        const { name, value } = event.target;
        setScope((previous) => ({
            ...previous,
            [name]: value,
            ...(name === 'companyId' && { branchId: '', departmentId: '' }),
            ...(name === 'branchId' && { departmentId: '' })
        }));
        setSelected([]);
        setSearch('');
        invalidate();
    }

    function reset() {
        setScope(emptyScope);
        setSelected([]);
        setSearch('');
        invalidate();
    }

    function updateSelection(ids, checked) {
        const next = checked ? [...new Set([...selectedIds, ...ids])] : selectedIds.filter((id) => !ids.includes(id));
        invalidate();
        if (next.length > 500) {
            setApiError('Select at most 500 employees per run. Use a branch, department, or search to narrow the list.');
            return;
        }
        setSelected(next);
    }

    async function perform(action, task) {
        if (operation.current) return;
        operation.current = true;
        setBusy(action);
        setApiError('');
        try {
            await task();
        } catch (error) {
            const message = messageOf(error);
            setApiError(message);
            toast.error(message);
            if (action === 'generate' && [400, 409].includes(error.response?.status)) {
                setDialog(null);
                setPreview(null);
                setStep(0);
                setRevision((value) => value + 1);
            }
        } finally {
            operation.current = false;
            setBusy('');
        }
    }

    function calculate(input) {
        return perform('preview', async () => {
            setPreview(null);
            setStep(0);
            setSuccessMsg('');
            const { data } = await api.post('/preview', input, auth());
            setPreview(data);
            setStep(2);
            if (data.blocked) toast.error('Some employees require payroll configuration or are ineligible.');
            else toast.success('Payroll calculation is ready for review.');
            requestAnimationFrame(() => review.current?.scrollIntoView({ block: 'nearest' }));
        });
    }

    const handleCalculate = () => calculate({ ...effectiveScope, employeeIds: selectedIds });

    function reopenDraft(run) {
        const { period, companyId, branchId, departmentId, employeeIds } = run.scope;
        setScope({
            period,
            companyId: String(companyId ?? ''),
            branchId: String(branchId ?? ''),
            departmentId: String(departmentId ?? '')
        });
        setSelected(employeeIds || []);
        setSearch('');
        void calculate(run.scope);
    }

    function generate() {
        return perform('generate', async () => {
            const { data } = await api.post(
                '/generate',
                {
                    ...preview.selection,
                    fingerprint: preview.fingerprint,
                    confirmed: true,
                    acceptIncomplete
                },
                auth()
            );
            setPreview(null);
            setSelected([]);
            setStep(4);
            setDialog(null);
            setSuccessMsg('Payroll run #' + data.id + ' was locked. Net payable was saved for the selected employees.');
            setRevision((value) => value + 1);
            toast.success('Payroll generated and locked.');
        });
    }

    function viewRun(id) {
        return perform('view', async () => {
            const { data } = await api.get('/generate/runs/' + id, auth());
            setDialog({ type: 'run', run: data });
        });
    }

    function reviewConfirmation() {
        setAcceptIncomplete(false);
        setDialog({ type: 'confirm' });
    }

    return (
        <div className="relative w-full min-w-0 space-y-5 pb-10 sm:space-y-6 overflow-x-hidden">
            {/* ==================== NON-STICKY HEADER ==================== */}
            <div className="avg-panel avg-page-header relative bg-white/90 backdrop-blur-xl p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-[#f77704]/[0.03] rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transition-all duration-300 ${
                            isProcessing
                                ? 'bg-gradient-to-br from-[#f77704] to-orange-500 shadow-[#f77704]/25'
                                : 'bg-gradient-to-br from-[#0437cc] to-[#1f56d6] shadow-[#0437cc]/25'
                        }`}>
                            <FaCogs className={`text-lg sm:text-xl ${isProcessing ? 'animate-spin' : ''}`} />
                        </span>
                        <div className="min-w-0">
                            <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border mb-1.5 transition-colors ${
                                isProcessing ? 'bg-orange-50 border-orange-100' : 'bg-blue-50 border-blue-100'
                            }`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${isProcessing ? 'bg-[#f77704] animate-pulse' : 'bg-[#0437cc]'}`}></span>
                                <span className={`text-[9px] font-bold uppercase tracking-[0.12em] ${isProcessing ? 'text-[#f77704]' : 'text-[#0437cc]'}`}>
                                    {isProcessing ? 'Processing' : 'Payroll Engine'}
                                </span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">Generate Payroll</h1>
                            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                {isProcessing ? 'Calculating payroll metrics…' : 'Run payroll calculations for the selected cycle'}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto shrink-0">
                        <Button
                            variant="ghost"
                            icon={FaTimes}
                            onClick={reset}
                            disabled={Boolean(busy)}
                            className="avg-action w-full sm:w-auto text-slate-500 hover:bg-slate-100 rounded-xl text-xs sm:text-sm py-2"
                        >
                            Reset
                        </Button>
                        <Button
                            variant="primary"
                            icon={FaCalculator}
                            className="avg-action w-full sm:w-auto shadow-lg shadow-[#0437cc]/25 rounded-xl text-xs sm:text-sm py-2"
                            onClick={handleCalculate}
                            disabled={Boolean(busy) || !selectionCount || optionsLoading}
                        >
                            {isProcessing ? (
                                <span className="flex items-center justify-center gap-2">
                                    <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin"></span>
                                    Calculating...
                                </span>
                            ) : 'Calculate Payroll'}
                        </Button>
                    </div>
                </div>
            </div>

            {/* ==================== INFO BANNER ==================== */}
            <div className="avg-panel relative bg-gradient-to-br from-blue-50 to-indigo-50/50 border border-blue-100 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3 sm:gap-4 items-start shadow-sm overflow-hidden">
                <div className="absolute -top-8 -right-8 w-32 h-32 bg-blue-200/30 rounded-full blur-3xl pointer-events-none"></div>

                <span className="relative w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 shadow-sm border border-blue-100 mt-0.5">
                    <FaInfoCircle className="text-blue-500 text-sm" />
                </span>

                <div className="relative min-w-0 w-full">
                    <p className="text-sm font-bold text-[#010a1f]">How is Payroll Calculated?</p>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed mb-4">
                        Payroll uses configured salary components, recorded attendance, approved leave and the work calendar to calculate net pay.
                    </p>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="relative bg-white/75 backdrop-blur-sm border border-blue-100 rounded-2xl p-4 overflow-hidden">
                            <div className="relative flex items-center gap-2 mb-3">
                                <span className="w-6 h-6 rounded-lg bg-blue-100 flex items-center justify-center text-[#0437cc] text-[10px] font-black">1</span>
                                <p className="text-[11px] sm:text-xs font-bold text-[#0437cc] uppercase tracking-wider">System Calculation Logic</p>
                            </div>
                            <div className="relative space-y-1.5 text-[11px] sm:text-xs">
                                {[
                                    { label: 'Employee' },
                                    { label: 'Salary Structure' },
                                    { label: 'Attendance & Leave', note: 'Loss of Pay deductions' },
                                    { label: 'Statutory Deductions', note: 'PF, ESI, PT' },
                                    { label: 'Tax', note: 'TDS' },
                                    { label: 'Net Salary', bold: true }
                                ].map((item, i) => (
                                    <div key={i} className="flex items-center gap-2 min-w-0">
                                        <span className="text-slate-300 text-[9px] shrink-0 w-3">↓</span>
                                        <span className={`font-mono font-semibold shrink-0 ${item.bold ? 'text-green-700' : 'text-slate-700'}`}>
                                            {item.label}
                                        </span>
                                        {item.note && <span className="text-[10px] text-slate-400 font-mono truncate">({item.note})</span>}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="relative bg-white/75 backdrop-blur-sm border border-blue-100 rounded-2xl p-4 overflow-hidden">
                            <div className="relative flex items-center gap-2 mb-3">
                                <span className="w-6 h-6 rounded-lg bg-orange-100 flex items-center justify-center text-[#f77704] text-[10px] font-black">2</span>
                                <p className="text-[11px] sm:text-xs font-bold text-[#f77704] uppercase tracking-wider">Processing Pipeline</p>
                            </div>
                            <div className="relative space-y-1.5 text-[11px] sm:text-xs">
                                {[
                                    { label: 'Draft', note: 'Initial Selection' },
                                    { label: 'Calculate', note: 'Run Algorithms' },
                                    { label: 'Review', note: 'Manual verification' },
                                    { label: 'Approve', note: 'Admin sign-off' },
                                    { label: 'Lock', note: 'Freezes data' }
                                ].map((item, i) => (
                                    <div key={i} className="flex items-center gap-2 min-w-0">
                                        <span className="text-slate-300 text-[9px] shrink-0 w-3">↓</span>
                                        <span className="font-mono font-semibold text-slate-700 shrink-0">{item.label}</span>
                                        <span className="text-[10px] text-slate-400 font-mono truncate">({item.note})</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ==================== MESSAGES ==================== */}
            {successMsg && (
                <div className="relative bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 text-green-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-green-200 shrink-0">
                        <FaCheck className="text-green-600 text-xs" />
                    </span>
                    <span role="status">{successMsg}</span>
                </div>
            )}

            {apiError && (
                <div className="relative bg-gradient-to-r from-red-50 to-orange-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-red-200 shrink-0">
                        <FaTimes className="text-red-600 text-xs" />
                    </span>
                    <span role="alert">{apiError}</span>
                </div>
            )}

            {/* ==================== NEW PAYROLL RUN ==================== */}
            <section className={panel}>
                <div className="flex items-center gap-3 border-b border-slate-100 p-5 bg-slate-50/40">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white shadow-md shadow-[#0437cc]/20">
                        <FaPlay className="text-xs" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm font-bold text-[#010a1f] sm:text-base">New Payroll Run</h2>
                        <p className="mt-0.5 text-xs text-slate-500">Configure the target cycle and select employees to include</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-5 items-end">
                    <Select label="Target Month" name="period" value={currentPeriod} onChange={changeScope} options={options?.periods} disabled={Boolean(busy) || !options} />
                    <Select label="Company" name="companyId" value={scope.companyId} onChange={changeScope} options={pickerOptions(options?.companies)} disabled={Boolean(busy) || !options} />
                    <Select
                        label="Branch"
                        name="branchId"
                        value={scope.branchId || 'all'}
                        onChange={(event) => changeScope({ target: { name: 'branchId', value: event.target.value === 'all' ? '' : event.target.value } })}
                        options={[{ value: 'all', label: 'All Branches' }, ...pickerOptions(optionsLoading ? [] : options?.branches)]}
                        disabled={Boolean(busy) || !scope.companyId || optionsLoading}
                    />
                    <Select
                        label="Department Filter"
                        name="departmentId"
                        value={scope.departmentId || 'all'}
                        onChange={(event) => changeScope({ target: { name: 'departmentId', value: event.target.value === 'all' ? '' : event.target.value } })}
                        options={[
                            { value: 'all', label: 'All Departments' },
                            ...(optionsLoading ? [] : options?.departments || []).map((row) => ({
                                value: String(row.id),
                                label: scope.branchId ? row.name : row.name + ' · ' + row.branch
                            }))
                        ]}
                        disabled={Boolean(busy) || !scope.companyId || optionsLoading}
                    />
                    <div className="sm:col-span-2 lg:col-span-1 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] p-3.5 text-white shadow-md shadow-[#0437cc]/20 flex items-center justify-between gap-2">
                        <div>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100">Target Employees</p>
                            <p className="text-2xl font-black tabular-nums leading-tight mt-0.5">{optionsLoading ? '—' : selectionCount}</p>
                        </div>
                        <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                            <FaUsers className="text-sm" />
                        </span>
                    </div>
                </div>

                {optionsError?.key === scopeKey && optionsError?.revision === revision ? (
                    <div role="alert" className="px-5 pb-5 text-sm text-red-600 flex flex-wrap items-center gap-3">
                        <span>{optionsError.message}</span>
                        <Button size="sm" variant="outline" icon={FaSyncAlt} className="avg-action rounded-xl text-xs" onClick={() => setRevision((value) => value + 1)}>
                            Retry Options
                        </Button>
                    </div>
                ) : optionsLoading ? (
                    <div role="status" className="px-5 pb-5 flex items-center gap-2.5 text-xs font-semibold text-slate-500">
                        <span className="w-4 h-4 border-2 border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin"></span>
                        Loading payroll selection…
                    </div>
                ) : (
                    <>
                        <p className="px-5 pb-4 text-xs font-medium text-slate-500">
                            Cycle Window: <strong className="text-[#010a1f]">{options?.period.firstDay}</strong> to <strong className="text-[#010a1f]">{options?.period.lastDay}</strong>
                            {options?.historical && ' · Historical period. Previously locked runs can be viewed, but effective-dated salary and organization inputs are unavailable for new calculations.'}
                        </p>

                        {scope.companyId && (
                            <div className="border-t border-slate-100">
                                <div className="flex flex-col gap-3 p-4 sm:p-5 sm:flex-row sm:items-end sm:justify-between bg-slate-50/40">
                                    <div className="w-full sm:max-w-xs">
                                        <Input
                                            label="Search Employees"
                                            name="payrollEmployeeSearch"
                                            value={search}
                                            placeholder="Name, ID, branch or dept…"
                                            icon={FaSearch}
                                            onChange={(event) => setSearch(event.target.value)}
                                            disabled={Boolean(busy)}
                                        />
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="avg-action rounded-xl text-xs border-slate-200"
                                            disabled={Boolean(busy) || !visibleIds.length}
                                            onClick={() => updateSelection(visibleIds, true)}
                                        >
                                            Select All Shown
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="avg-action rounded-xl text-xs text-slate-500"
                                            disabled={Boolean(busy) || !selectionCount}
                                            onClick={() => updateSelection(selectedIds, false)}
                                        >
                                            Deselect All
                                        </Button>
                                    </div>
                                </div>

                                {visibleEmployees.length ? (
                                    <div className={tableWrap + ' max-h-72'} tabIndex={0} role="region" aria-label="Employees available for payroll">
                                        <table className="w-full min-w-[680px] text-left text-xs border-collapse">
                                            <thead className={heading}>
                                                <tr>
                                                    {['Select', 'Employee', 'Branch', 'Department', 'Shift', 'Readiness'].map((label) => (
                                                        <th key={label} scope="col" className={`${cell} whitespace-nowrap`}>{label}</th>
                                                    ))}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {visibleEmployees.map((employee) => (
                                                    <tr key={employee.id} className={`transition-colors ${selectedSet.has(employee.id) ? 'bg-blue-50/40' : 'hover:bg-slate-50/60'}`}>
                                                        <td className={cell}>
                                                            <input
                                                                type="checkbox"
                                                                className="size-4 accent-[#0437cc] cursor-pointer"
                                                                aria-label={'Select ' + employee.name}
                                                                checked={selectedSet.has(employee.id)}
                                                                disabled={Boolean(busy) || employee.finalized}
                                                                onChange={(event) => updateSelection([employee.id], event.target.checked)}
                                                            />
                                                        </td>
                                                        <th scope="row" className={`${cell} text-left`}>
                                                            <p className="font-bold text-[#010a1f]">{employee.name}</p>
                                                            <span className="font-mono text-[10px] font-semibold text-slate-500">{employee.code}</span>
                                                        </th>
                                                        <td className={`${cell} font-medium text-slate-700`}>{employee.branch}</td>
                                                        <td className={`${cell} font-medium text-slate-700`}>{employee.department}</td>
                                                        <td className={`${cell} text-slate-600`}>{employee.shift || '—'}</td>
                                                        <td className={cell}>
                                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                                                                employee.finalized
                                                                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                                                                    : employee.salaryConfigured
                                                                        ? 'bg-teal-50 text-teal-700 border-teal-200'
                                                                        : 'bg-orange-50 text-orange-700 border-orange-200'
                                                            }`}>
                                                                <span className={`w-1.5 h-1.5 rounded-full ${
                                                                    employee.finalized ? 'bg-slate-400' : employee.salaryConfigured ? 'bg-teal-500' : 'bg-orange-500'
                                                                }`}></span>
                                                                {employee.finalized ? 'Already Locked' : employee.salaryConfigured ? 'Salary Configured' : 'Salary Setup Required'}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <p className="px-5 py-8 text-center text-xs sm:text-sm font-semibold text-slate-400">
                                        {searchTerm ? 'No employees match this search.' : 'No eligible employees in this scope.'}
                                    </p>
                                )}
                            </div>
                        )}
                    </>
                )}
            </section>

            {/* ==================== STAGES VISUALIZER ==================== */}
            <div className="avg-panel relative bg-white rounded-2xl shadow-sm border border-slate-100 p-5 sm:p-6 overflow-hidden">
                <div className="absolute -top-24 -right-24 w-56 h-56 bg-[#f77704]/[0.03] rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex items-center gap-3 mb-5">
                    <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-[#f77704]/20">
                        <FaClipboardCheck className="text-sm" />
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">Processing Pipeline</h2>
                        <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5 truncate">Real-time progress through each stage</p>
                    </div>
                </div>

                <div className="relative hidden md:flex justify-between items-center">
                    <div className="absolute top-5 left-0 right-0 h-1 bg-slate-100 rounded-full -z-0"></div>
                    <div
                        className="absolute top-5 left-0 h-1 bg-gradient-to-r from-[#0437cc] via-[#1f56d6] to-[#f77704] rounded-full -z-0 transition-all duration-700"
                        style={{ width: String(stageIndex * 25) + '%' }}
                    ></div>

                    {stages.map((stage) => {
                        const Icon = stage.icon;
                        return (
                            <div key={stage.label} className="relative flex flex-col items-center bg-white px-2">
                                <div className={`relative w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm shadow-md ring-4 ring-white transition-all duration-500 ${
                                    stage.done
                                        ? stage.highlight === 'orange'
                                            ? 'bg-gradient-to-br from-[#f77704] to-orange-500 text-white shadow-[#f77704]/25'
                                            : 'bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white shadow-[#0437cc]/25'
                                        : stage.active
                                            ? 'bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white shadow-[#0437cc]/25'
                                            : 'bg-slate-100 text-slate-400'
                                }`}>
                                    <Icon className="text-xs" />
                                    {stage.active && !stage.done && (
                                        <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#f77704] border-2 border-white animate-pulse"></span>
                                    )}
                                </div>
                                <span className={`text-[11px] font-bold mt-2 transition-colors ${stage.active ? 'text-[#010a1f]' : 'text-slate-400'}`}>
                                    {stage.label}
                                </span>
                            </div>
                        );
                    })}
                </div>

                <div className="relative md:hidden space-y-2.5">
                    {stages.map((stage) => {
                        const Icon = stage.icon;
                        return (
                            <div key={stage.label} className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100">
                                <div className={`shrink-0 w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs transition-all duration-500 ${
                                    stage.active || stage.done
                                        ? 'bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white shadow-md shadow-[#0437cc]/25'
                                        : 'bg-slate-200/70 text-slate-400'
                                }`}>
                                    <Icon className="text-[10px]" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className={`text-xs font-bold ${stage.active ? 'text-[#010a1f]' : 'text-slate-400'}`}>{stage.label}</p>
                                </div>
                                {stage.active && !stage.done && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc] animate-pulse"></span>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* ==================== REVIEW / APPROVE SECTION ==================== */}
            {preview && (
                <section ref={review} className={panel}>
                    <div className="p-5 border-b border-slate-100 bg-slate-50/40 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-500 flex items-center justify-center text-white shrink-0 shadow-md shadow-teal-500/20">
                                    <FaMoneyBillWave className="text-sm" />
                                </span>
                                <div className="min-w-0">
                                    <h2 className="text-sm sm:text-base font-bold text-[#010a1f] truncate">
                                        {step === 3 ? 'Approve Payroll' : 'Review Payroll'}
                                    </h2>
                                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                                        {preview.period.monthLabel} · {preview.organization.company} · {preview.organization.branch || 'All Branches'}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {preview.incomplete && !options?.historical && (
                            <p className="text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-2.5">
                                Live preview as of {preview.asOf}. Payable days can include projected workdays for dates later in this cycle.
                            </p>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {[
                                ['Selected', preview.records.length, 'text-[#010a1f]'],
                                ['Calculated', preview.totals.calculated, 'text-teal-700'],
                                ['Requiring Attention', preview.totals.attention, preview.totals.attention > 0 ? 'text-red-600' : 'text-[#010a1f]'],
                                ['Gross Earnings', preview.totals.calculated ? formatCurrency(preview.totals.gross) : '—', 'text-[#0437cc]'],
                                ['Loss of Pay', preview.totals.calculated ? formatCurrency(preview.totals.lop) : '—', 'text-red-600'],
                                ['Configured Deductions', preview.totals.calculated ? formatCurrency(preview.totals.configured) : '—', 'text-red-600'],
                                ['Total Deductions', preview.totals.calculated ? formatCurrency(preview.totals.deductions) : '—', 'text-red-700'],
                                ['Net Payable', preview.totals.calculated ? formatCurrency(preview.totals.net) : '—', 'text-emerald-700']
                            ].map(([label, value, color]) => (
                                <div key={label} className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</p>
                                    <p className={`mt-1 break-words text-base font-black tabular-nums ${color}`}>{value}</p>
                                </div>
                            ))}
                        </div>
                    </div>

                    <ResultsTable records={preview.records} onDetails={(row) => setDialog({ type: 'employee', row })} />

                    <div className="flex flex-col sm:flex-row flex-wrap justify-end gap-2.5 p-5 border-t border-slate-100 bg-slate-50/40">
                        <Button
                            variant="ghost"
                            className="avg-action w-full sm:w-auto rounded-xl text-xs"
                            disabled={Boolean(busy)}
                            onClick={() => {
                                if (step === 3) setStep(2);
                                else invalidate();
                            }}
                        >
                            {step === 3 ? 'Back to Review' : 'Back to Draft'}
                        </Button>
                        <Button
                            variant="outline"
                            icon={FaSyncAlt}
                            className="avg-action w-full sm:w-auto rounded-xl text-xs border-slate-200"
                            disabled={Boolean(busy)}
                            onClick={() => calculate(preview.selection)}
                        >
                            Recalculate
                        </Button>
                        {step === 3 ? (
                            <Button
                                icon={FaLock}
                                className="avg-action w-full sm:w-auto rounded-xl text-xs shadow-lg shadow-[#0437cc]/25"
                                disabled={Boolean(busy) || preview.blocked}
                                onClick={reviewConfirmation}
                            >
                                Lock Payroll
                            </Button>
                        ) : (
                            <Button
                                icon={FaArrowRight}
                                className="avg-action w-full sm:w-auto rounded-xl text-xs shadow-lg shadow-[#0437cc]/25"
                                disabled={Boolean(busy) || preview.blocked}
                                onClick={() => setStep(3)}
                            >
                                Review &amp; Approve
                            </Button>
                        )}
                    </div>
                </section>
            )}

            {/* ==================== PAYROLL RUN HISTORY ==================== */}
            <section className={panel}>
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5 bg-slate-50/40">
                    <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#f77704] to-orange-500 text-white shadow-md shadow-[#f77704]/20">
                            <FaListUl className="text-sm" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="text-sm font-bold text-[#010a1f] sm:text-base truncate">Payroll Run History</h2>
                            <p className="text-xs text-slate-500 truncate">{options?.period.monthLabel || 'Selected month'}</p>
                        </div>
                    </div>
                    {!isLoading && payrollHistory.length > 0 && (
                        <span className="shrink-0 rounded-full bg-white border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-600">
                            {payrollHistory.length} {payrollHistory.length === 1 ? 'Run' : 'Runs'}
                        </span>
                    )}
                </div>

                {runsError?.period === currentPeriod ? (
                    <div role="alert" className="p-5 text-sm text-red-600 flex flex-wrap items-center gap-3">
                        <span>{runsError.message}</span>
                        <Button size="sm" variant="outline" className="avg-action rounded-xl text-xs" onClick={() => setRevision((value) => value + 1)}>
                            Retry Runs
                        </Button>
                    </div>
                ) : isLoading ? (
                    <div role="status" className="p-12 text-center flex flex-col items-center justify-center">
                        <div className="w-9 h-9 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mb-3"></div>
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Loading payroll runs…</p>
                    </div>
                ) : !payrollHistory.length ? (
                    <div className="p-12 text-center">
                        <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mx-auto mb-3">
                            <FaListUl className="text-xl text-slate-300" />
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-slate-400">No payroll runs in this cycle.</p>
                    </div>
                ) : (
                    <>
                        {/* Mobile Card View */}
                        <div className="md:hidden divide-y divide-slate-100">
                            {payrollHistory.map((run) => {
                                const isLocked = run.status === 'Finalized';
                                return (
                                    <div key={run.id} className="p-4 space-y-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-[#010a1f]">
                                                    {run.period.slice(0, 7)}{' '}
                                                    <span className="font-mono text-[#0437cc]">#{run.id}</span>
                                                </p>
                                                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                                                    {run.employees} {run.employees === 1 ? 'Employee' : 'Employees'}
                                                </p>
                                            </div>
                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap shrink-0 ${
                                                isLocked
                                                    ? 'bg-teal-50 text-teal-700 border-teal-200'
                                                    : 'bg-orange-50 text-orange-700 border-orange-200'
                                            }`}>
                                                <span className={`w-1.5 h-1.5 rounded-full ${isLocked ? 'bg-teal-500' : 'bg-orange-500'}`}></span>
                                                {isLocked ? 'Locked' : run.status}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5">
                                            <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5">
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Gross Payable</p>
                                                <p className="text-xs font-bold text-slate-700 tabular-nums mt-0.5 truncate">
                                                    {formatCurrency(run.totals?.gross)}
                                                </p>
                                            </div>
                                            <div className="rounded-xl bg-teal-50/50 border border-teal-100 p-2.5">
                                                <p className="text-[10px] font-bold uppercase tracking-wider text-teal-700/80">Net Payable</p>
                                                <p className="text-xs font-black text-teal-700 tabular-nums mt-0.5 truncate">
                                                    {formatCurrency(run.totals?.net)}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap gap-2 pt-1">
                                            {isLocked ? (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={Boolean(busy)}
                                                        onClick={() => viewRun(run.id)}
                                                        className="avg-action flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#0437cc] bg-blue-50 hover:bg-[#0437cc] hover:text-white border border-blue-200 transition-all disabled:opacity-50"
                                                    >
                                                        <FaEye className="text-[10px]" /> View Run
                                                    </button>
                                                    <Link
                                                        to="/superadmin/payroll/payslips"
                                                        className="avg-action flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all"
                                                    >
                                                        View Payslips
                                                    </Link>
                                                </>
                                            ) : (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="avg-action w-full rounded-xl text-xs"
                                                    disabled={Boolean(busy)}
                                                    onClick={() => reopenDraft(run)}
                                                >
                                                    Review &amp; Approve
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Desktop Table View */}
                        <div className={`hidden md:block ${tableWrap}`} tabIndex={0} role="region" aria-label="Payroll runs in this cycle">
                            <table className="w-full min-w-[740px] text-left text-xs border-collapse">
                                <thead className={heading}>
                                    <tr>
                                        {['Payroll Month', 'Employees', 'Gross Payable', 'Net Payable', 'Status', 'Actions'].map((label) => (
                                            <th scope="col" key={label} className={`${cell} whitespace-nowrap ${label === 'Actions' ? 'text-right' : ''}`}>
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {payrollHistory.map((run) => {
                                        const isLocked = run.status === 'Finalized';
                                        return (
                                            <tr key={run.id} className="hover:bg-slate-50/60 transition-colors">
                                                <th scope="row" className={`${cell} text-left font-bold text-[#010a1f] whitespace-nowrap`}>
                                                    {run.period.slice(0, 7)} <span className="font-mono text-[#0437cc] ml-1">#{run.id}</span>
                                                </th>
                                                <td className={`${cell} font-bold text-slate-700`}>{run.employees}</td>
                                                <td className={`${cell} font-bold text-slate-700 whitespace-nowrap`}>{formatCurrency(run.totals?.gross)}</td>
                                                <td className={`${cell} font-black text-teal-700 whitespace-nowrap`}>{formatCurrency(run.totals?.net)}</td>
                                                <td className={cell}>
                                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                                                        isLocked
                                                            ? 'bg-teal-50 text-teal-700 border-teal-200'
                                                            : 'bg-orange-50 text-orange-700 border-orange-200'
                                                    }`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full ${isLocked ? 'bg-teal-500' : 'bg-orange-500'}`}></span>
                                                        {isLocked ? 'Locked' : run.status}
                                                    </span>
                                                </td>
                                                <td className={`${cell} text-right whitespace-nowrap`}>
                                                    {isLocked ? (
                                                        <div className="flex items-center justify-end gap-2">
                                                            <button
                                                                type="button"
                                                                disabled={Boolean(busy)}
                                                                onClick={() => viewRun(run.id)}
                                                                className="avg-action inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#0437cc] bg-blue-50 hover:bg-[#0437cc] hover:text-white border border-blue-200 transition-all disabled:opacity-50"
                                                            >
                                                                <FaEye className="text-[10px]" /> View Run
                                                            </button>
                                                            <Link
                                                                to="/superadmin/payroll/payslips"
                                                                className="avg-action inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-all"
                                                            >
                                                                View Payslips
                                                            </Link>
                                                        </div>
                                                    ) : (
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="avg-action rounded-lg text-[11px]"
                                                            disabled={Boolean(busy)}
                                                            onClick={() => reopenDraft(run)}
                                                        >
                                                            Review &amp; Approve
                                                        </Button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}
            </section>

            {/* ==================== DIALOGS ==================== */}
            {dialog?.type === 'confirm' && (
                <PayrollDialog
                    title="Confirm Payroll Generation"
                    subtitle={`${preview.period.monthLabel} • ${preview.organization.company}`}
                    onClose={() => { if (!busy) setDialog(null); }}
                >
                    <Facts
                        rows={[
                            ['Cycle', preview.period.monthLabel],
                            ['Company', preview.organization.company],
                            ['Branch', preview.organization.branch || 'All Branches'],
                            ['Department', preview.organization.department || 'All Departments'],
                            ['Employees', preview.records.length],
                            ['Gross Earnings', formatCurrency(preview.totals.gross)],
                            ['Total Deductions', formatCurrency(preview.totals.deductions)],
                            ['Net Payable', formatCurrency(preview.totals.net)]
                        ]}
                    />
                    <p className="my-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                        Locking freezes this payroll snapshot. Salary disbursement is a separate process.
                    </p>
                    {preview.incomplete && (
                        <label className="mb-4 flex items-start gap-2.5 rounded-xl bg-orange-50 border border-orange-200 p-3.5 text-xs sm:text-sm font-semibold text-orange-900 cursor-pointer">
                            <input
                                type="checkbox"
                                className="mt-0.5 size-4 shrink-0 accent-[#0437cc]"
                                checked={acceptIncomplete}
                                disabled={Boolean(busy)}
                                onChange={(event) => setAcceptIncomplete(event.target.checked)}
                            />
                            I understand this monthly cycle is incomplete and this snapshot may include projected workdays.
                        </label>
                    )}
                    {apiError && <p role="alert" className="mb-3 text-xs font-semibold text-red-600">{apiError}</p>}
                    <div className="flex flex-col sm:flex-row flex-wrap justify-end gap-2.5 pt-2 border-t border-slate-100">
                        <Button variant="ghost" className="avg-action w-full sm:w-auto rounded-xl text-xs" disabled={Boolean(busy)} onClick={() => setDialog(null)}>
                            Cancel
                        </Button>
                        <Button
                            icon={FaLock}
                            className="avg-action w-full sm:w-auto rounded-xl text-xs shadow-lg shadow-[#0437cc]/25"
                            loading={busy === 'generate'}
                            disabled={preview.incomplete && !acceptIncomplete}
                            onClick={generate}
                        >
                            Generate &amp; Lock Payroll
                        </Button>
                    </div>
                </PayrollDialog>
            )}

            {dialog?.type === 'employee' && (
                <PayrollDialog
                    title={dialog.row.employee_name}
                    subtitle={`${dialog.row.employee_id} • ${dialog.row.period}`}
                    onClose={() => setDialog(dialog.back || null)}
                >
                    <RecordDetails row={dialog.row} />
                </PayrollDialog>
            )}

            {dialog?.type === 'run' && (
                <PayrollDialog
                    title={'Locked Payroll Run #' + dialog.run.id}
                    subtitle={`${dialog.run.period.slice(0, 7)} • ${dialog.run.organization?.company || ''}`}
                    onClose={() => setDialog(null)}
                >
                    <div className="mb-4">
                        <Facts
                            rows={[
                                ['Cycle', dialog.run.period.slice(0, 7)],
                                ['Employees', dialog.run.employees],
                                ['Company', dialog.run.organization?.company],
                                ['Branch', dialog.run.organization?.branch || 'All Branches'],
                                ['Gross Earnings', formatCurrency(dialog.run.totals?.gross)],
                                ['Net Payable', formatCurrency(dialog.run.totals?.net)]
                            ]}
                        />
                    </div>
                    {dialog.run.incomplete && (
                        <p className="mb-4 text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 rounded-xl px-3.5 py-2.5">
                            Locked from the live preview on {dialog.run.as_of}. Payable days may include projected workdays.
                        </p>
                    )}
                    <ResultsTable
                        records={dialog.run.records}
                        onDetails={(row) => setDialog({ type: 'employee', row, back: dialog })}
                    />
                </PayrollDialog>
            )}
        </div>
    );
};

export default SuperAdminGeneratePayrollCom;