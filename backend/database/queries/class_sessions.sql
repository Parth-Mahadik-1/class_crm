-- View attendance sessions with batch, standard, and status counts (read-only).

SELECT
    cs.id,
    cs.session_date,
    cs.label,
    std.name AS standard_name,
    b.name AS batch_name,
    u.login_id AS created_by_login_id,
    COUNT(ar.id) AS total_marked,
    SUM(CASE WHEN ar.status = 'present' THEN 1 ELSE 0 END) AS present_count,
    SUM(CASE WHEN ar.status = 'absent' THEN 1 ELSE 0 END) AS absent_count,
    SUM(CASE WHEN ar.status = 'late' THEN 1 ELSE 0 END) AS late_count,
    cs.created_at,
    cs.updated_at
FROM class_sessions AS cs
INNER JOIN batches AS b ON b.id = cs.batch_id
INNER JOIN standards AS std ON std.id = b.standard_id
LEFT JOIN users AS u ON u.id = cs.created_by
LEFT JOIN attendance_records AS ar ON ar.session_id = cs.id
GROUP BY
    cs.id,
    cs.session_date,
    cs.label,
    std.name,
    b.name,
    u.login_id,
    cs.created_at,
    cs.updated_at
ORDER BY cs.session_date DESC, cs.updated_at DESC;
