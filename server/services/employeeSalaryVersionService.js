import pool from '../config/db.js';
import { salaryColumns } from '../models/superadmin/SAEmployeeSalaryVersion.js';
import { transaction } from './leaveService.js';
import { positiveId, RequestError } from '../utils/requestError.js';
import { isDateKey, workDate } from '../utils/workDate.js';

const salaryFields = Object.keys(salaryColumns);
const earnings = ['basic_salary', 'hra', 'conveyance', 'medical', 'special_allowance', 'other_allowances'];
export const salaryAmount = values => earnings.reduce((sum, key) => sum + Number(values[key] || 0), 0);
export const currentSalaryMonth = (today = workDate()) => today.slice(0, 7) + '-01';

export function payrollMonthStart(value) {
    if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}$/.test(value) || !isDateKey(value + '-01')) {
        throw new RequestError(400, 'Select a valid payroll month.');
    }
    return value + '-01';
}

export async function payrollTransaction(action) {
    for (let attempt = 0; ; attempt++) {
        try {
            return await transaction(async db => {
                await db.query('SET TRANSACTION ISOLATION LEVEL SERIALIZABLE');
                return action(db);
            });
        } catch (error) {
            if (['40001', '40P01'].includes(error.code) && attempt < 2) continue;
            if (['40001', '40P01'].includes(error.code)) {
                throw new RequestError(409, 'Payroll or salary configuration changed. Refresh and retry.');
            }
            throw error;
        }
    }
}

export async function applicableSalaryVersions(db, employeeIds, month) {
    if (!employeeIds.length) return new Map();
    const { rows } = await db.query(`
        SELECT DISTINCT ON (employee_id) *, effective_month::text AS effective_date
        FROM sa_employee_salary_versions WHERE employee_id=ANY($1) AND effective_month <= $2
        ORDER BY employee_id, effective_month DESC, (source='Revision') DESC, id DESC
    `, [employeeIds, month]);
    return new Map(rows.map(row => [row.employee_id, row]));
}

export function applySalaryVersion(employee, version) {
    if (!version) return employee;
    return { ...employee, ...Object.fromEntries(salaryFields.map(key => [key, version[key]])) };
}

export function currentSalaryConfiguration(employee, version, month) {
    const salary = applySalaryVersion(employee, version);
    return {
        gross: salaryAmount(salary),
        annualCtc: Number(salary.ctc || 0),
        version: salaryVersionDetails(version, month)
    };
}

export function salaryVersionDetails(version, month) {
    return {
        id: version?.id ?? null,
        effectiveFrom: (version?.effective_date ?? month).slice(0, 7),
        source: version?.source === 'Revision' ? 'Revision' : 'Known configuration'
    };
}

function validatedAmounts(input) {
    const values = Object.entries(salaryColumns).map(([_, key]) => {
        const value = input[key] ?? 0;
        if (!['number', 'string'].includes(typeof value) || !/^[0-9]{1,12}(\.[0-9]{1,2})?$/.test(String(value))) {
            throw new RequestError(400, 'Enter valid non-negative salary component amounts with up to two decimal places.');
        }
        return value;
    });
    if (!salaryAmount(Object.fromEntries(salaryFields.map((key, index) => [key, values[index]])))) {
        throw new RequestError(400, 'Configure at least one positive earnings component.');
    }
    return values;
}

async function insertVersion(db, employeeId, start, source, author, values) {
    const slots = values.map((_, index) => '$' + (6 + index)).join(',');
    const { rows: [row] } = await db.query(`
        INSERT INTO sa_employee_salary_versions(employee_id,effective_month,source,created_by,author_name,${salaryFields.join(',')})
        VALUES($1,$2,$3,$4,$5,${slots}) RETURNING *,effective_month::text AS effective_date
    `, [employeeId, start, source, author?.id ?? null, author?.full_name ?? null, ...values]);
    return row;
}

export async function reviseEmployeeSalary(input, actorId) {
    const id = positiveId(input.id);
    const effective = payrollMonthStart(input.effectiveFrom);
    const values = validatedAmounts(input);
    try {
        return await payrollTransaction(async db => {
            const current = currentSalaryMonth();
            if (effective < current) throw new RequestError(400, 'Select the current payroll month or a later month.');
            const { rows: [employee] } = await db.query('SELECT * FROM sa_employees WHERE id=$1 FOR UPDATE', [id]);
            if (!employee) throw new RequestError(404, 'Employee was not found.');
            const { rows: [locked] } = await db.query(`
                SELECT p.period::text AS period FROM sa_payroll_records p JOIN sa_payroll_runs r ON r.id=p.run_id
                WHERE p.employee_account_id=$1 AND p.period >= $2 AND r.status='Finalized' ORDER BY p.period DESC LIMIT 1
            `, [id, effective]);
            if (locked) throw new RequestError(409, 'Payroll through ' + locked.period.slice(0, 7) + ' is locked for this employee. Choose a later effective month.');
            const { rows: [actor] } = await db.query('SELECT id, full_name FROM sa_superadmins WHERE id=$1', [actorId]);
            if (!actor) throw new RequestError(403, 'Super Admin account is unavailable.');
            const { rows: [known] } = await db.query("SELECT id FROM sa_employee_salary_versions WHERE employee_id=$1 AND source='Baseline'", [id]);
            if (!known) await insertVersion(db, id, current, 'Baseline', null, salaryFields.map(key => employee[key] ?? 0));
            return insertVersion(db, id, effective, 'Revision', actor, values);
        });
    } catch (error) {
        if (error.code === '23505') throw new RequestError(409, 'A salary revision already exists for that employee and effective month.');
        throw error;
    }
}

export async function employeeSalaryHistory(id) {
    const { rows } = await pool.query(`
        SELECT v.*,v.effective_month::text AS effective_date
        FROM sa_employee_salary_versions v WHERE v.employee_id=$1
        ORDER BY v.effective_month DESC, (v.source='Revision') DESC, v.id DESC
    `, [positiveId(id)]);
    return { currentMonth: workDate().slice(0, 7), versions: rows.map(row => ({ ...row, gross: salaryAmount(row) })) };
}

export async function currentEmployeeSalaries() {
    const currentMonth = currentSalaryMonth();
    const { rows } = await pool.query(`
        SELECT DISTINCT ON (employee_id) *,effective_month::text AS effective_date
        FROM sa_employee_salary_versions WHERE effective_month <= $1
        ORDER BY employee_id,effective_month DESC,(source='Revision') DESC,id DESC
    `, [currentMonth]);
    return { currentMonth: currentMonth.slice(0, 7), versions: rows };
}
