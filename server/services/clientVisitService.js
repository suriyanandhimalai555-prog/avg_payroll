import pool from '../config/db.js';
import { isS3Configured, uploadBase64ToS3, deleteVisitPhotoFromS3, getVisitPhotoFromS3 } from './s3Service.js';
import { RequestError, positiveId } from '../utils/requestError.js';

export const visitSources = {
    employee: { table: 'emp_client_visits', owner: 'employee_id', users: 'sa_employees', path: 'client-visits', field: 'employeeId' },
    coordinator: { table: 'coord_client_visits', owner: 'coordinator_id', users: 'sa_coordinators', path: 'coordinator-client-visits', field: 'coordinatorId' }
};

const imagePattern = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export function visitPhotos(row) {
    let photos = row.visit_photos;
    if (typeof photos === 'string') {
        try { photos = JSON.parse(photos); } catch { photos = null; }
    }
    const values = Array.isArray(photos) ? photos.filter(photo => typeof photo === 'string' && photo.trim()) : [];
    return values.length ? values : (row.visit_photo ? [row.visit_photo] : []);
}

export async function visitOwner(user, role, claimedId) {
    if (user.role !== role) throw new RequestError(403, 'You cannot access this visit source.');
    const { users, owner } = visitSources[role];
    const level = role === 'coordinator' ? ', coordinator_level' : '';
    const { rows: [account] } = await pool.query(
        `SELECT ${owner} AS code${level} FROM ${users} WHERE id = $1 AND lower(email) = lower($2) AND status='Active'`,
        [user.id, user.email]
    );
    if (!account || (claimedId !== undefined && String(claimedId).trim().toUpperCase() !== account.code.toUpperCase())) {
        throw new RequestError(403, 'You can only access your own client visits.');
    }
    return account;
}

const matches = (row, role, account) => row[visitSources[role].owner]?.toUpperCase() === account.code.toUpperCase();
const pathFor = (role, id, index) => `/api/${visitSources[role].path}/${id}/attachments/${index + 1}`;

export function ownVisitResponse(row, role) {
    const photos = visitPhotos(row);
    return { ...row, visit_photos: photos, attachment_paths: photos.map((_, index) => pathFor(role, row.id, index)) };
}

function visitInput(body, role, existing) {
    const fields = [
        ['clientName', 255, true], ['contactPerson', role === 'employee' ? 150 : 255],
        ['contactPhone', 50], ['meetingPurpose', 20000, true], ['remarks', 20000], ['locationAddress', 4000]
    ].map(([name, limit, required]) => {
        const value = body[name] ?? '';
        if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
            throw new RequestError(400, `Invalid or missing ${name}.`);
        }
        return value.trim() || null;
    });
    const coords = [['latitude', 90], ['longitude', 180]].map(([name, limit]) => {
        const raw = body[name];
        if (raw == null || raw === '') return null;
        if (!['number', 'string'].includes(typeof raw) || !Number.isFinite(Number(raw)) || Math.abs(Number(raw)) > limit) {
            throw new RequestError(400, `Invalid ${name}.`);
        }
        return Number(raw);
    });
    if ((coords[0] == null) !== (coords[1] == null)) throw new RequestError(400, 'Latitude and longitude must be supplied together.');
    const date = !existing && body.visitedAt ? new Date(body.visitedAt) : null;
    if (date && (typeof body.visitedAt !== 'string' || !Number.isFinite(date.getTime()))) {
        throw new RequestError(400, 'Invalid visit date.');
    }
    const previous = existing ? visitPhotos(existing) : [];
    const photos = visitPhotos({ visit_photos: body.visitPhotos, visit_photo: body.photoBase64 });
    if (!photos.length || photos.length > 12) throw new RequestError(400, 'Add between one and twelve visit photos.');
    const normalized = photos.map(photo => {
        const retained = previous.find((value, index) => value === photo || pathFor(role, existing.id, index) === photo);
        if (retained) return retained;
        if (photo.length > 8_000_000 || !imagePattern.test(photo)) throw new RequestError(400, 'Unsupported visit photo.');
        return photo;
    });
    return { fields: [...fields, ...coords], photos: normalized, previous, date };
}

