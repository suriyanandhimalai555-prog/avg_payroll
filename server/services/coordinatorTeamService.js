import { positiveId, RequestError } from '../utils/requestError.js';

export function coordinatorTeamIdentity(actor) {
    if (actor.role !== 'coordinator') throw new RequestError(403, 'This team is unavailable to your account.');
    return [positiveId(actor.id), actor.email];
}

// The existing coordinator_head_id identifies the reporting parent at either level.
export const coordinatorTeamSql = (id = '$1', email = '$2') => `
    WITH viewer AS (
        SELECT a.id, a.company_id, a.branch_id, a.coordinator_level, concat_ws(' ',a.first_name,a.last_name) AS name
        FROM sa_coordinators a JOIN sa_branches b ON b.id=a.branch_id AND b.company_id=a.company_id
        WHERE a.id=${id} AND lower(a.email)=lower(${email}) AND a.status='Active'
    ), scope AS (
        SELECT v.*, CASE
            WHEN v.coordinator_level='Coordinator Head' THEN 'Coordinator Head'
            WHEN EXISTS (
                SELECT 1 FROM sa_coordinators a JOIN sa_coordinators p ON p.id=a.coordinator_head_id
                WHERE a.id=v.id AND p.coordinator_level='Coordinator Head'
                  AND p.company_id=v.company_id AND p.branch_id=v.branch_id
            ) AND (v.coordinator_level='State Head' OR EXISTS (
                SELECT 1 FROM sa_coordinators c WHERE c.coordinator_head_id=v.id
                  AND c.id<>v.id AND c.coordinator_level='Coordinator'
                  AND c.company_id=v.company_id AND c.branch_id=v.branch_id
            )) THEN 'State Head'
            ELSE 'Coordinator' END AS level
        FROM viewer v
    ), direct AS (
        SELECT c.id,c.coordinator_id AS code,c.coordinator_level,c.company_id,c.branch_id,
            concat_ws(' ',c.first_name,c.last_name) AS name,c.designation_name AS designation,
            c.company_name AS company,c.branch_name AS branch,s.level AS viewer_level,s.id AS viewer_id,s.name AS viewer_name
        FROM sa_coordinators c JOIN scope s ON c.coordinator_head_id=s.id
          AND c.company_id=s.company_id AND c.branch_id=s.branch_id AND c.id<>s.id
        WHERE c.coordinator_level='Coordinator' OR (s.level='Coordinator Head' AND c.coordinator_level='State Head')
    ), indirect AS (
        SELECT c.id,c.coordinator_id AS code,concat_ws(' ',c.first_name,c.last_name) AS name,
            c.designation_name AS designation,c.company_name AS company,c.branch_name AS branch,
            d.id AS state_head_id,d.name AS state_head_name
        FROM sa_coordinators c JOIN direct d ON c.coordinator_head_id=d.id
          AND c.company_id=d.company_id AND c.branch_id=d.branch_id AND c.id<>d.id
        WHERE d.viewer_level='Coordinator Head' AND c.coordinator_level='Coordinator'
          AND NOT EXISTS (SELECT 1 FROM viewer v WHERE v.id=c.id)
          AND NOT EXISTS (SELECT 1 FROM direct other WHERE other.id=c.id)
    ), team AS (
        SELECT d.id,d.code,d.name,d.designation,d.company,d.branch,
            CASE WHEN d.coordinator_level='State Head' OR EXISTS (SELECT 1 FROM indirect i WHERE i.state_head_id=d.id)
                  THEN 'State Head' ELSE 'Coordinator' END AS classification,
            CASE WHEN d.viewer_level='State Head' THEN d.viewer_id END AS state_head_id,
            CASE WHEN d.viewer_level='State Head' THEN d.viewer_name END AS state_head_name
        FROM direct d WHERE d.viewer_level IN ('Coordinator Head','State Head')
        UNION ALL
        SELECT id,code,name,designation,company,branch,'Coordinator',state_head_id,state_head_name FROM indirect
    )`;

export async function coordinatorTeamScope(db, actor, includeMembers = true) {
    const { rows: [result] } = await db.query(`${coordinatorTeamSql()}
        SELECT scope.level ${includeMembers ? ", coalesce((SELECT jsonb_agg(to_jsonb(team) ORDER BY name,id) FROM team),'[]') AS members" : ''}
        FROM scope`, coordinatorTeamIdentity(actor));
    if (!result) throw new RequestError(403, 'An active account with a valid company and branch is required.');
    return result;
}

export function requireTeam(scope) {
    if (scope.level === 'Coordinator') throw new RequestError(403, 'Team access requires an assigned reporting team.');
    return scope;
}
