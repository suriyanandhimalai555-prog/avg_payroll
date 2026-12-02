import { useState } from 'react';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { attendanceCodes, attendanceDays, dayAfter, monthLabel, moveMonth } from './attendanceDays';
import './attendanceCalendar.css';

const weekdays = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const fullDate = date => new Date(date).toLocaleDateString('en-US', {
    dateStyle:'full', timeZone:'UTC'
});

export default function AttendanceCalendar({ data, shift, timeZone, error, retry }) {
    const [selection, setSelection] = useState(null);
    const selected = selection || data.today;
    const month = moveMonth(selected,0);
    const days = attendanceDays(data, month, dayAfter(moveMonth(month,1),-1));
    const detail = days.find(day => day.date === selected);
    const sessions = detail?.sessions.filter(session => session.clock_in || session.clock_out
        || session.eod_update || session.total_hours === 'Missed Checkout') || [];
    const leading = new Date(month).getUTCDay();
    const time = value => value ? new Intl.DateTimeFormat('en-US', {
        hour:'numeric', minute:'2-digit', timeZone
    }).format(new Date(value)) : '—';
    const counts = {};
    for (const day of days) {
        if (day.date <= data.today) counts[day.code] = (counts[day.code] || 0) + 1;
    }
    const changeMonth = offset => setSelection(moveMonth(month,offset));

    return (
        <section className="avg-attendance-calendar" aria-label="Attendance Calendar">
            <div className="avg-panel avg-calendar-month" data-tour="attendance-calendar">
                <header>
                    <div><h2>Attendance Calendar</h2><p aria-live="polite">{monthLabel(month)}</p></div>
                    <div className="avg-calendar-controls">
                        <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month"><FaChevronLeft /></button>
                        <button type="button" onClick={() => setSelection(null)}>Today</button>
                        <button type="button" onClick={() => changeMonth(1)} aria-label="Next month"><FaChevronRight /></button>
                    </div>
                </header>
                {error ? <div role="alert" className="avg-calendar-empty">{error} <button type="button" onClick={retry}>Retry</button></div> : (
                    <>
                        <div className="avg-calendar-grid" aria-label={monthLabel(month)}>
                            {weekdays.map(day => <span key={day} className="avg-calendar-weekday">{day}</span>)}
                            {Array.from({ length:leading }, (_, index) => <span key={`blank-${index}`} />)}
                            {days.map(day => (
                                <button key={day.date} type="button" data-date={day.date} data-code={day.code}
                                    aria-label={`${fullDate(day.date)}, ${attendanceCodes[day.code]}`}
                                    aria-pressed={day.date === selected} aria-current={day.date === data.today ? 'date' : undefined}
                                    onClick={() => setSelection(day.date)}>
                                    <span>{Number(day.date.slice(-2))}</span>
                                    <strong key={day.code} className={`avg-calendar-code code-${day.code}`}>{day.code}</strong>
                                </button>
                            ))}
                        </div>
                        <ul className="avg-calendar-counts" aria-label="Monthly attendance summary through today">
                            {['P','A','PL','UL','H','WO','HD'].map(code => <li key={code}>
                                <strong>{counts[code] || 0}</strong> {attendanceCodes[code]}
                            </li>)}
                        </ul>
                        <ul data-tour="attendance-legend" className="avg-calendar-legend" aria-label="Attendance status legend">
                            {Object.entries(attendanceCodes).map(([code,label]) => (
                                <li key={code} title={label}>
                                    <strong className={`avg-calendar-code code-${code}`}>{code}</strong>
                                    {label}
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>

            {!error && detail && <div className="avg-panel avg-calendar-detail" aria-label="Selected day" data-tour="attendance-detail">
                <header><div><h2>Selected day</h2><p aria-live="polite">{fullDate(selected)}</p></div>
                    <strong key={detail.code} className={`avg-calendar-code code-${detail.code}`}>{attendanceCodes[detail.code]}</strong></header>
                <div key={selected} className="avg-calendar-day-content">
                    <dl className="avg-calendar-punches">
                        <div><dt>First In</dt><dd>{time(detail.first_clock_in)}</dd></div>
                        <div><dt>Last Out</dt><dd>{time(detail.last_clock_out)}</dd></div>
                        <div><dt>Worked</dt><dd>{detail.total_hours_sum || (detail.is_working ? 'In progress' : '—')}</dd></div>
                        <div><dt>Current assigned shift</dt><dd>{shift || '—'}</dd></div>
                    </dl>
                    {detail.holidayName && <p>{detail.holidayName}</p>}
                    {detail.leaveName && <p>{detail.leaveName}</p>}
                    {detail.late_minutes > 0 && <p>Late by {detail.late_minutes} min</p>}
                    {sessions.length ? <ul className="avg-calendar-sessions" aria-label="Attendance sessions">
                        {sessions.map(session => (
                            <li key={session.id}>
                                <span>{time(Object.hasOwn(session,'punch_in') ? session.punch_in : session.clock_in)}
                                {' – '}{time(Object.hasOwn(session,'punch_out') ? session.punch_out : session.clock_out)}</span>
                                {session.total_hours === 'Missed Checkout' && <small>Missed checkout</small>}
                                {session.early_minutes > 0 && <small>Left {session.early_minutes} min early</small>}
                                {session.eod_update && <p>{session.eod_update}</p>}
                            </li>
                        ))}
                    </ul> : <p className="avg-calendar-empty">{!detail.joined ? 'Before your joining date.'
                        : selected > data.today ? 'No attendance sessions have been recorded for this upcoming date.'
                        : 'No attendance sessions recorded for this date.'}</p>}
                </div>
            </div>}
        </section>
    );
}
