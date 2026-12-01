import pool from '../../config/db.js';

const initializeEmpLeaveModel = async () => {
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS emp_leave_requests (
            id SERIAL PRIMARY KEY,
            employee_id VARCHAR(50) REFERENCES sa_employees(employee_id) ON DELETE CASCADE,
            leave_type VARCHAR(150) NOT NULL,
            from_date DATE NOT NULL,
            to_date DATE NOT NULL,
            total_days NUMERIC NOT NULL,
            reason TEXT NOT NULL,
            status VARCHAR(50) DEFAULT 'Pending',
            applied_on TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `;

    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        await db.query("SELECT pg_advisory_xact_lock(hashtext('avg-payroll-leave-schema'))");
        await db.query(createTableQuery);
        await db.query(`
            ALTER TABLE emp_leave_requests
                ADD COLUMN IF NOT EXISTS applicant_role VARCHAR(20) NOT NULL DEFAULT 'employee',
                ADD COLUMN IF NOT EXISTS applicant_code VARCHAR(50),
                ADD COLUMN IF NOT EXISTS hr_user_id INT REFERENCES sa_hr_users(id) ON DELETE SET NULL,
                ADD COLUMN IF NOT EXISTS manager_user_id INT REFERENCES sa_managers(id) ON DELETE SET NULL,
                ADD COLUMN IF NOT EXISTS coordinator_user_id INT REFERENCES sa_coordinators(id) ON DELETE SET NULL,
                ADD COLUMN IF NOT EXISTS leave_policy_id INT REFERENCES sa_leave_policies(id) ON DELETE SET NULL,
                ADD COLUMN IF NOT EXISTS paid_status VARCHAR(12),
                ADD COLUMN IF NOT EXISTS reviewed_by INT REFERENCES sa_superadmins(id) ON DELETE SET NULL,
                ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
                ADD COLUMN IF NOT EXISTS review_remarks TEXT,
                ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;

            CREATE INDEX IF NOT EXISTS emp_leave_employee_dates ON emp_leave_requests(employee_id, from_date, to_date);
            CREATE INDEX IF NOT EXISTS emp_leave_hr_dates ON emp_leave_requests(hr_user_id, from_date, to_date) WHERE hr_user_id IS NOT NULL;
            CREATE INDEX IF NOT EXISTS emp_leave_manager_dates ON emp_leave_requests(manager_user_id, from_date, to_date) WHERE manager_user_id IS NOT NULL;
            CREATE INDEX IF NOT EXISTS emp_leave_coord_dates ON emp_leave_requests(coordinator_user_id, from_date, to_date) WHERE coordinator_user_id IS NOT NULL;
        `);
        await db.query('COMMIT');
    } catch (error) {
        await db.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        db.release();
    }
};

export default initializeEmpLeaveModel;
