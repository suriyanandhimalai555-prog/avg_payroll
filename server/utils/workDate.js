export const workTimeZone = process.env.ORGANIZATION_TIME_ZONE || 'Asia/Kolkata';
const dayMs = 86400000;

export const workDate = (value = new Date()) => new Intl.DateTimeFormat('en-CA', {
    timeZone: workTimeZone, year: 'numeric', month: '2-digit', day: '2-digit'
}).format(value);

export function isDateKey(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
    const date = new Date(value);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const addDays = (key, days) => new Date(Date.parse(key) + days * dayMs).toISOString().slice(0, 10);
export const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / dayMs + 1;
