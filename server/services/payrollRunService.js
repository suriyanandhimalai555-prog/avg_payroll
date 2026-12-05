import { createHash } from 'node:crypto';
import { applicableSalaryVersions, applySalaryVersion, payrollMonthStart, payrollTransaction, salaryVersionDetails } from './employeeSalaryVersionService.js';
import { calculateEmployeePayroll, payrollEmployeeQuery, payrollInputs, payrollPeriods } from './employeePayrollService.js';
import { positiveId, RequestError } from '../utils/requestError.js';
import { workDate } from '../utils/workDate.js';

const earnings = ['basic_salary', 'hra', 'conveyance', 'medical', 'special_allowance', 'other_allowances'];
const salaryFields = [...earnings, 'epf', 'esi', 'health_insurance', 'pt', 'tds', 'leaves'];
const nameOf = employee => [employee.first_name, employee.last_name].filter(Boolean).join(' ');
export const salaryConfigured = employee => salaryFields.every(field => {
    const value = Number(employee[field]);
    return Number.isFinite(value) && value >= 0;
}) && earnings.some(field => Number(employee[field]) > 0);
const idIfSelected = value => value == null || value === '' ? null : positiveId(value);

async function scopeFor(db, input, today, required = false) {
    const currentMonth = today.slice(0, 7);
    const month = input.period ?? currentMonth;
    const start = payrollMonthStart(month);
    if (month > currentMonth) throw new RequestError(400, 'Choose the current month or an earlier payroll period.');
    const companyId = idIfSelected(input.companyId);
    const branchId = idIfSelected(input.branchId);
    const departmentId = idIfSelected(input.departmentId);
    if (!companyId && (required || branchId || departmentId)) throw new RequestError(400, 'Select a company.');

    const { rows: companies } = await db.query('SELECT id, company_name AS name, address FROM sa_company_profiles ORDER BY company_name, id');
    const company = companies.find(row => row.id === companyId);
    if (companyId && !company) throw new RequestError(400, 'The selected company is unavailable.');
    if (company && companies.filter(row => row.name.trim().toLowerCase() === company.name.trim().toLowerCase()).length > 1) {
        throw new RequestError(400, 'Employee assignments are ambiguous because multiple companies share this name.');
    }

    const { rows: branches } = await db.query(
        "SELECT id, branch_name AS name FROM sa_branches WHERE company_id=$1 AND status='Active' ORDER BY branch_name, id", [companyId]
    );
    const branch = branches.find(row => row.id === branchId);
    if (branchId && !branch) throw new RequestError(400, 'The selected branch is unavailable for this company.');
    const { rows: departments } = await db.query(
        `SELECT d.id, d.department_name AS name, b.branch_name AS branch
         FROM sa_departments d JOIN sa_branches b ON b.id=d.branch_id
         WHERE b.company_id=$1 AND ($2::int IS NULL OR b.id=$2) AND b.status='Active' AND d.status='Active'
         ORDER BY d.department_name, b.branch_name, d.id`, [companyId, branchId]
    );
    const department = departments.find(row => row.id === departmentId);
    if (departmentId && !department) throw new RequestError(400, 'The selected department is unavailable in this organization scope.');
    return {
        selection: { period: month, companyId, branchId, departmentId },
        organization: { company: company?.name, branch: branch?.name ?? department?.branch ?? null, department: department?.name ?? null },
        period: payrollPeriods(1, start)[0],
        address: company?.address,
        companies: companies.map(({ id, name }) => ({ id, name })), branches, departments
    };
}

async function roster(db, scope, ids = null) {
    const { organization, selection, period } = scope;
    if (!selection.companyId) return [];
    const { rows } = await db.query(payrollEmployeeQuery + `
        WHERE e.status='Active' AND lower(trim(e.company))=lower(trim($1))
        AND ($2::text IS NULL OR lower(trim(e.branch))=lower(trim($2)))
        AND ($3::text IS NULL OR lower(trim(e.department))=lower(trim($3)))
        AND ($4::int[] IS NULL OR e.id=ANY($4)) AND e.joining_date <= $5
        AND 1=(SELECT COUNT(*) FROM sa_branches b WHERE b.company_id=$6
            AND lower(trim(b.branch_name))=lower(trim(e.branch)))
        AND EXISTS (SELECT 1 FROM sa_branches b WHERE b.company_id=$6 AND b.status='Active'
            AND lower(trim(b.branch_name))=lower(trim(e.branch)))
        ORDER BY e.id`, [organization.company, organization.branch, organization.department, ids, period.lastDay, selection.companyId]);
    return rows;
}

async function finalizedEmployees(db, period, ids) {
    const { rows } = await db.query(
        'SELECT employee_account_id FROM sa_payroll_records WHERE period=$1 AND employee_account_id=ANY($2)', [period, ids]
    );
    return new Set(rows.map(row => row.employee_account_id));
}

