import pool from '../config/db.js';
import { applicantFor, approvedLeave } from './leaveService.js';
import { attendancePunchFields } from '../utils/attendancePunches.js';
import { addDays, workDate, workTimeZone } from '../utils/workDate.js';

const attendanceByRole = {
    employee: { accounts: 'sa_employees', table: 'emp_attendance', code: 'employee_id' },
    hr: { accounts: 'sa_hr_users', table: 'hr_attendance', code: 'hr_id' },
    coordinator: { accounts: 'sa_coordinators', table: 'coord_attendance', code: 'coordinator_id' }
};
const tenMinutes = 10 * 60 * 1000;
const day = 24 * 60 * 60 * 1000;

function isWeeklyOff(date, role) {
    const weekday = new Date(date).getUTCDay();
    const week = Math.ceil(Number(date.slice(-2)) / 7);
    return weekday === 0 || (weekday === 6 && (role === 'hr' || week === 2 || week === 4));
}

export function dueShiftReminders({ occurrences, punches, holidays, leaves, joinedOn, role, now }) {
    const time = now.getTime();
    const byWorkday = new Map();
    for (const punch of punches) {
        if (!punch.punch_in || Date.parse(punch.punch_in) > time) continue;
        // A punch after midnight may be logged on the next calendar day of an overnight shift.
        const overnight = occurrences.find(shift => shift.workday < punch.work_date
            && shift.endsAt > shift.startsAt && Date.parse(punch.punch_in) >= Date.parse(shift.startsAt)
            && Date.parse(punch.punch_in) < Date.parse(shift.endsAt));
        const workday = overnight?.workday || punch.work_date;
        if (!byWorkday.has(workday)) byWorkday.set(workday, []);
        byWorkday.get(workday).push(punch);
    }

    const due = [];
    for (const { workday, startsAt, endsAt } of occurrences) {
        if (joinedOn && workday < joinedOn) continue;
        const start = Date.parse(startsAt);
        const end = Date.parse(endsAt);
        const sessions = byWorkday.get(workday) || [];
        const workingDay = !isWeeklyOff(workday, role) && !holidays.has(workday)
            && !leaves.some(leave => leave.from_date <= workday && leave.to_date >= workday);
        if (workingDay && !sessions.length && time >= start - tenMinutes && time < start) {
            due.push({ type: 'shift_check_in', workday, deadline: startsAt, scheduledAt: new Date(start - tenMinutes) });
        }
        const open = sessions.some(session => !session.clock_out && session.total_hours !== 'Missed Checkout');
        if (open && time >= end + tenMinutes && time < end + day) {
            due.push({ type: 'shift_check_out', workday, deadline: endsAt, scheduledAt: new Date(end + tenMinutes) });
        }
    }
    return due;
}

async function findAssignedShift(db, account) {
    const { rows } = await db.query(`
        SELECT s.id, s.shift_name, s.start_time, s.end_time, s.shift_type,
            s.id=$1 AS assigned_by_id, s.department_id IS NOT NULL AS department_specific,
            b.id IS NOT NULL AS branch_specific,
            s.company_id IS NOT NULL AS company_specific
        FROM sa_work_shifts s
        LEFT JOIN sa_company_profiles c ON c.id=s.company_id
        LEFT JOIN sa_departments d ON d.id=s.department_id
        LEFT JOIN sa_branches b ON b.id=coalesce(s.branch_id,d.branch_id)
        WHERE s.status='Active'
          AND (s.id=$1 OR lower(trim(s.shift_name))=lower(trim($2)))
          AND (s.company_id IS NULL OR CASE WHEN $3::int IS NOT NULL THEN s.company_id=$3
               ELSE lower(trim(c.company_name))=lower(trim($4)) END)
          AND (b.id IS NULL OR CASE WHEN $5::int IS NOT NULL THEN b.id=$5
               ELSE lower(trim(b.branch_name))=lower(trim($6)) END)
          AND (s.department_id IS NULL OR CASE WHEN $7::int IS NOT NULL THEN s.department_id=$7
               ELSE lower(trim(d.department_name))=lower(trim($8)) END)
        ORDER BY assigned_by_id DESC NULLS LAST, department_specific DESC, branch_specific DESC, company_specific DESC, s.id
        LIMIT 2`, [
        account.work_shift_id, account.work_shift_name, account.org_id, account.company,
        account.org_branch_id, account.branch, account.org_department_id, account.department
    ]);
    const [shift, alternative] = rows;
    if (!shift || !shift.start_time || !shift.end_time || shift.start_time === shift.end_time || shift.shift_type === 'Flexible') return null;
    if (alternative && !shift.assigned_by_id && shift.department_specific === alternative.department_specific
        && shift.branch_specific === alternative.branch_specific
        && shift.company_specific === alternative.company_specific) return null;
    return shift;
}

const timeLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: workTimeZone, hour: '2-digit', minute: '2-digit', hour12: true
});
function notificationText(type, shiftName, deadline) {
    const time = timeLabel.format(deadline).toUpperCase();
    return type === 'shift_check_in'
        ? ['Shift Starting Soon', `Your ${shiftName} starts at ${time}. Please remember to check in on time.`]
        : ['Check-out Reminder', `Your ${shiftName} ended at ${time}. Please complete your EOD update and check out.`];
}

export async function generateShiftNotifications(actor, now = new Date(), db = pool) {
    if (!Object.hasOwn(attendanceByRole, actor.role)) return;
    const account = await applicantFor(db, actor);
    const info = attendanceByRole[actor.role];
    const preference = actor.role === 'coordinator' ? "to_jsonb(a)->'notification_preferences'->'attendanceReminders'" : 'NULL';
    const { rows: [profile] } = await db.query(`
        SELECT coalesce(a.joining_date, a.created_at::date)::text AS joined_on, ${preference} AS reminders
        FROM ${info.accounts} a WHERE id=$1`, [account.id]);
    if (!profile || profile.reminders === false) return;
    const shift = await findAssignedShift(db, account);
    if (!shift) return;

    const today = workDate(now);
    const from = addDays(today, -2);
    const through = addDays(today, 1);
    const [occurrences, holidays, leaves, punches] = await Promise.all([
        db.query(`SELECT d::date::text AS workday,
                (d::date + $3::time) AT TIME ZONE $5 AS "startsAt",
                (d::date + ($4::time < $3::time)::int + $4::time) AT TIME ZONE $5 AS "endsAt"
            FROM generate_series($1::date::timestamp,$2::date::timestamp,interval '1 day') d
            ORDER BY d`, [from, through, shift.start_time, shift.end_time, workTimeZone]),
        db.query(`SELECT h.holiday_date::text AS workday FROM sa_holidays h
            JOIN sa_company_profiles c ON c.id=h.company_id
            LEFT JOIN sa_branches b ON b.id=h.branch_id
            LEFT JOIN sa_departments d ON d.id=h.department_id
            WHERE h.status='Active' AND h.holiday_date BETWEEN $1 AND $2
              AND (CASE WHEN $3::int IS NOT NULL THEN c.id=$3 ELSE lower(trim(c.company_name))=lower(trim($4)) END)
              AND (h.branch_id IS NULL OR CASE WHEN $5::int IS NOT NULL THEN b.id=$5 ELSE lower(trim(b.branch_name))=lower(trim($6)) END)
              AND (h.department_id IS NULL OR CASE WHEN $7::int IS NOT NULL THEN d.id=$7 ELSE lower(trim(d.department_name))=lower(trim($8)) END)`,
        [from, through, account.org_id, account.company, account.org_branch_id, account.branch, account.org_department_id, account.department]),
        approvedLeave(db, actor.role, actor.role === 'employee' ? account.code : account.id, from, through),
        db.query(`SELECT a.clock_out, a.total_hours, ${attendancePunchFields('a', '$4')}
            FROM ${info.table} a WHERE upper(a.${info.code})=upper($1) AND a.date BETWEEN $2 AND $3`,
        [account.code, from, through, workTimeZone])
    ]);

    const due = dueShiftReminders({
        occurrences: occurrences.rows, punches: punches.rows, holidays: new Set(holidays.rows.map(row => row.workday)),
        leaves, joinedOn: profile.joined_on, role: actor.role, now
    });
    for (const reminder of due) {
        const [title, message] = notificationText(reminder.type, shift.shift_name, reminder.deadline);
        await db.query(`INSERT INTO user_notifications
            (user_role, user_id, notification_type, title, message, shift_id, attendance_workday, scheduled_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
            ON CONFLICT (user_role,user_id,attendance_workday,notification_type)
                WHERE attendance_workday IS NOT NULL DO NOTHING`, [
            actor.role, account.id, reminder.type, title, message, shift.id, reminder.workday, reminder.scheduledAt
        ]);
    }
}
