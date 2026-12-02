import pool from '../config/db.js';
import { RequestError } from '../utils/requestError.js';
import { applicantCte } from './leaveService.js';

export const defaultOfficeRadiusMeters = 200;
const maximumOfficeRadiusMeters = 5000;
const maxAccuracyMeters = 150;
const earthRadiusMeters = 6371000;

export function finiteNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string' || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
}

export function coordinates(latitude, longitude) {
    const lat = finiteNumber(latitude);
    const lng = finiteNumber(longitude);
    return lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        ? { latitude: lat, longitude: lng } : null;
}

export function officeConfiguration(input, { allowOmittedRadius = false } = {}) {
    const point = coordinates(input.latitude, input.longitude);
    if (!point) throw new RequestError(400, 'Enter a latitude from −90 to 90 and a longitude from −180 to 180.');
    if (allowOmittedRadius && input.allowed_radius_m === undefined) {
        return { ...point, allowed_radius_m: null };
    }
    const radius = finiteNumber(input.allowed_radius_m);
    if (radius === null || radius <= 0 || radius > maximumOfficeRadiusMeters) {
        throw new RequestError(400, `Enter an allowed radius greater than 0 and no more than ${maximumOfficeRadiusMeters.toLocaleString('en-US')} metres.`);
    }
    return { ...point, allowed_radius_m: radius };
}

export function distanceMeters(from, to) {
    const radians = degrees => degrees * Math.PI / 180;
    const fromLat = radians(from.latitude);
    const toLat = radians(to.latitude);
    const h = Math.sin((toLat - fromLat) / 2) ** 2
        + Math.cos(fromLat) * Math.cos(toLat) * Math.sin(radians(to.longitude - from.longitude) / 2) ** 2;
    return 2 * earthRadiusMeters * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
}

export class OfficeCheckInError extends RequestError {
    constructor(code, message, details = {}, status = 422) {
        super(status, message);
        this.payload = { code, message, ...details };
    }
}

const invalidOffice = () => new OfficeCheckInError('OFFICE_CONFIGURATION',
    'Your branch office location cannot be verified. Contact your administrator.', {}, 409);

export function validateOfficeLocation(office, gps) {
    if (!office?.is_enabled) return null;
    let configuration;
    try {
        configuration = officeConfiguration(office);
    } catch (error) {
        if (!(error instanceof RequestError)) throw error;
        throw invalidOffice();
    }
    const point = coordinates(gps.latitude, gps.longitude);
    const allowedRadiusM = configuration.allowed_radius_m;
    if (!point) {
        throw new OfficeCheckInError('OFFICE_LOCATION_REQUIRED',
            'Allow location access or turn on GPS, then try check-in again.', { allowedRadiusM });
    }
    const accuracy = finiteNumber(gps.accuracy);
    const maximumAccuracyM = maxAccuracyMeters;
    if (accuracy === null || accuracy < 0 || accuracy > maximumAccuracyM) {
        throw new OfficeCheckInError('OFFICE_LOW_ACCURACY',
            'GPS accuracy is too low for office check-in. Move near a window or outdoors and try again.',
            { allowedRadiusM, maximumAccuracyM });
    }
    const distance = distanceMeters(configuration, point);
    // Ignore sub-micrometre floating-point noise at the inclusive radius boundary.
    const tolerance = Math.min(1e-6, allowedRadiusM * 1e-9);
    if (distance > allowedRadiusM + tolerance) {
        throw new OfficeCheckInError('OFFICE_OUTSIDE_RADIUS',
            `You must be within ${allowedRadiusM} metres of your assigned office location to check in.`,
            { allowedRadiusM, distanceM: Math.round(distance) });
    }
    return { allowedRadiusM };
}

export async function employeeCheckInAccount(actor, claimedCode) {
    if (actor?.role === 'employee') {
        const { rows: [account] } = await pool.query(`
            SELECT id,email,employee_id FROM sa_employees
            WHERE id=$1 AND lower(email)=lower($2) AND status='Active'`, [actor.id, actor.email]);
        return account && (claimedCode == null || claimedCode === account.employee_id) ? account : null;
    }
    if (actor?.role !== 'coordinator') return null;

    // The Coordinator dashboard still uses this endpoint for its legacy employee attendance path.
    // Accept it only for a matching identity with an actual linked employee record.
    const { rows: [account] } = await pool.query(`
        SELECT e.id,e.email,e.employee_id FROM sa_coordinators c
        JOIN sa_employees e ON e.employee_id=c.coordinator_id AND lower(e.email)=lower(c.email)
        WHERE c.id=$1 AND lower(c.email)=lower($2) AND e.employee_id=$3
            AND c.status='Active' AND e.status='Active'`, [actor.id, actor.email, claimedCode]);
    return account || null;
}

// Stable organization IDs take priority. Legacy text assignments must identify a single branch.
const currentOfficeBranch = `JOIN LATERAL (
    SELECT min(b.id) AS branch_id FROM sa_branches b JOIN sa_company_profiles c ON c.id=b.company_id
    WHERE CASE WHEN a.org_id IS NOT NULL THEN c.id=a.org_id
        ELSE lower(trim(c.company_name))=lower(trim(a.company)) END
      AND CASE WHEN a.org_branch_id IS NOT NULL THEN b.id=a.org_branch_id
        ELSE lower(trim(b.branch_name))=lower(trim(a.branch)) END
    HAVING count(*)=1
) membership ON true`;

export async function officeBranchUsers(db, branchId) {
    const { rows } = await db.query(`${applicantCte}
        SELECT a.applicant_role AS user_role,a.id AS user_id,a.code,a.first_name,a.last_name,a.email,
            a.company,a.branch,a.department,a.designation,a.coordinator_level,e.location AS work_location,
            a.applicant_role<>'manager' AS attendance_supported,u.assigned_at
        FROM applicants a ${currentOfficeBranch}
        LEFT JOIN sa_employees e ON a.applicant_role='employee' AND e.id=a.id
        LEFT JOIN sa_office_location_users u ON u.user_role=a.applicant_role AND u.user_id=a.id
            AND u.branch_id=membership.branch_id
        WHERE a.status='Active' AND membership.branch_id=$1
        ORDER BY a.first_name,a.last_name,a.applicant_role,a.id`, [branchId]);
    return rows;
}

export async function verifyAssignedOffice(actor, gps) {
    const { rows: [office] } = await pool.query(`${applicantCte}
        SELECT o.latitude,o.longitude,o.allowed_radius_m,o.is_enabled
        FROM sa_office_location_users u
        JOIN applicants a ON a.applicant_role=u.user_role AND a.id=u.user_id
        ${currentOfficeBranch}
        JOIN sa_branch_office_locations o ON o.branch_id=u.branch_id AND o.branch_id=membership.branch_id
        WHERE u.user_role=$1 AND u.user_id=$2 AND lower(a.email)=lower($3)
            AND a.status='Active' AND o.is_enabled`, [actor.role,actor.id,actor.email]);
    return validateOfficeLocation(office, gps);
}
