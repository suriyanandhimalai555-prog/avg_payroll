import pool from '../../config/db.js';
import { policyColumns, standardWorkflow, transaction } from '../../services/leaveService.js';
import { positiveId, RequestError, sendRequestError } from '../../utils/requestError.js';

function policyValues(body) {
    const company = positiveId(body.companyId);
    const branch = body.branchId ? positiveId(body.branchId) : null;
    const allowance = (field) => {
        const value = body[field] === '' && field === 'maxCarryForward' ? 0 : (body[field] ?? 0);
        if (!/^\d+$/.test(String(value)) || Number(value) > 2147483647) {
            throw new RequestError(400, `Invalid ${field} value.`);
        }
        return Number(value);
    };
    const carry = body.carryForwardStatus || 'Disabled';
    const workflow = body.approvalWorkflow || standardWorkflow;
    if (!['Enabled', 'Disabled'].includes(carry) || workflow !== standardWorkflow) {
        throw new RequestError(400, 'Select a supported policy workflow and carry-forward setting.');
    }
    const workShift = body.workShiftId == null ? body.workShiftId : positiveId(body.workShiftId);
    return [company, branch, workShift, allowance('casualLeave'), allowance('sickLeave'),
        carry, allowance('maxCarryForward'), allowance('maximumLeavePerMonth'), workflow];
}

async function savePolicy(req, res, editing) {
    try {
        const [company, branch, requestedShift, ...configuration] = policyValues(req.body || {});
        const id = editing ? positiveId(req.params.id) : null;
        const policy = await transaction(async db => {
            await db.query('LOCK TABLE sa_leave_policies IN SHARE ROW EXCLUSIVE MODE');
            const { rows: [scope] } = await db.query(`
                SELECT c.id FROM sa_company_profiles c
                LEFT JOIN sa_branches b ON b.company_id=c.id AND b.id=$2
                WHERE c.id=$1 AND ($2::int IS NULL OR b.id IS NOT NULL)`, [company, branch]);
            if (!scope) throw new RequestError(400, 'The branch must belong to the selected company.');
            const existing = editing && (await db.query(
                'SELECT company_id, branch_id, work_shift_id FROM sa_leave_policies WHERE id=$1 FOR UPDATE', [id]
            )).rows[0];
            if (editing && !existing) throw new RequestError(404, 'Leave policy not found.');
            const workShift = requestedShift === undefined ? existing?.work_shift_id ?? null : requestedShift;
            if (workShift !== null) {
                const { rows: [shift] } = await db.query(`
                    SELECT s.status FROM sa_work_shifts s
                    LEFT JOIN sa_departments d ON d.id=s.department_id
                    LEFT JOIN sa_branches b ON b.id=coalesce(s.branch_id,d.branch_id)
                    WHERE s.id=$3 AND s.company_id=$1
                      AND (b.id IS NULL OR b.company_id=$1)
                      AND (s.department_id IS NULL OR (d.branch_id IS NOT NULL AND (s.branch_id IS NULL OR s.branch_id=d.branch_id)))
                      AND ($2::int IS NULL OR b.id IS NULL OR b.id=$2)
                    FOR SHARE OF s`, [company, branch, workShift]);
                const unchanged = existing && existing.company_id === company && existing.branch_id === branch && existing.work_shift_id === workShift;
                if (!shift || (shift.status !== 'Active' && !unchanged)) {
                    throw new RequestError(400, 'Select an active work shift available in this company and branch.');
                }
            }

            const { rowCount } = await db.query(`
                SELECT id FROM sa_leave_policies WHERE company_id=$1 AND branch_id IS NOT DISTINCT FROM $2::int
                    AND work_shift_id IS NOT DISTINCT FROM $3::int AND ($4::int IS NULL OR id <> $4)`,
            [company, branch, workShift, id]);
            if (rowCount) throw new RequestError(409, 'A leave policy already exists for this company, branch and work shift.');
            const values = [company, branch, workShift, ...configuration];
            const result = editing ? await db.query(`
                UPDATE sa_leave_policies SET company_id=$1,branch_id=$2,work_shift_id=$3,casual_leave=$4,sick_leave=$5,
                    carry_forward_status=$6,max_carry_forward=$7,maximum_leave_per_month=$8,approval_workflow=$9,
                    updated_at=CURRENT_TIMESTAMP WHERE id=$10 RETURNING ${policyColumns()}`, [...values, id])
                : await db.query(`
                INSERT INTO sa_leave_policies(company_id,branch_id,work_shift_id,casual_leave,sick_leave,
                    carry_forward_status,max_carry_forward,maximum_leave_per_month,approval_workflow)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${policyColumns()}`, values);
            if (!result.rows[0]) throw new RequestError(404, 'Leave policy not found.');
            return result.rows[0];
        });
        res.status(editing ? 200 : 201).json({ message: `Leave policy ${editing ? 'updated' : 'created'}.`, policy });
    } catch (error) {
        return sendRequestError(res, error, 'Unable to save leave policy.');
    }
}

export const createLeavePolicy = (req, res) => savePolicy(req, res, false);
export const updateLeavePolicy = (req, res) => savePolicy(req, res, true);

export async function getLeavePolicies(req, res) {
    try {
        const { rows } = await pool.query(`
            SELECT ${policyColumns('p.')},c.company_name,b.branch_name,
                s.shift_name AS work_shift_name, s.status AS work_shift_status FROM sa_leave_policies p
            LEFT JOIN sa_company_profiles c ON p.company_id=c.id
            LEFT JOIN sa_branches b ON p.branch_id=b.id
            LEFT JOIN sa_work_shifts s ON s.id=p.work_shift_id
            ORDER BY p.id DESC`);
        res.json(rows);
    } catch (error) {
        return sendRequestError(res, error, 'Unable to load leave policies.');
    }
}

export async function deleteLeavePolicy(req, res) {
    try {
        const { rowCount } = await pool.query('DELETE FROM sa_leave_policies WHERE id=$1', [positiveId(req.params.id)]);
        if (!rowCount) throw new RequestError(404, 'Leave policy not found.');
        res.json({ message: 'Leave policy deleted successfully.' });
    } catch (error) {
        return sendRequestError(res, error, 'Unable to delete leave policy.');
    }
}
