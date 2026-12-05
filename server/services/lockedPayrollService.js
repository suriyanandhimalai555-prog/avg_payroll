import pool from '../config/db.js';
import { payrollMonthStart } from './employeeSalaryVersionService.js';
import { positiveId, RequestError } from '../utils/requestError.js';

const snapshots = `
    SELECT p.id,p.employee_account_id,p.period::text AS payroll_date,p.snapshot,p.sent_at,
        r.finalized_at,r.finalized_by,e.email AS recipient
    FROM sa_payroll_records p JOIN sa_payroll_runs r ON r.id = p.run_id AND r.status='Finalized'
    LEFT JOIN sa_employees e ON e.id=p.employee_account_id`;

function savedRecord(row) {
    const data = row.snapshot;
    return {
        ...data,
        id: row.id,
        period: row.payroll_date.slice(0, 7),
        doj: data.doj ?? data.joiningDate ?? null,
        lockedAt: row.finalized_at,
        lockedBy: row.finalized_by,
        official: true,
        status: row.sent_at ? 'Sent' : 'Locked',
        canEmail: Boolean(row.recipient)
    };
}

export function publicPayslip(row) {
    const { email, ...official } = row;
    return official;
}

export async function oneLockedPayslip(id, employeeAccountId = null) {
    const { rows: [row] } = await pool.query(snapshots +
        ' WHERE p.id=$1 AND ($2::int IS NULL OR p.employee_account_id=$2)', [positiveId(id), employeeAccountId]);
    if (!row) throw new RequestError(404, 'The official payslip is unavailable.');
    return { record: savedRecord(row), recipient: row.recipient };
}

export async function lockedPayslipsForEmployee(employeeAccountId) {
    const { rows } = await pool.query(snapshots + ' WHERE p.employee_account_id=$1 ORDER BY p.period DESC,p.id DESC', [employeeAccountId]);
    return rows.map(row => publicPayslip(savedRecord(row)));
}

const snapshotFields = {
    company: 'company', branch: 'branch', department: 'department', employeeId: 'employee_id'
};

export async function searchLockedPayslips(filters) {
    const args = [];
    const clauses = [];
    const add = (sql, value) => {
        args.push(value);
        clauses.push(sql + '=$' + args.length);
    };
    if (filters.period != null) add('p.period', payrollMonthStart(filters.period));
    for (const [key, field] of Object.entries(snapshotFields)) {
        const value = filters[key];
        if (value == null) continue;
        if (typeof value !== 'string' || !value.trim() || value.length > 255) throw new RequestError(400, 'Invalid payslip filter.');
        add("btrim(p.snapshot->>'" + field + "')", value.trim());
    }
    if (filters.companyId != null) add("COALESCE(p.snapshot->>'company_id',r.scope->>'companyId')", String(positiveId(filters.companyId)));
    if (filters.branchId != null) add("COALESCE(p.snapshot->>'branch_id',r.scope->>'branchId')", String(positiveId(filters.branchId)));
    const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
    const { rows } = await pool.query(snapshots + where + ' ORDER BY p.period DESC,p.snapshot->>\'employee_name\',p.id', args);
    return rows.map(row => publicPayslip(savedRecord(row)));
}

export async function officialPayslipScopes() {
    const { rows } = await pool.query(`
        SELECT DISTINCT p.snapshot->>'company' AS company,
            p.snapshot->>'branch' AS branch,p.snapshot->>'department' AS department
        FROM sa_payroll_records p JOIN sa_payroll_runs r ON r.id=p.run_id AND r.status='Finalized'
        ORDER BY company,branch,department
    `);
    return rows;
}

export async function lockedPayrollRates(ids, period) {
    if (!ids.length) return new Map();
    const { rows } = await pool.query(`
        SELECT p.employee_account_id,p.snapshot->'dailyRate' AS rate
        FROM sa_payroll_records p JOIN sa_payroll_runs r ON r.id=p.run_id AND r.status='Finalized'
        WHERE p.employee_account_id=ANY($1) AND p.period=$2
    `, [ids, period]);
    return new Map(rows.map(row => [row.employee_account_id, row.rate]));
}

export async function recordPayslipDelivery(id) {
    await pool.query('UPDATE sa_payroll_records SET sent_at=CURRENT_TIMESTAMP WHERE id=$1', [id]);
}
