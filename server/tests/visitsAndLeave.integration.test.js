import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import initializeSAOfficeLocationModel from '../models/superadmin/SAOfficeLocation.js';
import { addDays, workDate } from '../utils/workDate.js';
import { formatAttendancePunch, workdayPunches } from '../../client/src/components/superadmin/attendance/attendanceLogPunches.js';
import { generateShiftNotifications } from '../services/shiftReminderService.js';

const { AVG_TEST_DB_PORT, AVG_TEST_API_PORT, AVG_TEST_JWT_SECRET } = process.env;
const configured = Boolean(AVG_TEST_DB_PORT && AVG_TEST_API_PORT && AVG_TEST_JWT_SECRET);

test('visits and leave with an isolated PostgreSQL server', { skip: !configured }, async (t) => {
    const db = new pg.Pool({ host: '127.0.0.1', port: Number(AVG_TEST_DB_PORT), user: 'avg_test',
        database: 'avg_payroll_test', password: process.env.AVG_TEST_DB_PASSWORD || '' });
    t.after(() => db.end());
    const apiBase = `http://127.0.0.1:${Number(AVG_TEST_API_PORT)}`;
    const suffix = randomUUID().slice(0, 8);
    const seed = async (sql, params = []) => (await db.query(sql, params)).rows[0];
    const insertAccount = async (role, table, columns, values) => {
        const email = `${role}-${randomUUID()}@example.invalid`;
        const row = await seed(`INSERT INTO ${table} (email,${columns}) VALUES (${[email, ...values].map((_, index) => '$' + (index + 1)).join(',')}) RETURNING id,email`, [email, ...values]);
        const token = jwt.sign({ id: row.id, email, role }, AVG_TEST_JWT_SECRET, { expiresIn: '30m' });
        await db.query('INSERT INTO user_sessions (email,role,token) VALUES ($1,$2,$3)', [email, role, token]);
        return { ...row, token };
    };
    const request = async (path, actor, method = 'GET', payload) => {
        const response = await fetch(`${apiBase}/api${path}`, {
            method, headers: { ...(actor && { Authorization: `Bearer ${actor.token}` }), ...(payload && { 'Content-Type': 'application/json' }) },
            body: payload && JSON.stringify(payload)
        });
        return { status: response.status, body: response.headers.get('content-type')?.includes('json')
            ? await response.json() : Buffer.from(await response.arrayBuffer()) };
    };
    const expect = async (status, ...args) => {
        const response = await request(...args);
        assert.equal(response.status, status, `${args[2] || 'GET'} ${args[0]}: ${response.body?.message || ''}`);
        return response.body;
    };

    const company = await seed(`INSERT INTO sa_company_profiles(company_name,email,phone,address,pan,gst,financial_year)
        VALUES ($1,'qa@example.invalid','000','Fixture','QA','QA','2026') RETURNING id,company_name`, [`QA-${suffix}`]);
    const branch = await seed(`INSERT INTO sa_branches(company_id,branch_name,branch_code,address)
        VALUES ($1,'Main',$2,'Fixture') RETURNING id,branch_name`, [company.id, `B-${suffix}`]);
    const otherBranch = await seed(`INSERT INTO sa_branches(company_id,branch_name,branch_code,address)
        VALUES ($1,'Other',$2,'Fixture') RETURNING id,branch_name`, [company.id, `O-${suffix}`]);
    await db.query(`INSERT INTO sa_leave_policies(company_id,casual_leave,sick_leave,maximum_leave_per_month)
        VALUES ($1,2,5,8)`, [company.id]);
    const admin = await insertAccount('superadmin', 'sa_superadmins', 'full_name,password', ['Test Admin', 'fixture']);
    const employeeColumns = 'employee_id,first_name,last_name,phone,dob,gender,joining_date,company,branch,department,designation,manager,status,monthly_salary,basic_salary,uan_no,bank_name,account_holder,account_number,ifsc';
    const employee = async (code, branchRow) => ({ code, ...await insertAccount('employee', 'sa_employees', employeeColumns, [
        code,'Test','Employee','000','1990-01-01','Other','2025-01-01',company.company_name,branchRow.branch_name,
        'Operations','Analyst','QA Manager','Active',30000,30000,'PENDING','N/A','N/A','0','N/A'
    ]) });
    const staff = await employee(`E-${suffix}`, branch);
    const outside = await employee(`X-${suffix}`, otherBranch);
    const hr = await insertAccount('hr','sa_hr_users','hr_id,first_name,last_name,company,branch', [`H-${suffix}`,'Test','HR',company.company_name,'Main']);
    const manager = await insertAccount('manager','sa_managers','first_name,last_name,company,branch,permissions',
        ['QA','Manager',company.company_name,'Main',{ leaveApprovals:{ pending:true,approved:true } }]);
    const coordinator = async (code, level, headId) => ({ code, ...await insertAccount('coordinator','sa_coordinators',
        'coordinator_id,coordinator_level,coordinator_head_id,first_name,last_name,phone,joining_date,company_id,company_name,branch_id,branch_name',
        [code,level,headId,'Test',level,'000','2025-01-01',company.id,company.company_name,branch.id,'Main']) });
    const head = await coordinator(`HEAD-${suffix}`,'Coordinator Head',null);
    const coord = await coordinator(`C-${suffix}`,'Coordinator',head.id);
    const unrelated = await coordinator(`N-${suffix}`,'Coordinator',null);
    const activeDate = workDate();

    await t.test('all visit sources, ownership, attachment, filters and export parity', async () => {
        const data = { clientName: `Client ${suffix}`, meetingPurpose:'Discussion', latitude:13.08, longitude:80.27,
            visitPhotos:['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFE0AAAAASUVORK5CYII='], visitedAt:new Date().toISOString() };
        const a = await expect(201, '/client-visits', staff, 'POST', {...data,employeeId:staff.code});
        const b = await expect(201, '/coordinator-client-visits', head, 'POST', {...data,coordinatorId:head.code,coordinatorLevel:'Coordinator'});
        await expect(201, '/coordinator-client-visits', coord, 'POST', {...data,coordinatorId:coord.code,coordinatorLevel:'Coordinator Head'});
        await expect(403, '/client-visits', staff, 'POST', {...data,employeeId:outside.code});
        await expect(403, `/client-visits/${staff.code}`, outside);
        await expect(404, `/client-visits/${a.visit.id}`, outside, 'DELETE');
        await expect(403, '/sa-client-visits', staff);
        await expect(401, '/sa-client-visits');
        const filters = `q=${suffix}&period=today`;
        const visits = await expect(200, `/sa-client-visits?${filters}`, admin);
        assert.equal(visits.summary.total, 3);
        assert.equal(new Set(visits.records.map(record => record.key)).size, 3);
        assert.deepEqual(new Set(visits.records.map(record => record.classification)), new Set(['Employee','Coordinator Head','Coordinator']));
        const exportData = await expect(200, `/sa-client-visits?${filters}&export=1`, admin);
        assert.deepEqual(exportData.records, visits.records);
        assert.equal((await expect(200, `/sa-client-visits?${filters}&page=2`, admin)).records.length, 0);
        const detail = await expect(200, `/sa-client-visits/coordinator/${b.visit.id}`, admin);
        assert.equal(detail.classification, 'Coordinator Head');
        assert.equal(Number(detail.latitude), 13.08);
        assert.equal(new Date(detail.visited_at).toISOString(), data.visitedAt);
        assert.ok(Math.abs(Date.parse(detail.created_at) - Date.parse(data.visitedAt)) < 30_000);
        const own = await expect(200,`/client-visits/${staff.code}`,staff);
        assert.equal(own.find(row=>row.id===a.visit.id).visited_at, data.visitedAt);
        assert.equal(detail.visit_photo, undefined);
        assert.ok((await expect(200, `/sa-client-visits/employee/${a.visit.id}/attachments/1`, admin)).length);
        await expect(404, `/client-visits/${a.visit.id}/attachments/1`, outside);
        await expect(200, `/client-visits/${a.visit.id}`, staff, 'PUT', {...data,visitPhotos:a.visit.attachment_paths});
        await expect(400, '/sa-client-visits?from=2026-02-31', admin);
        await db.query(`INSERT INTO emp_client_visits (employee_id,client_name,meeting_purpose,visit_photo,visited_at)
            SELECT $1,$2,'Pagination fixture',$3,CURRENT_TIMESTAMP AT TIME ZONE 'UTC' FROM generate_series(1,25)`,
        [staff.code,data.clientName,data.visitPhotos[0]]);
        const firstPage = await expect(200,`/sa-client-visits?${filters}`,admin);
        const secondPage = await expect(200,`/sa-client-visits?${filters}&page=2`,admin);
        assert.equal(firstPage.records.length,25);
        assert.equal(secondPage.records.length,3);
        assert.equal(new Set([...firstPage.records,...secondPage.records].map(row => row.key)).size,28);
        const specificRole = await expect(200,`/sa-client-visits?${filters}&classification=Coordinator%20Head`,admin);
        assert.equal(specificRole.summary.total,1);

    });

    await t.test('personal and team leave, concurrent decisions, attendance and payroll', async () => {
        const data = (from, to = from, type = 'Casual Leave') => ({type,fromDate:from,toDate:to,reason:'Fixture request'});
        const next = offset => addDays(activeDate, offset);
        await expect(400, '/leave/apply', staff, 'POST', data(next(1), activeDate));
        await expect(403, `/leave/requests/${outside.code}`, staff);
        const first = (await expect(201, '/leave/apply', staff, 'POST', data(activeDate))).request;
        const second = (await expect(201, '/leave/apply', staff, 'POST', data(next(1)))).request;
        const excess = (await expect(201, '/leave/apply', staff, 'POST', data(next(2)))).request;
        await expect(409, '/leave/apply', staff, 'POST', data(activeDate));
        await expect(404, `/leave/${first.id}`, outside, 'PUT', data(next(5)));
        await expect(403, `/leave/status/${first.id}`, staff, 'PUT', {status:'Approved',paid_status:'Paid'});
        await expect(403, `/leave/status/${first.id}`, manager, 'PUT', {status:'Approved',paid_status:'Paid'});
        assert.equal((await expect(200,'/leave/balances',staff))[0].used_days,0);
        assert.equal((await expect(200,'/leave/team',hr)).filter(row => row.employee_id===staff.code).length,3);
        assert.equal((await expect(200,'/leave/team',manager)).filter(row => row.employee_id===staff.code).length,3);

        const decisions = await Promise.all([first,second,excess].map(row => request(`/leave/status/${row.id}`,admin,'PUT',{status:'Approved',paid_status:'Paid'})));
        assert.deepEqual(decisions.map(item => item.status).sort(), [200,200,409]);
        const accepted = decisions.filter(item => item.status===200).map(item => item.body.request.id);
        const failed = [first,second,excess].find(item => !accepted.includes(item.id));
        await expect(409,`/leave/status/${accepted[0]}`,admin,'PUT',{status:'Approved',paid_status:'Paid'});
        await expect(409,`/leave/${accepted[0]}`,staff,'DELETE');
        await expect(200,`/leave/status/${failed.id}`,admin,'PUT',{status:'Rejected',remarks:'Fixture balance exceeded'});
        assert.equal((await expect(200,'/leave/balances',staff))[0].used_days,2);
        assert.ok((await expect(200,'/leave/requests',staff)).some(record => record.review_remarks==='Fixture balance exceeded'));

        const leaveHr = (await expect(201, '/hr-leave/apply', hr, 'POST', data(next(4)))).request;
        const leaveMgr = (await expect(201, '/leave/apply', manager, 'POST', data(next(4)))).request;
        const leaveHead = (await expect(201, '/leave/apply', head, 'POST', data(next(4)))).request;
        const leaveCoord = (await expect(201, '/leave/apply', coord, 'POST', data(next(4)))).request;
        const leaveOther = (await expect(201, '/leave/apply', unrelated, 'POST', data(next(4)))).request;
        const leaveOutside = (await expect(201, '/leave/apply', outside, 'POST', data(next(4)))).request;
        await expect(200, `/leave/${leaveMgr.id}`, manager, 'DELETE');
        assert.equal((await expect(200,'/leave/requests',manager))[0].status,'Cancelled');
        assert.equal((await expect(200,'/leave/balances',manager))[0].used_days,0);
        const scoped = await expect(200,'/leave/team',head);
        assert.ok(scoped.some(row => row.id===leaveCoord.id));
        assert.ok(!scoped.some(row => [leaveHead.id,leaveOther.id].includes(row.id)));
        assert.ok(!(await expect(200,'/leave/team',hr)).some(row => row.id===leaveOutside.id));
        await expect(403,'/leave/team',coord);
        const all = await expect(200,`/leave/all?company=${company.company_name}`,admin);
        assert.ok([leaveHr,leaveHead,leaveCoord].every(item => all.some(row => row.id===item.id)));
        await expect(200,`/leave/status/${leaveCoord.id}`,admin,'PUT',{status:'Approved',paid_status:'Paid'});
        assert.ok((await expect(200,`/coordinator-attendance/${coord.code}`,coord)).approved_leaves.length);
        const teamDay = await expect(200,`/coordinator-attendance/team/${head.id}?date=${next(4)}`,head);
        assert.equal(teamDay.records.find(row=>row.coordinator_id===coord.code).attendance_status,'On Leave');
        await expect(403,`/coordinator-attendance/team/${head.id}`,unrelated);

        const approvedDay = [first,second,excess].find(row => accepted.includes(row.id)).from_date.slice(0,10);
        await db.query("INSERT INTO emp_attendance(employee_id,date,status) VALUES ($1,$2,'Absent')", [staff.code,approvedDay]);
        const overview = await expect(200,`/sa-attendance/overview?date=${approvedDay}`,admin);
        assert.equal(overview.records.find(row => row.employee_id===staff.code).status,'On Leave');
        const logs = await expect(200,`/sa-attendance/history?start_date=${approvedDay}&end_date=${approvedDay}&employee_id=${staff.code}`,admin);
        assert.equal(logs[0].status,'On Leave');
        assert.equal(logs[0].paid_status,'Paid');
        await expect(201, '/leave/admin-assign', admin, 'POST', {
            ...data(next(5),next(5),'Sick Leave'),paid_status:'Unpaid',companyId:company.id,branchId:branch.id,employeeId:staff.id
        });
        const payroll = await expect(200,`/payroll/${staff.code}`,staff);
        assert.ok(payroll.currentPayroll);
        const payslips = await expect(200,'/sa-payslips/estimates',admin);
        assert.ok(payslips.some(row => row.employee_id===staff.code));
    });

    await t.test('paid and unpaid leave affect payroll exactly once', async () => {
        const day = new Date(activeDate);
        const paidEmployee = await employee(`P-${suffix}`, branch);
        const unpaidEmployee = await employee(`U-${suffix}`, branch);
        const pendingEmployee = await employee(`Q-${suffix}`, branch);
        const working = (value) => value.getUTCDay() !== 0
            && !(value.getUTCDay() === 6 && [2, 4].includes(Math.ceil(value.getUTCDate() / 7)));
        while (!working(day) && day.getUTCDate() > 1) day.setUTCDate(day.getUTCDate() - 1);
        if (!working(day)) return;
        const date = day.toISOString().slice(0,10);
        const data = (type) => ({ type,fromDate:date,toDate:date,reason:'Payroll fixture' });
        const paid = await expect(201,'/leave/apply',paidEmployee,'POST',data('Casual Leave'));
        assert.equal(paid.request.paid_status, null);
        await expect(400,`/leave/status/${paid.request.id}`,admin,'PUT',{status:'Approved'});
        await expect(400,`/leave/status/${paid.request.id}`,admin,'PUT',{status:'Approved',paid_status:'Other'});
        const review = (await expect(200,`/leave/status/${paid.request.id}`,admin,'PUT',{status:'Approved',paid_status:'Paid'})).request;
        assert.equal(review.paid_status, 'Paid');
        assert.equal(review.reviewed_by, admin.id);
        assert.ok(review.reviewed_at);
        await expect(409,`/leave/status/${paid.request.id}`,admin,'PUT',{status:'Approved',paid_status:'Unpaid'});
        const unpaid = await expect(201,'/leave/apply',unpaidEmployee,'POST',data('Sick Leave'));
        await expect(200,`/leave/status/${unpaid.request.id}`,admin,'PUT',{status:'Approved',paid_status:'Unpaid'});
        const pending = await expect(201,'/leave/apply',pendingEmployee,'POST',{...data('Casual Leave'),paid_status:'Paid'});
        assert.equal(pending.request.paid_status,null);
        const edited = await expect(200,`/leave/${pending.request.id}`,pendingEmployee,'PUT',{...data('Casual Leave'),paid_status:'Unpaid'});
        assert.equal(edited.request.paid_status,null);
        assert.equal((await expect(200,'/leave/balances',unpaidEmployee)).find(row => row.leave_type==='Sick Leave').used_days,0);
        await expect(400,'/leave/apply',pendingEmployee,'POST',data('Earned Leave'));
        const paidPayroll = (await expect(200,`/payroll/${paidEmployee.code}`,paidEmployee)).currentPayroll;
        const unpaidPayroll = (await expect(200,`/payroll/${unpaidEmployee.code}`,unpaidEmployee)).currentPayroll;
        const pendingPayroll = (await expect(200,`/payroll/${pendingEmployee.code}`,pendingEmployee)).currentPayroll;
        assert.equal(paidPayroll.paidLeaveDays,1);
        assert.equal(unpaidPayroll.unpaidLeaveDays,1);
        assert.equal(pendingPayroll.paidLeaveDays,0);
        const slips = await expect(200,'/sa-payslips/estimates',admin);
        const slipOf = person => slips.find(row => row.employee_id===person.code);
        const netOf = person => slipOf(person).netSalary;
        for (const [person, payroll] of [[paidEmployee,paidPayroll],[unpaidEmployee,unpaidPayroll],[pendingEmployee,pendingPayroll]]) {
            const slip = slipOf(person);
            for (const key of Object.keys(payroll)) assert.deepEqual(slip[key],payroll[key],key);
        }
        assert.equal(unpaidPayroll.deductions.unpaidLeaveDeduction,unpaidPayroll.dailyRate);
        assert.equal(paidPayroll.deductions.unpaidLeaveDeduction,0);
        assert.equal(unpaidPayroll.deductibleMissingDays,pendingPayroll.deductibleMissingDays);
        assert.equal((await expect(200,`/sa-attendance/history?start_date=${date}&end_date=${date}&employee_id=${unpaidEmployee.code}`,admin))[0].paid_status,'Unpaid');
        const rejected = await expect(200,`/leave/status/${pending.request.id}`,admin,'PUT',{status:'Rejected',paid_status:'Paid'});
        assert.equal(rejected.request.paid_status,null);
        assert.ok(netOf(paidEmployee)>netOf(unpaidEmployee));
        assert.equal(netOf(unpaidEmployee),netOf(pendingEmployee));
    });

    await t.test('branch policy override, legacy automatic policy and monthly cap', async () => {
        const override = {companyId:company.id,branchId:otherBranch.id,casualLeave:5,sickLeave:5,
            maximumLeavePerMonth:1,carryForwardStatus:'Disabled',maxCarryForward:''};
        await expect(201,'/sa-leave-policies/create',admin,'POST',override);
        await expect(409,'/sa-leave-policies/create',admin,'POST',override);
        await db.query("UPDATE sa_leave_policies SET approval_workflow='Auto-Approve' WHERE branch_id=$1", [otherBranch.id]);
        await expect(400,'/sa-leave-policies/create',admin,'POST',{...override,branchId:2147483647});
        const subject = await employee(`A-${suffix}`,otherBranch);
        assert.equal((await expect(200,'/leave/policy',subject)).branch_id,otherBranch.id);
        const apply = (date) => ({type:'Casual Leave',fromDate:date,toDate:date,reason:'Branch policy fixture'});
        const month = activeDate.slice(0,7);
        const approved = await expect(201,'/leave/apply',subject,'POST',apply(`${month}-01`));
        assert.equal(approved.request.status,'Pending');
        assert.equal(approved.request.paid_status,null);
        await expect(200,`/leave/status/${approved.request.id}`,admin,'PUT',{status:'Approved',paid_status:'Unpaid'});
        await expect(409,'/leave/apply',subject,'POST',apply(`${month}-02`));
    });

    await t.test('historical unclassified leave stays visible without inferring payment', async () => {
        const subject = await employee(`L-${suffix}`,branch);
        const legacy = await seed(`INSERT INTO emp_leave_requests
            (employee_id,applicant_role,leave_type,from_date,to_date,total_days,reason,status,paid_status)
            VALUES($1,'employee','Earned Leave',$2,$2,1,'Legacy fixture','Approved',NULL) RETURNING id`,
        [subject.code,activeDate]);
        const history = await expect(200,'/leave/requests',subject);
        const record = history.find(row => row.id===legacy.id);
        assert.equal(record.leave_type,'Earned Leave');
        assert.equal(record.paid_status,null);
        assert.equal((await expect(200,'/leave/balances',subject)).length,2);
        assert.ok(!Object.hasOwn(await expect(200,'/leave/policy',subject),'earned_leave'));
        assert.equal((await seed('SELECT paid_status FROM emp_leave_requests WHERE id=$1',[legacy.id])).paid_status,null);
    });

    await t.test('leave details return each decision read-only and are restricted to Super Admin', async () => {
        const date = addDays(activeDate, 20);
        const create = async (subject) => (await expect(201, '/leave/apply', subject, 'POST', {
            type:'Sick Leave',fromDate:date,toDate:date,reason:'Leave detail fixture'
        })).request;
        const pending = await create(staff);
        const path = `/leave/details/${pending.id}`;
        await expect(401, path);
        for (const actor of [staff, hr, manager, coord, head]) await expect(403, path, actor);
        await expect(400, '/leave/details/invalid', admin);
        await expect(404, '/leave/details/2147483647', admin);

        const before = await seed('SELECT to_jsonb(r) AS original FROM emp_leave_requests r WHERE id=$1',[pending.id]);
        const info = await expect(200, path, admin);
        assert.equal(info.id,pending.id);
        assert.equal(info.applicant_code,staff.code);
        assert.equal(info.designation,'Analyst');
        assert.equal(info.work_shift_name,'General Shift');
        assert.equal(info.status,'Pending');
        assert.equal(info.paid_status,null);
        assert.deepEqual(await seed('SELECT to_jsonb(r) AS original FROM emp_leave_requests r WHERE id=$1',[pending.id]),before);
        for (const privateKey of ['email','password','bank_name','account_number']) assert.ok(!Object.hasOwn(info,privateKey));

        for (const [status, payment] of [['Approved','Paid'],['Approved','Unpaid'],['Rejected',null]]) {
            const subject = await employee(`D-${suffix}-${payment || status}`,branch);
            const request = await create(subject);
            await expect(200,`/leave/status/${request.id}`,admin,'PUT',{status,paid_status:payment,remarks:'Reviewed in fixture'});
            const detail = await expect(200,`/leave/details/${request.id}`,admin);
            assert.equal(detail.applicant_code,subject.code);
            assert.equal(detail.status,status);
            assert.equal(detail.paid_status,payment);
            assert.equal(detail.reviewed_by,admin.id);
            assert.equal(detail.reviewer_name,'Test Admin');
            assert.equal(detail.review_remarks,'Reviewed in fixture');
            assert.ok(detail.reviewed_at);
        }
        const legacy = await seed("SELECT id FROM emp_leave_requests WHERE employee_id=$1 AND leave_type='Earned Leave'",[`L-${suffix}`]);
        assert.equal((await expect(200,`/leave/details/${legacy.id}`,admin)).paid_status,null);
        assert.equal((await expect(200,`/leave/details/${pending.id}`,admin)).reviewed_at,null);
    });

    await t.test('company and shift policy scopes are validated and resolve to a single allowance', async () => {
        const foreignCompany = await seed(`INSERT INTO sa_company_profiles(company_name,email,phone,address,pan,gst,financial_year)
            VALUES ($1,'shift@example.invalid','000','Fixture','QA','QA','2026') RETURNING id,company_name`, [`Shift-${suffix}`]);
        const name = `Morning ${suffix}`;
        const makeShift = async (companyId, branchId=null) => (await expect(201,'/sa-shifts/create',admin,'POST',{
            companyId,branchId,shiftName:name,shiftType:'Fixed',startTime:'08:30',endTime:'16:30',status:'Active'
        })).shift;
        const general = await makeShift(company.id);
        const branchShift = await makeShift(company.id,branch.id);
        const foreignShift = await makeShift(foreignCompany.id);
        const shiftList = await expect(200,`/sa-shifts?companyId=${company.id}`,admin);
        assert.deepEqual(new Set(shiftList.map(shift => shift.id)),new Set([general.id,branchShift.id]));
        await expect(403,`/sa-shifts?companyId=${company.id}`,staff);

        const save = {companyId:company.id,workShiftId:branchShift.id,casualLeave:7,sickLeave:9};
        await expect(400,'/sa-leave-policies/create',admin,'POST',{...save,workShiftId:foreignShift.id});
        await expect(400,'/sa-leave-policies/create',admin,'POST',{...save,branchId:otherBranch.id});
        await expect(400,'/sa-leave-policies/create',admin,'POST',{...save,workShiftId:'invalid'});
        const companyShift = (await expect(201,'/sa-leave-policies/create',admin,'POST',save)).policy;
        const branchPolicy = (await expect(201,'/sa-leave-policies/create',admin,'POST',{
            ...save,branchId:branch.id,casualLeave:8
        })).policy;
        await expect(409,'/sa-leave-policies/create',admin,'POST',{...save,branchId:branch.id});
        const edited = (await expect(200,`/sa-leave-policies/${branchPolicy.id}`,admin,'PUT',{
            ...save,branchId:branch.id,casualLeave:10
        })).policy;
        assert.equal(edited.work_shift_id,branchShift.id);
        const listings = await expect(200,'/sa-leave-policies',admin);
        assert.equal(listings.find(row=>row.id===edited.id).work_shift_name,name);
        assert.equal(listings.find(row=>row.id===companyShift.id).work_shift_id,branchShift.id);

        const selected = await employee(`S-${suffix}`,branch);
        await db.query('UPDATE sa_employees SET shift=$1 WHERE id=$2',[name,selected.id]);
        assert.equal((await expect(200,'/leave/policy',selected)).id,edited.id);
        const balances = await expect(200,'/leave/balances',selected);
        assert.equal(balances.find(row=>row.leave_type==='Casual Leave').total_days,10);
        assert.equal((await expect(200,'/leave/policy',outside)).work_shift_id,null);
        const foreignEmployee = await employee(`SX-${suffix}`,branch);
        await db.query('UPDATE sa_employees SET company=$1, shift=$2 WHERE id=$3',[foreignCompany.company_name,name,foreignEmployee.id]);
        assert.equal(await expect(200,'/leave/policy',foreignEmployee),null);
        await db.query('UPDATE sa_hr_users SET shift=$1 WHERE id=$2',[name,hr.id]);
        assert.equal((await expect(200,'/hr-leave/policy',hr)).id,edited.id);
        await db.query("UPDATE sa_coordinators SET shift_id=$1,shift_name='Stale display name' WHERE id=$2",[branchShift.id,coord.id]);
        assert.equal((await expect(200,'/leave/policy',coord)).id,edited.id);
        const coordinatorRequest = (await expect(200,'/leave/requests',coord))[0];
        assert.equal((await expect(200,`/leave/details/${coordinatorRequest.id}`,admin)).work_shift_name,name);
        const date = addDays(activeDate,23);
        const newLeave = (await expect(201,'/leave/apply',selected,'POST',{
            type:'Casual Leave',fromDate:date,toDate:date,reason:'Shift policy fixture'
        })).request;
        assert.equal(newLeave.leave_policy_id,edited.id);
        assert.equal(newLeave.paid_status,null);

        await expect(409,`/sa-shifts/${branchShift.id}`,admin,'DELETE');
        await db.query("UPDATE sa_work_shifts SET status='Inactive' WHERE id=$1",[branchShift.id]);
        assert.equal((await expect(200,'/leave/policy',selected)).work_shift_id,null);
        assert.equal((await expect(200,'/sa-leave-policies',admin)).find(row=>row.id===edited.id).work_shift_status,'Inactive');
        assert.equal((await seed('SELECT leave_policy_id FROM emp_leave_requests WHERE id=$1',[newLeave.id])).leave_policy_id,edited.id);
    });

    await t.test('tracking audiences retain their existing employee and coordinator scopes', async () => {
        await db.query('UPDATE sa_employees SET coordinator_id=$1,coordinator_head_id=$2 WHERE id=$3',
            [coord.id,head.id,staff.id]);
        await expect(403,'/coordinator-live-tracking/superadmin',coord);
        const headTeam = (await expect(200,'/coordinator-live-tracking',head)).allEmployees;
        assert.ok(headTeam.some(member=>member.employee_id===staff.code));
        assert.ok(headTeam.some(member=>member.employee_id===coord.code && member.member_type==='coordinator'));
        assert.ok(!headTeam.some(member=>member.employee_id===outside.code || member.employee_id===unrelated.code));
        const regularTeam = (await expect(200,'/coordinator-live-tracking',coord)).allEmployees;
        assert.deepEqual(regularTeam.map(member=>member.employee_id),[staff.code]);
        const outsiderHistory = `/coordinator-live-tracking/history?employee_id=${outside.code}&start_date=${activeDate}&end_date=${activeDate}`;
        await expect(403,outsiderHistory,head);
        await expect(403,outsiderHistory,coord);
    });

    await t.test('historical attendance returns valid workday punches without changing legacy records', async () => {
        const date = '2025-02-14';
        const overnightDate = addDays(date, 1);
        const nextDate = addDays(overnightDate, 1);
        const at = (day, time) => `${day}T${time}:00+05:30`;
        const insertPunch = (code, day, checkIn, checkOut, hours = null, status = 'Present') => seed(`
            INSERT INTO emp_attendance(employee_id,date,clock_in,clock_out,total_hours,status)
            VALUES($1,$2,$3::timestamptz AT TIME ZONE current_setting('TimeZone'),
                $4::timestamptz AT TIME ZONE current_setting('TimeZone'),$5,$6) RETURNING id`,
        [code,day,checkIn,checkOut,hours,status]);

        const early = await insertPunch(staff.code,date,at(date,'09:00'),at(date,'18:05'));
        await insertPunch(staff.code,date,at(date,'13:00'),at(date,'17:00'));
        await insertPunch(staff.code,date,at(date,'18:45'),null);
        const auto = await insertPunch(staff.code,date,at(date,'20:00'),at(overnightDate,'01:00'),'Missed Checkout');
        const reversed = await insertPunch(staff.code,date,at(date,'19:00'),at(date,'02:00'));
        await insertPunch(outside.code,date,at(date,'08:30'),at(date,'17:30'));
        const open = await employee(`OPEN-${suffix}`,branch);
        await insertPunch(open.code,date,at(date,'09:10'),null);
        const noPunch = await employee(`NONE-${suffix}`,branch);
        const absent = await employee(`ABS-${suffix}`,branch);
        await insertPunch(absent.code,date,null,null,null,'Absent');

        const night = await employee(`NIGHT-${suffix}`,branch);
        const shiftName = `Night ${suffix}`;
        await db.query(`
            INSERT INTO sa_work_shifts(company_id,branch_id,shift_name,start_time,end_time,shift_type,status)
            VALUES($1,$2,$3,'22:00','06:00','Fixed','Active')`,[company.id,branch.id,shiftName]);
        await db.query('UPDATE sa_employees SET shift=$1 WHERE id=$2',[shiftName,night.id]);
        await insertPunch(night.code,overnightDate,at(overnightDate,'22:00'),at(nextDate,'06:00'));

        for (const [payment, day] of [['Paid',date],['Unpaid',overnightDate]]) {
            await db.query(`INSERT INTO emp_leave_requests(employee_id,applicant_role,leave_type,from_date,to_date,total_days,reason,status,paid_status)
                VALUES($1,'employee','Sick Leave',$2,$2,1,'Attendance fixture','Approved',$3)`,[noPunch.code,day,payment]);
        }
        const history = (from, to, filters = '', withPunches = true) =>
            expect(200,`/sa-attendance/history?start_date=${from}&end_date=${to}${withPunches ? '&include_punch_times=1' : ''}${filters}`,admin);
        const scoped = `&company=${encodeURIComponent(company.company_name)}&branch=Main`;
        const rows = await history(date,date,scoped);
        const own = rows.filter(row => row.employee_id===staff.code);
        assert.equal(own.length,5);
        assert.ok(!rows.some(row => row.employee_id===outside.code));
        assert.ok(rows.every(row => row.date===date));
        assert.equal(own.find(row=>row.id===early.id).work_time_zone,'Asia/Kolkata');
        assert.equal(own.find(row=>row.id===auto.id).punch_out,null);
        assert.equal(own.find(row=>row.id===reversed.id).punch_out,null);
        const display = (punches) => {
            const { first_clock_in, last_clock_out } = workdayPunches(punches);
            return [first_clock_in,last_clock_out].map(value => formatAttendancePunch(value,punches[0]?.work_time_zone));
        };
        assert.deepEqual(display(own),['09:00 AM','06:05 PM']);
        assert.deepEqual(display(rows.filter(row=>row.employee_id===open.code)),['09:10 AM','—']);
        assert.deepEqual(display(rows.filter(row=>row.employee_id===absent.code)),['—','—']);
        assert.deepEqual(display(rows.filter(row=>row.employee_id===noPunch.code)),['—','—']);
        assert.equal(rows.find(row=>row.employee_id===noPunch.code).paid_status,'Paid');
        const legacy = (await history(date,date,`&employee_id=${staff.code}`,false)).find(row=>row.id===early.id);
        assert.ok(legacy.clock_in && legacy.clock_out);
        assert.ok(!Object.hasOwn(legacy,'punch_in'));
        assert.equal(rows.find(row=>row.id===early.id).clock_in,legacy.clock_in);
        assert.deepEqual(display(await history(overnightDate,overnightDate,`&employee_id=${night.code}`)),['10:00 PM','06:00 AM']);
        assert.equal((await history(nextDate,nextDate,`&employee_id=${night.code}`)).length,0);
        assert.equal((await history(overnightDate,overnightDate,`&employee_id=${noPunch.code}`))[0].paid_status,'Unpaid');
        assert.equal((await history(nextDate,nextDate,`&employee_id=${noPunch.code}`)).length,0);
        assert.equal(formatAttendancePunch('Invalid Date'),'—');

        const coordURL = `/coordinator-attendance/${coord.code}`;
        await expect(200,coordURL,coord);
        await db.query(`INSERT INTO coord_attendance(coordinator_id,date,clock_in,clock_out) VALUES(
            $1,$2,$3::timestamptz AT TIME ZONE current_setting('TimeZone'),$4::timestamptz AT TIME ZONE current_setting('TimeZone'))`,
        [coord.code,date,at(date,'09:00'),at(date,'18:05')]);
        assert.deepEqual(display((await expect(200,`${coordURL}?include_punch_times=1`,admin)).history),['09:00 AM','06:05 PM']);
        assert.ok(!Object.hasOwn((await expect(200,coordURL,coord)).history[0],'punch_in'));
        await expect(403,`${coordURL}?include_punch_times=1`,unrelated);
    });

    await t.test('personal calendar history is scoped and returns canonical work dates and punches', async () => {
        const day = addDays(activeDate,-17);
        await db.query(`INSERT INTO emp_attendance(employee_id,date,status,clock_in,clock_out,total_hours)
            VALUES($1,$2,'Present','2026-01-20 19:00','2026-01-21 04:00','09:00 Hrs')`, [staff.code,day]);
        await expect(401,`/attendance/${staff.code}`);
        await expect(403,`/attendance/${staff.code}`,outside);
        await expect(403,`/attendance/${staff.code}`,coord);
        assert.deepEqual((await expect(200,`/attendance/${coord.code}`,coord)).history,[]);
        const own = await expect(200,`/attendance/${staff.code}`,staff);
        assert.equal(own.work_date,activeDate);
        const punch = own.history.find(row=>row.work_date===day);
        assert.ok(Date.parse(punch.punch_out) > Date.parse(punch.punch_in));
        assert.equal(punch.work_time_zone,own.work_time_zone);
        await expect(200,`/attendance/${staff.code}`,admin);
        const eodUpdate = 'Calendar and timesheet share this recorded summary.';
        await expect(200,'/attendance/eod-update',staff,'PUT',{recordId:punch.id,eodUpdate});
        const refreshed = await expect(200,`/attendance/${staff.code}`,staff);
        assert.equal(refreshed.history.find(row=>row.id===punch.id).eod_update,eodUpdate);

        const hrId = (await seed('SELECT hr_id FROM sa_hr_users WHERE id=$1',[hr.id])).hr_id;
        const shiftName = `HR calendar shift ${suffix}`;
        await db.query("INSERT INTO sa_work_shifts(company_id,shift_name,shift_type,status) VALUES($1,$2,'Fixed','Active')",[company.id,shiftName]);
        await db.query('UPDATE sa_hr_users SET shift=$1,joining_date=$2 WHERE id=$3',[shiftName,day,hr.id]);
        const hrHistory = await expect(200,`/hr-attendance/${hrId}`,hr);
        assert.equal(hrHistory.work_date,activeDate);
        assert.equal(hrHistory.joined_on,day);
        assert.equal(hrHistory.shift.shift_name,shiftName);
        await expect(403,`/hr-attendance/${staff.code}`,hr);
        assert.equal((await expect(200,`/coordinator-attendance/${coord.code}`,coord)).work_date,activeDate);
        assert.equal((await expect(200,`/coordinator-attendance/${head.code}`,head)).work_date,activeDate);
        await expect(403,`/coordinator-attendance/${coord.code}`,head);
    });

    await t.test('attendance overview returns the authorized payroll rate independently of day status', async () => {
        const first = await employee(`SAL-${suffix}`,branch);
        const second = await employee(`SALTWO-${suffix}`,otherBranch);
        const unconfigured = await employee(`SALNONE-${suffix}`,branch);
        await db.query('UPDATE sa_employees SET basic_salary=18550,hra=8125,conveyance=800,monthly_salary=99000 WHERE id=$1',[first.id]);
        await db.query('UPDATE sa_employees SET basic_salary=21000,hra=6200,medical=650 WHERE id=$1',[second.id]);
        await db.query('UPDATE sa_employees SET basic_salary=0,monthly_salary=49000 WHERE id=$1',[unconfigured.id]);

        const month = activeDate.slice(0,7);
        const days = [10,11,12,13].map(day => `${month}-${day}`);
        await db.query(`INSERT INTO emp_attendance(employee_id,date,status,clock_in,clock_out,total_hours)
            VALUES($1,$2,'Present',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,'04:00 Hrs')`,[first.code,days[0]]);
        await db.query(`INSERT INTO emp_leave_requests(employee_id,leave_type,from_date,to_date,total_days,reason,status,paid_status,applicant_role)
            VALUES($1,'Casual Leave',$2,$2,1,'Salary fixture','Approved','Paid','employee'),
                  ($1,'Sick Leave',$3,$3,1,'Salary fixture','Approved','Unpaid','employee')`,[first.code,days[1],days[2]]);

        const branchHoliday = Array.from({length:7},(_,index) => `${month}-${14+index}`)
            .find(date => [1,2,3,4,5].includes(new Date(date).getUTCDay()));
        await db.query(`INSERT INTO sa_holidays(company_id,branch_id,holiday_name,holiday_date,type,status)
            VALUES($1,$2,'Payroll calendar fixture',$3,'Public Holiday','Active')`,[company.id,otherBranch.id,branchHoliday]);

        const get = (date, branchName) => `/sa-attendance/overview?${new URLSearchParams({
            date,company:company.company_name,department:'Operations',...(branchName && {branch:branchName})
        })}`;
        await expect(401,get(days[0]));
        for (const actor of [first,hr,manager,coord,head]) await expect(403,get(days[0]),actor);
        const payslips = await expect(200,'/sa-payslips/estimates',admin);
        const firstSlip = payslips.find(row=>row.employee_id===first.code);
        const secondSlip = payslips.find(row=>row.employee_id===second.code);
        assert.notEqual(firstSlip.dailyRate,secondSlip.dailyRate);
        assert.equal(secondSlip.holidayDays,firstSlip.holidayDays+1);

        for (const [i,date] of days.entries()) {
            const { records } = await expect(200,get(date,branch.branch_name),admin);
            const row = records.find(record=>record.employee_id===first.code);
            const missing = records.find(record=>record.employee_id===unconfigured.code);
            assert.equal(row.status,['Present','On Leave','On Leave','Absent'][i]);
            assert.equal(row.paid_status,[null,'Paid','Unpaid',null][i]);
            assert.equal(row.per_day_salary,firstSlip.dailyRate);
            assert.equal(row.calculated_pay,firstSlip.dailyRate);
            assert.equal(row.per_day_salary_status,'available');
            assert.equal(missing.per_day_salary,null);
            assert.equal(missing.per_day_salary_status,'not_configured');
            assert.ok(!records.some(record=>record.employee_id===second.code));
        }
        const { records:other } = await expect(200,get(days[0],otherBranch.branch_name),admin);
        assert.equal(other.find(record=>record.employee_id===second.code).per_day_salary,secondSlip.dailyRate);
        const lastMonth = addDays(`${month}-01`,-1);
        const { records:historical } = await expect(200,get(lastMonth,branch.branch_name),admin);
        assert.equal(historical.find(record=>record.employee_id===first.code).per_day_salary,null);
        assert.equal(historical.find(record=>record.employee_id===first.code).per_day_salary_status,'period_unavailable');
    });

    await t.test('shift notifications persist by account and workday and support retryable toast delivery', async () => {
        const actor = await employee(`NOTICE-${suffix}`, branch);
        const shiftName = `Notification shift ${suffix}`;
        const createDepartment = name => seed(`INSERT INTO sa_departments(branch_id,department_name,department_code,department_head)
            VALUES($1,$2,$3,'Fixture') RETURNING id`, [branch.id, name, `${name}-${suffix}`]);
        const operations = await createDepartment('Operations');
        const support = await createDepartment('Support');
        const assignShift = async (branchId, startTime, endTime, departmentId) => (await expect(201, '/sa-shifts/create', admin, 'POST', {
            companyId: company.id, branchId, departmentId, shiftName, shiftType: 'Fixed', startTime, endTime, status: 'Active'
        })).shift;
        const shift = await assignShift(branch.id, '22:00', '06:00', operations.id);
        await assignShift(branch.id, '20:00', '04:00');
        await assignShift(branch.id, '21:00', '05:00', support.id);
        await assignShift(otherBranch.id, '19:00', '03:00');
        await db.query('UPDATE sa_employees SET shift=$1 WHERE id=$2', [shiftName, actor.id]);
        const identity = { id: actor.id, email: actor.email, role: 'employee' };
        const run = instant => generateShiftNotifications(identity, new Date(instant), db);
        await expect(401, '/notifications');
        await run('2026-12-03T16:19:59Z');
        assert.equal((await expect(200, '/notifications/unread-count', actor)).unread, 0);
        await Promise.all(Array.from({ length: 5 }, () => run('2026-12-03T16:20:00Z')));
        const start = (await expect(200, '/notifications', actor)).notifications;
        assert.equal(start.length, 1);
        assert.equal(start[0].scheduled_at, '2026-12-03T16:20:00.000Z');
        assert.match(start[0].message, /10:00 PM/);
        assert.deepEqual((await expect(200, '/notifications', outside)).notifications, []);
        await expect(404, `/notifications/${start[0].id}/read`, outside, 'PATCH');
        assert.equal((await expect(200, `/notifications/${start[0].id}/read`, actor, 'PATCH')).unread, 0);
        assert.ok((await expect(200, '/notifications', actor)).notifications[0].read_at);

        await db.query(`INSERT INTO emp_attendance(employee_id,date,clock_in,status)
            VALUES($1,'2026-12-04','2026-12-03T21:00:00Z'::timestamptz AT TIME ZONE current_setting('TimeZone'),'Present')`, [actor.code]);
        await run('2026-12-04T00:39:59Z');
        assert.equal((await expect(200, '/notifications/unread-count', actor)).unread, 0);
        await Promise.all([run('2026-12-04T00:40:00Z'), run('2026-12-04T00:45:00Z')]);
        const [end] = (await expect(200, '/notifications?filter=unread', actor)).notifications;
        assert.equal(end.notification_type, 'shift_check_out');
        assert.equal(end.scheduled_at, '2026-12-04T00:40:00.000Z');
        assert.match(end.message, /06:00 AM/);
        const persisted = await seed('SELECT shift_id,attendance_workday::text FROM user_notifications WHERE id=$1', [end.id]);
        assert.deepEqual(persisted, { shift_id: shift.id, attendance_workday: '2026-12-03' });
        assert.equal((await seed('SELECT clock_out FROM emp_attendance WHERE employee_id=$1', [actor.code])).clock_out, null);

        await db.query('UPDATE sa_employees SET shift=NULL WHERE id=$1', [actor.id]);
        await db.query("UPDATE user_notifications SET scheduled_at=CURRENT_TIMESTAMP - interval '1 minute' WHERE id=$1", [end.id]);
        const concurrent = await Promise.all(Array.from({ length: 4 }, () => expect(200, '/notifications/sync', actor, 'POST')));
        const [first] = concurrent.filter(item => item.toasts.length);
        assert.equal(concurrent.flatMap(item => item.toasts).length, 1);
        assert.equal(first.toasts[0].id, end.id);
        // Simulate a lost response and lease expiry without waiting for the real clock.
        await db.query("UPDATE user_notifications SET toast_claimed_until=CURRENT_TIMESTAMP - interval '1 second' WHERE id=$1", [end.id]);
        const retry = await expect(200, '/notifications/sync', actor, 'POST');
        assert.equal(retry.toasts[0].id, end.id);
        assert.notEqual(retry.receipt, first.receipt);
        await expect(200, '/notifications/toast-delivered', outside, 'POST', { receipt: retry.receipt });
        assert.equal((await seed('SELECT toast_delivered_at FROM user_notifications WHERE id=$1', [end.id])).toast_delivered_at, null);
        await expect(200, '/notifications/toast-delivered', actor, 'POST', { receipt: retry.receipt });
        assert.equal((await expect(200, '/notifications/sync', actor, 'POST')).toasts.length, 0);
        assert.equal((await expect(200, '/notifications/read-all', actor, 'PATCH')).unread, 0);
        assert.equal((await expect(200, '/notifications', actor)).notifications.length, 2);
        assert.deepEqual(await expect(200, '/notifications/unread-count', manager), { unread: 0 });
        assert.deepEqual(await expect(200, '/notifications/unread-count', admin), { unread: 0 });
    });

    await t.test('HR and both coordinator levels use their assigned organization shift and reminder preferences', async () => {
        const shiftName = `Morning notice ${suffix}`;
        const shift = (await expect(201, '/sa-shifts/create', admin, 'POST', {
            companyId: company.id, branchId: branch.id, shiftName, shiftType: 'Fixed',
            startTime: '08:00', endTime: '17:00', status: 'Active'
        })).shift;
        const hrAccount = await insertAccount('hr', 'sa_hr_users', 'hr_id,first_name,last_name,company,branch,shift,joining_date',
            [`NOTICE-HR-${suffix}`, 'Notice', 'HR', company.company_name, branch.branch_name, shiftName, '2025-01-01']);
        const noticesHead = await coordinator(`NOTICE-HEAD-${suffix}`, 'Coordinator Head', null);
        const noticesCoord = await coordinator(`NOTICE-COORD-${suffix}`, 'Coordinator', noticesHead.id);
        await db.query('UPDATE sa_coordinators SET shift_id=$1,shift_name=$2 WHERE id=ANY($3)',
            [shift.id, shiftName, [noticesHead.id, noticesCoord.id]]);
        for (const [role, actor] of [['hr', hrAccount], ['coordinator', noticesHead], ['coordinator', noticesCoord]]) {
            await generateShiftNotifications({ ...actor, role }, new Date('2026-11-30T02:20:00Z'), db);
            const [item] = (await expect(200, '/notifications?filter=unread', actor)).notifications;
            assert.equal(item.notification_type, 'shift_check_in');
            assert.match(item.message, /08:00 AM/);
            assert.equal(item.scheduled_at, '2026-11-30T02:20:00.000Z');
            const [table, column, code] = role === 'hr'
                ? ['hr_attendance', 'hr_id', `NOTICE-HR-${suffix}`]
                : ['coord_attendance', 'coordinator_id', actor.code];
            await db.query(`INSERT INTO ${table}(${column},date,clock_in,status)
                VALUES($1,'2026-11-30','2026-11-30T02:30:00Z'::timestamptz AT TIME ZONE current_setting('TimeZone'),'Present')`, [code]);
            await generateShiftNotifications({ ...actor, role }, new Date('2026-11-30T11:39:59Z'), db);
            assert.equal((await expect(200, '/notifications/unread-count', actor)).unread, 1);
            await generateShiftNotifications({ ...actor, role }, new Date('2026-11-30T11:40:00Z'), db);
            const [checkout] = (await expect(200, '/notifications?filter=unread', actor)).notifications;
            assert.equal(checkout.notification_type, 'shift_check_out');
            assert.match(checkout.message, /05:00 PM/);
            assert.equal(checkout.scheduled_at, '2026-11-30T11:40:00.000Z');
        }
        await db.query(`INSERT INTO sa_holidays(company_id,branch_id,holiday_name,holiday_date,type,status)
            VALUES($1,$2,'Reminder fixture holiday','2026-12-01','Public Holiday','Active')`, [company.id, branch.id]);
        await generateShiftNotifications({ ...hrAccount, role: 'hr' }, new Date('2026-12-01T02:20:00Z'), db);
        assert.equal((await expect(200, '/notifications/unread-count', hrAccount)).unread, 2);
        await expect(200, '/coordinator-settings/preferences', noticesCoord, 'PUT', { preferences: { attendanceReminders: false } });
        await generateShiftNotifications({ ...noticesCoord, role: 'coordinator' }, new Date('2026-12-02T02:20:00Z'), db);
        assert.equal((await expect(200, '/notifications/unread-count', noticesCoord)).unread, 2);
    });

    await t.test('Coordinator team reports use two organization-scoped reporting levels', async () => {
        const chief=await coordinator(`TEAM-H-${suffix}`,'Coordinator Head',null);
        const lead=await coordinator(`TEAM-S-${suffix}`,'Coordinator',chief.id);
        const sibling=await coordinator(`TEAM-S2-${suffix}`,'Coordinator',chief.id);
        const sub=await coordinator(`TEAM-C-${suffix}`,'Coordinator',lead.id);
        const direct=await coordinator(`TEAM-D-${suffix}`,'Coordinator',chief.id);
        const siblingReport=await coordinator(`TEAM-C2-${suffix}`,'Coordinator',sibling.id);
        const otherChief=await coordinator(`TEAM-X-${suffix}`,'Coordinator Head',null);
        const otherReport=await coordinator(`TEAM-XC-${suffix}`,'Coordinator',otherChief.id);
        const wrongBranch=await coordinator(`TEAM-WB-${suffix}`,'Coordinator',lead.id);
        const wrongCompany=await coordinator(`TEAM-WC-${suffix}`,'Coordinator',chief.id);
        const foreign=await seed(`INSERT INTO sa_company_profiles(company_name,email,phone,address,pan,gst,financial_year)
            VALUES($1,'foreign@example.invalid','000','Fixture','QA','QA','2026') RETURNING id`,[`Foreign-${suffix}`]);
        await db.query('UPDATE sa_coordinators SET branch_id=$1 WHERE id=$2',[otherBranch.id,wrongBranch.id]);
        await db.query('UPDATE sa_coordinators SET company_id=$1 WHERE id=$2',[foreign.id,wrongCompany.id]);

        const root='/coordinator-client-visits';
        const team=root+'/team';
        const logs=team+'/logs';
        await expect(401,logs);
        await expect(403,logs,sub);
        const scope=await expect(200,team+'/scope',chief);
        assert.equal(scope.level,'Coordinator Head');
        assert.deepEqual(new Set(scope.members.map(row=>row.id)),new Set([lead.id,sibling.id,sub.id,direct.id,siblingReport.id]));
        assert.equal((await expect(200,team+'/scope',lead)).level,'State Head');
        assert.equal((await expect(200,team+'/scope',sub)).level,'Coordinator');

        const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFE0AAAAASUVORK5CYII=';
        const visits=new Map();
        for (const actor of [lead,sibling,sub,direct,siblingReport,otherReport,wrongBranch,wrongCompany]) {
            const {visit}=await expect(201,root,actor,'POST',{
                coordinatorId:actor.code,clientName:`Team visit ${actor.code}`,meetingPurpose:'Fixture meeting',
                locationAddress:'Chennai fixture',latitude:13.08,longitude:80.27,visitPhotos:[image]
            });
            visits.set(actor.id,visit.id);
        }
        const visible=await expect(200,logs,chief);
        assert.equal(visible.summary.total,5);
        assert.equal(visible.summary.stateHead,2);
        assert.equal(visible.summary.coordinator,3);
        assert.equal(visible.summary.today,5);
        assert.equal(visible.summary.members,5);
        assert.equal((await expect(200,logs+'?classification=State%20Head',chief)).summary.total,2);
        assert.equal((await expect(200,logs+`?head=${lead.id}&classification=Coordinator`,chief)).summary.total,1);
        assert.equal((await expect(200,logs+`?head=${lead.id}&classification=State%20Head`,chief)).summary.total,1);
        assert.equal((await expect(200,logs+`?head=${otherChief.id}&export=1`,chief)).records.length,0);
        assert.equal((await expect(200,logs+`?from=${addDays(activeDate,1)}`,chief)).summary.total,0);
        await expect(400,logs+'?from=invalid',chief);
        assert.equal((await expect(200,logs+`?q=${sub.code}`,chief)).records[0].id,visits.get(sub.id));
        assert.deepEqual((await expect(200,logs,lead)).records.map(row=>row.id),[visits.get(sub.id)]);
        assert.deepEqual((await expect(200,root+'/'+sub.code,sub)).map(row=>row.id),[visits.get(sub.id)]);
        const subVisit=team+'/'+visits.get(sub.id);
        const detail=await expect(200,subVisit,lead);
        assert.equal(detail.latitude,13.08);
        assert.equal(detail.state_head_name,scope.members.find(row=>row.id===lead.id).name);
        assert.deepEqual(await expect(200,subVisit+'/attachments/1',chief),Buffer.from(image.split(',')[1],'base64'));
        await expect(404,subVisit,sibling);
        await expect(404,subVisit+'/attachments/1',otherChief);
        await expect(404,team+'/'+visits.get(wrongCompany.id),chief);
        await expect(404,team+'/'+visits.get(wrongBranch.id),chief);
        await expect(404,root+'/'+visits.get(sub.id),lead,'DELETE');

        for (const [actor,status,paid] of [[lead,'Approved','Paid'],[sub,'Approved','Unpaid'],[direct,'Pending',null],
            [siblingReport,'Approved',null],[otherReport,'Rejected',null],[wrongCompany,'Pending',null],[wrongBranch,'Pending',null]]) {
            await db.query(`INSERT INTO emp_leave_requests(coordinator_user_id,applicant_role,applicant_code,
                leave_type,from_date,to_date,total_days,reason,status,paid_status)
                VALUES($1,'coordinator',$2,'Casual Leave',$3,$3,1,'Team leave fixture',$4,$5)`,
            [actor.id,actor.code,activeDate,status,paid]);
        }
        const leaves=await expect(200,'/leave/team',chief);
        assert.equal(leaves.length,4);
        assert.deepEqual(leaves.filter(row=>row.status==='Approved').map(row=>row.paid_status).sort(),['Paid','Unpaid',null].sort());
        assert.deepEqual((await expect(200,'/leave/team',lead)).map(row=>row.employee_id),[sub.code]);
        const leaveId=leaves.find(row=>row.employee_id===sub.code).id;
        assert.equal((await expect(200,`/leave/team/${leaveId}`,lead)).reason,'Team leave fixture');
        await expect(404,`/leave/team/${leaveId}`,sibling);
        await expect(403,`/leave/team/${leaveId}`,sub);
        await expect(403,`/leave/status/${leaveId}`,chief,'PUT',{status:'Approved',paid_status:'Paid'});
        await expect(404,`/leave/${leaveId}`,lead,'DELETE');
        await expect(403,`/sa-coordinators/${sub.id}`,sub,'PUT',{coordinatorHeadId:chief.id});
        const parentPayload={ coordinatorId:`CREATE-${suffix}`,firstName:'Fixture',lastName:'Assignment',email:`assign-${suffix}@example.invalid`,
            phone:'000',joiningDate:'2025-01-01',companyId:company.id,branchId:branch.id,companyName:company.company_name,
            branchName:branch.branch_name,coordinatorLevel:'Coordinator',coordinatorHeadId:lead.id };
        const assigned=await expect(201,'/sa-coordinators/create',admin,'POST',parentPayload);
        assert.equal(assigned.coordinator.coordinator_head_id,lead.id);
        await expect(400,'/sa-coordinators/create',admin,'POST',{...parentPayload,coordinatorId:`INVALID-${suffix}`,
            email:`invalid-${suffix}@example.invalid`,coordinatorHeadId:sub.id});
        assert.equal((await expect(200,`/sa-client-visits/coordinator/${visits.get(sub.id)}`,admin)).user_code,sub.code);
        await db.query(`INSERT INTO coord_client_visits(coordinator_id,client_name,meeting_purpose,visited_at)
            SELECT $1,'Page fixture','Fixture meeting',CURRENT_TIMESTAMP AT TIME ZONE 'UTC' FROM generate_series(1,25)`,[sub.code]);
        const pages=await Promise.all([expect(200,logs,lead),expect(200,logs+'?page=2',lead),expect(200,logs+'?export=1',lead)]);
        assert.deepEqual(pages.map(result=>result.records.length),[25,1,26]);
        assert.deepEqual([...pages[0].records,...pages[1].records].map(row=>row.id),pages[2].records.map(row=>row.id));
    });

    await t.test('the office migration replaces the fixed constraint and preserves saved radius and roster on reinitialization', async () => {
        const client = await db.connect();
        const schema = `office_migration_${suffix}`;
        try {
            await client.query('BEGIN');
            await client.query(`CREATE SCHEMA "${schema}"; SET LOCAL search_path TO "${schema}"`);
            await client.query('CREATE TABLE sa_branches(id INT PRIMARY KEY); INSERT INTO sa_branches VALUES (1), (2);');
            await client.query('CREATE TABLE sa_superadmins(id INT PRIMARY KEY); INSERT INTO sa_superadmins VALUES (1);');
            await initializeSAOfficeLocationModel(client);
            await client.query(`
                ALTER TABLE sa_branch_office_locations DROP CONSTRAINT sa_branch_office_locations_allowed_radius_m_check;
                ALTER TABLE sa_branch_office_locations ADD CONSTRAINT sa_branch_office_locations_fixed_radius CHECK (allowed_radius_m=200);
                INSERT INTO sa_branch_office_locations(branch_id,latitude,longitude,allowed_radius_m,is_enabled,created_by,updated_by)
                VALUES (1,12,76,200,true,1,1), (2,13,77,200,false,1,1);
                INSERT INTO sa_office_location_users(user_role,user_id,branch_id,assigned_by) VALUES ('employee',1,1,1)`);
            const locations = async () => (await client.query('SELECT * FROM sa_branch_office_locations ORDER BY branch_id')).rows;
            const roster = async () => (await client.query('SELECT * FROM sa_office_location_users')).rows;
            const before = await locations();
            const assigned = await roster();
            await initializeSAOfficeLocationModel(client);
            assert.deepEqual(await locations(),before);
            assert.deepEqual(await roster(),assigned);
            await client.query('UPDATE sa_branch_office_locations SET allowed_radius_m=CASE branch_id WHEN 1 THEN 100 ELSE 300 END');
            await initializeSAOfficeLocationModel(client);
            assert.deepEqual(await locations(),before.map((office, index) => ({...office, allowed_radius_m:index === 0 ? 100 : 300})));
            assert.deepEqual(await roster(),assigned);
        } finally {
            await client.query('ROLLBACK');
            client.release();
        }
    });

    await t.test('office geofences apply only to explicitly assigned accounts in their current branch', async () => {
        const route = '/sa-office-location-settings';
        const settings = { companyId:company.id, latitude:0, longitude:0 };
        const branchRoute = `${route}/${branch.id}`;
        const siblingRoute = `${route}/${otherBranch.id}`;
        const office = endpoint => expect(200,`${endpoint}?companyId=${company.id}`,admin);
        const checkIn = (status, actor, payload = {}, day = activeDate) => expect(status,'/attendance/check-in',actor,'POST',{
            employeeId:actor.code,todayDate:day,locationData:'Fixture office',deviceInfo:'Fixture', ...payload
        });
        const gps = meters => ({latitude:meters * 180 / (6371000 * Math.PI),longitude:0,accuracy:8});

        await expect(401,route);
        await expect(403,route,staff);
        await expect(403,branchRoute,staff,'PUT',settings);
        await expect(403,`${branchRoute}/disable`,hr,'PATCH',{companyId:company.id});
        const branches = await expect(200,`${route}?companyId=${company.id}`,admin);
        assert.deepEqual(new Set(branches.map(row=>row.branch_id)),new Set([branch.id,otherBranch.id]));
        const unconfigured = await office(branchRoute);
        assert.equal(unconfigured.latitude,null);
        assert.equal(unconfigured.allowed_radius_m,200);
        const unrelatedCompany = await seed("SELECT id FROM sa_company_profiles WHERE id<>$1 ORDER BY id LIMIT 1",[company.id]);
        await expect(404,`${branchRoute}?companyId=${unrelatedCompany.id}`,admin);
        await expect(404,branchRoute,admin,'PUT',{...settings,companyId:unrelatedCompany.id});
        await expect(400,branchRoute,admin,'PUT',{...settings,latitude:' '});

        const precision = await expect(200,branchRoute,admin,'PUT',{...settings,latitude:13.123456789});
        assert.equal(precision.latitude,13.123456789);
        assert.equal(precision.allowed_radius_m,200);
        for (const invalid of [null,'','nonnumeric',0,-100,5000.01]) {
            await expect(400,branchRoute,admin,'PUT',{...settings,allowed_radius_m:invalid});
        }
        assert.equal((await office(branchRoute)).latitude,precision.latitude);
        await expect(200,branchRoute,admin,'PUT',settings);
        assert.equal((await office(branchRoute)).allowed_radius_m,200);
        assert.equal((await office(branchRoute)).assigned_count,0);
        assert.equal((await office(siblingRoute)).is_enabled,false);
        assert.equal(Number((await seed('SELECT count(*) AS count FROM sa_branch_office_locations WHERE branch_id=$1',[branch.id])).count),1);
        assert.equal((await seed('SELECT updated_by FROM sa_branch_office_locations WHERE branch_id=$1',[branch.id])).updated_by,admin.id);

        // A fixed fixture without hours isolates the geofence from the real-time shift cutoff.
        const shiftName = `Office Fixture ${suffix}`;
        await db.query("INSERT INTO sa_work_shifts(company_id,shift_name,shift_type,status) VALUES($1,$2,'Fixed','Active')",[company.id,shiftName]);
        const remote = await employee(`WFH-${suffix}`,branch);
        const unrestricted = await employee(`FREE-${suffix}`,branch);
        await db.query('UPDATE sa_employees SET shift=$1 WHERE id=ANY($2)',[shiftName,[staff.id,outside.id,remote.id,unrestricted.id]]);
        await db.query("UPDATE sa_employees SET location='WFH' WHERE id=$1",[remote.id]);
        const day = addDays(activeDate,-10);
        assert.ok(!Object.hasOwn(await checkIn(201,staff,{},addDays(day,-3)),'officeVerification'));
        const identity = (user_role, { id }) => ({ user_role, user_id:id });
        const selections = [identity('employee',staff),identity('employee',remote),identity('hr',hr),
            identity('coordinator',coord),identity('coordinator',head),identity('manager',manager)];
        const assigned = await expect(200,branchRoute,admin,'PUT',{...settings,assignments:[...selections,selections[0]]});
        assert.equal(assigned.assigned_count,6);
        assert.equal(assigned.eligible_users.some(row=>row.code===outside.code),false);
        assert.equal(assigned.assigned_users.find(row=>row.user_role==='manager').attendance_supported,false);
        assert.equal(assigned.assigned_users.find(row=>row.code===head.code).coordinator_level,'Coordinator Head');
        assert.ok(assigned.assigned_users.every(row=>row.assigned_at));
        await expect(400,branchRoute,admin,'PUT',{...settings,latitude:34,assignments:[identity('employee',outside)]});
        const afterError = await office(branchRoute);
        assert.equal(afterError.latitude,0);
        assert.deepEqual(afterError.assigned_users,assigned.assigned_users);

        const narrow = await expect(200,branchRoute,admin,'PUT',{...settings,allowed_radius_m:100});
        assert.equal(narrow.allowed_radius_m,100);
        assert.deepEqual(narrow.assigned_users,assigned.assigned_users);
        const listed = await expect(200,`${route}?companyId=${company.id}`,admin);
        assert.equal(listed.find(row=>row.branch_id===branch.id).allowed_radius_m,100);
        await assert.rejects(db.query('UPDATE sa_branch_office_locations SET allowed_radius_m=5001 WHERE branch_id=$1',[branch.id]),
            { code:'23514' });

        const oldCheckout = await seed("INSERT INTO emp_attendance(employee_id,date,clock_in,status) VALUES($1,$2,CURRENT_TIMESTAMP,'Present') RETURNING id",
            [staff.code,addDays(day,-1)]);

        assert.equal((await checkIn(422,staff)).code,'OFFICE_LOCATION_REQUIRED');
        assert.equal((await checkIn(422,staff,{latitude:91,longitude:0,accuracy:8})).code,'OFFICE_LOCATION_REQUIRED');
        assert.equal((await checkIn(422,staff,{...gps(0),accuracy:151})).code,'OFFICE_LOW_ACCURACY');
        const outsideRadius = await checkIn(422,staff,{...gps(101),companyId:unrelatedCompany.id,branchId:otherBranch.id,distanceM:0,allowed_radius_m:5000},day);
        assert.equal(outsideRadius.code,'OFFICE_OUTSIDE_RADIUS');
        assert.equal(outsideRadius.distanceM,101);
        assert.equal(outsideRadius.allowedRadiusM,100);
        assert.equal(outsideRadius.message,'You must be within 100 metres of your assigned office location to check in.');
        assert.equal((await seed('SELECT clock_out FROM emp_attendance WHERE id=$1',[oldCheckout.id])).clock_out,null);
        assert.equal(await seed('SELECT id FROM emp_attendance WHERE employee_id=$1 AND date=$2',[staff.code,day]),undefined);
        await checkIn(403,staff,{employeeId:outside.code,...gps(0)},day);
        assert.equal((await checkIn(422,remote,gps(101),day)).code,'OFFICE_OUTSIDE_RADIUS');

        const boundary = await checkIn(201,staff,gps(100),day);
        assert.equal(boundary.officeVerification.allowedRadiusM,100);
        assert.equal(boundary.record.employee_id,staff.code);
        const checkout = await expect(200,'/attendance/check-out',staff,'PUT',{
            employeeId:staff.code,todayDate:day,eodUpdate:'Completed fixture shift',locationData:'Outside fixture office',...gps(300)
        });
        assert.ok(checkout.record.clock_out);
        for (const actor of [outside,unrestricted]) {
            assert.ok(!Object.hasOwn(await checkIn(201,actor,{},day),'officeVerification'));
        }
        const widened = await expect(200,branchRoute,admin,'PUT',{...settings,allowed_radius_m:300,assignments:selections});
        assert.equal((await office(branchRoute)).allowed_radius_m,300);
        assert.deepEqual(widened.assigned_users,assigned.assigned_users);
        const hrCheckIn = (status, payload) => expect(status,'/hr-attendance/check-in',hr,'POST',{todayDate:day,...payload});
        assert.equal((await hrCheckIn(422,gps(301))).code,'OFFICE_OUTSIDE_RADIUS');
        assert.equal((await hrCheckIn(201,gps(250))).officeVerification.allowedRadiusM,300);

        const coordinatorCheckIn = (status, actor, payload) => expect(status,'/coordinator-attendance/check-in',actor,'POST',
            {coordinatorId:actor.code,todayDate:day,lateReason:'Fixture',...payload});
        await coordinatorCheckIn(403,coord,{coordinatorId:head.code,...gps(0)});
        for (const actor of [head,coord]) {
            assert.equal((await coordinatorCheckIn(422,actor,{})).code,'OFFICE_LOCATION_REQUIRED');
            assert.equal((await coordinatorCheckIn(422,actor,gps(301))).code,'OFFICE_OUTSIDE_RADIUS');
            assert.equal(await seed('SELECT id FROM coord_attendance WHERE coordinator_id=$1 AND date=$2',[actor.code,day]),undefined);
            assert.equal((await coordinatorCheckIn(201,actor,gps(300))).officeVerification.allowedRadiusM,300);
        }

        // The legacy Coordinator dashboard writes employee attendance only for a linked account.
        const linked = await employee(coord.code,branch);
        await db.query('UPDATE sa_employees SET email=$1,shift=$2 WHERE id=$3',[coord.email,shiftName,linked.id]);
        assert.equal((await checkIn(422,coord,gps(301),day)).code,'OFFICE_OUTSIDE_RADIUS');
        assert.equal(await seed('SELECT id FROM emp_attendance WHERE employee_id=$1 AND date=$2',[coord.code,day]),undefined);
        assert.equal((await checkIn(201,coord,gps(300),day)).officeVerification.allowedRadiusM,300);

        await expect(200,siblingRoute,admin,'PUT',{...settings,latitude:1,longitude:1});
        const disabled = await expect(200,`${branchRoute}/disable`,admin,'PATCH',{companyId:company.id});
        assert.deepEqual([disabled.is_enabled,disabled.latitude,disabled.longitude,disabled.allowed_radius_m],[false,0,0,300]);
        assert.deepEqual((await office(branchRoute)).assigned_users,assigned.assigned_users);
        assert.equal((await office(siblingRoute)).is_enabled,true);
        assert.ok(!Object.hasOwn(await checkIn(201,staff,{},addDays(day,1)),'officeVerification'));

        const reenabled = await expect(200,branchRoute,admin,'PUT',settings);
        assert.equal(reenabled.is_enabled,true);
        assert.equal(reenabled.allowed_radius_m,300);
        assert.equal(reenabled.assigned_count,6);
        assert.equal((await checkIn(422,staff,{},addDays(day,2))).code,'OFFICE_LOCATION_REQUIRED');
        const withoutRemote = selections.filter(row => row !== selections[1]);
        const removed = await expect(200,branchRoute,admin,'PUT',{...settings,assignments:withoutRemote});
        assert.equal(removed.assigned_count,5);
        assert.ok(!Object.hasOwn(await checkIn(201,remote,{},day),'officeVerification'));

        await db.query('UPDATE sa_employees SET branch=$1 WHERE id=$2',[otherBranch.branch_name,staff.id]);
        assert.equal((await office(branchRoute)).assigned_count,4);
        assert.ok(!Object.hasOwn(await checkIn(201,staff,{},addDays(day,2)),'officeVerification'));
        const reassigned = await expect(200,siblingRoute,admin,'PUT',{...settings,assignments:[identity('employee',staff)]});
        assert.equal(reassigned.assigned_count,1);
        assert.equal((await checkIn(422,staff,{},addDays(day,3))).code,'OFFICE_LOCATION_REQUIRED');
        const cleared = await expect(200,siblingRoute,admin,'PUT',{...settings,latitude:1,longitude:1,allowed_radius_m:100,assignments:[]});
        assert.equal(cleared.assigned_count,0);
        assert.ok(!Object.hasOwn(await checkIn(201,staff,{},addDays(day,3)),'officeVerification'));

    });

});
