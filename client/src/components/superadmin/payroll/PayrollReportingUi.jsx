import { useEffect, useId, useRef } from 'react';
import { FaArrowLeft, FaArrowRight, FaTimes } from 'react-icons/fa';
import Button from '../../common/Button';

import { field, inr, moneyCell, panel, periodName, statusText } from './payrollReportingApi';

export function PayrollSelect({ label, value, options, all, onChange, disabled }) {
    return <label className="min-w-0 text-xs font-semibold text-slate-600">
        <span className="mb-1 block">{label}</span>
        <select aria-label={label} className={field} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>
            {all && <option value="">{all}</option>}
            {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
    </label>;
}

export function OrganizationFilters({ options, filters, update }) {
    const branches = options.branches.filter(item => item.companyId === filters.companyId);
    const departments = options.departments.filter(item => item.companyId === filters.companyId && item.branchId === filters.branchId);
    return <>
        <PayrollSelect label="Company" value={filters.companyId} options={options.companies.map(item => [item.id, item.name])}
            all="All companies" onChange={companyId => update({ companyId, branchId: '', departmentId: '' })} />
        <PayrollSelect label="Branch" value={filters.branchId} options={branches.map(item => [item.id, item.name])}
            all="All branches" disabled={!filters.companyId} onChange={branchId => update({ branchId, departmentId: '' })} />
        <PayrollSelect label="Department" value={filters.departmentId} options={departments.map(item => [item.id, item.name])}
            all="All departments" disabled={!filters.branchId} onChange={departmentId => update({ departmentId })} />
    </>;
}

export function SectionHeading({ title, detail }) {
    return <div className="border-b border-slate-100 px-4 py-3 sm:px-5">
        <h2 className="text-base font-bold text-[#010a1f]">{title}</h2>
        {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </div>;
}

export function ReportHeader({ icon: Icon, title, detail, action }) {
    return <header className="avg-page-header flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#0437cc] text-lg text-white"><Icon aria-hidden="true" /></span>
            <div className="min-w-0">
                <h1 className="text-xl font-bold tracking-tight text-[#010a1f] sm:text-2xl">{title}</h1>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{detail}</p>
            </div>
        </div>
        {action}
    </header>;
}

export function ReportCards({ items }) {
    return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Payroll summary">
        {items.map(([label, value, detail, Icon]) => <div className={panel + ' flex items-start justify-between gap-2 p-3 sm:p-4'} key={label}>
            <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-500">{label}</p>
                <p className="avg-metric mt-1 break-words text-lg font-bold tabular-nums text-[#010a1f] sm:text-2xl">{value}</p>
                {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
            </div>
            {Icon && <span className="hidden size-8 shrink-0 place-items-center rounded-lg bg-blue-50 text-[#0437cc] sm:grid"><Icon aria-hidden="true" /></span>}
        </div>)}
    </div>;
}

export function QueryFeedback({ query, label }) {
    if (query.loading) return <p className="p-4 text-sm text-slate-500" role="status">Loading {label}…</p>;
    if (query.error) return <div className="flex flex-wrap items-center gap-2 p-4" role="alert">
        <p className="text-sm text-red-600">{query.error}</p>
        <Button size="sm" variant="outline" onClick={query.retry}>Retry</Button>
    </div>;
    return null;
}

export function ReportTable({ label, columns, children }) {
    return <div className="avg-table-wrap w-full overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
        <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold uppercase text-slate-600">
                <tr>{columns.map(column => <th scope="col" key={column} className="whitespace-nowrap px-3 py-2.5">{column}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[#010a1f]">{children}</tbody>
        </table>
    </div>;
}

export function Pagination({ data, setPage }) {
    const pages = Math.max(1, Math.ceil(data.total / data.size));
    return pages > 1 || data.page > 1 ? <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-3">
        <p className="text-xs text-slate-600">Page {data.page} of {pages} · {data.total} results</p>
        <div className="flex gap-2">
            <Button size="sm" variant="outline" icon={FaArrowLeft} disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" icon={FaArrowRight} disabled={data.page >= pages} onClick={() => setPage(data.page + 1)}>Next</Button>
        </div>
    </div> : null;
}

export function ReportDialog({ title, onClose, children }) {
    const dialog = useRef(null);
    const id = useId();
    useEffect(() => {
        const element = dialog.current;
        const focus = document.activeElement;
        element.showModal();
        return () => {
            element.close();
            if (focus instanceof HTMLElement && focus.isConnected) focus.focus({ preventScroll: true });
        };
    }, []);
    return <dialog ref={dialog} aria-labelledby={id} className="avg-dialog avg-panel fixed inset-0 m-auto w-[calc(100%-16px)] max-w-5xl overflow-auto p-0 text-[var(--avg-text)] backdrop:bg-[var(--avg-overlay)]"
        onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}>
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-100 bg-white p-4">
            <h2 id={id} className="text-base font-bold text-[#010a1f]">{title}</h2>
            <button type="button" aria-label="Close details" className="avg-action grid size-9 shrink-0 place-items-center rounded-lg text-slate-600" onClick={onClose}><FaTimes /></button>
        </header>
        {children}
    </dialog>;
}

export function Facts({ entries }) {
    return <dl className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {entries.map(([label, value]) => <div key={label} className="flex min-w-0 justify-between gap-3 border-b border-slate-100 py-1 text-sm">
            <dt className="text-slate-600">{label}</dt>
            <dd className="min-w-0 break-words text-right font-semibold text-[#010a1f]">{value ?? '—'}</dd>
        </div>)}
    </dl>;
}

const components = {
    basic: 'Basic salary', hra: 'HRA', conveyance: 'Conveyance', medical: 'Medical allowance', specialAllowance: 'Special allowance',
    otherAllowances: 'Other allowances', epf: 'EPF', esi: 'ESI', pt: 'Professional tax', tds: 'TDS', healthInsurance: 'Health insurance',
    leaves: 'Configured leave deduction', absenceDeduction: 'Absence deduction', unpaidLeaveDeduction: 'Unpaid leave deduction',
    totalAttendanceDeduction: 'Loss of pay'
};

export function PayrollBreakdown({ row, status }) {
    const amounts = values => Object.entries(values || {}).map(([key, value]) => [components[key] || key, inr(value)]);
    return <div className="space-y-4 p-4 sm:p-5">
        <Facts entries={[
            ['Employee', row.employee_name], ['Employee ID', row.employee_id], ['Status', statusText[status]],
            ['Payroll period', periodName(row.period)], ['Company', row.company], ['Branch', row.branch], ['Department', row.department],
            ['Designation', row.designation], ['Shift', row.shift],
            ['Salary version', row.salaryVersion?.id ? '#' + row.salaryVersion.id : row.salaryVersion?.source],
            ['Salary effective from', row.salaryVersion?.effectiveFrom ? periodName(row.salaryVersion.effectiveFrom) : null]
        ]} />
        {status === 'configuration' ? <p className="text-sm text-slate-600">Configure a valid salary structure to make an estimate available.</p> : <>
            <section>
                <h3 className="mb-2 text-sm font-bold text-[#010a1f]">Earnings</h3>
                <Facts entries={[...amounts(row.earnings), ['Gross earnings', inr(row.grossSalary)]]} />
            </section>
            <section>
                <h3 className="mb-2 text-sm font-bold text-[#010a1f]">Attendance and leave</h3>
                <Facts entries={[
                    ['Working days', row.countableDays], ['Present days', row.presentDays], ['Paid days', row.totalPaidDays],
                    ['Absent days', row.absentDays], ['Paid leave', row.paidLeaveDays], ['Unpaid leave', row.unpaidLeaveDays],
                    ['Loss-of-pay days', row.deductibleMissingDays], ['Weekly offs', row.weekOffCount], ['Holidays', row.holidayDays],
                    ['Projected workdays', row.projectedDays], ['Per-day salary', inr(row.dailyRate)]
                ]} />
                {row.attendance?.some(day => /half.day/i.test(day.status)) && <p className="mt-2 text-xs text-slate-500">The saved attendance includes half-day entries.</p>}
            </section>
            <section>
                <h3 className="mb-2 text-sm font-bold text-[#010a1f]">Deductions and net payable</h3>
                <Facts entries={[
                    ...amounts(row.deductions), ['Other deductions', inr(row.otherDeductions)],
                    ['Total deductions', inr(row.totalDeductions)], ['Net payable', inr(row.netSalary)]
                ]} />
            </section>
        </>}
    </div>;
}

export function EmployeeRows({ rows, onOpen, status = false }) {
    return rows.map(row => <tr key={row.recordId ?? row.employeeAccountId} className="transition-colors hover:bg-slate-50">
        <th scope="row" className="px-3 py-2.5 text-left">
            <span className="block font-semibold">{row.employeeName || '—'}</span>
            <span className="block text-xs font-normal text-slate-500">{row.employeeCode || '—'}</span>
            {row.status !== 'configuration' && row.salaryVersion?.effectiveFrom && <span className="block whitespace-nowrap text-xs font-normal text-slate-500">
                {row.salaryVersion.id ? 'Version #' + row.salaryVersion.id : 'Salary effective'} · {periodName(row.salaryVersion.effectiveFrom)}
            </span>}
        </th>
        <td className="px-3 py-2.5"><span className="block">{row.company || '—'} · {row.branch || '—'}</span><span className="text-xs text-slate-500">{row.department || '—'}</span></td>
        <td className={'px-3 py-2.5 ' + moneyCell}>{inr(row.gross)}</td>
        <td className={'px-3 py-2.5 ' + moneyCell}>{inr(row.lop)}</td>
        <td className={'px-3 py-2.5 ' + moneyCell}>{inr(row.deductions)}</td>
        <td className={'px-3 py-2.5 font-bold ' + moneyCell}>{inr(row.net)}</td>
        <td className="px-3 py-2.5">{row.paidDays ?? '—'}</td>
        {status && <td className="px-3 py-2.5"><span className="whitespace-nowrap rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-[#0437cc]">{statusText[row.status]}</span></td>}
        <td className="px-3 py-2.5"><Button variant="outline" size="sm" onClick={() => onOpen(row)}>View details</Button></td>
    </tr>);
}

export function SavedEmployeeDetails({ query, onPayslip }) {
    return <>
        <QueryFeedback query={query} label="employee payroll details" />
        {query.data && <>
            <PayrollBreakdown row={query.data} status="locked" />
            <div className="border-t border-slate-100 p-4"><Button variant="outline" onClick={() => onPayslip(query.data)}>View official payslip</Button></div>
        </>}
    </>;
}
