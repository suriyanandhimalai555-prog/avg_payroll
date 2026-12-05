import { payrollEmployeeQuery, payrollPeriods } from '../../services/employeePayrollService.js';
import { liveEmployeePayroll } from '../../services/livePayrollService.js';
import { lockedPayslipsForEmployee, oneLockedPayslip } from '../../services/lockedPayrollService.js';
import { applicableSalaryVersions, currentSalaryConfiguration, payrollMonthStart } from '../../services/employeeSalaryVersionService.js';
import { sendOfficialPayslipPDF } from '../../services/payslipPdfService.js';
import { RequestError, sendRequestError } from '../../utils/requestError.js';
import { workDate } from '../../utils/workDate.js';
import pool from '../../config/db.js';

async function ownEmployee(req) {
    if (req.user.role !== 'employee') throw new RequestError(403, 'Employee payroll is available to the account owner.');
    const { rows: [employee] } = await pool.query(payrollEmployeeQuery +
        ' WHERE e.id=$1 AND lower(e.email)=lower($2) AND e.employee_id=$3', [req.user.id, req.user.email, req.params.employeeId]);
    if (!employee) throw new RequestError(403, 'You are not authorized to access this payroll.');
    return employee;
}

export async function getPayrollData(req, res) {
    try {
        const employee = await ownEmployee(req);
        const today = workDate();
        const [current] = payrollPeriods(1, today);
        const currentMonth = current.firstDay.slice(0, 7);
        const requested = req.query.period == null ? currentMonth : payrollMonthStart(req.query.period).slice(0, 7);
        const [history, currentVersions] = await Promise.all([
            lockedPayslipsForEmployee(employee.id),
            applicableSalaryVersions(pool, [employee.id], current.firstDay)
        ]);
        const locked = history.find(item => item.period === requested) || null;
        const currentLocked = history.find(item => item.period === currentMonth) || null;
        const [estimate] = currentLocked || requested !== currentMonth ? [] : await liveEmployeePayroll([employee], current, today);
        const periods = [...new Map([
            ...history.map(record => ({ value: record.period, label: record.monthLabel })),
            ...payrollPeriods(12, today).map(period => ({ value: period.firstDay.slice(0, 7), label: period.monthLabel }))
        ].map(item => [item.value, item])).values()].sort((a, b) => b.value.localeCompare(a.value));
        res.set('Cache-Control', 'no-store').json({
            currentConfiguration: currentSalaryConfiguration(employee, currentVersions.get(employee.id), current.firstDay),
            history, officialPayslip: locked, liveEstimate: estimate || null,
            currentPayroll: locked || estimate || null, selectedPeriod: requested, currentMonth, periods
        });
    } catch (error) {
        sendRequestError(res, error, 'Unable to load employee payroll.');
    }
}

export async function downloadEmployeePayslip(req, res) {
    try {
        const employee = await ownEmployee(req);
        const { record } = await oneLockedPayslip(req.params.id, employee.id);
        sendOfficialPayslipPDF(res, record);
    } catch (error) {
        sendRequestError(res, error, 'Unable to download the official payslip.');
    }
}
