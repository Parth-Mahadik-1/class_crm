-- View all student accounts with standard, batch, and login metadata (read-only).

SELECT
    s.id,
    s.student_code,
    s.full_name,
    u.login_id,
    std.name AS standard_name,
    b.name AS batch_name,
    s.contact_number,
    s.email,
    s.date_of_birth,
    s.gender,
    s.address,
    u.is_active,
    u.must_change_password,
    s.created_at,
    s.updated_at
FROM students AS s
INNER JOIN users AS u ON u.id = s.user_id
INNER JOIN standards AS std ON std.id = s.standard_id
INNER JOIN batches AS b ON b.id = s.batch_id
ORDER BY s.created_at DESC, s.student_code ASC;
