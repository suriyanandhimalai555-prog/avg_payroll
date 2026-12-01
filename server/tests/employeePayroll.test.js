import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateEmployeePayroll, payrollPeriods } from '../services/employeePayrollService.js';

const [december, november] = payrollPeriods(2, '2026-12-04');
const employee = { basic_salary: 20000, hra: 5000, pt: 200, leaves: 100 };

test('approved leave respects payroll periods, punches, holidays and week offs', () => {
    const inputs = {
        punches: new Set(['2026-12-02']),
        holidays: new Set(['2026-12-01']),
        leave: [
            { from_date: '2026-11-29', to_date: '2026-12-03', paid_status: 'Unpaid' },
            { from_date: '2026-12-04', to_date: '2026-12-04', paid_status: 'Paid' }
        ]
    };
    const current = calculateEmployeePayroll(employee, december, inputs, '2026-12-04');
    assert.equal(current.paidLeaveDays, 1);
    assert.equal(current.unpaidLeaveDays, 1);
    assert.equal(current.holidayDays, 1);
    assert.equal(current.presentDays, 1);
    assert.equal(current.absentDays, 0);
    assert.equal(current.grossSalary, 25000);
    assert.equal(current.deductions.unpaidLeaveDeduction, current.dailyRate);
    assert.equal(current.totalDeductions, current.dailyRate + 300);
    const previous = calculateEmployeePayroll(employee, november, inputs, '2026-12-04');
    assert.equal(previous.unpaidLeaveDays, 1, 'Sunday is skipped and Monday is charged in November');
    assert.equal(previous.paidLeaveDays, 0);
});

test('existing shift grace is applied once and historical unknown leave stays unassigned', () => {
    const inputs = {
        punches: new Set(),
        holidays: new Set(),
        leave: [
            { from_date: '2026-12-02', to_date: '2026-12-02', paid_status: 'Unpaid' },
            { from_date: '2026-12-03', to_date: '2026-12-03', paid_status: null }
        ]
    };
    const current = calculateEmployeePayroll({ ...employee, shift: 'Flexible' }, december, inputs, '2026-12-03');
    assert.equal(current.absentDays, 1);
    assert.equal(current.unpaidLeaveDays, 1);
    assert.equal(current.unclassifiedLeaveDays, 1);
    assert.equal(current.forgivenDays, 2);
    assert.equal(current.deductibleMissingDays, 0);
    assert.equal(current.deductions.absenceDeduction, 0);
    assert.equal(current.deductions.unpaidLeaveDeduction, 0);
});
