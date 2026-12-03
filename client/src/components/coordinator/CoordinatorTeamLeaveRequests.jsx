import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import axios from 'axios';
import {
    FaCalendarMinus, FaClipboardList, FaUserClock, FaCheckCircle,
    FaTimesCircle, FaMoneyBillWave, FaCalendarAlt, FaEye, FaTimes,
    FaSyncAlt
} from 'react-icons/fa';
import Button from '../common/Button';
import { LeavePaymentBadge } from '../leave/LeavePayment';
import { leavePaymentLabel } from '../leave/leavePaymentLabel';
import { TeamFilter, TeamPagination, TeamRecordDialog, TeamRecordFilters, TeamRecordStats } from './CoordinatorTeamRecords';
import { teamLeaveApi, teamOptions } from './teamRecordQueries';

const empty = { q: '', head: '', user: '', type: '', status: '', payment: '', from: '', to: '' };
const pageSize = 15;
const statuses = ['Pending', 'Approved', 'Rejected', 'Cancelled'];
const applied = (date) => (date ? new Date(date).toLocaleString('en-IN') : '—');

const getStatusStyle = (status) => {
    switch (status) {
        case 'Approved': return 'text-teal-700 bg-teal-50 border-teal-200';
        case 'Pending': return 'text-[#f77704] bg-orange-50 border-orange-200';
        case 'Rejected': return 'text-red-700 bg-red-50 border-red-200';
        default: return 'text-slate-600 bg-slate-50 border-slate-200';
    }
};

const getStatusDot = (status) => {
    switch (status) {
        case 'Approved': return 'bg-teal-500';
        case 'Pending': return 'bg-[#f77704]';
        case 'Rejected': return 'bg-red-500';
        default: return 'bg-slate-400';
    }
};

