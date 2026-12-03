import pool from '../../config/db.js';
import { coordinatorTeamIdentity, coordinatorTeamScope, coordinatorTeamSql, requireTeam } from '../../services/coordinatorTeamService.js';
import { resolveVisitPhoto } from '../../services/clientVisitService.js';
import { fields, visitFilters, selectColumns, keyFor, pageSize, exportLimit } from '../../services/clientVisitReport.js';
import { positiveId, RequestError, sendRequestError } from '../../utils/requestError.js';
import { workTimeZone } from '../../utils/workDate.js';
import { clientVisitHandlers, sendVisitPhoto } from '../clientVisitController.js';

export const {
    create: createCoordinatorClientVisit,
    list: getClientVisitsByCoordinator,
    update: updateCoordinatorClientVisit,
    remove: deleteCoordinatorClientVisit,
    photo: getCoordinatorClientVisitAttachment
} = clientVisitHandlers('coordinator');

const handleTeam = action => async (req, res) => {
    try {
        return await action(req, res);
    } catch (error) {
        if (res.headersSent) return res.destroy();
        return sendRequestError(res, error, 'Unable to load team client visits.');
    }
};

export const getCoordinatorVisitTeam = handleTeam(async (req, res) => {
    res.json(await coordinatorTeamScope(pool, req.user));
});

const teamVisitSelect = `SELECT 'coordinator' AS source, t.classification, t.code AS user_code, t.name AS user_name,
    t.company,t.branch,c.department_name AS department,t.designation,t.state_head_name,
    CASE WHEN t.classification='State Head' THEN t.id ELSE t.state_head_id END AS head_id,
    t.state_head_name AS head_name, ${fields}
    FROM coord_client_visits v JOIN team t ON t.code=v.coordinator_id
    JOIN sa_coordinators c ON c.id=t.id`;

export const getCoordinatorTeamVisits = handleTeam(async (req, res) => {
    requireTeam(await coordinatorTeamScope(pool, req.user, false));
    const { values, where, today, month } = visitFilters(req.query, ['State Head','Coordinator'], 2);
    const page = req.query.page === undefined ? 1 : positiveId(req.query.page);
    const exporting = req.query.export === '1';
    const limit = exporting ? exportLimit + 1 : pageSize;
    const { rows: [result] } = await pool.query(`
        ${coordinatorTeamSql('$6', '$7')},
        visits AS (${teamVisitSelect}), filtered AS (SELECT * FROM visits ${where}),
        page AS (SELECT ${selectColumns},state_head_name FROM filtered
                 ORDER BY visited_at DESC NULLS LAST,id DESC LIMIT $2 OFFSET $3)
        SELECT (SELECT jsonb_build_object(
            'total',count(*), 'stateHead',count(*) FILTER (WHERE classification='State Head'),
            'coordinator',count(*) FILTER (WHERE classification='Coordinator'),
            'members',count(DISTINCT user_code),
            'today',count(*) FILTER (WHERE timezone($1,visited_at)::date=$4::date),
            'month',count(*) FILTER (WHERE date_trunc('month',timezone($1,visited_at))::date=$5::date)
        ) FROM filtered) AS summary,
        coalesce((SELECT jsonb_agg(page ORDER BY visited_at DESC NULLS LAST,id DESC) FROM page),'[]') AS records`,
    [values[0], limit, exporting ? 0 : (page - 1) * pageSize, today, month, ...coordinatorTeamIdentity(req.user), ...values.slice(1)]);
    if (exporting && result.records.length > exportLimit) throw new RequestError(400, 'Refine your filters to export up to 10,000 visits.');
    res.json({ records: result.records.map(keyFor), summary: result.summary, page, pageSize, timezone: workTimeZone });
});

export const getCoordinatorTeamVisitDetails = handleTeam(async (req, res) => {
    requireTeam(await coordinatorTeamScope(pool, req.user, false));
    const { rows: [row] } = await pool.query(`${coordinatorTeamSql()} ${teamVisitSelect} WHERE v.id=$3`,
        [...coordinatorTeamIdentity(req.user),positiveId(req.params.id)]);
    if (!row) throw new RequestError(404, 'Client visit not found.');
    res.json(keyFor(row));
});

export const getCoordinatorTeamVisitAttachment = handleTeam(async (req, res) => {
    requireTeam(await coordinatorTeamScope(pool, req.user, false));
    const { rows: [row] } = await pool.query(`${coordinatorTeamSql()}
        SELECT v.visit_photo,v.visit_photos FROM coord_client_visits v JOIN team t ON t.code=v.coordinator_id
        WHERE v.id=$3`, [...coordinatorTeamIdentity(req.user),positiveId(req.params.id)]);
    if (!row) throw new RequestError(404, 'Client visit not found.');
    return sendVisitPhoto(res, await resolveVisitPhoto(row, req.params.position));
});