export const visitTimestampFields = `visited_at AT TIME ZONE 'UTC' AS visited_at,
    created_at AT TIME ZONE current_setting('TimeZone') AS created_at,
    updated_at AT TIME ZONE current_setting('TimeZone') AS updated_at`;

export async function saveVisit(role, account, body, id) {
    const { table, owner } = visitSources[role];
    const db = await pool.connect();
    const uploaded = [];
    let previous = [];
    let photos;
    let row;
    let committing = false;
    try {
        await db.query('BEGIN');
        const existing = id && (await db.query(`SELECT * FROM ${table} WHERE id = $1 FOR UPDATE`, [id])).rows[0];
        if (id && (!existing || !matches(existing, role, account))) throw new RequestError(404, 'Client visit not found.');
        const input = visitInput(body, role, existing);
        previous = input.previous;
        photos = [];
        for (const photo of input.photos) {
            if (isS3Configured() && !previous.includes(photo)) {
                const folder = role === 'employee' ? 'client-visits' : 'coord-client-visits';
                const url = await uploadBase64ToS3(photo, folder, account.code, { privateCache: true });
                uploaded.push(url);
                photos.push(url);
            } else {
                photos.push(photo);
            }
        }
        const values = [...input.fields, photos[0], JSON.stringify(photos)];
        if (id) {
            ({ rows: [row] } = await db.query(`
                UPDATE ${table} SET client_name=$1, contact_person=$2, contact_phone=$3, meeting_purpose=$4,
                    remarks=$5, location_address=$6, latitude=$7, longitude=$8, visit_photo=$9,
                    visit_photos=$10::jsonb, updated_at=CURRENT_TIMESTAMP
                WHERE id=$11 RETURNING *, ${visitTimestampFields}`, [...values, id]));
        } else {
            const coordinator = role === 'coordinator';
            ({ rows: [row] } = await db.query(`
                INSERT INTO ${table} (client_name, contact_person, contact_phone, meeting_purpose, remarks,
                    location_address, latitude, longitude, visit_photo, visit_photos, ${owner}, visited_at
                    ${coordinator ? ', coordinator_level' : ''})
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,
                    COALESCE($12::timestamptz, CURRENT_TIMESTAMP) AT TIME ZONE 'UTC' ${coordinator ? ', $13' : ''})
                RETURNING *, ${visitTimestampFields}`, [...values, account.code, input.date, ...(coordinator ? [account.coordinator_level] : [])]));
        }
        committing = true;
        await db.query('COMMIT');
    } catch (error) {
        await db.query('ROLLBACK').catch(() => {});
        if (!committing) await Promise.all(uploaded.map(deleteVisitPhotoFromS3));
        throw error;
    } finally {
        db.release();
    }
    await Promise.all(previous.filter(photo => !photos.includes(photo)).map(deleteVisitPhotoFromS3));
    return ownVisitResponse(row, role);
}

export async function getVisitPhoto(role, id, position, account) {
    const { table } = visitSources[role];
    const { rows: [row] } = await pool.query(`SELECT * FROM ${table} WHERE id = $1`, [positiveId(id)]);
    if (!row || (account && !matches(row, role, account))) throw new RequestError(404, 'Client visit not found.');
    return resolveVisitPhoto(row, position);
}

export async function resolveVisitPhoto(row, position) {
    const value = visitPhotos(row)[positiveId(position) - 1];
    if (!value) throw new RequestError(404, 'Visit photo not found.');
    const inline = value.match(imagePattern);
    if (inline) return { type: inline[1], bytes: Buffer.from(inline[2], 'base64') };
    const attachment = await getVisitPhotoFromS3(value);
    if (!attachment) throw new RequestError(404, 'Visit photo unavailable.');
    return attachment;
}

export async function removeVisit(role, id, account) {
    const { table, owner } = visitSources[role];
    const { rows: [row] } = await pool.query(
        `DELETE FROM ${table} WHERE id = $1 AND ${owner} = $2 RETURNING visit_photo, visit_photos`,
        [id, account.code]
    );
    if (!row) throw new RequestError(404, 'Client visit not found.');
    await Promise.all(visitPhotos(row).map(deleteVisitPhotoFromS3));
}
