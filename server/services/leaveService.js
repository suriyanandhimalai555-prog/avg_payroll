import pool from '../config/db.js';
import { RequestError } from '../utils/requestError.js';
import { daysBetween, isDateKey, workDate } from '../utils/workDate.js';
import { coordinatorTeamIdentity, coordinatorTeamScope, coordinatorTeamSql, requireTeam } from './coordinatorTeamService.js';

export const applicantTypes = {
    employee: { table: 'sa_employees', code: 'employee_id', column: 'employee_id', label: 'Employee' },
    hr: { table: 'sa_hr_users', code: 'hr_id', column: 'hr_user_id', label: 'HR' },
    manager: { table: 'sa_managers', code: 'id::text', column: 'manager_user_id', label: 'Manager' },
    coordinator: { table: 'sa_coordinators', code: 'coordinator_id', column: 'coordinator_user_id', label: 'Coordinator' }
};

const leaveTypes = {
    'Casual Leave': 'casual_leave',
    'Sick Leave': 'sick_leave'
};
export const paidStatusSql = (prefix = '') => `CASE
    WHEN ${prefix}status='Approved' AND ${prefix}paid_status IN ('Paid','Unpaid') THEN ${prefix}paid_status END`;

export const standardWorkflow = 'Employee -> Superadmin -> Approved';
export const policyColumns = (prefix = '') => ['id', 'company_id', 'branch_id', 'work_shift_id', 'casual_leave', 'sick_leave',
    'carry_forward_status', 'max_carry_forward', 'maximum_leave_per_month', 'updated_at']
    .map(column => prefix + column).join(', ') + `, '${standardWorkflow}' AS approval_workflow`;

export function paymentDecision(value) {
    if (!['Paid', 'Unpaid'].includes(value)) throw new RequestError(400, 'Select Paid Leave or Unpaid Leave before approval.');
    return value;
}

const normalizedApplicants = Object.entries(applicantTypes).map(([role, spec]) => {
    const coord = role === 'coordinator';
    const shiftName = coord ? 'shift_name' : role === 'manager' ? 'NULL::text' : 'shift';
    return `SELECT '${role}' AS applicant_role, id, ${spec.code} AS code, first_name, last_name,
        ${coord ? 'company_name' : 'company'} AS company, ${coord ? 'branch_name' : 'branch'} AS branch,
        ${coord ? 'department_name' : 'department'} AS department, ${coord ? 'designation_name' : 'designation'} AS designation,
        ${coord ? 'coordinator_level' : 'NULL::text'} AS coordinator_level,
        ${coord ? 'company_id' : 'NULL::integer'} AS org_id,
        ${coord ? 'branch_id' : 'NULL::integer'} AS org_branch_id,
        ${coord ? 'department_id' : 'NULL::integer'} AS org_department_id,
        ${coord ? 'shift_id' : 'NULL::integer'} AS work_shift_id,
        ${shiftName} AS work_shift_name,
        ${role === 'employee' ? 'profile_photo' : 'NULL::text'} AS profile_photo,
        ${coord ? 'coordinator_head_id' : 'NULL::integer'} AS coordinator_head_id,
        ${role === 'employee' ? 'manager' : 'NULL::text'} AS reporting_manager,
        ${role === 'manager' ? 'permissions' : 'NULL::jsonb'} AS permissions, email, status
        FROM ${spec.table}`;
}).join(' UNION ALL ');

export const applicantCte = `WITH applicants AS (${normalizedApplicants})`;
const joinApplicant = `LEFT JOIN applicants a ON a.applicant_role = r.applicant_role AND (
    (r.applicant_role='employee' AND a.code=r.employee_id)
    OR (r.applicant_role='hr' AND a.id=r.hr_user_id)
    OR (r.applicant_role='manager' AND a.id=r.manager_user_id)
    OR (r.applicant_role='coordinator' AND a.id=r.coordinator_user_id)
)`;

const roleLabel = (a) => a.coordinator_level === 'Coordinator Head' ? 'Coordinator Head' : applicantTypes[a.applicant_role].label;
const subjectKey = (account) => account.applicant_role === 'employee' ? account.code : account.id;
const sameScope = (account, target) => Boolean(account.company && account.branch && target.company && target.branch)
    && account.company.trim().toLowerCase() === target.company.trim().toLowerCase()
    && account.branch.trim().toLowerCase() === target.branch.trim().toLowerCase();

