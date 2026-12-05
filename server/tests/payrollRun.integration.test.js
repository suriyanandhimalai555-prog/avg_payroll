import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import { workDate } from '../utils/workDate.js';
import { payrollPeriods } from '../services/employeePayrollService.js';

const { AVG_TEST_DB_PORT, AVG_TEST_API_PORT, AVG_TEST_JWT_SECRET } = process.env;
const configured = Boolean(AVG_TEST_DB_PORT && AVG_TEST_API_PORT && AVG_TEST_JWT_SECRET);

test('Generate Payroll with an isolated PostgreSQL server', { skip: !configured }, async t => {
    const db = new pg.Pool({
        host: '127.0.0.1', port: Number(AVG_TEST_DB_PORT), user: 'avg_test', database: 'avg_payroll_test',
        password: process.env.AVG_TEST_DB_PASSWORD || ''
    });
    t.after(() => db.end());
    const seed = async (sql, args = []) => (await db.query(sql, args)).rows[0];
    const suffix = randomUUID().slice(0, 8);
    const today = workDate();
    const [period, previous] = payrollPeriods(2, today);
    const month = period.firstDay.slice(0, 7);
    const { id: companyId } = await seed(`INSERT INTO sa_company_profiles(company_name,email,phone,address,pan,gst,financial_year)
        VALUES($1,'test@example.invalid','0','Fixture','TEST','TEST','2026') RETURNING id`, ['Payroll QA ' + suffix]);
    const { id: otherCompanyId } = await seed(`INSERT INTO sa_company_profiles(company_name,email,phone,address,pan,gst,financial_year)
        VALUES($1,'test@example.invalid','0','Fixture','TEST','TEST','2026') RETURNING id`, ['Separate QA ' + suffix]);
    const branch = (company, name) => seed(
        'INSERT INTO sa_branches(company_id,branch_name,branch_code,address) VALUES($1,$2,$3,$4) RETURNING id',
        [company, name, name + '-' + suffix, 'Fixture']
    );
    const { id: branchId } = await branch(companyId, 'Main');
    const { id: otherBranchId } = await branch(otherCompanyId, 'Other');
    const { id: departmentId } = await seed(`INSERT INTO sa_departments(branch_id,department_name,department_code,department_head)
        VALUES($1,'Operations',$2,'Fixture') RETURNING id`, [branchId, 'DEP-' + suffix]);
    const admin = await seed("INSERT INTO sa_superadmins(email,password,full_name) VALUES($1,'fixture','Payroll QA') RETURNING id,email", [suffix + '@example.invalid']);
    async function tokenFor(account, role) {
        const token = jwt.sign({ ...account, role }, AVG_TEST_JWT_SECRET, { expiresIn: '30m' });
        await db.query('INSERT INTO user_sessions(email,role,token) VALUES($1,$2,$3)', [account.email, role, token]);
        return token;
    }
    const adminToken = await tokenFor(admin, 'superadmin');
    const fixed = 'QA Fixed ' + suffix;
    const flexible = 'QA Flexible ' + suffix;
    await db.query(`INSERT INTO sa_work_shifts(company_id,shift_name,shift_type)
        VALUES($1,$2,'Fixed'),($1,$3,'Flexible')`, [companyId, fixed, flexible]);
    const employee = (name, salary, shift, joining = '2020-01-01', company = 'Payroll QA ', employeeBranch = 'Main') =>
        seed(`INSERT INTO sa_employees(email,employee_id,first_name,last_name,phone,dob,gender,joining_date,
                  company,branch,department,designation,shift,status,basic_salary,hra,epf,uan_no,bank_name,account_holder,account_number,ifsc)
              VALUES($1,$2,$3,'Payroll','0','1990-01-01','Other',$4,$5,$6,'Operations','Analyst',$7,'Active',$8::numeric,$8::numeric/5,$8::numeric/20,
                  'N/A','N/A','N/A','0','N/A') RETURNING id,email,employee_id`,
        [name + suffix + '@example.invalid', name + '-' + suffix, name, joining, company + suffix, employeeBranch, shift, salary]);
    const primary = await employee('Asha', 25000, fixed);
    const second = await employee('Ravi', 20000, flexible);
    const third = await employee('Nora', 21000, fixed);
    const missing = await employee('Missing', 0, fixed);
    const newJoiner = await employee('New Joiner', 25000, fixed, today);
    const outside = await employee('Outside', 15000, fixed, '2020-01-01', 'Separate QA ', 'Other');
    const staffToken = await tokenFor(primary, 'employee');
    const windowDays = Array.from({ length: Number(period.lastDay.slice(8)) }, (_, i) => period.firstDay.slice(0, 8) + String(i + 1).padStart(2, '0'))
        .filter(date => {
            const weekday = new Date(date).getUTCDay();
            return weekday !== 0 && !(weekday === 6 && [2, 4].includes(Math.ceil(Number(date.slice(8)) / 7)));
        });
    const punchDay = windowDays.find(day => day <= today) || today;
    const [paidDay, unpaidDay, holidayDay] = windowDays.filter(day => day !== punchDay);
    await db.query(`INSERT INTO emp_attendance(employee_id,date,clock_in,clock_out,status)
        VALUES($1,$2,$2::date + TIME '22:00',$2::date + INTERVAL '1 day 6 hours','Present')`,
    [primary.employee_id, punchDay]);
    await db.query(`INSERT INTO emp_leave_requests(employee_id,applicant_role,leave_type,from_date,to_date,total_days,reason,status,paid_status)
        VALUES($1,'employee','Casual Leave',$2,$2,1,'Fixture','Approved','Paid'),
              ($1,'employee','Casual Leave',$3,$3,1,'Fixture','Approved','Unpaid'),
              ($1,'employee','Casual Leave',$4,$4,1,'Fixture','Pending',NULL)`,
    [primary.employee_id, paidDay, unpaidDay, holidayDay]);
    await db.query(`INSERT INTO sa_holidays(company_id,holiday_name,holiday_date,type)
        VALUES($1,'Payroll fixture holiday',$2,'Public')`, [companyId, holidayDay]);

    async function request(path, { token = adminToken, body } = {}) {
        const res = await fetch('http://127.0.0.1:' + AVG_TEST_API_PORT + '/api' + path, {
            method: body ? 'POST' : 'GET',
            headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(body && { 'Content-Type': 'application/json' }) },
            ...(body && { body: JSON.stringify(body) })
        });
        return { status: res.status, data: await res.json() };
    }
    async function expect(status, path, opts) {
        const result = await request(path, opts);
        assert.equal(result.status, status, path + ' ' + (result.data.message || ''));
        return result.data;
    }
    const base = '/sa-payroll';
    const selection = { period: month, companyId, branchId, departmentId, employeeIds: [primary.id, second.id] };
    const preview = body => expect(200, base + '/preview', { body });
    const generate = review => ({ ...review.selection, fingerprint: review.fingerprint, confirmed: true, acceptIncomplete: true });

    await t.test('validates permissions, period, organization scope and employee identities', async () => {
        await expect(401, base + '/options', { token: null });
        await expect(403, base + '/options', { token: staffToken });
        await expect(403, base + '/generate', { token: staffToken, body: selection });
        const options = await expect(200, base + '/options?companyId=' + companyId + '&branchId=' + branchId + '&departmentId=' + departmentId);
        assert.equal(options.periods[0].value, month);
        assert.ok(options.companies.some(company => company.id === companyId));
        assert.deepEqual(options.branches.map(branch => branch.id), [branchId]);
        assert.deepEqual(options.employees.map(row => row.id), [primary.id, second.id, third.id, missing.id, newJoiner.id]);
        assert.equal(options.employees.find(row => row.id === missing.id).salaryConfigured, false);
        const allBranches = await expect(200, base + '/options?companyId=' + companyId + '&departmentId=' + departmentId);
        assert.deepEqual(allBranches.employees.map(row => row.id), options.employees.map(row => row.id));
        await expect(400, base + '/options?companyId=' + otherCompanyId + '&departmentId=' + departmentId);
        await expect(400, base + '/options?companyId=' + companyId + '&branchId=' + otherBranchId);
        await expect(400, base + '/preview', { body: { ...selection, employeeIds: [outside.id] } });
        await expect(400, base + '/preview', { body: { ...selection, employeeIds: [] } });
        await expect(400, base + '/preview', { body: { ...selection, period: '9999-01' } });
        const historical = await preview({ ...selection, period: previous.firstDay.slice(0, 7) });
        assert.equal(historical.blocked, true);
        assert.match(historical.records[0].blockers[0], /historical period/);
        const invalid = await preview({ ...selection, employeeIds: [missing.id] });
        assert.equal(invalid.totals.calculated, 0);
        assert.equal(invalid.records[0].netSalary, undefined);
        await expect(400, base + '/generate', { body: generate(invalid) });
    });

    await t.test('matches the existing payroll APIs and uses attendance, holidays and classified leave', async () => {
        const result = await preview(selection);
        const row = result.records[0];
        const employeePayroll = await expect(200, '/payroll/' + primary.employee_id, { token: staffToken });
        const payslips = await expect(200, '/sa-payslips/estimates');
        const attendance = await expect(200, '/sa-attendance/overview?date=' + today);
        assert.equal(row.grossSalary, 30000);
        assert.equal(row.otherDeductions, 1250);
        assert.equal(row.presentDays, 1);
        assert.match(row.attendance[0].clock_in, /22:00/);
        assert.match(row.attendance[0].clock_out, /06:00/);
        assert.equal(row.holidayDays, 1);
        assert.equal(row.paidLeaveDays, 1);
        assert.equal(row.unpaidLeaveDays, 1);
        assert.equal(row.deductions.unpaidLeaveDeduction, row.dailyRate);
        assert.equal(row.deductions.totalAttendanceDeduction, row.deductions.absenceDeduction + row.deductions.unpaidLeaveDeduction);
        assert.equal(result.records[1].allowedUnpaidGraceDays, 2);
        assert.equal(result.records[1].grossSalary, 24000);
        assert.ok(result.records[1].absentDays <= Number(today.slice(8)));
        for (const key of ['dailyRate', 'grossSalary', 'otherDeductions', 'netSalary']) {
            assert.equal(row[key], employeePayroll.currentPayroll[key]);
            assert.equal(row[key], payslips.find(payslip => payslip.employee_id === primary.employee_id)[key]);
        }
        assert.equal(row.dailyRate, attendance.records.find(employee => employee.employee_id === primary.employee_id).per_day_salary);
        assert.equal(result.totals.net, result.records.reduce((net, employee) => net + employee.netSalary, 0));
        const joining = await preview({ ...selection, employeeIds: [newJoiner.id] });
        assert.ok(joining.records[0].absentDays <= 1);
        assert.equal(joining.records[0].dailyRate, 30000 / joining.records[0].countableDays);
        assert.deepEqual(await expect(200, base + '/generate/runs?period=' + month).then(runs => runs.filter(run => run.scope.companyId === companyId)), []);
    });

    await t.test('rejects stale previews and atomically handles retries and overlapping payroll runs', async () => {
        const review = await preview(selection);
        const payload = generate(review);
        await expect(400, base + '/generate', { body: { ...payload, confirmed: false } });
        if (review.incomplete) await expect(400, base + '/generate', { body: { ...payload, acceptIncomplete: false } });
        await db.query('UPDATE sa_employees SET hra=5500 WHERE id=$1', [primary.id]);
        await expect(409, base + '/generate', { body: payload });
        const refreshed = await preview(selection);
        await db.query("UPDATE emp_attendance SET clock_out=clock_out + INTERVAL '30 minutes' WHERE employee_id=$1", [primary.employee_id]);
        await expect(409, base + '/generate', { body: generate(refreshed) });
        const confirmed = generate(await preview(selection));
        const overlapping = generate(await preview({ ...selection, employeeIds: [primary.id, third.id] }));
        const requests = await Promise.all([request(base + '/generate', { body: confirmed }), request(base + '/generate', { body: overlapping })]);
        assert.deepEqual(requests.map(result => result.status).sort(), [200, 409]);
        const winner = requests.findIndex(result => result.status === 200);
        const run = requests[winner].data;
        const repeat = await expect(200, base + '/generate', { body: [confirmed, overlapping][winner] });
        assert.equal(repeat.id, run.id);
        assert.equal(run.status, 'Finalized');
        const records = await expect(200, base + '/generate/runs/' + run.id);
        assert.equal(records.records.length, 2);
        const saved = records.records.find(row => row.employee_account_id === primary.id);
        assert.equal(saved.earnings.hra, 5500);
        await db.query('UPDATE sa_employees SET hra=9999 WHERE id=$1', [primary.id]);
        const reopened = await expect(200, base + '/generate/runs/' + run.id);
        assert.equal(reopened.records.find(row => row.employee_account_id === primary.id).netSalary, saved.netSalary);
        const count = await seed('SELECT count(*)::int AS count FROM sa_payroll_records WHERE employee_account_id=ANY($1)', [[primary.id, second.id, third.id]]);
        assert.equal(count.count, 2);
    });
});
