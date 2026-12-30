-- View all standards and batches with assigned student counts.

SELECT
    std.id AS standard_id,
    std.name AS standard_name,
    std.is_active AS standard_active,
    b.id AS batch_id,
    b.name AS batch_name,
    b.is_active AS batch_active,
    COUNT(s.id) AS student_count
FROM standards AS std
LEFT JOIN batches AS b ON b.standard_id = std.id
LEFT JOIN students AS s ON s.batch_id = b.id
GROUP BY std.id, std.name, std.is_active, b.id, b.name, b.is_active
ORDER BY LOWER(std.name) ASC, LOWER(b.name) ASC;
