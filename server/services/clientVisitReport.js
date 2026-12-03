import { positiveId, RequestError } from '../utils/requestError.js';
import { addDays, isDateKey, workDate, workTimeZone } from '../utils/workDate.js';

const attachmentCount = `CASE WHEN jsonb_typeof(v.visit_photos) = 'array' THEN
    GREATEST(jsonb_array_length(v.visit_photos), CASE WHEN NULLIF(v.visit_photo,'') IS NULL THEN 0 ELSE 1 END)
    ELSE CASE WHEN NULLIF(v.visit_photo,'') IS NULL THEN 0 ELSE 1 END END`;

export const fields = `v.id, v.client_name, v.contact_person, v.contact_phone, v.meeting_purpose, v.remarks,
    v.location_address, v.latitude, v.longitude, v.visited_at AT TIME ZONE 'UTC' AS visited_at,
    v.created_at AT TIME ZONE current_setting('TimeZone') AS created_at, ${attachmentCount} AS attachment_count`;

const defaultClassifications = ['Employee', 'Coordinator Head', 'Coordinator'];

export function visitFilters(query, allowedClassifications = defaultClassifications, scopeParameters = 0) {
    const values = [workTimeZone];
    const conditions = [];
    function add(template, value) {
        values.push(value);
        conditions.push(template.replaceAll('?', `$${values.length + 4 + scopeParameters}`));
    }
    function read(key, limit = 255) {
        const value = query[key] ?? '';
        if (typeof value !== 'string' || value.length > limit) throw new RequestError(400, `Invalid ${key} filter.`);
        return value.trim();
    }
    const today = workDate();
    const month = today.slice(0, 7) + '-01';
    const period = read('period');
    let from = read('from');
    let to = read('to');
    if (period === 'today') from = to = today;
    else if (period === 'week') {
        const day = new Date(today).getUTCDay();
        from = addDays(today, -((day + 6) % 7));
        to = addDays(from, 6);
    } else if (period === 'month') {
        from = month;
        const next = new Date(month);
        next.setUTCMonth(next.getUTCMonth() + 1);
        to = addDays(next.toISOString().slice(0, 10), -1);
    } else if (period && period !== 'custom') throw new RequestError(400, 'Invalid date period.');
    if ((from && !isDateKey(from)) || (to && !isDateKey(to)) || (from && to && from > to)) {
        throw new RequestError(400, 'Invalid visit date range.');
    }
    if (from) add('visited_at >= (?::date::timestamp AT TIME ZONE $1)', from);
    if (to) add('visited_at < ((?::date + 1)::timestamp AT TIME ZONE $1)', to);
    const classification = read('classification');
    if (classification) {
        if (!allowedClassifications.includes(classification)) throw new RequestError(400, 'Invalid user classification.');
        add('classification = ?', classification);
    }
    for (const [param, column] of [['user', 'user_code'], ['company', 'company'], ['branch', 'branch'], ['department', 'department']]) {
        const value = read(param);
        if (value) add(`lower(${column}) = lower(?)`, value);
    }
    const head = read('head');
    if (head) {
        if (/^\d+$/.test(head)) add('head_id = ?', positiveId(head));
        else add('strpos(lower(head_name), lower(?)) > 0', head);
    }
    const client = read('client');
    if (client) add("strpos(lower(client_name), lower(?)) > 0", client);
    const search = read('q');
    if (search) add("strpos(lower(concat_ws(' ', user_name, user_code, client_name, meeting_purpose, location_address, remarks)), lower(?)) > 0", search);

    return { values, where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', today, month };
}

export const selectColumns = `source, id, classification, user_code, user_name, company, branch, department,
    designation, head_id, head_name, client_name, meeting_purpose, location_address, remarks,
    visited_at, created_at, attachment_count`;

export const keyFor = (row) => ({ ...row, key: `${row.source}:${row.id}` });
export const pageSize = 25;
export const exportLimit = 10000;

