import pool from '../config/db.js';

export default async function initializeUserNotificationModel() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS user_notifications (
            id SERIAL PRIMARY KEY,
            user_role TEXT NOT NULL,
            user_id INTEGER NOT NULL,
            notification_type TEXT NOT NULL,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            shift_id INTEGER,
            attendance_workday DATE,
            scheduled_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            read_at TIMESTAMPTZ,
            toast_claim UUID,
            toast_claimed_until TIMESTAMPTZ,
            toast_delivered_at TIMESTAMPTZ
        );
        CREATE UNIQUE INDEX IF NOT EXISTS user_notifications_shift_occurrence_idx
            ON user_notifications(user_role, user_id, attendance_workday, notification_type)
            WHERE attendance_workday IS NOT NULL;
        CREATE INDEX IF NOT EXISTS user_notifications_account_idx
            ON user_notifications(user_role, user_id, id DESC);
        CREATE INDEX IF NOT EXISTS user_notifications_unread_idx
            ON user_notifications(user_role, user_id, id DESC) WHERE read_at IS NULL;
    `);
}
