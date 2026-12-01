export const leaveOnDate = (requests, date) => requests.find(item =>
    item.status === 'Approved' && date >= String(item.from_date).slice(0, 10) && date <= String(item.to_date).slice(0, 10)
);

export function leaveRowsInPeriod(requests, start, end, history) {
    const seen = new Set(history.map(row => String(row.date).slice(0, 10)));
    const rows = [];
    for (const request of requests) {
        if (request.status !== 'Approved') continue;
        const date = new Date(request.from_date > start ? request.from_date : start);
        const last = request.to_date < end ? request.to_date : end;
        while (Number.isFinite(date.getTime())) {
            const key = date.toISOString().slice(0, 10);
            if (key > last) break;
            if (!seen.has(key)) {
                rows.push({ id: `leave-${key}`, date: key, status: 'On Leave', leave_type: request.leave_type, paid_status: request.paid_status });
                seen.add(key);
            }
            date.setUTCDate(date.getUTCDate() + 1);
        }
    }
    return rows;
}
