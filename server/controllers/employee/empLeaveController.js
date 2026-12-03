import pool from '../../config/db.js';
import {
    applicantCte, applicantFor, applicantForRequest, applicablePolicy, balancesFor, coordinatorTeamLeave, insideScope, leaveFields, leaveRequestDetails,
    listLeave, lockRequest, paymentDecision, personalRequests, submitLeave, transaction, validateLeave, verifyTextScope
} from '../../services/leaveService.js';
import { positiveId, RequestError, sendRequestError } from '../../utils/requestError.js';

const handle = (action) => async (req, res) => {
    try {
        return await action(req, res);
    } catch (error) {
        return sendRequestError(res, error, 'Unable to process the leave request.');
    }
};

async function self(req) {
    const account = await applicantFor(pool, req.user);
    if (req.params.employeeId && req.params.employeeId !== account.code) {
        throw new RequestError(403, 'You can only access your own personal leave.');
    }
    return account;
}

export const applyLeave = handle(async (req, res) => {
    const account = await self(req);
    const claimedCode = req.body?.employeeId ?? req.body?.hrId ?? req.body?.coordinatorId ?? req.body?.managerId;
    if (claimedCode != null && claimedCode !== account.code) throw new RequestError(403, 'Applicant identifier does not match your account.');
    const request = await transaction(db => submitLeave(db, account, leaveFields(req.body || {})));
    res.status(201).json({ message: `Leave request submitted as ${request.status}.`, request });
});

export const getMyRequests = handle(async (req, res) => res.json(await personalRequests(pool, await self(req))));
export const getMyBalances = handle(async (req, res) => res.json(await balancesFor(pool, await self(req))));
export const getMyHolidays = handle(async (req, res) => {
    const account = await self(req);
    const { rows } = await pool.query(`
        SELECT h.*, h.holiday_date::text AS work_date FROM sa_holidays h
        JOIN sa_company_profiles c ON c.id=h.company_id
        LEFT JOIN sa_branches b ON b.id=h.branch_id AND b.company_id=c.id
        LEFT JOIN sa_departments d ON d.id=h.department_id
        WHERE h.status='Active'
          AND CASE WHEN $1::int IS NOT NULL THEN c.id=$1 ELSE lower(trim(c.company_name))=lower(trim($2)) END
          AND (h.branch_id IS NULL OR CASE WHEN $3::int IS NOT NULL THEN b.id=$3 ELSE lower(trim(b.branch_name))=lower(trim($4)) END)
          AND (h.department_id IS NULL OR lower(trim(d.department_name))=lower(trim($5)))
        ORDER BY h.holiday_date`, [account.org_id, account.company, account.org_branch_id, account.branch, account.department]);
    res.json(rows);
});
export const getMyPolicy = handle(async (req, res) => res.json(await applicablePolicy(pool, await self(req)) || null));

export const getLeaveRequestDetails = handle(async (req, res) =>
    res.json(await leaveRequestDetails(pool, positiveId(req.params.id))));

export const getAllRequests = handle(async (req, res) => res.json(await listLeave(pool, req.user, req.query)));
export const getTeamRequests = handle(async (req, res) => {
    if (!['hr', 'manager', 'coordinator'].includes(req.user.role)) throw new RequestError(403, 'Team leave access is unavailable.');
    res.json(await listLeave(pool, req.user, req.query));
});
export const getTeamRequestDetails = handle(async (req, res) =>
    res.json(await coordinatorTeamLeave(pool, req.user, {}, positiveId(req.params.id))));

export const getApplicantBalances = handle(async (req, res) => {
    const account = await applicantForRequest(pool, positiveId(req.params.id));
    res.json(await balancesFor(pool, account));
});

