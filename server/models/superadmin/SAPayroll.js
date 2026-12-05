import pool from '../../config/db.js';

export default async function initializeSAPayrollModel() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS sa_payroll_runs (
            id SERIAL PRIMARY KEY,
            period DATE NOT NULL CHECK (EXTRACT(DAY FROM period)=1),
            scope JSONB NOT NULL,
            employee_ids INTEGER[] NOT NULL,
            preview JSONB NOT NULL,
            fingerprint TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Finalized')),
            created_by INTEGER REFERENCES sa_superadmins(id) ON DELETE SET NULL,
            finalized_by INTEGER REFERENCES sa_superadmins(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            finalized_at TIMESTAMPTZ
        );
        CREATE INDEX IF NOT EXISTS sa_payroll_runs_period_idx ON sa_payroll_runs(period,status,id);
        CREATE UNIQUE INDEX IF NOT EXISTS sa_payroll_draft_review_idx ON sa_payroll_runs(created_by,fingerprint) WHERE status='Draft';
        CREATE TABLE IF NOT EXISTS sa_payroll_records (
            id SERIAL PRIMARY KEY,
            run_id INTEGER NOT NULL REFERENCES sa_payroll_runs(id) ON DELETE RESTRICT,
            employee_account_id INTEGER NOT NULL,
            period DATE NOT NULL CHECK (EXTRACT(DAY FROM period)=1),
            snapshot JSONB NOT NULL,
            sent_at TIMESTAMPTZ,
            UNIQUE (employee_account_id,period)
        );
        CREATE INDEX IF NOT EXISTS sa_payroll_records_run_idx ON sa_payroll_records(run_id,id);
        CREATE INDEX IF NOT EXISTS sa_payroll_records_period_idx ON sa_payroll_records(period,id);
    `);
}