export async function applicantFor(db, user) {
    if (!Object.hasOwn(applicantTypes, user.role)) throw new RequestError(403, 'Personal leave is unavailable for this account role.');
    const { rows: [account] } = await db.query(`${applicantCte}
        SELECT * FROM applicants WHERE applicant_role=$1 AND id=$2 AND lower(email)=lower($3) AND status='Active'`,
    [user.role, user.id, user.email]);
    if (!account) throw new RequestError(403, 'An active applicant account is required.');
    return account;
}

export async function applicablePolicy(db, account, lock = false) {
    const { rows } = await db.query(`
        WITH matching_companies AS (
            SELECT id FROM sa_company_profiles
            WHERE CASE WHEN $1::int IS NOT NULL THEN id=$1 ELSE lower(trim(company_name))=lower(trim($2)) END
        ),
        company AS (
            SELECT min(id) AS id FROM matching_companies HAVING count(*)=1
        ),
        branch AS (
            SELECT min(b.id) AS id FROM sa_branches b JOIN company c ON c.id=b.company_id
            WHERE CASE WHEN $3::int IS NOT NULL THEN b.id=$3 ELSE lower(trim(b.branch_name))=lower(trim($4)) END
            HAVING count(*)=1
        ),
        shift_candidates AS (
            SELECT s.id, rank() OVER (ORDER BY (s.branch_id IS NOT NULL) DESC, (s.department_id IS NOT NULL) DESC) AS priority
            FROM sa_work_shifts s JOIN company c ON c.id=s.company_id
            LEFT JOIN sa_departments d ON d.id=s.department_id
            WHERE s.status='Active'
              AND (s.branch_id IS NULL OR s.branch_id=(SELECT id FROM branch))
              AND (s.department_id IS NULL OR (d.id IS NOT NULL
                AND d.branch_id=(SELECT id FROM branch)
                AND CASE WHEN $7::int IS NOT NULL THEN d.id=$7 ELSE lower(trim(d.department_name))=lower(trim($8)) END))
              AND CASE WHEN $5::int IS NOT NULL THEN s.id=$5 ELSE lower(trim(s.shift_name))=lower(trim($6)) END
        ),
        assigned_shift AS (
            SELECT min(id) AS id FROM shift_candidates WHERE priority=1 HAVING count(*)=1
        )
        SELECT ${policyColumns('p.')} FROM sa_leave_policies p JOIN company c ON c.id=p.company_id
        WHERE (p.branch_id IS NULL OR p.branch_id=(SELECT id FROM branch))
          AND (p.work_shift_id IS NULL OR p.work_shift_id=(SELECT id FROM assigned_shift))
        ORDER BY (p.work_shift_id IS NOT NULL) DESC, (p.branch_id IS NOT NULL) DESC, p.id
        LIMIT 2 ${lock ? 'FOR SHARE OF p' : ''}`,
    [account.org_id, account.company, account.org_branch_id, account.branch,
        account.work_shift_id, account.work_shift_name, account.org_department_id, account.department]);
    if (rows.length > 1 && Boolean(rows[0].work_shift_id) === Boolean(rows[1].work_shift_id)
        && Boolean(rows[0].branch_id) === Boolean(rows[1].branch_id)) {
        throw new RequestError(409, 'Multiple leave policies match this organization and shift. Ask Super Admin to resolve them.');
    }
    return rows[0];
}

export function leaveFields(body) {
    const type = body.type || body.leaveType;
    const { fromDate, toDate } = body;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!Object.hasOwn(leaveTypes, type)) throw new RequestError(400, 'Select an available leave type.');
    if (!isDateKey(fromDate) || !isDateKey(toDate) || fromDate > toDate) {
        throw new RequestError(400, 'Enter a valid leave date range.');
    }
    if (!reason || reason.length > 4000) throw new RequestError(400, 'Enter a leave reason of up to 4,000 characters.');
    return { type, from: fromDate, to: toDate, reason, days: daysBetween(fromDate, toDate) };
}

async function recordsFor(db, account, from, to, excluded = null) {
    const { column } = applicantTypes[account.applicant_role];
    const { rows } = await db.query(`
        SELECT id, leave_type, status, paid_status, from_date::text, to_date::text, total_days
        FROM emp_leave_requests
        WHERE applicant_role=$1 AND ${column}=$2 AND status IN ('Approved','Pending')
          AND from_date <= $4::date AND to_date >= $3::date AND ($5::int IS NULL OR id<>$5)`,
    [account.applicant_role, subjectKey(account), from, to, excluded]);
    return rows;
}

