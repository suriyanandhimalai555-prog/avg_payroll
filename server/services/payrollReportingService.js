import pool from '../config/db.js';
import { payrollEmployeeQuery, payrollInputs, payrollPeriods, calculateEmployeePayroll } from './employeePayrollService.js';
import { applicableSalaryVersions, applySalaryVersion, payrollMonthStart, payrollTransaction, salaryVersionDetails } from './employeeSalaryVersionService.js';
import { salaryConfigured } from './payrollRunService.js';
import { positiveId, RequestError } from '../utils/requestError.js';
import { isDateKey, workDate, workTimeZone } from '../utils/workDate.js';

const recordOrg = {
    company: "COALESCE(p.snapshot->>'company', r.preview->'organization'->>'company')",
    branch: "COALESCE(p.snapshot->>'branch', r.preview->'organization'->>'branch')",
    department: "COALESCE(p.snapshot->>'department', r.preview->'organization'->>'department')",
    companyId: "COALESCE(p.snapshot->>'company_id',r.scope->>'companyId')",
    branchId: "COALESCE(p.snapshot->>'branch_id',r.scope->>'branchId')",
    departmentId: "COALESCE(p.snapshot->>'department_id',r.scope->>'departmentId')"
};
const accountName = "concat_ws(' ', e.first_name, e.last_name)";
const lockedJoin = "FROM sa_payroll_records p JOIN sa_payroll_runs r ON r.id=p.run_id AND r.status='Finalized'";
const snapshotMoney = {
    gross: "p.snapshot->>'grossSalary'", deductions: "p.snapshot->>'totalDeductions'",
    net: "p.snapshot->>'netSalary'", lop: "p.snapshot->'deductions'->>'totalAttendanceDeduction'",
    unpaid: "p.snapshot->'deductions'->>'unpaidLeaveDeduction'",
    other: "p.snapshot->>'otherDeductions'"
};
const moneyFields = Object.entries(snapshotMoney).map(([key, field]) => 'COALESCE(SUM((' + field + ')::numeric),0)::float8 AS ' + key).join(', ');
const blankTotals = () => ({ employees: 0, gross: 0, deductions: 0, net: 0, lop: 0, unpaid: 0, other: 0 });
const normalized = field => 'lower(btrim(' + field + '))';
const searchPart = value => value.trim().replace(/[\\%_]/g, '\\$&');
const safeShape = snapshot => {
    const { email, account_number, bank_name, ifsc_code, ...data } = snapshot;
    return data;
};

async function listOrganizations(db, archived) {
    const current = await db.query(`
        SELECT c.id AS "companyId",c.company_name AS company,b.id AS "branchId",b.branch_name AS branch,
            d.id AS "departmentId",d.department_name AS department
        FROM sa_company_profiles c LEFT JOIN sa_branches b ON b.company_id=c.id AND ($1 OR b.status='Active')
        LEFT JOIN sa_departments d ON d.branch_id=b.id AND ($1 OR d.status='Active')
        ORDER BY c.id,b.id,d.id
    `, [archived]);
    if (!archived) return current.rows;
    const saved = await db.query(`
        SELECT DISTINCT ${recordOrg.companyId} AS "companyId",${recordOrg.company} AS company,
            ${recordOrg.branchId} AS "branchId",${recordOrg.branch} AS branch,
            ${recordOrg.departmentId} AS "departmentId",${recordOrg.department} AS department
        ${lockedJoin}
    `);
    return [...current.rows, ...saved.rows];
}

