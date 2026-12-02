const fallbackTimeZone = 'Asia/Kolkata';
const formatters = new Map();

export function formatAttendancePunch(value, timeZone = fallbackTimeZone) {
    const time = Date.parse(value ?? '');
    if (!Number.isFinite(time)) return '—';
    if (!formatters.has(timeZone)) {
        formatters.set(timeZone, new Intl.DateTimeFormat('en-US', {
            timeZone, hour: '2-digit', minute: '2-digit', hour12: true
        }));
    }
    return formatters.get(timeZone).format(time);
}

export function workdayPunches(sessions) {
    let first = Infinity;
    let last = -Infinity;
    let firstIn = null;
    let lastOut = null;
    for (const { punch_in, punch_out } of sessions) {
        const checkIn = Date.parse(punch_in ?? '');
        const checkOut = Date.parse(punch_out ?? '');
        if (Number.isFinite(checkIn) && checkIn < first) {
            first = checkIn;
            firstIn = punch_in;
        }
        if (Number.isFinite(checkOut) && checkOut > last) {
            last = checkOut;
            lastOut = punch_out;
        }
    }
    return { first_clock_in: firstIn, last_clock_out: lastOut };
}
