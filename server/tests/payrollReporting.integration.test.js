import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import { workDate } from '../utils/workDate.js';
import { payrollPeriods } from '../services/employeePayrollService.js';

const { AVG_TEST_DB_PORT, AVG_TEST_API_PORT, AVG_TEST_JWT_SECRET } = process.env;
const ready = Boolean(AVG_TEST_DB_PORT && AVG_TEST_API_PORT && AVG_TEST_JWT_SECRET);

test('payroll reporting separates the immutable archive and current estimates', { skip: !ready }, async t => {
    const db = new pg.Pool({
        host: '127.0.0.1', port: Number(AVG_TEST_DB_PORT), user: 'avg_test', database: 'avg_payroll_test',
        password: process.env.AVG_TEST_DB_PASSWORD || ''
    });
    t.after(() => db.end());
    const seed = async (sql, values = []) => (await db.query(sql, values)).rows[0];
    const tail = randomUUID().slice(0, 8);
    const today = workDate();
    const [current, previous] = payrollPeriods(2, today);
    const period = current.firstDay.slice(0, 7);
    const oldPeriod = previous.firstDay.slice(0, 7);
    const office = name => seed(`INSERT INTO sa_company_profiles(company_name,email,phone,address,pan,gst,financial_year)
        VALUES($1,'fixture@example.invalid','000','Fixture Address','TST','TST','2026') RETURNING id,company_name`, [name + '-' + tail]);
    const company = await office('Reporting payroll');
    const elsewhere = await office('Other payroll');
    const newBranch = (org, name) => seed(`INSERT INTO sa_branches(company_id,branch_name,branch_code,address)
        VALUES($1,$2,$3,'Fixture Address') RETURNING id,branch_name`, [org.id, name, name + '-' + tail]);
    const branch = await newBranch(company, 'North');
    const southern = await newBranch(company, 'South');
    const external = await newBranch(elsewhere, 'External');
    const department = await seed(`INSERT INTO sa_departments(branch_id,department_name,department_code,department_head)
        VALUES($1,'Operations',$2,'Fixture') RETURNING id`, [branch.id, tail]);
    const admin = await seed("INSERT INTO sa_superadmins(email,password,full_name) VALUES($1,'fixture','Reporting QA') RETURNING id,email",
        ['report-admin-' + tail + '@example.invalid']);
    const employee = (name, salary, site = branch, org = company) => seed(`INSERT INTO sa_employees(email,employee_id,first_name,last_name,phone,dob,gender,
        joining_date,company,branch,department,designation,status,basic_salary,monthly_salary,uan_no,bank_name,account_holder,account_number,ifsc)
        VALUES($1,$2,$3,'Payroll','0','1990-01-01','Other','2020-01-01',$4,$5,'Operations','Analyst','Active',$6,$6,'N/A','QA','QA','0','QA')
        RETURNING id,email,employee_id`, [name + tail + '@example.invalid', name + '-' + tail, name, org.company_name, site.branch_name, salary]);
    const locked = await employee('Locked', 30000);
    const pending = await employee('Pending', 25000);
    const missing = await employee('MissingSalary', 0);
    const offsite = await employee('SouthLocked', 32000, southern);
    const out = await employee('External', 50000, external, elsewhere);

    async function tokenFor(account, role) {
        const token = jwt.sign({ id: account.id, email: account.email, role }, AVG_TEST_JWT_SECRET, { expiresIn: '20m' });
        await db.query('INSERT INTO user_sessions(email,role,token) VALUES($1,$2,$3)', [account.email, role, token]);
        return token;
    }
    const adminToken = await tokenFor(admin, 'superadmin');
    const employeeToken = await tokenFor(pending, 'employee');

    async function get(status, endpoint, { token = adminToken, params, body } = {}) {
        const res = await fetch('http://127.0.0.1:' + AVG_TEST_API_PORT + '/api/' + endpoint + (params ? '?' + new URLSearchParams(params) : ''), {
            method: body ? 'POST' : 'GET',
            headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(body && { 'Content-Type': 'application/json' }) },
            body: body && JSON.stringify(body)
        });
        const data = await res.json();
        assert.equal(res.status, status, endpoint + ' ' + (data.message || ''));
        return data;
    }
    const dashboard = (params = {}, status = 200) => get(status, 'sa-payroll/dashboard', { params });
    const history = params => get(200, 'sa-payroll/history', { params });

    const finalize = async (staff, site) => {
        const { fingerprint, selection } = await get(200, 'sa-payroll/preview', {
            body: { period, companyId: company.id, branchId: site.id, employeeIds: [staff.id] }
        });
        return get(200, 'sa-payroll/generate', { body: { ...selection, fingerprint, confirmed: true, acceptIncomplete: true } });
    };
    const first = await finalize(locked, branch);
    const second = await finalize(offsite, southern);

    const saveHistorical = async (staff, site, status, gross) => {
        const organization = { company: company.company_name, branch: site.branch_name };
        const scope = { companyId: company.id, branchId: site.id };
        const { id } = await seed(`INSERT INTO sa_payroll_runs(period,scope,employee_ids,preview,fingerprint,status,created_by,finalized_by,finalized_at)
            VALUES($1,$2,$3,$4,$5,$6,$7,$7,CURRENT_TIMESTAMP) RETURNING id`,
        [previous.firstDay, scope, [staff.id], { organization }, randomUUID(), status, admin.id]);
        const snapshot = { monthLabel:previous.monthLabel, period:oldPeriod, employee_id:staff.employee_id, employee_name:'Archived Payroll', company:company.company_name, branch:site.branch_name,
            department:'Operations', company_id:company.id, branch_id:site.id, grossSalary:gross, otherDeductions:1000,
            totalDeductions:1500, netSalary:gross-1500, deductions:{totalAttendanceDeduction:500},
            earnings:{basic:gross}, totalPaidDays:24, salaryVersion:{effectiveFrom:oldPeriod} };
        return seed('INSERT INTO sa_payroll_records(run_id,employee_account_id,period,snapshot) VALUES($1,$2,$3,$4) RETURNING id,run_id,snapshot',
            [id,staff.id,previous.firstDay,snapshot]);
    };
    const old = await saveHistorical(locked, branch, 'Finalized', 25000);
    await saveHistorical(out, branch, 'Draft', 90000);

    await t.test('current filters, estimates, pending configuration, and totals cover all pages', async () => {
        await get(401, 'sa-payroll/dashboard', { token: null });
        await get(403, 'sa-payroll/dashboard', { token: employeeToken });
        await get(403, 'sa-payroll/history/export', { token: employeeToken });
        const options = await get(200, 'sa-payroll/reporting/options');
        assert.equal(options.current, period);
        assert.ok(options.branches.some(item => item.id === String(branch.id) && item.companyId === String(company.id)));
        const filters = { companyId: company.id, branchId: branch.id, departmentId: department.id, size: 1 };
        const data = await dashboard(filters);
        assert.deepEqual(data.counts, { eligible: 3, locked: 1, pending: 2, configuration: 1 });
        assert.equal(data.locked.gross, 30000);
        assert.equal(data.estimates.gross, 25000);
        assert.equal(data.rows[0].status, 'locked');
        const page = await dashboard({ ...filters, page: 2 });
        assert.equal(page.total, 3);
        assert.deepEqual(page.locked, data.locked);
        const configured = await dashboard({ ...filters, status: 'configuration' });
        assert.equal(configured.rows[0].employeeAccountId, missing.id);
        assert.equal(configured.rows[0].gross, undefined);
        const matched = await dashboard({ ...filters, search: pending.employee_id, status: 'estimate' });
        assert.equal(matched.rows[0].employeeAccountId, pending.id);
        assert.equal(matched.rows[0].detail.grossSalary, 25000);
        assert.equal((await dashboard({ ...filters, search: '%' })).total, 0);
        await dashboard({ companyId: company.id, branchId: external.id }, 400);
        await dashboard({ period: '2026-99' }, 400);
    });

    await t.test('history lists separate runs, distinct cycles, saved snapshots, and filtered export', async () => {
        const params = { companyId: company.id };
        const data = await history({ ...params, size: 1 });
        assert.deepEqual([data.summary.runs, data.summary.cycles, data.summary.employees], [3, 2, 3]);
        assert.equal(data.summary.gross, 87000);
        assert.deepEqual((await history({ ...params, page: 2, size: 1 })).summary, data.summary);
        const month = await history({ ...params, month: period.slice(5), year: period.slice(0, 4) });
        assert.deepEqual(new Set(month.rows.map(row => row.id)), new Set([first.id, second.id]));
        assert.equal(month.summary.cycles, 1);
        const search = await history({ ...params, search: '#' + first.id + ' Reporting QA' });
        assert.deepEqual(search.rows.map(row => row.id), [first.id]);
        const details = await get(200, 'sa-payroll/history/' + old.run_id, { params });
        const record = await get(200, 'sa-payroll/history/' + old.run_id + '/employees/' + details.rows[0].recordId, { params });
        assert.equal(record.netSalary, 23500);
        assert.equal(record.salaryVersion.effectiveFrom, oldPeriod);
        await get(404, 'sa-payroll/history/' + second.id + '/employees/' + old.id, { params });
        await get(404, 'sa-payroll/history/' + old.run_id, { params: { companyId: elsewhere.id, branchId: external.id } });
        const exported = await get(200, 'sa-payroll/history/export', { params: { ...params, branchId: branch.id } });
        assert.equal(exported.length, 2);
        assert.deepEqual(exported.map(row => row.gross), [30000, 25000]);
        assert.ok(exported.every(row => row.branch === branch.branch_name));
    });

    await t.test('historical salary and organization remain immutable after transfer and salary edits', async () => {
        await db.query("UPDATE sa_employees SET basic_salary=99000,company=$2,branch=$3 WHERE id=$1",
            [locked.id, elsewhere.company_name, external.branch_name]);
        const params = { companyId: company.id, branchId: branch.id, period: oldPeriod };
        const historical = await dashboard(params);
        assert.equal(historical.mode, 'historical');
        assert.equal(historical.counts.eligible, null);
        assert.equal(historical.locked.gross, 25000);
        assert.equal(historical.estimates.employees, 0);
        assert.equal(historical.rows[0].branch, branch.branch_name);
        assert.equal(historical.trend.at(-1).totals.gross, 25000);
        assert.equal((await dashboard({ ...params, companyId: elsewhere.id, branchId: external.id })).total, 0);
        const future = await dashboard({ period: '2099-01', companyId: company.id });
        assert.equal(future.mode, 'future');
        assert.equal(future.estimates.employees, 0);
        assert.equal(future.trend.at(-1).totals, null);
        assert.deepEqual((await seed('SELECT snapshot FROM sa_payroll_records WHERE id=$1', [old.id])).snapshot, old.snapshot);
    });
});
