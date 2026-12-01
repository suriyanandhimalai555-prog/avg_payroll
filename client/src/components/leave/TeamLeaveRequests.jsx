import { LeavePaymentBadge } from './LeavePayment';
import { useEffect, useState } from 'react';
import axios from 'axios';

const dateText = (date) => String(date).slice(0, 10);

export default function TeamLeaveRequests({ initialStatus = '' }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState(initialStatus);

    useEffect(() => {
        const controller = new AbortController();
        axios.get(`${import.meta.env.VITE_API_URL}/api/leave/team`, { signal: controller.signal })
            .then(({ data: rows }) => setData(rows))
            .catch(err => {
                if (!controller.signal.aborted) setError(err.response?.data?.message || 'Unable to load team leave.');
            });
        return () => controller.abort();
    }, []);

    const records = (data || []).filter(row => (!status || row.status === status)
        && `${row.first_name} ${row.last_name} ${row.employee_id} ${row.leave_type}`.toLowerCase().includes(search.trim().toLowerCase()));
    return (
        <div className="space-y-4">
            <header className="avg-page-header">
                <h1>Team Leave Requests</h1>
                <p className="text-slate-500 text-sm mt-1">Review leave within your assigned scope. Super Admin handles approval decisions.</p>
            </header>
            <section className="avg-panel bg-white border">
                <div className="flex flex-wrap gap-3 p-3 border-b border-slate-200">
                    <input type="search" aria-label="Search team leave" placeholder="Search name, ID, or leave type"
                        className="min-w-0 flex-1 px-3 border border-slate-200" value={search} onChange={event => setSearch(event.target.value)} />
                    <select aria-label="Request status" className="px-3 border border-slate-200"
                        value={status} onChange={event => setStatus(event.target.value)}>
                        <option value="">All allowed statuses</option>
                        {['Pending', 'Approved', 'Rejected', 'Cancelled'].map(value => <option key={value}>{value}</option>)}
                    </select>
                </div>
                {error ? <p role="alert" className="p-4 text-red-700">{error}</p>
                    : !data ? <p role="status" className="p-4">Loading team leave…</p>
                    : !records.length ? <p className="p-4 text-slate-500">No matching leave requests.</p>
                    : <div className="avg-table-wrap" tabIndex={0} aria-label="Team leave results">
                        <table className="text-left">
                            <thead><tr>{['Applicant', 'Type', 'Dates', 'Days', 'Status'].map(label => <th key={label}>{label}</th>)}</tr></thead>
                            <tbody>{records.map(record => <tr key={record.id}>
                                <td><strong>{record.first_name} {record.last_name}</strong><p className="text-xs text-slate-500">{record.employee_id} · {record.role}</p></td>
                                <td>{record.leave_type}<div><LeavePaymentBadge status={record.status} payment={record.paid_status} /></div></td>
                                <td className="whitespace-nowrap">{dateText(record.from_date)} to {dateText(record.to_date)}</td>
                                <td>{record.total_days}</td><td>{record.status}</td>
                            </tr>)}</tbody>
                        </table>
                    </div>}
            </section>
        </div>
    );
}
