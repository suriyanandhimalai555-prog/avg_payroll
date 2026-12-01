import { calculateEmployeePayroll, payrollEmployeeQuery, payrollInputs, payrollPeriods } from '../../services/employeePayrollService.js';
import { workDate } from '../../utils/workDate.js';
import pool from '../../config/db.js';

const canAccessEmployeePayroll = async (req, employeeId) => {
    if (['hr', 'superadmin'].includes(req.user.role)) return true;
    if (!['employee', 'manager'].includes(req.user.role)) return false;

    let table = req.user.role === 'employee' ? 'sa_employees' : 'sa_managers';
    let idColumn = req.user.role === 'employee' ? 'employee_id' : 'manager_id';

    try {
        const result = await pool.query(`SELECT ${idColumn} as auth_id FROM ${table} WHERE LOWER(email) = LOWER($1) LIMIT 1`, [req.user.email]);
        return result.rows.length > 0 && String(result.rows[0].auth_id) === String(employeeId);
    } catch (e) {
        return false;
    }
};

export const getPayrollData = async (req, res) => {
    try {
        const { employeeId } = req.params;

        if (!req.user) return res.status(401).json({ message: 'Authentication required.' });

        const allowed = await canAccessEmployeePayroll(req, employeeId);
        if (!allowed) return res.status(403).json({ message: 'You are not authorized to access this payroll.' });

        const { rows: [employee] } = await pool.query(`${payrollEmployeeQuery} WHERE e.employee_id=$1 LIMIT 1`, [employeeId]);
        if (!employee) return res.status(404).json({ message: 'Employee not found.' });

        const today = workDate();
        const periods = payrollPeriods(4, today);
        const inputs = await payrollInputs([employee], periods);
        const history = periods.map(period => calculateEmployeePayroll(employee, period, inputs.get(employeeId), today));

        res.status(200).json({
            currentPayroll: history[0],
            history
        });

    } catch (error) {
        console.error('Payroll Calculation Error:', error);
        res.status(500).json({ message: 'Server error generating payroll.' });
    }
};