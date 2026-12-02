import pool from '../../config/db.js';

export default async function initializeSAOfficeLocationModel(db = pool) {
    await db.query(`
        CREATE TABLE IF NOT EXISTS sa_branch_office_locations (
            branch_id INT PRIMARY KEY REFERENCES sa_branches(id) ON DELETE CASCADE,
            latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
            longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
            allowed_radius_m DOUBLE PRECISION NOT NULL CHECK (allowed_radius_m > 0 AND allowed_radius_m <= 5000),
            is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
            created_by INT REFERENCES sa_superadmins(id) ON DELETE SET NULL,
            updated_by INT REFERENCES sa_superadmins(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM pg_constraint WHERE conrelid='sa_branch_office_locations'::regclass
                    AND conname='sa_branch_office_locations_fixed_radius'
            ) OR NOT EXISTS (
                SELECT 1 FROM pg_constraint WHERE conrelid='sa_branch_office_locations'::regclass
                    AND conname='sa_branch_office_locations_allowed_radius_m_check'
            ) THEN
                LOCK TABLE sa_branch_office_locations IN ACCESS EXCLUSIVE MODE;
                ALTER TABLE sa_branch_office_locations
                    DROP CONSTRAINT IF EXISTS sa_branch_office_locations_fixed_radius;

                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint WHERE conrelid='sa_branch_office_locations'::regclass
                        AND conname='sa_branch_office_locations_allowed_radius_m_check'
                ) THEN
                    ALTER TABLE sa_branch_office_locations ADD CONSTRAINT sa_branch_office_locations_allowed_radius_m_check
                        CHECK (allowed_radius_m > 0 AND allowed_radius_m <= 5000);
                END IF;
            END IF;
        END $$;

        CREATE TABLE IF NOT EXISTS sa_office_location_users (
            user_role TEXT NOT NULL CHECK (user_role IN ('employee','hr','manager','coordinator')),
            user_id INT NOT NULL CHECK (user_id > 0),
            branch_id INT NOT NULL REFERENCES sa_branch_office_locations(branch_id) ON DELETE CASCADE,
            assigned_by INT REFERENCES sa_superadmins(id) ON DELETE SET NULL,
            assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (user_role,user_id)
        );
        CREATE INDEX IF NOT EXISTS sa_office_location_users_branch_idx ON sa_office_location_users(branch_id)
    `);
}
