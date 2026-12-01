import { leavePaymentLabel } from './leavePaymentLabel.js';

export function LeavePaymentBadge({ status, payment }) {
    const color = status === 'Approved' && payment === 'Paid' ? 'bg-teal-50 text-teal-700 border-teal-200'
        : status === 'Approved' && payment === 'Unpaid' ? 'bg-orange-50 text-orange-700 border-orange-200'
            : 'bg-slate-50 text-slate-600 border-slate-200';
    return (
        <span className={`inline-block rounded-md border px-2 py-1 text-[10px] font-semibold ${color}`}>
            {leavePaymentLabel(status, payment)}
        </span>
    );
}

export function LeavePaymentSelect({ value, onChange }) {
    return (
        <label className="block text-xs font-semibold text-slate-700">
            Leave payment type
            <select
                className="avg-panel mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900"
                required
                value={value}
                onChange={event => onChange(event.target.value)}
            >
                <option value="">Select payment type</option>
                <option value="Paid">Paid Leave</option>
                <option value="Unpaid">Unpaid Leave</option>
            </select>
        </label>
    );
}