function usage(records, from, to, status, type) {
    return records.filter(row => row.status === status && (!type || (row.leave_type === type && (status !== 'Approved' || row.paid_status === 'Paid')))).reduce((sum, row) => {
        const start = row.from_date > from ? row.from_date : from;
        const end = row.to_date < to ? row.to_date : to;
        if (end < start) return sum;
        const span = daysBetween(row.from_date, row.to_date);
        return sum + Number(row.total_days) * daysBetween(start, end) / span;
    }, 0);
}

const yearWindow = (year) => [`${year}-01-01`, `${year}-12-31`];

export async function balancesFor(db, account) {
    const policy = await applicablePolicy(db, account);
    const [from, to] = yearWindow(workDate().slice(0, 4));
    const records = await recordsFor(db, account, from, to);
    return Object.entries(leaveTypes).map(([leave_type, key]) => {
        const total_days = Number(policy?.[key]) || 0;
        const used_days = usage(records, from, to, 'Approved', leave_type);
        return { leave_type, total_days, used_days, remaining_days: Math.max(0, total_days - used_days),
            pending_days: usage(records, from, to, 'Pending', leave_type) };
    });
}

export async function validateLeave(db, account, fields, excluded) {
    const policy = await applicablePolicy(db, account, true);
    if (!policy) throw new RequestError(409, 'No leave policy is configured for this account.');
    const allowance = Number(policy[leaveTypes[fields.type]]) || 0;
    if (!fields.paid && allowance === 0) {
        throw new RequestError(409, `${fields.type} is unavailable under this leave policy.`);
    }
    const [start] = yearWindow(fields.from.slice(0, 4));
    const [,end] = yearWindow(fields.to.slice(0, 4));
    const records = await recordsFor(db, account, start, end, excluded);
    if (records.some(row => row.from_date <= fields.to && row.to_date >= fields.from)) {
        throw new RequestError(409, 'The date range overlaps an active leave request.');
    }
    if (fields.paid === 'Paid') {
        for (let year = Number(fields.from.slice(0, 4)); year <= Number(fields.to.slice(0, 4)); year++) {
            const [from, to] = yearWindow(String(year).padStart(4, '0'));
            const charged = daysBetween(fields.from > from ? fields.from : from, fields.to < to ? fields.to : to);
            if (charged + usage(records, from, to, 'Approved', fields.type) > allowance) {
                throw new RequestError(409, `Insufficient ${fields.type} balance for ${year}.`);
            }
        }
    }
    const monthlyCap = Number(policy.maximum_leave_per_month);
    if (monthlyCap > 0) {
        const date = new Date(fields.from);
        date.setUTCDate(1);
        while (date.toISOString().slice(0, 10) <= fields.to) {
            const from = date.toISOString().slice(0, 10);
            const lastDay = new Date(date);
            lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
            const to = lastDay.toISOString().slice(0, 10);
            const charged = daysBetween(fields.from > from ? fields.from : from, fields.to < to ? fields.to : to);
            if (charged + usage(records, from, to, 'Approved') > monthlyCap) {
                throw new RequestError(409, `The monthly leave limit is exceeded for ${from.slice(0, 7)}.`);
            }
            if (to >= fields.to) break;
            date.setUTCMonth(date.getUTCMonth() + 1);
        }
    }
    return policy;
}

export async function transaction(callback) {
    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        const result = await callback(db);
        await db.query('COMMIT');
        return result;
    } catch (error) {
        await db.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        db.release();
    }
}

export const lockApplicant = (db, applicant) => db.query(
    'SELECT pg_advisory_xact_lock(hashtext($1), $2::int)', [applicant.applicant_role, applicant.id]
);

export async function submitLeave(db, account, fields, reviewer = null) {
    await lockApplicant(db, account);
    const policy = await validateLeave(db, account, fields, null);
    const status = reviewer ? 'Approved' : 'Pending';
    const { column } = applicantTypes[account.applicant_role];
    const { rows: [record] } = await db.query(`
        INSERT INTO emp_leave_requests (${column},applicant_role,applicant_code,leave_type,from_date,to_date,total_days,
            reason,status,leave_policy_id,paid_status,reviewed_by,reviewed_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CASE WHEN $9::varchar='Approved' THEN CURRENT_TIMESTAMP END)
        RETURNING *, from_date::text, to_date::text`,
    [subjectKey(account),account.applicant_role,account.code,fields.type,fields.from,fields.to,fields.days,
        fields.reason,status,policy.id,fields.paid,reviewer]);
    return record;
}

