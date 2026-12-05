import pool from '../config/db.js';
import { applySalaryVersion, applicableSalaryVersions, salaryVersionDetails } from './employeeSalaryVersionService.js';
import { calculateEmployeePayroll, payrollInputs } from './employeePayrollService.js';

export async function liveEmployeePayroll(employees, period, today) {
    if (!employees.length) return [];
    const [versions, inputs] = await Promise.all([
        applicableSalaryVersions(pool, employees.map(employee => employee.id), period.firstDay),
        payrollInputs(employees, [period])
    ]);
    return employees.map(employee => {
        const version = versions.get(employee.id);
        return {
            ...calculateEmployeePayroll(applySalaryVersion(employee, version), period, inputs.get(employee.employee_id), today, employee.joining_date_key),
            salaryVersion: salaryVersionDetails(version, period.firstDay),
            period: period.firstDay.slice(0, 7),
            official: false, status: 'Estimate'
        };
    });
}
