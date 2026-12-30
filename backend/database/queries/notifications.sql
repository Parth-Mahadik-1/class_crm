-- Inspect recent in-app notifications per user (read-only)
SELECT
    n.id,
    u.login_id,
    u.role,
    n.title,
    n.message,
    n.created_at,
    n.read_at
FROM notifications n
JOIN users u ON u.id = n.user_id
ORDER BY n.created_at DESC
LIMIT 100;
