import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import { workDate } from '../utils/workDate.js';

const { AVG_TEST_DB_PORT, AVG_TEST_API_PORT, AVG_TEST_JWT_SECRET,
    AVG_TEST_PAYROLL_CLOCK_FILE, AVG_TEST_PAYROLL_MAIL_FILE, AVG_TEST_PAYROLL_ARTIFACT_DIR } = process.env;
const configured = Boolean(AVG_TEST_DB_PORT && AVG_TEST_API_PORT && AVG_TEST_JWT_SECRET);

test('Salary revisions and official locked payroll share one financial record', { skip: !configured }, async t => {
    const db = new pg.Pool({
        host: '127.0.0.1', port: Number(AVG_TEST_DB_PORT), user: 'avg_test',
        database: 'avg_payroll_test', password: process.env.AVG_TEST_DB_PASSWORD || ''
    });
    t.after(() => db.end());
    const controlClock = Boolean(AVG_TEST_PAYROLL_CLOCK_FILE && AVG_TEST_PAYROLL_MAIL_FILE);
    function setDate(date) {
        if (!controlClock) return;
        const staged = AVG_TEST_PAYROLL_CLOCK_FILE + '.next';
        writeFileSync(staged, date);
        renameSync(staged, AVG_TEST_PAYROLL_CLOCK_FILE);
    }
    setDate('2026-11-25');
    const baseMonth = controlClock ? '2026-11' : workDate().slice(0, 7);
    const shiftMonth = offset => {
        const [year, month] = baseMonth.split('-').map(Number);
        return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 7);
    };
    const previousMonth = shiftMonth(-1);
    const nextMonth = shiftMonth(1);
    const scheduledMonth = shiftMonth(3);
    const suffix = randomUUID().slice(0, 8);
    const seed = async (sql, args = []) => (await db.query(sql, args)).rows[0];
    const originalAddress = 'Fixture House, Payroll Lane, Bengaluru';
    const company = await seed(`INSERT INTO sa_company_profiles(company_name,email,phone,address,pan,gst,financial_year)
        VALUES($1,'fixture@example.invalid','000',$2,'PAL','GTT','2026') RETURNING id,company_name`, ['Version QA ' + suffix, originalAddress]);
    const otherCompany = await seed(`INSERT INTO sa_company_profiles(company_name,email,phone,address,pan,gst,financial_year)
        VALUES($1,'fixture@example.invalid','000','Other Fixture','PAL','GTT','2026') RETURNING id,company_name`, ['Moved QA ' + suffix]);
    const branch = (organization, name) => seed(
        "INSERT INTO sa_branches(company_id,branch_name,branch_code,address) VALUES($1,$2,$3,'Fixture') RETURNING id,branch_name",
        [organization.id, name, name + '-' + suffix]
    );
    const main = await branch(company, 'Main');
    const separate = await branch(company, 'Separate');
    const moved = await branch(otherCompany, 'Transferred');
    const admin = await seed("INSERT INTO sa_superadmins(email,password,full_name) VALUES($1,'fixture','Payroll Version QA') RETURNING id,email",
        ['version-' + suffix + '@example.invalid']);
    const employee = (name, home = main) => seed(`INSERT INTO sa_employees(email,employee_id,first_name,last_name,phone,dob,gender,joining_date,
              company,branch,department,designation,status,basic_salary,monthly_salary,uan_no,bank_name,account_holder,account_number,ifsc)
        VALUES($1,$2,$3,'Payroll','000','1990-01-01','Other','2020-01-01',$4,$5,'Operations','Analyst','Active',
               25000,25000,'N/A','Fixture Bank','Fixture','123456789','FIXT000') RETURNING id,email,employee_id`,
    [name + '-' + suffix + '@example.invalid', name + '-' + suffix, name, company.company_name, home.branch_name]);
    const subject = await employee('Asha');
    const peer = await employee('Ravi');
    const separateEmployee = await employee('BranchPeer', separate);
    const raceEmployee = await employee('RacePeer');
    const revisionEmployee = await employee('RevisionPeer');
    const tokenFor = async (account, role) => {
        const token = jwt.sign({ id: account.id, email: account.email, role }, AVG_TEST_JWT_SECRET, { expiresIn: '45m' });
        await db.query('INSERT INTO user_sessions(email,role,token) VALUES($1,$2,$3)', [account.email, role, token]);
        return token;
    };
    const adminToken = await tokenFor(admin, 'superadmin');
    const ownToken = await tokenFor(subject, 'employee');
    const peerToken = await tokenFor(peer, 'employee');

    async function request(path, { token = adminToken, body, method = body ? 'POST' : 'GET' } = {}) {
        const response = await fetch('http://127.0.0.1:' + AVG_TEST_API_PORT + '/api' + path, {
            method,
            headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(body && { 'Content-Type': 'application/json' }) },
            ...(body && { body: JSON.stringify(body) })
        });
        const type = response.headers.get('Content-Type');
        return { status: response.status, type, data: type?.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer()) };
    }
    const expect = async (status, path, options) => {
        const result = await request(path, options);
        assert.equal(result.status, status, path + ' ' + (result.data.message || ''));
        return result.data;
    };
    const selection = (period, employeeId = subject.id) => ({ period, companyId: company.id, branchId: main.id, employeeIds: [employeeId] });
    const calculate = (period, employeeId) => expect(200, '/sa-payroll/preview', { body: selection(period, employeeId) });
    const generate = preview => ({ ...preview.selection, fingerprint: preview.fingerprint, confirmed: true, acceptIncomplete: true });
    const lock = preview => expect(200, '/sa-payroll/generate', { body: generate(preview) });
    const employeePath = '/payroll/' + subject.employee_id;
    const officialList = (period, organization = company, site = main) =>
        expect(200, '/sa-payslips?' + new URLSearchParams({ period, companyId: organization.id, branchId: site.id }));
    const revisionBody = (effectiveFrom, gross, employeeId = subject.id) => ({
        role: 'Employee', id: employeeId, effectiveFrom, basic: gross, monthlySalary: gross, ctc: gross * 12
    });
    const revise = (status, month, gross, employeeId, token) => expect(status, '/sa-salary-structure/update', {
        method: 'PUT', body: revisionBody(month, gross, employeeId), token
    });
    const saveArtifact = (name, content) => {
        if (!AVG_TEST_PAYROLL_ARTIFACT_DIR) return;
        mkdirSync(AVG_TEST_PAYROLL_ARTIFACT_DIR, { recursive: true });
        writeFileSync(join(AVG_TEST_PAYROLL_ARTIFACT_DIR, name), content);
    };
    const readMockMail = () => readFileSync(AVG_TEST_PAYROLL_MAIL_FILE, 'utf8').split('\n').filter(Boolean)
        .map(line => JSON.parse(line).message).filter(message => message.attachments?.length);

    let record;
    let previousPdf;
    let currentRecord;
    let currentPdf;

    await t.test('previews and persisted drafts have no payslips; locking publishes only selected employees', async () => {
        const estimate = await expect(200, employeePath, { token: ownToken });
        assert.equal(estimate.officialPayslip, null);
        assert.equal(estimate.liveEstimate.official, false);
        assert.equal(estimate.liveEstimate.grossSalary, 25000);
        assert.deepEqual(await officialList(baseMonth), []);
        const preview = await calculate(baseMonth);
        assert.equal(preview.records[0].grossSalary, 25000);
        await db.query(`INSERT INTO sa_payroll_runs(period,scope,employee_ids,preview,fingerprint,status,created_by)
            VALUES($1,$2,$3,$4,$5,'Draft',$6)`, [baseMonth + '-01', preview.selection, [subject.id], preview, preview.fingerprint, admin.id]);
        assert.deepEqual(await officialList(baseMonth), []);
        await lock(preview);
        [record] = await officialList(baseMonth);
        assert.equal(record.grossSalary, 25000);
        assert.equal(record.company_address, originalAddress);
        assert.equal(record.account_number, '****6789');
        const employeeResult = await expect(200, employeePath, { token: ownToken });
        assert.equal(employeeResult.officialPayslip.id, record.id);
        assert.equal(employeeResult.liveEstimate, null);
        assert.deepEqual(await officialList(baseMonth, company, separate), []);
        assert.deepEqual(await officialList(baseMonth, otherCompany, moved), []);
        assert.equal((await expect(200, '/payroll/' + peer.employee_id, { token: peerToken })).officialPayslip, null);
        await expect(400, '/sa-payroll/preview', { body: selection(baseMonth, separateEmployee.id) });
        const adminPdf = await request('/sa-payslips/' + record.id + '/pdf');
        assert.equal(adminPdf.status, 200);
        assert.match(adminPdf.type, /^application\/pdf/);
        previousPdf = adminPdf.data;
        assert.match(previousPdf.subarray(0, 8).toString(), /^%PDF-/);
        assert.deepEqual(await expect(200, employeePath + '/payslips/' + record.id + '/pdf', { token: ownToken }), previousPdf);
        await expect(403, employeePath, { token: peerToken });
        await expect(404, '/payroll/' + peer.employee_id + '/payslips/' + record.id + '/pdf', { token: peerToken });
        await expect(403, '/sa-payslips/' + record.id + '/pdf', { token: peerToken });
        await expect(403, '/sa-payslips', { token: peerToken });
        await expect(404, '/sa-payslips/2147483647/pdf');
        saveArtifact('initial-locked.pdf', previousPdf);
    });

    await t.test('validates revisions, preserves prior configuration, and isolates employees', async () => {
        await revise(401, nextMonth, 30000, subject.id, null);
        await revise(403, nextMonth, 30000, subject.id, peerToken);
        await expect(403, '/sa-salary-structure/employees/' + subject.id + '/history', { token: peerToken });
        await revise(400, '2026-13', 30000);
        await revise(400, previousMonth, 30000);
        await revise(409, baseMonth, 30000);
        await revise(200, nextMonth, 30000);
        await revise(409, nextMonth, 34000);
        const history = await expect(200, '/sa-salary-structure/employees/' + subject.id + '/history');
        assert.deepEqual(history.versions.map(version => [version.source, version.gross]), [['Revision', 30000], ['Baseline', 25000]]);
        assert.equal(history.versions[0].author_name, 'Payroll Version QA');
        assert.equal(history.versions[1].effective_date, baseMonth + '-01');
        const current = await expect(200, '/sa-salary-structure/current');
        assert.equal(Number(current.versions.find(version => version.employee_id === subject.id).basic_salary), 25000);
        assert.equal((await expect(200, '/sa-salary-structure/employees/' + peer.id + '/history')).versions.length, 0);
        const raceRevision = gross => request('/sa-salary-structure/update', {
            method: 'PUT', body: revisionBody(nextMonth, gross, revisionEmployee.id)
        });
        assert.deepEqual((await Promise.all([raceRevision(29000), raceRevision(31000)])).map(item => item.status).sort(), [200, 409]);
    });

    await t.test('only a revision applicable to a payroll month can make its preview stale', async () => {
        const before = await calculate(baseMonth, peer.id);
        await revise(200, nextMonth, 31000, peer.id);
        const afterFuture = await calculate(baseMonth, peer.id);
        assert.equal(before.fingerprint, afterFuture.fingerprint);
        await revise(200, baseMonth, 27000, peer.id);
        await expect(409, '/sa-payroll/generate', { body: generate(before) });
        const revised = await calculate(baseMonth, peer.id);
        assert.equal(revised.records[0].grossSalary, 27000);
        assert.equal(revised.records[0].salaryVersion.source, 'Revision');
        const race = await calculate(baseMonth, raceEmployee.id);
        const outcomes = await Promise.all([
            request('/sa-payroll/generate', { body: generate(race) }),
            request('/sa-salary-structure/update', { method: 'PUT', body: revisionBody(baseMonth, 28000, raceEmployee.id) })
        ]);
        assert.deepEqual(outcomes.map(item => item.status).sort(), [200, 409]);
        assert.equal((await calculate(previousMonth)).blocked, true);
    });

    await t.test('November/December/January/February choose their effective salary versions', { skip: !controlClock }, async () => {
        setDate('2026-12-25');
        const preview = await calculate(nextMonth);
        assert.equal(preview.records[0].grossSalary, 30000);
        assert.equal(preview.records[0].salaryVersion.effectiveFrom, nextMonth);
        await lock(preview);
        [currentRecord] = await officialList(nextMonth);
        assert.equal(currentRecord.grossSalary, 30000);
        currentPdf = await expect(200, '/sa-payslips/' + currentRecord.id + '/pdf');
        saveArtifact('revised-locked.pdf', currentPdf);
        await revise(200, scheduledMonth, 35000);
        setDate('2027-01-25');
        const january = await calculate(shiftMonth(2));
        assert.equal(january.records[0].grossSalary, 30000);
        await lock(january);
        setDate('2027-02-25');
        const february = await calculate(scheduledMonth);
        assert.equal(february.records[0].grossSalary, 35000);
        await lock(february);
        assert.deepEqual((await expect(200, employeePath, { token: ownToken })).history.map(slip => slip.grossSalary),
            [35000, 30000, 30000, 25000]);
    });

    await t.test('locked values and PDF bytes survive salary, organization, attendance and leave edits', async () => {
        const stored = await seed('SELECT snapshot FROM sa_payroll_records WHERE id=$1', [record.id]);
        await db.query("UPDATE sa_employees SET basic_salary=99900,designation='Transferred',department='Other', company=$1,branch=$2,shift='Flexible' WHERE id=$3",
            [otherCompany.company_name, moved.branch_name, subject.id]);
        await db.query('UPDATE sa_company_profiles SET address=$2 WHERE id=$1', [company.id, 'New address']);
        await db.query("INSERT INTO emp_attendance(employee_id,date,clock_in,status) VALUES($1,$2,$2::date + TIME '10:00','Present')",
            [subject.employee_id, baseMonth + '-01']);
        await db.query(`INSERT INTO emp_leave_requests(employee_id,applicant_role,leave_type,from_date,to_date,total_days,reason,status,paid_status)
            VALUES($1,'employee','Casual Leave',$2,$2,1,'Fixture','Approved','Unpaid')`, [subject.employee_id, baseMonth + '-02']);
        const reopened = await expect(200, employeePath + '?period=' + baseMonth, { token: ownToken });
        assert.equal(reopened.officialPayslip.grossSalary, 25000);
        assert.equal(reopened.officialPayslip.company, company.company_name);
        assert.equal(reopened.officialPayslip.company_address, originalAddress);
        assert.equal(reopened.officialPayslip.designation, 'Analyst');
        assert.equal(reopened.officialPayslip.totalDeductions, record.totalDeductions);
        assert.ok((await officialList(baseMonth)).some(row => row.id === record.id));
        assert.deepEqual(await officialList(baseMonth, otherCompany, moved), []);
        assert.deepEqual(await seed('SELECT snapshot FROM sa_payroll_records WHERE id=$1', [record.id]), stored);
        const samePdf = await expect(200, employeePath + '/payslips/' + record.id + '/pdf', { token: ownToken });
        assert.deepEqual(samePdf, previousPdf);
        saveArtifact('initial-locked-after-revisions.pdf', samePdf);
        const attendance = await expect(200, '/sa-attendance/overview?date=' + baseMonth + '-03');
        assert.equal(attendance.records.find(row => row.employee_id === subject.employee_id).per_day_salary, stored.snapshot.dailyRate);
    });

    await t.test('single and bulk Graph mail use authorized recipients and official PDF bytes', { skip: !controlClock }, async () => {
        const before = readMockMail().length;
        await expect(400, '/sa-payslips/send', { body: { record: { email: 'fake@example.invalid' } } });
        await expect(200, '/sa-payslips/send', { body: {
            id: record.id, pdfBase64: 'irrelevant', record: { email: 'fake@example.invalid', grossSalary: 99 }
        } });
        const bulk = await expect(200, '/sa-payslips/send-bulk', { body: { ids: [currentRecord.id, 2147483647] } });
        assert.deepEqual(bulk.sentIds, [currentRecord.id]);
        assert.deepEqual(bulk.failedIds, [2147483647]);
        const messages = readMockMail().slice(before);
        assert.equal(messages.length, 2);
        for (const mail of messages) assert.equal(mail.toRecipients[0].emailAddress.address, subject.email);
        assert.deepEqual(Buffer.from(messages[0].attachments[0].contentBytes, 'base64'), previousPdf);
        assert.deepEqual(Buffer.from(messages[1].attachments[0].contentBytes, 'base64'), currentPdf);
        assert.equal((await officialList(baseMonth)).find(row => row.id === record.id).status, 'Sent');
    });

    saveArtifact('fixture.json', JSON.stringify({ company, main, subject, peer, admin, recordId: record?.id, currentRecordId: currentRecord?.id }));
});
