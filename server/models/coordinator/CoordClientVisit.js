import pool from '../../config/db.js';

let initPromise = null;

const initializeCoordClientVisitModel = async () => {
    if (initPromise) return initPromise;

    const query = `
        CREATE TABLE IF NOT EXISTS coord_client_visits (
            id SERIAL PRIMARY KEY,
            coordinator_id VARCHAR(50) NOT NULL,
            coordinator_level VARCHAR(50),
            client_name VARCHAR(255) NOT NULL,
            contact_person VARCHAR(255),
            contact_phone VARCHAR(50),
            meeting_purpose TEXT NOT NULL,
            remarks TEXT,
            location_address TEXT,
            latitude DOUBLE PRECISION,
            longitude DOUBLE PRECISION,
            visit_photo TEXT,
            visit_photos JSONB DEFAULT '[]'::jsonb,
            visited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS coordinator_level VARCHAR(50);
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS contact_person VARCHAR(255);
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(50);
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS meeting_purpose TEXT;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS remarks TEXT;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS location_address TEXT;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS visit_photo TEXT;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS visit_photos JSONB DEFAULT '[]'::jsonb;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS visited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        ALTER TABLE coord_client_visits ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'coord_client_visits' AND column_name = 'visit_date'
            ) THEN
                ALTER TABLE coord_client_visits ALTER COLUMN visit_date DROP NOT NULL;
            END IF;

            IF EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_name = 'coord_client_visits' AND column_name = 'purpose'
            ) THEN
                ALTER TABLE coord_client_visits ALTER COLUMN purpose DROP NOT NULL;
            END IF;
        END $$;

        CREATE INDEX IF NOT EXISTS idx_coord_client_visits_coord_visited
        ON coord_client_visits(coordinator_id, visited_at DESC);
    `;

    initPromise = pool.query(query)
        .then(() => {
            console.log('CoordClientVisit table checked/updated successfully.');
        })
        .catch((error) => {
            initPromise = null;
            console.error('Error initializing CoordClientVisit table:', error);
            throw error;
        });

    return initPromise;
};

export default initializeCoordClientVisitModel;