export const adminAssignLeave = handle(async (req, res) => {
    const body = req.body || {};
    const companyId = positiveId(body.companyId);
    const branchId = body.branchId ? positiveId(body.branchId) : null;
    const departmentId = body.departmentId ? positiveId(body.departmentId) : null;
    const employeeId = body.employeeId === 'ALL' ? null : positiveId(body.employeeId);
    const fields = leaveFields({ ...body, reason: body.reason || 'Leave assigned manually by Super Admin.' });
    fields.paid = paymentDecision(body.paid_status);
    const records = await transaction(async db => {
        const { rows: [scope] } = await db.query(`
            SELECT c.company_name, b.branch_name, d.department_name
            FROM sa_company_profiles c
            LEFT JOIN sa_branches b ON b.id=$2 AND b.company_id=c.id
            LEFT JOIN sa_departments d ON d.id=$3 AND d.branch_id=b.id
            WHERE c.id=$1 AND ($2::int IS NULL OR b.id IS NOT NULL) AND ($3::int IS NULL OR d.id IS NOT NULL)`,
        [companyId, branchId, departmentId]);
        if (!scope) throw new RequestError(400, 'Choose a valid organization scope.');
        await verifyTextScope(db, scope.company_name, scope.branch_name);
        const { rows: applicants } = await db.query(`${applicantCte}
            SELECT * FROM applicants WHERE applicant_role='employee' AND status='Active'
            AND lower(trim(company))=lower(trim($1))
            AND ($2::text IS NULL OR lower(trim(branch))=lower(trim($2)))
            AND ($3::text IS NULL OR lower(trim(department))=lower(trim($3)))
            AND ($4::int IS NULL OR id=$4) ORDER BY id`, [scope.company_name, scope.branch_name, scope.department_name, employeeId]);
        if (!applicants.length) throw new RequestError(404, 'No active employees match this scope.');
        const inserted = [];
        for (const account of applicants) {
            if (!insideScope(account, scope)) throw new RequestError(403, 'Applicant is outside the selected organization.');
            inserted.push(await submitLeave(db, account, fields, req.user.id));
        }
        return inserted;
    });
    res.status(201).json({ message: `Leave assigned to ${records.length} employee(s).`, count: records.length, records });
});

export const updateLeaveStatus = handle(async (req, res) => {
    const id = positiveId(req.params.id);
    const { status, remarks = '' } = req.body || {};
    if (!['Approved', 'Rejected'].includes(status) || typeof remarks !== 'string' || remarks.length > 2000) {
        throw new RequestError(400, 'Select an approval decision and enter up to 2,000 characters of remarks.');
    }
    const paid = status === 'Approved' ? paymentDecision(req.body.paid_status) : null;
    const request = await transaction(async db => {
        const account = await applicantForRequest(db, id);
        if (account.email.toLowerCase() === req.user.email.toLowerCase()) throw new RequestError(403, 'You cannot review your own leave.');
        const existing = await lockRequest(db, id, account);
        if (existing.status !== 'Pending') throw new RequestError(409, 'This leave request has already been reviewed or withdrawn.');
        if (status === 'Approved') {
            const fields = leaveFields({ type: existing.leave_type, fromDate: existing.from_date, toDate: existing.to_date, reason: existing.reason });
            await validateLeave(db, account, { ...fields, paid }, id);
        }
        return (await db.query(`
            UPDATE emp_leave_requests SET status=$1, reviewed_by=$2, reviewed_at=CURRENT_TIMESTAMP, review_remarks=$3, paid_status=$4
            WHERE id=$5 RETURNING *, from_date::text, to_date::text`, [status, req.user.id, remarks.trim() || null, paid, id])).rows[0];
    });
    res.json({ message: `Leave marked as ${status}.`, request });
});

export const updateLeaveRequest = handle(async (req, res) => {
    const account = await self(req);
    const id = positiveId(req.params.id);
    const request = await transaction(async db => {
        const existing = await lockRequest(db, id, account);
        if (existing.status !== 'Pending') throw new RequestError(409, 'Only pending requests can be edited.');
        const fields = leaveFields(req.body || {});
        const policy = await validateLeave(db, account, fields, id);
        return (await db.query(`
            UPDATE emp_leave_requests SET leave_type=$1,from_date=$2,to_date=$3,total_days=$4,
                reason=$5,leave_policy_id=$6,paid_status=NULL
            WHERE id=$7 RETURNING *, from_date::text, to_date::text`,
        [fields.type, fields.from, fields.to, fields.days, fields.reason, policy.id, id])).rows[0];
    });
    res.json({ message: 'Leave request updated successfully.', request });
});

export const deleteLeaveRequest = handle(async (req, res) => {
    const account = await self(req);
    const id = positiveId(req.params.id);
    const request = await transaction(async db => {
        const existing = await lockRequest(db, id, account);
        if (existing.status !== 'Pending') throw new RequestError(409, 'Only pending requests can be withdrawn.');
        return (await db.query(`
            UPDATE emp_leave_requests SET status='Cancelled', paid_status=NULL, cancelled_at=CURRENT_TIMESTAMP
            WHERE id=$1 RETURNING *, from_date::text, to_date::text`, [id])).rows[0];
    });
    res.json({ message: 'Leave request withdrawn successfully.', request });
});