export function payrollOptions(input) {
    return payrollTransaction(async db => {
        const today = workDate();
        const scope = await scopeFor(db, input, today);
        const employees = await roster(db, scope);
        const finalized = await finalizedEmployees(db, scope.period.firstDay, employees.map(row => row.id));
        const versions = await applicableSalaryVersions(db, employees.map(row => row.id), scope.period.firstDay);
        return {
            companies: scope.companies, branches: scope.branches, departments: scope.departments,
            periods: payrollPeriods(12, today).map(period => ({ value: period.firstDay.slice(0, 7), label: period.monthLabel })),
            period: scope.period,
            historical: scope.selection.period < today.slice(0, 7),
            employees: employees.map(row => ({
                id: row.id, code: row.employee_id, name: nameOf(row), branch: row.branch, department: row.department,
                designation: row.designation, shift: row.shift, status: row.status, joiningDate: row.joining_date_key,
                salaryConfigured: salaryConfigured(applySalaryVersion(row, versions.get(row.id))), finalized: finalized.has(row.id)
            }))
        };
    });
}

function selectedIds(input) {
    if (!Array.isArray(input.employeeIds) || !input.employeeIds.length || input.employeeIds.length > 500) {
        throw new RequestError(400, 'Select between 1 and 500 employees.');
    }
    return [...new Set(input.employeeIds.map(positiveId))].sort((a, b) => a - b);
}

const avgAddress = 'No - D4, JR Green Park, 60 Feet Main Road, 2nd Cross, Chandapura to Anekal Main Road, Marasur, Anekal Taluk, Near Spurthy Collage, Bangalore, Karnataka - 562106.';

function companyAddress(company, configured) {
    const key = company.toLowerCase().replace(/[^a-z]/g, '');
    if (configured?.trim()) return configured.trim();
    return ['avgprimetech', 'avgprimetechpvtltd', 'avgprimetechprivatelimited'].includes(key) ? avgAddress : null;
}

const duplicateIssue = 'Payroll has already been locked for this employee and month.';

async function buildPreview(db, input, today) {
    const scope = await scopeFor(db, input, today, true);
    const selection = { ...scope.selection, employeeIds: selectedIds(input) };
    const { period, organization } = scope;
    const employees = await roster(db, scope, selection.employeeIds);
    if (employees.length !== selection.employeeIds.length) {
        throw new RequestError(400, 'One or more employees are outside this organization scope or are ineligible.');
    }
    const historical = selection.period < today.slice(0, 7);
    const finalized = await finalizedEmployees(db, period.firstDay, selection.employeeIds);
    const versions = await applicableSalaryVersions(db, selection.employeeIds, period.firstDay);
    const address = companyAddress(organization.company, scope.address);
    const inputs = historical ? new Map() : await payrollInputs(employees, [period], db);
    const args = [employees.map(row => row.employee_id), period.firstDay, period.lastDay];
    const { rows: attendance } = historical ? { rows: [] } : await db.query(
        `SELECT employee_id, date::text, clock_in::text, clock_out::text, status FROM emp_attendance
         WHERE employee_id=ANY($1) AND date BETWEEN $2 AND $3 ORDER BY id`, args
    );
    const { rows: pendingLeave } = historical ? { rows: [] } : await db.query(
        `SELECT DISTINCT employee_id FROM emp_leave_requests WHERE employee_id=ANY($1)
         AND applicant_role='employee' AND status='Pending' AND from_date <= $3 AND to_date >= $2`, args
    );
    const attendanceByEmployee = Map.groupBy(attendance, row => row.employee_id);
    const pending = new Set(pendingLeave.map(row => row.employee_id));
    const records = employees.map(employee => {
        const code = employee.employee_id;
        const version = versions.get(employee.id);
        const applicable = applySalaryVersion(employee, version);
        const days = attendanceByEmployee.get(code) || [];
        const data = inputs.get(code);
        const joiningDate = employee.joining_date_key;
        const blockers = [];
        const warnings = [];
        if (historical) blockers.push('Effective-dated salary and organization records are unavailable for this historical period.');
        if (finalized.has(employee.id)) blockers.push(duplicateIssue);
        if (!salaryConfigured(applicable)) blockers.push('Configure valid earnings and deductions in Master Salary Engine.');
        if (joiningDate > today) blockers.push('The employee has not joined yet.');
        if (!employee.shift_type) warnings.push('Assigned shift could not be resolved. The payroll engine uses its existing fallback.');
        if (pending.has(code)) warnings.push('Leave is awaiting approval.');
        if (days.some(day => /pending approval/i.test(day.status || ''))) warnings.push('Attendance is awaiting approval.');
        const result = blockers.length ? null : calculateEmployeePayroll(applicable, period, data, today, joiningDate);
        return {
            ...result, employee_account_id: employee.id, employee_id: code, employee_name: nameOf(employee),
            company: organization.company, company_id: selection.companyId, company_address: address,
            branch: employee.branch, branch_id: scope.branches.find(branch => branch.name.trim().toLowerCase() === employee.branch.trim().toLowerCase())?.id,
            department: employee.department,
            coordinator_head_id: employee.coordinator_head_id, coordinator_head_name: employee.coordinator_head_name,
            coordinator_id: employee.coordinator_id, coordinator_name: employee.coordinator_name,
            designation: employee.designation, shift: employee.shift, joiningDate, period: selection.period,
            blockers, warnings,
            ...(result && {
                salaryVersion: salaryVersionDetails(version, period.firstDay),
                annualCtc: Number(applicable.ctc || 0),
                bank_name: employee.bank_name,
                ifsc_code: employee.ifsc,
                account_number: employee.account_number?.match(/[0-9]{4}$/) ? '****' + employee.account_number.slice(-4) : null,
                attendance: days,
                holidays: [...data.holidays].sort(),
                approvedLeave: [...data.leave].sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)))
            })
        };
    });

    const totals = { calculated: 0, attention: 0, gross: 0, lop: 0, configured: 0, deductions: 0, net: 0 };
    for (const record of records) {
        if (record.blockers.length || record.warnings.length) totals.attention++;
        if (record.blockers.length) continue;
        totals.calculated++;
        totals.gross += record.grossSalary;
        totals.lop += record.deductions.totalAttendanceDeduction;
        totals.configured += record.otherDeductions;
        totals.deductions += record.totalDeductions;
        totals.net += record.netSalary;
    }
    const preview = {
        period, selection, organization, records, totals, asOf: today,
        incomplete: period.lastDay >= today, blocked: records.some(row => row.blockers.length)
    };
    const comparable = records.map(record => record.salaryVersion?.source === 'Known configuration'
        ? { ...record, salaryVersion: { ...record.salaryVersion, id: null } }
        : record);
    return { ...preview, fingerprint: createHash('sha256').update(JSON.stringify({ ...preview, records: comparable })).digest('hex') };
}