export async function leaveRequestDetails(db, id) {
    const { rows: [record] } = await db.query(`${applicantCte}
        SELECT r.id, r.applicant_role, coalesce(a.code, r.applicant_code, r.employee_id) AS applicant_code,
            a.first_name, a.last_name, a.company, a.branch, a.department, a.designation,
            coalesce(s.shift_name, a.work_shift_name) AS work_shift_name,
            a.profile_photo, a.coordinator_level, r.leave_type, r.from_date::text, r.to_date::text,
            r.total_days, r.reason, r.applied_on, r.status, ${paidStatusSql('r.')} AS paid_status,
            r.reviewed_by, u.full_name AS reviewer_name, r.reviewed_at, r.review_remarks
        FROM emp_leave_requests r ${joinApplicant}
        LEFT JOIN sa_superadmins u ON u.id=r.reviewed_by
        LEFT JOIN sa_work_shifts s ON s.id=a.work_shift_id AND s.company_id=a.org_id
        WHERE r.id=$1`, [id]);
    if (!record) throw new RequestError(404, 'Leave request not found.');
    return { ...record, role: roleLabel(record) };
}

export async function applicantForRequest(db, id) {
    const { rows: [account] } = await db.query(`${applicantCte}
        SELECT a.* FROM emp_leave_requests r ${joinApplicant} WHERE r.id=$1 AND a.id IS NOT NULL`, [id]);
    if (!account) throw new RequestError(404, 'Leave request not found.');
    return account;
}

export const ownRequest = (account, request) => request.applicant_role === account.applicant_role
    && String(request[applicantTypes[account.applicant_role].column]) === String(subjectKey(account));

export async function lockRequest(db, id, account) {
    await lockApplicant(db, account);
    const { rows: [request] } = await db.query(`
        SELECT *, from_date::text, to_date::text FROM emp_leave_requests WHERE id=$1 FOR UPDATE`, [id]);
    if (!request || !ownRequest(account, request)) throw new RequestError(404, 'Leave request not found.');
    return request;
}

export async function personalRequests(db, account) {
    const { column } = applicantTypes[account.applicant_role];
    const { rows } = await db.query(`
        SELECT *, from_date::text, to_date::text, ${paidStatusSql()} AS paid_status
        FROM emp_leave_requests WHERE applicant_role=$1 AND ${column}=$2 ORDER BY applied_on DESC, id DESC`,
    [account.applicant_role, subjectKey(account)]);
    return rows;
}

async function verifyTextScope(db, company, branch = null) {
    const { rows: [scope] } = await db.query(`
        SELECT (SELECT count(*)::int FROM sa_company_profiles WHERE lower(trim(company_name))=lower(trim($1))) AS companies,
        (SELECT count(*)::int FROM sa_branches b JOIN sa_company_profiles c ON c.id=b.company_id
            WHERE lower(trim(c.company_name))=lower(trim($1)) AND lower(trim(b.branch_name))=lower(trim($2))) AS branches`,
    [company, branch]);
    if (scope.companies !== 1 || (branch && scope.branches !== 1)) {
        throw new RequestError(403, 'The organization assignment is missing or ambiguous.');
    }
}
export { verifyTextScope };

export async function coordinatorTeamLeave(db, actor, query = {}, id = null) {
    requireTeam(await coordinatorTeamScope(db, actor, false));
    const values = [...coordinatorTeamIdentity(actor), id];
    const conditions = [];
    for (const [key, column] of [['company','t.company'],['branch','t.branch'],['user','t.code'],['status','r.status'],['role','r.applicant_role']]) {
        if (query[key] === undefined || query[key] === '') continue;
        if (typeof query[key] !== 'string' || query[key].length > 255) throw new RequestError(400, `Invalid ${key} filter.`);
        values.push(query[key]);
        conditions.push(`${column}=$${values.length}`);
    }
    const { rows } = await db.query(`${coordinatorTeamSql()}
        SELECT r.id, r.applicant_role, t.code AS employee_id, t.name AS applicant_name, a.first_name, a.last_name,
            t.id AS member_id, t.classification AS role, t.state_head_id, t.state_head_name,
            t.company, t.branch, t.designation, r.leave_type, r.from_date::text, r.to_date::text,
            r.total_days, r.applied_on, r.status, ${paidStatusSql('r.')} AS paid_status
            ${id ? ',r.reason,r.reviewed_at,r.review_remarks,u.full_name AS reviewer_name' : ''}
        FROM emp_leave_requests r JOIN team t ON t.id=r.coordinator_user_id
        JOIN sa_coordinators a ON a.id=t.id
        ${id ? 'LEFT JOIN sa_superadmins u ON u.id=r.reviewed_by' : ''}
        WHERE r.applicant_role='coordinator' AND ($3::int IS NULL OR r.id=$3)
            ${conditions.length ? 'AND ' + conditions.join(' AND ') : ''}
        ORDER BY r.applied_on DESC,r.id DESC`, values);
    if (!id) return rows;
    if (!rows.length) throw new RequestError(404, 'Leave request not found.');
    return rows[0];
}

