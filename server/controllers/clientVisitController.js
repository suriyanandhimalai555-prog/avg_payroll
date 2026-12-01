import { pipeline } from 'node:stream/promises';
import pool from '../config/db.js';
import { getVisitPhoto, ownVisitResponse, removeVisit, saveVisit, visitOwner, visitSources, visitTimestampFields } from '../services/clientVisitService.js';
import { positiveId, RequestError, sendRequestError } from '../utils/requestError.js';

export async function sendVisitPhoto(res, photo) {
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.type(photo.type);
    if (photo.bytes) return res.send(photo.bytes);
    return pipeline(photo.stream, res);
}

export function clientVisitHandlers(role) {
    const source = visitSources[role];
    const handle = (action) => async (req, res) => {
        try {
            return await action(req, res);
        } catch (error) {
            if (res.headersSent) return res.destroy();
            return sendRequestError(res, error, 'Unable to process the client visit.');
        }
    };
    return {
        create: handle(async (req, res) => {
            if (!req.body?.[source.field]) throw new RequestError(400, 'Applicant identifier is required.');
            const account = await visitOwner(req.user, role, req.body[source.field]);
            const visit = await saveVisit(role, account, req.body);
            res.status(201).json({ message: 'Client visit logged successfully.', visit });
        }),
        list: handle(async (req, res) => {
            const account = await visitOwner(req.user, role, req.params.owner);
            const { rows } = await pool.query(
                `SELECT *, ${visitTimestampFields} FROM ${source.table} v WHERE v.${source.owner} = $1 ORDER BY v.visited_at DESC, v.id DESC`,
                [account.code]
            );
            res.json(rows.map(row => ownVisitResponse(row, role)));
        }),
        update: handle(async (req, res) => {
            const account = await visitOwner(req.user, role, req.body?.[source.field]);
            const visit = await saveVisit(role, account, req.body || {}, positiveId(req.params.id));
            res.json({ message: 'Client visit updated successfully.', visit });
        }),
        remove: handle(async (req, res) => {
            const account = await visitOwner(req.user, role);
            await removeVisit(role, positiveId(req.params.id), account);
            res.json({ message: 'Client visit deleted successfully.' });
        }),
        photo: handle(async (req, res) => {
            const account = await visitOwner(req.user, role);
            return sendVisitPhoto(res, await getVisitPhoto(role, req.params.id, req.params.position, account));
        })
    };
}