function catalog(rows) {
    const companies = new Map();
    const branches = new Map();
    const departments = new Map();
    for (const row of rows) {
        const { companyId, company, branchId, branch, departmentId, department } = row;
        if (companyId && company && !companies.has(String(companyId))) companies.set(String(companyId), { id: String(companyId), name: company });
        if (branchId && branch && companyId) {
            const key = companyId + '/' + branchId;
            if (!branches.has(key)) branches.set(key, { id: String(branchId), name: branch, companyId: String(companyId) });
        }
        if (departmentId && department && branchId && companyId) {
            const key = companyId + '/' + branchId + '/' + departmentId;
            if (!departments.has(key)) departments.set(key, {
                id: String(departmentId), name: department, companyId: String(companyId), branchId: String(branchId)
            });
        }
    }
    const ordered = map => [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
    return { companies: ordered(companies), branches: ordered(branches), departments: ordered(departments) };
}

export async function reportingOptions() {
    const today = workDate();
    const currentYear = Number(today.slice(0, 4));
    const [organization, savedYears] = await Promise.all([
        listOrganizations(pool, true),
        pool.query("SELECT DISTINCT EXTRACT(YEAR FROM period)::int AS year FROM sa_payroll_runs WHERE status='Finalized'")
    ]);
    const years = [...new Set([currentYear, ...savedYears.rows.map(row => row.year)])].sort((a, b) => b - a);
    return { ...catalog(organization), current: today.slice(0, 7), years };
}

async function filters(db, input, archived) {
    const companyId = input.companyId ? String(positiveId(input.companyId)) : '';
    const branchId = input.branchId ? String(positiveId(input.branchId)) : '';
    const departmentId = input.departmentId ? String(positiveId(input.departmentId)) : '';
    if ((branchId && !companyId) || (departmentId && !branchId)) throw new RequestError(400, 'Choose the parent organization first.');
    const options = companyId ? catalog(await listOrganizations(db, archived)) : null;
    const company = options?.companies.find(row => row.id === companyId);
    const branch = options?.branches.find(row => row.companyId === companyId && row.id === branchId);
    const department = options?.departments.find(row => row.companyId === companyId && row.branchId === branchId && row.id === departmentId);
    if ((companyId && !company) || (branchId && !branch) || (departmentId && !department)) {
        throw new RequestError(400, 'The selected company, branch, or department is unavailable in this scope.');
    }
    const search = input.search ?? '';
    if (typeof search !== 'string' || search.length > 120) throw new RequestError(400, 'Enter a search of at most 120 characters.');
    const sameName = (entries, row, parent) => row && entries.filter(item =>
        (!parent || parent(item)) && item.name.trim().toLowerCase() === row.name.trim().toLowerCase()).length === 1;
    return {
        company, branch, department, search: search.trim(),
        legacy: {
            company: sameName(options?.companies, company),
            branch: sameName(options?.branches, branch, row => row.companyId === companyId),
            department: sameName(options?.departments, department, row => row.companyId === companyId && row.branchId === branchId)
        }
    };

}

function pagination(input) {
    const page = input.page == null ? 1 : positiveId(input.page);
    const size = input.size == null ? 20 : positiveId(input.size);
    if (size > 100) throw new RequestError(400, 'Page size must be at most 100.');
    return { page, size, offset: (page - 1) * size };
}

function queryParts() {
    const args = [];
    const where = [];
    return {
        args,
        where,
        bind(value) {
            args.push(value);
            return '$' + args.length;
        },
        get clause() { return where.length ? ' WHERE ' + where.join(' AND ') : ''; }
    };
}

function savedScope(query, scope, includeSearch = true) {
    for (const field of ['company', 'branch', 'department']) {
        const row = scope[field];
        if (!row) continue;
        const value = recordOrg[field + 'Id'];
        const id = query.bind(row.id);
        if (scope.legacy[field]) {
            const name = query.bind(row.name);
            query.where.push('(' + value + '=' + id + ' OR (' + value + ' IS NULL AND ' +
                normalized(recordOrg[field]) + '=' + normalized(name + '::text') + '))');
        } else {
            query.where.push(value + '=' + id);
        }
    }
    if (includeSearch && scope.search) {
        const term = query.bind('%' + searchPart(scope.search) + '%');
        query.where.push("concat_ws(' ',p.snapshot->>'employee_name',p.snapshot->>'employee_id') ILIKE " + term);
    }
}

const employeeFields = `
    p.id AS "recordId", p.run_id AS "runId",p.employee_account_id AS "employeeAccountId",
    p.period::text AS period, p.snapshot->>'employee_id' AS "employeeCode", p.snapshot->>'employee_name' AS "employeeName",
    ${recordOrg.company} AS company,${recordOrg.branch} AS branch,${recordOrg.department} AS department,
    (p.snapshot->>'grossSalary')::float8 AS gross,(p.snapshot->>'totalDeductions')::float8 AS deductions,
    (p.snapshot->>'netSalary')::float8 AS net,(p.snapshot->'deductions'->>'totalAttendanceDeduction')::float8 AS lop,
    (p.snapshot->>'totalPaidDays')::float8 AS "paidDays",p.snapshot->'salaryVersion' AS "salaryVersion"`;

async function liveRoster(db, scope, period, today) {
    const query = queryParts();
    query.where.push("e.status='Active'", 'e.joining_date <= ' + query.bind(today));
    // Match Generate Payroll's name-based employee assignments only when the organization mapping is unambiguous.
    query.where.push(`(SELECT count(*) FROM sa_company_profiles c WHERE lower(btrim(c.company_name))=lower(btrim(e.company)))=1`);
    query.where.push(`(SELECT count(*) FROM sa_branches b JOIN sa_company_profiles c ON c.id=b.company_id
        WHERE lower(btrim(c.company_name))=lower(btrim(e.company)) AND lower(btrim(b.branch_name))=lower(btrim(e.branch)))=1`);
    query.where.push("b.status='Active'");
    query.where.push(`NOT EXISTS (SELECT 1 ${lockedJoin} WHERE p.employee_account_id=e.id AND p.period=${query.bind(period.firstDay)})`);
    if (scope.company) query.where.push('c.id=' + query.bind(scope.company.id));
    if (scope.branch) query.where.push('b.id=' + query.bind(scope.branch.id));
    if (scope.department) query.where.push(`EXISTS (SELECT 1 FROM sa_departments d WHERE d.id=${query.bind(scope.department.id)}
        AND d.branch_id=b.id AND d.status='Active' AND lower(btrim(d.department_name))=lower(btrim(e.department)))`);
    if (scope.search) {
        query.where.push("concat_ws(' '," + accountName + ', e.employee_id) ILIKE ' + query.bind('%' + searchPart(scope.search) + '%'));
    }
    const sites = ` JOIN sa_company_profiles c ON lower(btrim(c.company_name))=lower(btrim(e.company))
        JOIN sa_branches b ON b.company_id=c.id AND lower(btrim(b.branch_name))=lower(btrim(e.branch))`;
    return (await db.query(payrollEmployeeQuery + sites + query.clause + ' ORDER BY e.first_name,e.last_name,e.id', query.args)).rows;
}

async function liveRows(db, scope, period, today, status) {
    if (status === 'locked') return [];
    const roster = await liveRoster(db, scope, period, today);
    const versions = await applicableSalaryVersions(db, roster.map(row => row.id), period.firstDay);
    const prepared = roster.map(row => {
        const salaryVersion = versions.get(row.id);
        const employee = applySalaryVersion(row, salaryVersion);
        return { employee, salaryVersion, configured: salaryConfigured(employee) };
    }).filter(row => !status || (status === 'estimate' ? row.configured : !row.configured));
    const configured = prepared.filter(row => row.configured).map(row => row.employee);
    const payroll = configured.length ? await payrollInputs(configured, [period], db) : new Map();
    return prepared.map(({ employee, salaryVersion, configured }) => {
        const detail = configured ? calculateEmployeePayroll(employee, period, payroll.get(employee.employee_id), today, employee.joining_date_key) : null;
        return {
            employeeAccountId: employee.id, employeeCode: employee.employee_id,
            employeeName: [employee.first_name, employee.last_name].filter(Boolean).join(' '),
            company: employee.company, branch: employee.branch, department: employee.department, designation: employee.designation,
            status: configured ? 'estimate' : 'configuration', detail,
            salaryVersion: salaryVersionDetails(salaryVersion, period.firstDay),
            gross: detail?.grossSalary, deductions: detail?.totalDeductions, net: detail?.netSalary,
            lop: detail?.deductions.totalAttendanceDeduction, unpaid: detail?.deductions.unpaidLeaveDeduction,
            other: detail?.otherDeductions, paidDays: detail?.totalPaidDays
        };
    });
}

function addEstimate(totals, row) {
    totals.employees++;
    for (const key of ['gross', 'deductions', 'net', 'lop', 'unpaid', 'other']) totals[key] += row[key];
}

export function payrollDashboard(input) {
    return payrollTransaction(async db => {
        const today = workDate();
        const current = today.slice(0, 7);
        const month = input.period ?? current;
        const start = payrollMonthStart(month);
        if (Number(start.slice(0, 4)) < 1000) throw new RequestError(400, 'Select a valid payroll year.');
        const [period] = payrollPeriods(1, start);
        const isCurrent = month === current;
        const scope = await filters(db, input, true);
        const status = input.status ?? '';
        if (!['', 'locked', 'estimate', 'configuration'].includes(status)) throw new RequestError(400, 'Invalid payroll status.');
        const { page, size, offset } = pagination(input);
        const query = queryParts();
        query.where.push('p.period=' + query.bind(start));
        savedScope(query, scope);
        if (status && status !== 'locked') query.where.push('FALSE');

        const { rows: [locked] } = await db.query('SELECT count(*)::int AS employees,count(DISTINCT r.id)::int AS runs,' +
            moneyFields + ' ' + lockedJoin + query.clause, query.args);
        const { rows: lockedDepartments } = await db.query(`SELECT ${recordOrg.department} AS name, 'locked' AS status,
            count(*)::int AS employees, ${moneyFields} ${lockedJoin} ${query.clause} GROUP BY 1 ORDER BY 1`, query.args);
        const pageRows = offset < locked.employees ? (await db.query(`
            SELECT ${employeeFields}, 'locked' AS status ${lockedJoin} ${query.clause}
            ORDER BY p.snapshot->>'employee_name',p.id LIMIT ${query.bind(size)} OFFSET ${query.bind(offset)}`, query.args)).rows : [];
        const pending = isCurrent ? await liveRows(db, scope, period, today, status) : [];
        const estimates = blankTotals();
        const estimateDepartments = new Map();
        for (const row of pending.filter(row => row.status === 'estimate')) {
            addEstimate(estimates, row);
            const name = row.department || 'Unassigned department';
            if (!estimateDepartments.has(name)) estimateDepartments.set(name, { name, status: 'estimate', ...blankTotals() });
            addEstimate(estimateDepartments.get(name), row);
        }
        const trendMonths = payrollPeriods(6, start).reverse();
        const trend = queryParts();
        trend.where.push('p.period BETWEEN ' + trend.bind(trendMonths[0].firstDay) + ' AND ' + trend.bind(start));
        savedScope(trend, scope);
        if (status && status !== 'locked') trend.where.push('FALSE');
        const { rows: buckets } = await db.query(`SELECT p.period::text AS period,count(*)::int AS employees,${moneyFields}
            ${lockedJoin} ${trend.clause} GROUP BY p.period ORDER BY p.period`, trend.args);
        const byPeriod = new Map(buckets.map(row => [row.period, row]));
        const pendingOffset = Math.max(0, offset - locked.employees);
        return {
            period, mode: isCurrent ? 'current' : month > current ? 'future' : 'historical',
            counts: { eligible: isCurrent ? locked.employees + pending.length : null, locked: locked.employees,
                pending: isCurrent ? pending.length : null, configuration: pending.length - estimates.employees },
            locked, estimates, departments: [...lockedDepartments, ...estimateDepartments.values()],
            trend: trendMonths.map(item => ({ label: item.monthLabel, period: item.firstDay, totals: byPeriod.get(item.firstDay) ?? null })),
            rows: [...pageRows, ...pending.slice(pendingOffset, pendingOffset + size - pageRows.length)],
            page, size, total: locked.employees + pending.length
        };
    });
}

function dateFilter(query, input, bound) {
    const value = input[bound];
    if (!value) return;
    if (!isDateKey(value)) throw new RequestError(400, 'Select a valid lock date.');
    query.where.push('timezone(' + query.bind(workTimeZone) + ',r.finalized_at)::date ' +
        (bound === 'from' ? '>=' : '<=') + query.bind(value));
}

async function archiveFilters(db, input, id) {
    const scope = await filters(db, input, true);
    const query = queryParts();
    savedScope(query, scope, false);
    if (id != null) query.where.push('r.id=' + query.bind(positiveId(id)));
    if (input.month) {
        const month = positiveId(input.month);
        if (month > 12) throw new RequestError(400, 'Select a valid month.');
        query.where.push('extract(month from p.period)=' + query.bind(month));
    }
    if (input.year) {
        const year = positiveId(input.year);
        if (year < 1000 || year > 9999) throw new RequestError(400, 'Select a valid year.');
        query.where.push('p.period BETWEEN ' + query.bind(year + '-01-01') + ' AND ' + query.bind(year + '-12-01'));
    }
    if (input.from && input.to && input.from > input.to) throw new RequestError(400, 'From date must be on or before To date.');
    dateFilter(query, input, 'from');
    dateFilter(query, input, 'to');
    if (scope.search) {
        query.where.push(`concat_ws(' ',r.id,'#'||r.id,a.full_name,to_char(r.period,'FMMonth YYYY'),
            ${recordOrg.company},${recordOrg.branch},p.snapshot->>'employee_name',p.snapshot->>'employee_id')
            ILIKE ${query.bind('%' + searchPart(scope.search) + '%')}`);
    }
    return query;
}

const archiveJoin = lockedJoin + ' LEFT JOIN sa_superadmins a ON a.id=r.finalized_by';
const archiveGroup = ' GROUP BY r.id,a.full_name';
const runFields = `r.id,r.period::text AS period,r.created_at AS "createdAt", r.finalized_at AS "lockedAt",
    a.full_name AS "processedBy", count(*)::int AS employees,
    COALESCE(r.preview->'organization'->>'company', CASE WHEN count(DISTINCT ${recordOrg.company})=1 THEN min(${recordOrg.company}) END) AS company,
    COALESCE(r.preview->'organization'->>'branch', CASE WHEN count(DISTINCT ${recordOrg.branch})=1 THEN min(${recordOrg.branch}) END) AS branch,
    ${moneyFields}`;

export function payrollHistory(input) {
    return payrollTransaction(async db => {
        const query = await archiveFilters(db, input);
        const { page, size, offset } = pagination(input);
        const { rows: [summary] } = await db.query(`SELECT count(DISTINCT r.id)::int AS runs,count(DISTINCT r.period)::int AS cycles,
            count(*)::int AS employees,max(r.period)::text AS latest,${moneyFields} ${archiveJoin} ${query.clause}`, query.args);
        const { rows } = await db.query(`SELECT ${runFields} ${archiveJoin} ${query.clause}
            ${archiveGroup} ORDER BY r.period DESC,r.finalized_at DESC NULLS LAST,r.id DESC LIMIT ${query.bind(size)} OFFSET ${query.bind(offset)}`, query.args);
        return { rows, summary, page, size, total: summary.runs };
    });
}

export function payrollHistoryRun(id, input) {
    return payrollTransaction(async db => {
        const query = await archiveFilters(db, input, id);
        const { rows: [run] } = await db.query('SELECT ' + runFields + ' ' + archiveJoin + query.clause + archiveGroup, query.args);
        if (!run) throw new RequestError(404, 'Locked payroll run was not found in this scope.');
        const { page, size, offset } = pagination(input);
        const { rows } = await db.query(`SELECT ${employeeFields} ${archiveJoin} ${query.clause}
            ORDER BY p.snapshot->>'employee_name',p.id LIMIT ${query.bind(size)} OFFSET ${query.bind(offset)}`, query.args);
        return { run, rows, page, size, total: run.employees };
    });
}

export async function payrollHistoryEmployee(id, recordId, input) {
    const query = await archiveFilters(pool, input, id);
    query.where.push('p.id=' + query.bind(positiveId(recordId)));
    const { rows: [row] } = await pool.query(`SELECT p.id,p.snapshot,p.period::text AS period,
        ${recordOrg.company} AS company,${recordOrg.branch} AS branch,${recordOrg.department} AS department
        ${archiveJoin} ${query.clause}`, query.args);
    if (!row) throw new RequestError(404, 'Locked employee payroll was not found in this run.');
    return { ...safeShape(row.snapshot), recordId: row.id, period: row.period.slice(0, 7),
        company: row.company, branch: row.branch, department: row.department };
}

export function payrollHistoryExport(input) {
    return payrollTransaction(async db => {
        const query = await archiveFilters(db, input);
        const { rows } = await db.query(`SELECT ${employeeFields},r.created_at AS "createdAt",r.finalized_at AS "lockedAt",a.full_name AS "processedBy"
            ${archiveJoin} ${query.clause} ORDER BY p.period DESC,p.run_id,p.id`, query.args);
        return rows;
    });
}
