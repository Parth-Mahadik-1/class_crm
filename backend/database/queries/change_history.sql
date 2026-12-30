-- View change history audit trail (read-only).

SELECT
    ch.id,
    ch.entity_type,
    ch.entity_id,
    ch.action,
    ch.old_values,
    ch.new_values,
    u.login_id AS changed_by_login_id,
    ap.full_name AS changed_by_name,
    ch.changed_at
FROM change_history AS ch
LEFT JOIN users AS u ON u.id = ch.changed_by
LEFT JOIN admin_profiles AS ap ON ap.user_id = u.id
ORDER BY ch.changed_at DESC;
