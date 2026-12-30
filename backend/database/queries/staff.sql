-- View all staff accounts with designation and login metadata (read-only).

SELECT
    st.id,
    st.staff_code,
    st.full_name,
    u.login_id,
    st.designation,
    st.contact_number,
    st.email,
    st.date_of_birth,
    st.gender,
    st.address,
    u.is_active,
    u.must_change_password,
    st.created_at,
    st.updated_at
FROM staff AS st
INNER JOIN users AS u ON u.id = st.user_id
ORDER BY st.created_at DESC, st.staff_code ASC;
