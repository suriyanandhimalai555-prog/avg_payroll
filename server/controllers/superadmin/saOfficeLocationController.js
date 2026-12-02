import pool from '../../config/db.js';
import { positiveId, RequestError, sendRequestError } from '../../utils/requestError.js';
import { transaction } from '../../services/leaveService.js';
import { defaultOfficeRadiusMeters, officeBranchUsers, officeConfiguration } from '../../services/officeCheckInService.js';

const fields = `b.id AS branch_id,b.branch_name,b.company_id,c.company_name,
    o.latitude,o.longitude,coalesce(o.allowed_radius_m,${defaultOfficeRadiusMeters}) AS allowed_radius_m,
    coalesce(o.is_enabled,false) AS is_enabled,o.updated_at`;
const from = `FROM sa_branches b JOIN sa_company_profiles c ON c.id=b.company_id
    LEFT JOIN sa_branch_office_locations o ON o.branch_id=b.id`;

const handle = action => async (req, res) => {
    try {
        await action(req, res);
    } catch (error) {
        return sendRequestError(res,error,'Unable to update or load office check-in settings.');
    }
};

export const listOfficeLocations = handle(async (req, res) => {
    const companyId = req.query.companyId === undefined ? null : positiveId(req.query.companyId);
    const { rows } = await pool.query(`SELECT ${fields} ${from}
        WHERE ($1::int IS NULL OR b.company_id=$1) ORDER BY c.company_name,b.branch_name,b.id`, [companyId]);
    res.json(rows);
});

const userKey = ({ user_role, user_id }) => `${user_role}:${user_id}`;

function requestedAssignments(value) {
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) throw new RequestError(400,'Provide a list of selected users.');
    const distinct = new Map();
    for (const identity of value) {
        const role = identity?.user_role;
        if (!['employee','hr','manager','coordinator'].includes(role)) {
            throw new RequestError(400,'Select an existing attendance account type.');
        }
        const user = { user_role: role, user_id: positiveId(identity.user_id) };
        distinct.set(userKey(user),user);
    }
    return [...distinct.values()];
}

async function withAssignments(db, branch) {
    const eligible_users = await officeBranchUsers(db,branch.branch_id);
    const assigned_users = eligible_users.filter(user => user.assigned_at != null);
    return { ...branch, eligible_users, assigned_users, assigned_count: assigned_users.length };
}

export const getOfficeLocation = handle(async (req, res) => {
    const companyId = positiveId(req.query.companyId);
    const branchId = positiveId(req.params.branchId);
    const { rows: [branch] } = await pool.query(`SELECT ${fields} ${from} WHERE b.company_id=$1 AND b.id=$2`, [companyId,branchId]);
    if (!branch) throw new RequestError(404,'The branch was not found in the selected company.');
    res.json(await withAssignments(pool,branch));
});

export const saveOfficeLocation = handle(async (req, res) => {
    const companyId = positiveId(req.body?.companyId);
    const branchId = positiveId(req.params.branchId);
    const { latitude, longitude, allowed_radius_m } = officeConfiguration(req.body, { allowOmittedRadius: true });
    const assignments = requestedAssignments(req.body.assignments);
    const result = await transaction(async db => {
        const { rows: [branch] } = await db.query(`
            SELECT id FROM sa_branches WHERE company_id=$1 AND id=$2 FOR UPDATE`, [companyId,branchId]);
        if (!branch) throw new RequestError(404,'The branch was not found in the selected company.');

        if (assignments) {
            const eligible = new Set((await officeBranchUsers(db,branchId)).map(userKey));
            if (assignments.some(user => !eligible.has(userKey(user)))) {
                throw new RequestError(400,'Every selected user must be active and assigned to this company and branch.');
            }
        }

        const { rows: [settings] } = await db.query(`
            INSERT INTO sa_branch_office_locations AS office(branch_id,latitude,longitude,allowed_radius_m,is_enabled,created_by,updated_by)
            VALUES($1,$2,$3,coalesce($4::double precision,$6),true,$5,$5)
            ON CONFLICT(branch_id) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude,
                allowed_radius_m=coalesce($4,office.allowed_radius_m),is_enabled=true,
                updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP
            RETURNING branch_id,latitude,longitude,allowed_radius_m,is_enabled,updated_at`,
        [branchId,latitude,longitude,allowed_radius_m,req.user.id,defaultOfficeRadiusMeters]);

        if (assignments) {
            const selected = JSON.stringify(assignments);
            await db.query(`
                DELETE FROM sa_office_location_users u WHERE u.branch_id=$1 AND NOT EXISTS (
                    SELECT 1 FROM jsonb_to_recordset($2::jsonb) s(user_role text,user_id int)
                    WHERE s.user_role=u.user_role AND s.user_id=u.user_id
                )`, [branchId,selected]);
            await db.query(`
                INSERT INTO sa_office_location_users AS u(user_role,user_id,branch_id,assigned_by)
                SELECT s.user_role,s.user_id,$1,$3 FROM jsonb_to_recordset($2::jsonb) s(user_role text,user_id int)
                ORDER BY s.user_role,s.user_id
                ON CONFLICT(user_role,user_id) DO UPDATE SET branch_id=excluded.branch_id,
                    assigned_by=excluded.assigned_by,assigned_at=CURRENT_TIMESTAMP
                WHERE u.branch_id<>excluded.branch_id`, [branchId,selected,req.user.id]);
        }
        return withAssignments(db,settings);
    });
    res.json(result);
});

export const disableOfficeLocation = handle(async (req, res) => {
    const companyId = positiveId(req.body?.companyId);
    const branchId = positiveId(req.params.branchId);
    const { rows: [settings] } = await pool.query(`
        UPDATE sa_branch_office_locations o SET is_enabled=false,updated_by=$3,updated_at=CURRENT_TIMESTAMP
        FROM sa_branches b WHERE b.id=o.branch_id AND b.company_id=$1 AND b.id=$2
        RETURNING o.branch_id,o.latitude,o.longitude,o.allowed_radius_m,o.is_enabled,o.updated_at`, [companyId,branchId,req.user.id]);
    if (!settings) throw new RequestError(404,'No office location was found for the selected company and branch.');
    res.json(settings);
});
