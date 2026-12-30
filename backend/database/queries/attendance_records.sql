-- View individual student attendance records with session and batch metadata (read-only).

SELECT
    ar.id,
    cs.session_date,
    cs.label AS session_label,
    std.name AS standard_name,
    b.name AS batch_name,
    s.student_code,
    s.full_name AS student_name,
    ar.status,
    marker.login_id AS marked_by_login_id,
    ar.marked_at
FROM attendance_records AS ar
INNER JOIN class_sessions AS cs ON cs.id = ar.session_id
INNER JOIN batches AS b ON b.id = cs.batch_id
INNER JOIN standards AS std ON std.id = b.standard_id
INNER JOIN students AS s ON s.id = ar.student_id
LEFT JOIN users AS marker ON marker.id = ar.marked_by
ORDER BY cs.session_date DESC, s.student_code ASC;
