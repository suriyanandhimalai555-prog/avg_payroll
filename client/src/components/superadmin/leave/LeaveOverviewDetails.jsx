import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { FaTimes } from 'react-icons/fa';
import { LeavePaymentBadge } from '../../leave/LeavePayment';

const formatDate = (value) => value
    ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(undefined, { dateStyle: 'medium' })
    : '—';
const formatTime = (value) => value
    ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : '—';

function DetailFields({ fields }) {
    return (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {fields.map(([label, value]) => (
                <div key={label} className="min-w-0">
                    <dt className="text-xs font-semibold text-slate-500">{label}</dt>
                    <dd className="mt-0.5 break-words text-sm text-[#010a1f]">{value || '—'}</dd>
                </div>
            ))}
        </dl>
    );
}

export default function LeaveOverviewDetails({ requestId, onClose }) {
    const dialog = useRef(null);
    const [result, setResult] = useState(null);

    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => { element.close(); };
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        axios.get(`${import.meta.env.VITE_API_URL}/api/leave/details/${requestId}`, {
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
            signal: controller.signal
        }).then(({ data }) => {
            if (!controller.signal.aborted) setResult({ data });
        }).catch(error => {
            if (!controller.signal.aborted) {
                setResult({ error: error.response?.data?.message || 'Unable to load this leave request. Close this window and try again.' });
            }
        });
        return () => controller.abort();
    }, [requestId]);

    const leave = result?.data;
    const name = [leave?.first_name, leave?.last_name].filter(Boolean).join(' ');
    return (
        <dialog
            ref={dialog}
            onCancel={event => { event.preventDefault(); onClose(); }}
            aria-labelledby="leave-overview-detail-title"
            className="avg-dialog m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white text-[#010a1f] shadow-2xl backdrop:bg-[#010a1f]/70"
        >
            <header className="avg-panel sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white p-4 sm:px-6">
                <h2 id="leave-overview-detail-title" className="text-base font-bold">Leave Request Details</h2>
                <button type="button" aria-label="Close leave details" onClick={onClose}
                    className="avg-action grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200">
                    <FaTimes aria-hidden="true" />
                </button>
            </header>

            {!result && <p role="status" className="p-6 text-sm text-slate-600">Loading leave details…</p>}
            {result?.error && <p role="alert" className="p-6 text-sm text-red-600">{result.error}</p>}
            {leave && (
                <div className="space-y-5 p-4 sm:p-6">
                    <section aria-label="Applicant information" className="space-y-3">
                        <div className="flex items-center gap-3">
                            {leave.profile_photo && <img className="size-10 rounded-full object-cover" src={leave.profile_photo} alt="" />}
                            <div className="min-w-0">
                                <h3 className="break-words text-sm font-bold">{name || 'Applicant'}</h3>
                                <p className="text-xs text-slate-500">{leave.role}</p>
                            </div>
                        </div>
                        <DetailFields fields={[
                            ['Applicant ID', leave.applicant_code], ['Company', leave.company],
                            ['Branch', leave.branch], ['Department', leave.department],
                            ['Designation', leave.designation], ['Assigned work shift', leave.work_shift_name]
                        ]} />
                    </section>
                    <section aria-label="Leave information" className="space-y-3 border-t border-slate-200 pt-4">
                        <DetailFields fields={[
                            ['Request ID', String(leave.id)], ['Leave category', leave.leave_type],
                            ['Start date', formatDate(leave.from_date)], ['End date', formatDate(leave.to_date)],
                            ['Duration', `${leave.total_days} day(s)`], ['Submitted', formatTime(leave.applied_on)]
                        ]} />
                        <div>
                            <p className="text-xs font-semibold text-slate-500">Reason</p>
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{leave.reason}</p>
                        </div>
                    </section>
                    <section aria-label="Approval information" className="space-y-3 border-t border-slate-200 pt-4">
                        <DetailFields fields={[
                            ['Status', leave.status],
                            ['Payment type', leave.status === 'Approved' || leave.status === 'Pending'
                                ? <LeavePaymentBadge status={leave.status} payment={leave.paid_status} /> : 'Not assigned'],
                            ['Reviewed by', leave.reviewer_name || leave.reviewed_by],
                            ['Reviewed at', formatTime(leave.reviewed_at)]
                        ]} />
                        {leave.review_remarks && (
                            <div>
                                <p className="text-xs font-semibold text-slate-500">Review remarks</p>
                                <p className="mt-1 whitespace-pre-wrap break-words text-sm">{leave.review_remarks}</p>
                            </div>
                        )}
                    </section>
                </div>
            )}
        </dialog>
    );
}