const statusBadge = (status) => (
    <span
        className={`avg-team-status inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border whitespace-nowrap ${getStatusStyle(status)}`}
        data-status={status}
    >
        <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(status)}`}></span>
        {status}
    </span>
);

const matches = (row, filter) => {
    const { q, head, user, type, status, payment, from, to } = filter;
    return (!q || `${row.applicant_name} ${row.employee_id}`.toLowerCase().includes(q.trim().toLowerCase()))
        && (!head || String(row.state_head_id || (row.role === 'State Head' ? row.member_id : '')) === head)
        && (!user || row.employee_id === user) && (!type || row.leave_type === type)
        && (!status || row.status === status) && (!from || row.to_date >= from) && (!to || row.from_date <= to)
        && (!payment || (payment === 'unassigned' ? !row.paid_status && ['Pending', 'Approved'].includes(row.status)
            : row.status === 'Approved' && row.paid_status === payment));
};

export default function CoordinatorTeamLeaveRequests() {
    const { team } = useOutletContext();
    const [loaded, setLoaded] = useState(null);
    const [draft, setDraft] = useState(empty);
    const [filters, setFilters] = useState(empty);
    const [page, setPage] = useState(1);
    const [retry, setRetry] = useState(0);
    const [detail, setDetail] = useState(null);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        axios.get(teamLeaveApi, { signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setLoaded({ data }); })
            .catch((error) => {
                if (!controller.signal.aborted) setLoaded({ error: error.response?.data?.message || 'Unable to load team leave.' });
            });
        return () => controller.abort();
    }, [retry]);

    const rows = loaded?.data || [];
    const records = rows.filter((row) => matches(row, filters));
    const { heads, coordinators } = teamOptions(team?.members, draft.head);
    const types = [...new Set(rows.map((row) => row.leave_type))];
    const values = (label, list) => [['', label], ...list.map((value) => [value, value])];
    const options = (label, list) => [['', label], ...list];
    const change = ({ target: { name, value } }) =>
        setDraft((previous) => ({ ...previous, [name]: value, ...(name === 'head' ? { user: '' } : {}) }));

    function apply(next) {
        setPage(1);
        if (next.from && next.to && next.from > next.to) {
            setNotice('The end date must be on or after the start date.');
            return;
        }
        setFilters(next);
        setNotice('');
    }

    async function view(id) {
        setBusy(true);
        setNotice('');
        try { setDetail((await axios.get(`${teamLeaveApi}/${id}`)).data); }
        catch (error) { setNotice(error.response?.data?.message || 'Unable to load leave details.'); }
        finally { setBusy(false); }
    }

    const totalPages = Math.max(1, Math.ceil(records.length / pageSize));

    return (
        <div className="space-y-5 sm:space-y-6 pb-10 min-w-0 relative w-full overflow-hidden">
            {/* ==================== PAGE HEADER ==================== */}
            <header className="avg-panel avg-page-header relative bg-white/90 backdrop-blur-xl p-5 sm:p-6 lg:p-7 rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-[#0437cc]/[0.04] rounded-full blur-3xl pointer-events-none"></div>
                <div className="absolute -bottom-20 -left-20 w-48 h-48 bg-[#f77704]/[0.03] rounded-full blur-3xl pointer-events-none"></div>

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                        <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] flex items-center justify-center text-white shadow-lg shadow-[#0437cc]/25 shrink-0">
                            <FaCalendarMinus className="text-lg sm:text-xl" />
                        </span>
                        <div className="min-w-0">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-100 mb-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#0437cc]"></span>
                                <span className="text-[9px] font-bold text-[#0437cc] uppercase tracking-[0.12em]">Team Leave</span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-bold text-[#010a1f] tracking-tight truncate">
                                Team Leave Requests
                            </h1>
                            <p className="avg-team-muted text-xs sm:text-sm text-slate-500 mt-0.5 truncate">
                                Review requests from your assigned team. Super Admin handles approval decisions.
                            </p>
                        </div>
                    </div>

                    <div className="flex gap-2 shrink-0">
                        <Button
                            variant="outline"
                            icon={FaSyncAlt}
                            onClick={() => { setLoaded(null); setRetry((v) => v + 1); }}
                            className="avg-action border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl text-xs sm:text-sm py-2"
                        >
                            Refresh
                        </Button>
                    </div>
                </div>
            </header>

            {/* ==================== STAT CARDS ==================== */}
            <TeamRecordStats
                loading={!loaded?.data}
                items={[
                    ['Total Requests', records.length, FaClipboardList],
                    ['Pending', records.filter((r) => r.status === 'Pending').length, FaUserClock],
                    ['Approved', records.filter((r) => r.status === 'Approved').length, FaCheckCircle],
                    ['Rejected', records.filter((r) => r.status === 'Rejected').length, FaTimesCircle],
                    [
                        'Paid / Unpaid',
                        `${records.filter((r) => r.paid_status === 'Paid').length} / ${records.filter((r) => r.paid_status === 'Unpaid').length}`,
                        FaMoneyBillWave
                    ]
                ]}
            />

            {/* ==================== FILTERS ==================== */}
            <TeamRecordFilters
                tour="team-leave-filters"
                title="Filter Leave Requests"
                subtitle="Filter by applicant, state head, coordinator, leave type, status, or dates"
                onSubmit={() => apply(draft)}
                onReset={() => { setDraft(empty); apply(empty); }}
            >
                <TeamFilter name="q" label="Search Team Leave" placeholder="Name or user ID" value={draft.q} onChange={change} />
                {team?.level === 'Coordinator Head' && (
                    <TeamFilter name="head" label="State Head" options={options('All State Heads', heads)} value={draft.head} onChange={change} />
                )}
                <TeamFilter name="user" label="Coordinator" options={options('All Coordinators', coordinators)} value={draft.user} onChange={change} />
                <TeamFilter name="type" label="Leave Type" options={values('All leave types', types)} value={draft.type} onChange={change} />
                <TeamFilter name="status" label="Status" options={values('All statuses', statuses)} value={draft.status} onChange={change} />
                <TeamFilter
                    name="payment"
                    label="Payment Type"
                    options={options('All payment types', [
                        ['Paid', 'Paid'],
                        ['Unpaid', 'Unpaid'],
                        ['unassigned', 'Payment unassigned']
                    ])}
                    value={draft.payment}
                    onChange={change}
                />
                <TeamFilter type="date" name="from" label="From Date" value={draft.from} onChange={change} />
                <TeamFilter type="date" name="to" label="To Date" value={draft.to} onChange={change} />
            </TeamRecordFilters>

            {/* ==================== NOTICE ==================== */}
            {notice && (
                <div role="alert" className="avg-team-error bg-gradient-to-r from-red-50 to-orange-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl font-semibold text-xs sm:text-sm flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center border border-red-200 shrink-0">
                        <FaTimes className="text-red-600 text-xs" />
                    </span>
                    {notice}
                </div>
            )}

            {/* ==================== RESULTS TABLE ==================== */}
            <section className="avg-panel avg-team-surface relative bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden" data-tour="team-leave-results">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/40">
                    <div>
                        <h2 className="text-sm sm:text-base font-bold text-[#010a1f]">Leave Requests Directory</h2>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                            {!loaded ? 'Fetching team leave requests…' : `${records.length} matching ${records.length === 1 ? 'request' : 'requests'}`}
                        </p>
                    </div>
                    {records.length > 0 && (
                        <span className="text-[11px] font-bold text-slate-500 bg-white border border-slate-200 px-3 py-1 rounded-full w-max">
                            Page {page} of {totalPages}
                        </span>
                    )}
                </div>

                {loaded?.error ? (
                    <div className="p-8 text-center space-y-3">
                        <p role="alert" className="avg-team-error text-sm font-semibold text-red-600">{loaded.error}</p>
                        <Button variant="outline" className="avg-action rounded-xl text-xs" onClick={() => { setLoaded(null); setRetry((value) => value + 1); }}>
                            Retry
                        </Button>
                    </div>
                ) : !loaded ? (
                    <div className="p-16 text-center flex flex-col items-center justify-center" role="status">
                        <div className="w-10 h-10 border-[3px] border-[#0437cc]/20 border-t-[#0437cc] rounded-full animate-spin mb-3"></div>
                        <p className="text-xs sm:text-sm font-bold text-slate-500 uppercase tracking-wider">Loading team leave…</p>
                    </div>
                ) : !records.length ? (
                    <div className="p-16 text-center flex flex-col items-center justify-center">
                        <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-3">
                            <FaCalendarMinus className="text-xl text-slate-300" />
                        </div>
                        <p className="avg-team-muted text-xs sm:text-sm font-semibold text-slate-500">No matching team leave requests.</p>
                    </div>
                ) : (
                    <div className="avg-table-wrap overflow-x-auto w-full custom-scrollbar" tabIndex={0} aria-label="Team leave results">
                        <table className="w-full min-w-[900px] text-left border-collapse">
                            <thead>
                                <tr className="border-b border-slate-100 text-[10px] text-slate-400 uppercase tracking-wider bg-slate-50/70">
                                    {['Applicant', 'Reporting State Head', 'Leave Type', 'Leave Period', 'Days', 'Payment', 'Status', 'Applied', 'Actions'].map((label) => (
                                        <th key={label} scope="col" className={`px-5 py-3.5 font-bold whitespace-nowrap ${label === 'Actions' ? 'text-right' : ''}`}>
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {records.slice((page - 1) * pageSize, page * pageSize).map((row) => (
                                    <tr key={row.id} className="hover:bg-slate-50/60 transition-colors group">
                                        <td className="px-5 py-3.5">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0437cc] to-[#1f56d6] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                                                    {(row.applicant_name || 'U').charAt(0)}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-xs sm:text-sm font-bold text-[#010a1f] truncate">{row.applicant_name}</p>
                                                    <p className="avg-team-muted text-[10px] text-slate-500 mt-0.5 truncate">
                                                        {row.employee_id} · {row.role}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3.5 text-xs sm:text-sm font-medium text-slate-700">
                                            {row.state_head_name || '—'}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <span className="text-xs sm:text-sm font-bold text-slate-700">{row.leave_type}</span>
                                        </td>
                                        <td className="px-5 py-3.5 whitespace-nowrap text-xs font-semibold text-slate-600">
                                            {row.from_date} to {row.to_date}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0437cc] bg-blue-50 border border-blue-100 px-2.5 py-1 rounded-lg whitespace-nowrap">
                                                <FaCalendarAlt className="text-[9px]" /> {row.total_days}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5">
                                            <LeavePaymentBadge status={row.status} payment={row.paid_status} />
                                        </td>
                                        <td className="px-5 py-3.5">{statusBadge(row.status)}</td>
                                        <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">{applied(row.applied_on)}</td>
                                        <td className="px-5 py-3.5 text-right">
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => view(row.id)}
                                                className="avg-action inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-[#0437cc] bg-blue-50 hover:bg-[#0437cc] hover:text-white border border-blue-200 transition-all disabled:opacity-50"
                                            >
                                                <FaEye className="text-[11px]" /> View
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <TeamPagination page={page} pages={totalPages} onChange={setPage} />
            </section>

            {/* ==================== DETAIL MODAL ==================== */}
            {detail && (
                <TeamRecordDialog
                    title="Leave Request Details"
                    subtitle={`${detail.applicant_name} • ${detail.employee_id}`}
                    onClose={() => setDetail(null)}
                >
                    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
                        {[
                            ['Applicant', detail.applicant_name],
                            ['User ID', detail.employee_id],
                            ['Role', detail.role],
                            ['Designation', detail.designation],
                            ['Company', detail.company],
                            ['Branch', detail.branch],
                            ['Reporting State Head', detail.state_head_name],
                            ['Leave Type', detail.leave_type],
                            ['Leave Period', `${detail.from_date} to ${detail.to_date}`],
                            ['Days', detail.total_days],
                            ['Status', statusBadge(detail.status)],
                            ['Payment', leavePaymentLabel(detail.status, detail.paid_status)],
                            ['Applied', applied(detail.applied_on)],
                            ['Reviewer', detail.reviewer_name],
                            ['Reviewed', applied(detail.reviewed_at)]
                        ].map(([label, value]) => (
                            <div key={label} className="bg-slate-50/80 border border-slate-100 rounded-xl p-3 min-w-0">
                                <dt className="avg-team-muted text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{label}</dt>
                                <dd className="text-xs sm:text-sm font-semibold text-[#010a1f] break-words">{value || '—'}</dd>
                            </div>
                        ))}
                        <div className="sm:col-span-2 bg-slate-50/80 border border-slate-100 rounded-xl p-3.5">
                            <dt className="avg-team-muted text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Reason</dt>
                            <dd className="text-xs sm:text-sm font-medium text-slate-700 whitespace-pre-wrap break-words">{detail.reason || '—'}</dd>
                        </div>
                        {detail.review_remarks && (
                            <div className="sm:col-span-2 bg-blue-50/60 border border-blue-100 rounded-xl p-3.5">
                                <dt className="avg-team-muted text-[10px] font-bold text-[#0437cc] uppercase tracking-wider mb-1">Review Notes</dt>
                                <dd className="text-xs sm:text-sm font-medium text-slate-700 whitespace-pre-wrap break-words">{detail.review_remarks}</dd>
                            </div>
                        )}
                    </dl>
                </TeamRecordDialog>
            )}
        </div>
    );
}