import pool from '../../config/db.js';

export const salaryColumns = {
    ctc: 'ctc', monthly_salary: 'monthlySalary', basic_salary: 'basic', hra: 'hra',
    conveyance: 'conveyance', medical: 'medical', special_allowance: 'specialAllowance', other_allowances: 'otherAllowances',
    epf: 'epf', esi: 'esi', health_insurance: 'healthInsurance', pt: 'pt', tds: 'tds', leaves: 'leaves'
};

export default async function initializeSAEmployeeSalaryVersionModel() {
    const columns = Object.keys(salaryColumns).map(column => column + ' NUMERIC NOT NULL CHECK (' + column + ' >= 0)').join(',\n');
    await pool.query(`
        CREATE TABLE IF NOT EXISTS sa_employee_salary_versions (
            id SERIAL PRIMARY KEY,
            employee_id INTEGER NOT NULL REFERENCES sa_employees(id) ON DELETE CASCADE,
            effective_month DATE NOT NULL CHECK (EXTRACT(DAY FROM effective_month)=1),
            source TEXT NOT NULL CHECK (source IN ('Baseline','Revision')),
            created_by INTEGER REFERENCES sa_superadmins(id) ON DELETE SET NULL,
            author_name TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            ${columns}
        );
        CREATE UNIQUE INDEX IF NOT EXISTS sa_employee_salary_baseline_idx
            ON sa_employee_salary_versions(employee_id) WHERE source='Baseline';
        CREATE UNIQUE INDEX IF NOT EXISTS sa_employee_salary_revision_month_idx
            ON sa_employee_salary_versions(employee_id,effective_month) WHERE source='Revision';
        CREATE INDEX IF NOT EXISTS sa_employee_salary_effective_idx
            ON sa_employee_salary_versions(employee_id,effective_month DESC,id DESC);
    `);
}
