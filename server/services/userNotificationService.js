import { randomUUID } from 'node:crypto';
import pool from '../config/db.js';
import { RequestError } from '../utils/requestError.js';
import { generateShiftNotifications } from './shiftReminderService.js';
import { workTimeZone } from '../utils/workDate.js';

const pageSize = 15;
const fields = 'id, notification_type, title, message, scheduled_at, created_at, read_at';

export async function notificationCount({ role, id }) {
    const { rows: [result] } = await pool.query(`SELECT count(*)::int AS unread_count FROM user_notifications
        WHERE user_role=$1 AND user_id=$2 AND read_at IS NULL`, [role, id]);
    return result.unread_count;
}

export async function listNotifications({ role, id }, { unread, before }) {
    const { rows } = await pool.query(`SELECT ${fields} FROM user_notifications
        WHERE user_role=$1 AND user_id=$2
          AND (NOT $3::boolean OR read_at IS NULL) AND ($4::int IS NULL OR id<$4)
        ORDER BY id DESC LIMIT $5`, [role, id, unread, before, pageSize + 1]);
    const notifications = rows.slice(0, pageSize);
    return { notifications, timeZone: workTimeZone, nextCursor: rows.length > pageSize ? notifications.at(-1).id : null };
}

export async function readNotification(actor, id) {
    const result = await pool.query(`UPDATE user_notifications SET read_at=coalesce(read_at,CURRENT_TIMESTAMP)
        WHERE user_role=$1 AND user_id=$2 AND id=$3`, [actor.role, actor.id, id]);
    if (!result.rowCount) throw new RequestError(404, 'Notification not found.');
    return notificationCount(actor);
}

export async function readAllNotifications(actor) {
    await pool.query(`UPDATE user_notifications SET read_at=CURRENT_TIMESTAMP
        WHERE user_role=$1 AND user_id=$2 AND read_at IS NULL`, [actor.role, actor.id]);
    return notificationCount(actor);
}

export async function leaseReminderToasts(actor) {
    const receipt = randomUUID();
    const { rows } = await pool.query(`
        WITH candidates AS (
            SELECT id FROM user_notifications WHERE user_role=$1 AND user_id=$2 AND read_at IS NULL
              AND toast_delivered_at IS NULL AND (toast_claimed_until IS NULL OR toast_claimed_until<=CURRENT_TIMESTAMP)
              AND scheduled_at<=CURRENT_TIMESTAMP
              AND created_at>=CURRENT_TIMESTAMP - INTERVAL '10 minutes'
              AND (notification_type <> 'shift_check_in' OR scheduled_at + INTERVAL '10 minutes'>CURRENT_TIMESTAMP)
              AND notification_type IN ('shift_check_in','shift_check_out')
            ORDER BY id LIMIT 3 FOR UPDATE SKIP LOCKED
        )
        UPDATE user_notifications n SET toast_claim=$3, toast_claimed_until=CURRENT_TIMESTAMP + INTERVAL '45 seconds'
        FROM candidates c WHERE n.id=c.id
        RETURNING n.id,n.notification_type,n.title,n.message`, [actor.role, actor.id, receipt]);
    return { toasts: rows, receipt: rows.length ? receipt : null };
}

export async function syncNotifications(actor) {
    await generateShiftNotifications(actor);
    const [unread, delivery] = await Promise.all([notificationCount(actor), leaseReminderToasts(actor)]);
    return { unread, ...delivery };
}

export async function acknowledgeReminderToasts({ role, id }, receipt) {
    await pool.query(`UPDATE user_notifications SET toast_delivered_at=CURRENT_TIMESTAMP, toast_claim=NULL, toast_claimed_until=NULL
        WHERE user_role=$1 AND user_id=$2 AND toast_claim=$3`, [role, id, receipt]);
}