export const previewPayroll = input => payrollTransaction(db => buildPreview(db, input, workDate()));

const runColumns = `id, period::text AS period, scope, status, created_at, finalized_at,
    preview->'totals' AS totals, preview->'organization' AS organization, cardinality(employee_ids) AS employees,
    preview->'incomplete' AS incomplete, preview->>'asOf' AS as_of`;

export function payrollPageRuns(period) {
    const start = payrollMonthStart(period);
    return payrollTransaction(async db => {
        const { rows } = await db.query(
            'SELECT ' + runColumns + ' FROM sa_payroll_runs WHERE period=$1 ORDER BY id DESC', [start]
        );
        return rows;
    });
}

export function payrollRun(id) {
    return payrollTransaction(async db => {
        const { rows: [run] } = await db.query(
            'SELECT ' + runColumns + " FROM sa_payroll_runs WHERE id=$1 AND status='Finalized'", [positiveId(id)]
        );
        if (!run) throw new RequestError(404, 'Completed payroll run was not found.');
        const { rows } = await db.query('SELECT snapshot FROM sa_payroll_records WHERE run_id=$1 ORDER BY id', [run.id]);
        return { ...run, records: rows.map(row => row.snapshot) };
    });
}

export function generatePayroll(input, actor) {
    const { fingerprint } = input;
    if (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint) || input.confirmed !== true) {
        throw new RequestError(400, 'Review payroll and explicitly confirm locking this run.');
    }
    return payrollTransaction(async db => {
        const { rows: [existing] } = await db.query(
            'SELECT ' + runColumns + " FROM sa_payroll_runs WHERE fingerprint=$1 AND finalized_by=$2 AND status='Finalized'",
            [fingerprint, actor]
        );
        if (existing) return existing;
        await db.query('SELECT id FROM sa_employees WHERE id=ANY($1) ORDER BY id FOR UPDATE', [selectedIds(input)]);
        const preview = await buildPreview(db, input, workDate());
        if (preview.records.some(row => row.blockers.includes(duplicateIssue))) {
            throw new RequestError(409, 'One or more employees already have locked payroll for this month.');
        }
        if (preview.fingerprint !== fingerprint) {
            throw new RequestError(409, 'Salary, attendance, leave, calendar, or eligibility changed. Recalculate and review before locking.');
        }
        if (preview.blocked) throw new RequestError(400, 'Resolve blocking payroll issues before locking.');
        if (preview.incomplete && input.acceptIncomplete !== true) {
            throw new RequestError(400, 'Acknowledge that this is an incomplete monthly cycle before locking its snapshot.');
        }
        const { rows: [run] } = await db.query(
            `INSERT INTO sa_payroll_runs(period, scope, employee_ids, preview, fingerprint, status, created_by, finalized_by, finalized_at)
             VALUES($1,$2,$3,$4,$5,'Finalized',$6,$6,CURRENT_TIMESTAMP) RETURNING ` + runColumns,
            [preview.period.firstDay, preview.selection, preview.selection.employeeIds, preview, fingerprint, actor]
        );
        await db.query(
            `INSERT INTO sa_payroll_records(run_id,employee_account_id,period,snapshot)
             SELECT $1,(value->>'employee_account_id')::int,$2,value FROM jsonb_array_elements($3::jsonb)`,
            [run.id, preview.period.firstDay, JSON.stringify(preview.records)]
        );
        return run;
    }).catch(error => {
        if (error.code === '23505') throw new RequestError(409, 'One or more employees already have locked payroll for this month.');
        throw error;
    });
}
