import pool from '../../config/db.js';
import { sendVisitPhoto } from '../clientVisitController.js';
import { getVisitPhoto, visitSources } from '../../services/clientVisitService.js';
import { positiveId, RequestError, sendRequestError } from '../../utils/requestError.js';
import { workTimeZone } from '../../utils/workDate.js';
import { fields, visitFilters, selectColumns, keyFor, pageSize, exportLimit } from '../../services/clientVisitReport.js';

const visitUnion = `
    SELECT 'employee' AS source, 'Employee' AS classification, v.employee_id AS user_code,
        concat_ws(' ', e.first_name, e.last_name) AS user_name, e.company, e.branch, e.department,
        e.designation, e.coordinator_head_id AS head_id, concat_ws(' ', h.first_name, h.last_name) AS head_name,
        ${fields}
    FROM emp_client_visits v
    LEFT JOIN sa_employees e ON e.employee_id = v.employee_id
    LEFT JOIN sa_coordinators h ON h.id = e.coordinator_head_id
    UNION ALL
    SELECT 'coordinator', CASE
        WHEN lower(coalesce(nullif(v.coordinator_level, ''), c.coordinator_level)) = 'coordinator head'
        THEN 'Coordinator Head' ELSE 'Coordinator' END,
        v.coordinator_id, concat_ws(' ', c.first_name, c.last_name), c.company_name, c.branch_name,
        c.department_name, c.designation_name, h.id, concat_ws(' ', h.first_name, h.last_name), ${fields}
    FROM coord_client_visits v
    LEFT JOIN sa_coordinators c ON c.coordinator_id = v.coordinator_id
    LEFT JOIN sa_coordinators h ON h.id = c.coordinator_head_id
`;

export async function listVisits(req, res) {
    try {
        const { values, where, today, month } = visitFilters(req.query);
        const page = req.query.page === undefined ? 1 : positiveId(req.query.page);
        const exporting = req.query.export === '1';
        const limit = exporting ? exportLimit + 1 : pageSize;
        const { rows: [result] } = await pool.query(`
            WITH visits AS (${visitUnion}), filtered AS (SELECT * FROM visits ${where}),
            page AS (SELECT ${selectColumns} FROM filtered
                ORDER BY visited_at DESC NULLS LAST, source, id DESC LIMIT $2 OFFSET $3)
            SELECT (SELECT jsonb_build_object(
                'total', count(*), 'employee', count(*) FILTER (WHERE source='employee'),
                'head', count(*) FILTER (WHERE classification='Coordinator Head'),
                'coordinator', count(*) FILTER (WHERE classification='Coordinator'),
                'today', count(*) FILTER (WHERE timezone($1, visited_at)::date = $4::date),
                'month', count(*) FILTER (WHERE date_trunc('month', timezone($1, visited_at))::date = $5::date)
            ) FROM filtered) AS summary,
            coalesce((SELECT jsonb_agg(page ORDER BY visited_at DESC NULLS LAST, source, id DESC) FROM page), '[]') AS records
        `, [values[0], limit, exporting ? 0 : (page - 1) * pageSize, today, month, ...values.slice(1)]);
        if (exporting && result.records.length > exportLimit) {
            throw new RequestError(400, 'Refine the filters to export up to 10,000 visits.');
        }
        res.json({ records: result.records.map(keyFor), summary: result.summary, page, pageSize, timezone: workTimeZone });
    } catch (error) {
        return sendRequestError(res, error, 'Unable to load client visits.');
    }
}

function visitSource(value) {
    if (!Object.hasOwn(visitSources, value)) throw new RequestError(404, 'Client visit not found.');
    return value;
}

export async function visitDetails(req, res) {
    try {
        const { rows: [row] } = await pool.query(
            `SELECT * FROM (${visitUnion}) AS visits WHERE source = $1 AND id = $2`,
            [visitSource(req.params.source), positiveId(req.params.id)]
        );
        if (!row) throw new RequestError(404, 'Client visit not found.');
        res.json(keyFor(row));
    } catch (error) {
        return sendRequestError(res, error, 'Unable to load client visit details.');
    }
}

export async function visitAttachment(req, res) {
    try {
        return await sendVisitPhoto(res, await getVisitPhoto(visitSource(req.params.source), req.params.id, req.params.position));
    } catch (error) {
        if (res.headersSent) return res.destroy();
        return sendRequestError(res, error, 'Unable to load the visit attachment.');
    }
}
