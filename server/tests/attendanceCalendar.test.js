import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attendanceDays, dateAtWork, historyDays, moveMonth } from '../../client/src/components/attendance/attendanceDays.js';

const day = value => `2026-06-${String(value).padStart(2,'0')}`;
const punch = (id, date, status, clock_in, clock_out, total_hours) => ({
    id, date, status, clock_in, clock_out, punch_in:clock_in, punch_out:clock_out, total_hours
});
const approved = (date, paid_status) => ({
    status:'Approved',from_date:date,to_date:date,paid_status,leave_type:'Casual Leave'
});

test('attendance calendar and monthly reports use the same dated status records', () => {
    const fixture = {
        role:'employee',today:day(20),joining:day(2),
        history:[
            punch(1,day(2),'Absent'), punch(2,day(3),'Present','2026-06-03T07:00:00Z','2026-06-03T11:00:00Z','04:00 Hrs'),
            punch(3,day(9),'Half Day Absent'), punch(4,day(10),'Half Day Absent (Pending Approval)'),
            punch(5,day(22),'Absent'), punch(6,day(1),'Absent')
        ],
        holidays:[{holiday_date:day(8),holiday_name:'Company holiday',status:'Active',type:'Festival'}],
        leaves:[approved(day(4),'Paid'),approved(day(5),'Unpaid'),approved(day(6),null),
            {...approved(day(11),'Paid'),status:'Pending'}]
    };
    const days = attendanceDays(fixture,day(1),day(30));
    const expected = {1:'—',2:'A',3:'P',4:'PL',5:'UL',6:'L',7:'WO',8:'H',9:'HD',10:'PA',11:'—',22:'—'};
    for (const [index,code] of Object.entries(expected)) assert.equal(days[index-1].code,code);
    assert.equal(days[0].joined,false);
    const report = historyDays(fixture,'monthly',day(1),'All');
    assert.deepEqual(report.map(({date,code}) => [date,code]),
        days.slice(1,20).reverse().map(({date,code}) => [date,code]));
});

test('overnight sessions retain their workday, valid checkout, and stored duration', () => {
    const history = [
        punch(1,day(2),'Present','2026-06-02T17:00:00Z','2026-06-03T00:30:00Z','07:30 Hrs'),
        punch(2,day(2),'Present','2026-06-03T00:45:00Z',null,'Missed Checkout'),
        punch(3,day(2),'Present','2026-06-03T00:50:00Z',null,'In Progress')
    ];
    const fixture = {role:'employee',today:day(3),joining:day(1),history,holidays:[],leaves:[]};
    const [record,next] = attendanceDays(fixture,day(2),day(3));
    assert.equal(record.first_clock_in,'2026-06-02T17:00:00Z');
    assert.equal(record.last_clock_out,'2026-06-03T00:30:00Z');
    assert.equal(record.total_hours_sum,'07:30 Hrs');
    assert.equal(record.is_working,true);
    assert.equal(next.first_clock_in,null);
    assert.equal(dateAtWork(new Date('2026-06-02T23:30:00Z'),'Asia/Kolkata'),day(3));
    assert.equal(moveMonth('2026-01-31',-1),'2025-12-01');
});
