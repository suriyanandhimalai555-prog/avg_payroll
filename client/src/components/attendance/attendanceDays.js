import { leaveOnDate } from '../leave/leaveCalendar.js';
import { leavePaymentLabel } from '../leave/leavePaymentLabel.js';

export const defaultWorkZone = 'Asia/Kolkata';

export const dateKey = value => String(value ?? '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] || '';
export const dateAtWork = (date = new Date(), timeZone = defaultWorkZone) =>
    new Intl.DateTimeFormat('en-CA', { timeZone, year:'numeric', month:'2-digit', day:'2-digit' }).format(date);
export const dayAfter = (date, offset) => new Date(Date.parse(date) + offset * 86400000).toISOString().slice(0, 10);
export const moveMonth = (key, offset) => {
    const month = new Date(`${key.slice(0, 7)}-01T00:00:00Z`);
    month.setUTCMonth(month.getUTCMonth() + offset);
    return month.toISOString().slice(0, 10);
};
export const monthLabel = key => new Date(`${key}T00:00:00Z`).toLocaleDateString('en-US', {
    month:'long', year:'numeric', timeZone:'UTC'
});

export const attendanceCodes = {
    P:'Present', A:'Absent', PL:'Paid Leave', UL:'Unpaid Leave', L:'Approved Leave · Payment Unassigned',
    HD:'Half Day', WO:'Weekly Off', H:'Holiday', PA:'Pending Attendance Approval', '—':'No Record'
};

const weeklyOff = (date, role) => {
    const day = new Date(date).getUTCDay();
    const week = Math.ceil(Number(date.slice(-2)) / 7);
    return day === 0 || (day === 6 && (role === 'hr' || week === 2 || week === 4));
};

const punch = (session, kind) => {
    const value = Object.hasOwn(session, `punch_${kind}`) ? session[`punch_${kind}`] : session[`clock_${kind}`];
    return value && Number.isFinite(Date.parse(value)) ? value : null;
};

const punchOrder = (first, second) => Date.parse(first) - Date.parse(second);
const recordedStatus = sessions => {
    const status = sessions[0].status;
    if (status) return status;
    if (!punch(sessions[0], 'in')) return 'No Record';
    return sessions[0].late_minutes > 0 ? 'Late' : 'Present';
};

function statusCode(status, paid) {
    const value = status.toLowerCase();
    if (value.includes('pending')) return 'PA';
    if (value.includes('half day')) return 'HD';
    if (value === 'holiday') return 'H';
    if (value === 'week off') return 'WO';
    if (value === 'paid leave') return 'PL';
    if (value === 'unpaid leave') return 'UL';
    if (value.includes('leave')) return paid === 'Paid' ? 'PL' : paid === 'Unpaid' ? 'UL' : 'L';
    if (value === 'absent') return 'A';
    if (value.includes('present') || value === 'late') return 'P';
    return '—';
}

export function attendanceDays({ history, holidays, leaves, joining, role, today }, from, to) {
    const records = new Map();
    for (const session of history) {
        const key = session.work_date || dateKey(session.date);
        if (key < from || key > to) continue;
        if (!records.has(key)) records.set(key, []);
        records.get(key).push(session);
    }
    const holidayDays = new Map(holidays.filter(item => item.status !== 'Draft').map(item =>
        [item.work_date || dateKey(item.holiday_date), item]));

    const days = [];
    for (let date = from; date <= to; date = dayAfter(date, 1)) {
        const sessions = (records.get(date) || []).sort((a, b) =>
            punchOrder(punch(a, 'in') || '9999-01-01', punch(b, 'in') || '9999-01-01'));
        const joined = !joining || date >= joining;
        const holiday = joined ? holidayDays.get(date) : null;
        const leave = joined ? leaveOnDate(leaves, date) : null;
        const isWeeklyOff = holiday && ['WEEKLY_OFF','Weekend Holiday'].includes(holiday.type);
        let status = 'No Record';
        if (sessions.length) status = recordedStatus(sessions);
        else if (joined && role === 'employee' && weeklyOff(date, role)) status = 'Week Off';
        else if (holiday) status = isWeeklyOff ? 'Week Off' : 'Holiday';
        else if (joined && weeklyOff(date, role)) status = 'Week Off';
        else if (leave) status = 'On Leave';

        if ((!joined || date > today) && status === 'Absent') status = 'No Record';

        const starts = sessions.map(record => punch(record, 'in')).filter(Boolean);
        const ends = sessions.map(record => punch(record, 'out')).filter(Boolean).sort(punchOrder);
        const minutes = sessions.reduce((sum, record) => {
            const recorded = /^(\d+):(\d{2})(?: Hrs)?$/.exec(record.total_hours || '');
            return sum + (punch(record,'out') && recorded ? Number(recorded[1]) * 60 + Number(recorded[2]) : 0);
        }, 0);
        const active = sessions.some(record => punch(record, 'in') && !record.clock_out && record.total_hours !== 'Missed Checkout');
        days.push({
            date, dateStr:date, sessions, code:statusCode(status, leave?.paid_status), status,
            first_clock_in:starts[0] || null, last_clock_out:ends.at(-1) || null,
            late_minutes:sessions[0]?.late_minutes || 0, is_working:active,
            total_hours_sum:minutes ? `${String(Math.floor(minutes / 60)).padStart(2,'0')}:${String(minutes % 60).padStart(2,'0')} Hrs` : null,
            leaveName: leave && status.includes('Leave') ? `${leave.leave_type} · ${leavePaymentLabel('Approved', leave.paid_status)}` : null,
            holidayName:holiday?.holiday_name || null, joined
        });
    }
    return days;
}

export function historyDays(data, tab, month, filter) {
    const from = tab === 'monthly' ? month : ['history','timesheet'].includes(tab) ? dayAfter(data.today, -9) : data.today;
    const start = data.joining && data.joining > from ? data.joining : from;
    const monthEnd = tab === 'monthly' ? dayAfter(moveMonth(month, 1), -1) : data.today;
    const end = monthEnd < data.today ? monthEnd : data.today;
    const rows = attendanceDays(data,start,end).reverse();
    return tab === 'history' && filter !== 'All' ? rows.filter(row => row.status === filter) : rows;
}
