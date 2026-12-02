// Attendance writers cast CURRENT_TIMESTAMP to timestamp without time zone using the database session zone.
export const attendancePunchFields = (alias, zoneParam) => `
    ${alias}.date::text AS work_date,
    ${zoneParam}::text AS work_time_zone,
    CASE WHEN isfinite(${alias}.clock_in)
        THEN ${alias}.clock_in AT TIME ZONE current_setting('TimeZone') END AS punch_in,
    CASE WHEN isfinite(${alias}.clock_out)
        AND (${alias}.clock_in IS NULL OR ${alias}.clock_out >= ${alias}.clock_in)
        AND ${alias}.total_hours IS DISTINCT FROM 'Missed Checkout'
        THEN ${alias}.clock_out AT TIME ZONE current_setting('TimeZone') END AS punch_out`;
