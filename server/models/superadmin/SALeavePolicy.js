import pool from '../../config/db.js';

const initializeSALeavePolicyModel = async () => {
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS sa_leave_policies (
            id SERIAL PRIMARY KEY,
            company_id INT REFERENCES sa_company_profiles(id) ON DELETE CASCADE,
            branch_id INT REFERENCES sa_branches(id) ON DELETE CASCADE,
            work_shift_id INT CONSTRAINT sa_leave_policies_work_shift_fk REFERENCES sa_work_shifts(id),
            casual_leave INT DEFAULT 0,
            sick_leave INT DEFAULT 0,
            carry_forward_status VARCHAR(50) DEFAULT 'Disabled',
            max_carry_forward INT DEFAULT 0,
            maximum_leave_per_month INT DEFAULT 0,
            approval_workflow VARCHAR(255) DEFAULT 'Employee -> Superadmin -> Approved',
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `;

    const alterColumns = [
        "ADD COLUMN IF NOT EXISTS company_id INT REFERENCES sa_company_profiles(id) ON DELETE CASCADE",
        "ADD COLUMN IF NOT EXISTS branch_id INT REFERENCES sa_branches(id) ON DELETE CASCADE",
        "ADD COLUMN IF NOT EXISTS work_shift_id INT CONSTRAINT sa_leave_policies_work_shift_fk REFERENCES sa_work_shifts(id)",
        "ADD COLUMN IF NOT EXISTS casual_leave INT DEFAULT 0",
        "ADD COLUMN IF NOT EXISTS sick_leave INT DEFAULT 0",
        "ADD COLUMN IF NOT EXISTS carry_forward_status VARCHAR(50) DEFAULT 'Disabled'",
        "ADD COLUMN IF NOT EXISTS max_carry_forward INT DEFAULT 0",
        "ADD COLUMN IF NOT EXISTS maximum_leave_per_month INT DEFAULT 0",
        "ADD COLUMN IF NOT EXISTS approval_workflow VARCHAR(255) DEFAULT 'Employee -> Superadmin -> Approved'",
        "ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
        "ALTER COLUMN approval_workflow TYPE VARCHAR(255)",
        "ALTER COLUMN carry_forward_status TYPE VARCHAR(50)"
    ];


    await pool.query(createTableQuery);
    for (const alteration of alterColumns) {
        await pool.query(`ALTER TABLE sa_leave_policies ${alteration};`);
    }
    await pool.query(`CREATE INDEX IF NOT EXISTS sa_leave_policies_work_shift_idx
        ON sa_leave_policies(work_shift_id) WHERE work_shift_id IS NOT NULL`);
};

export default initializeSALeavePolicyModel;