export async function listLeave(db, actor, query) {
    if (actor.role === 'coordinator') return coordinatorTeamLeave(db, actor, query);
    const conditions = [];
    const values = [];
    const add = (clause, value) => { values.push(value); conditions.push(clause.replaceAll('?', `$${values.length}`)); };
    if (actor.role !== 'superadmin') {
        const account = await applicantFor(db, actor);
        if (!account.company || !account.branch) throw new RequestError(403, 'An assigned company and branch are required.');
        await verifyTextScope(db, account.company, account.branch);
        add('lower(trim(a.company))=lower(trim(?))', account.company);
        add('lower(trim(a.branch))=lower(trim(?))', account.branch);
        if (actor.role === 'hr') {
            conditions.push("a.applicant_role='employee'");
        } else if (actor.role === 'manager') {
            const grants = account.permissions?.leaveApprovals;
            const allowed = [grants?.pending === true && 'Pending', grants?.approved === true && 'Approved'].filter(Boolean);
            if (grants?.calendar === true && !allowed.includes('Approved')) allowed.push('Approved');
            if (!allowed.length) throw new RequestError(403, 'Team leave access is unavailable.');
            const name = `${account.first_name} ${account.last_name}`.trim();
            const { rows: [matches] } = await db.query(`
                SELECT count(*)::int AS count FROM sa_managers
                WHERE status='Active' AND lower(trim(company))=lower(trim($1)) AND lower(trim(branch))=lower(trim($2))
                AND lower(trim(concat_ws(' ',first_name,last_name)))=lower($3)`, [account.company,account.branch,name]);
            conditions.push("a.applicant_role='employee'");
            values.push(account.code, matches.count === 1 ? name : null);
            conditions.push(`(lower(trim(a.reporting_manager))=lower($${values.length - 1})
                OR lower(trim(a.reporting_manager))=lower($${values.length}))`);
            add('r.status = ANY(?::text[])', allowed);
        } else {
            throw new RequestError(403, 'Team leave access is unavailable.');
        }
    }
    for (const [key, column] of [['company','a.company'],['branch','a.branch'],['user','a.code'],['status','r.status'],['role','r.applicant_role']]) {
        if (query[key] === undefined || query[key] === '') continue;
        if (typeof query[key] !== 'string' || query[key].length > 255) throw new RequestError(400, `Invalid ${key} filter.`);
        add(`${column}=?`, query[key]);
    }
    const { rows } = await db.query(`${applicantCte}
        SELECT r.*, r.from_date::text, r.to_date::text, ${paidStatusSql('r.')} AS paid_status,
            coalesce(a.code, r.applicant_code, r.employee_id) AS employee_id,
            a.first_name,a.last_name,a.company,a.branch,a.department,a.designation,a.coordinator_level
        FROM emp_leave_requests r ${joinApplicant}
        ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}
        ORDER BY r.applied_on DESC,r.id DESC`, values);
    return rows.map(row => ({ ...row, role: roleLabel(row) }));
}

export function insideScope(account, scope) {
    const target = { company: scope.company_name, branch: scope.branch_name };
    if (!scope.branch_name) return account.company?.trim().toLowerCase() === scope.company_name.trim().toLowerCase();
    return sameScope(account, target);
}

export async function approvedLeave(db, role, key, from = null, to = null) {
    const { column } = applicantTypes[role];
    const { rows } = await db.query(`
        SELECT leave_type, from_date::text, to_date::text, ${paidStatusSql()} AS paid_status,
            total_days, status FROM emp_leave_requests
        WHERE applicant_role=$1 AND ${column}=$2 AND status='Approved'
          AND ($3::date IS NULL OR to_date >= $3) AND ($4::date IS NULL OR from_date <= $4)
        ORDER BY from_date,id`, [role, key, from, to]);
    return rows;
}
