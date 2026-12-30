-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE attendance_records (
	id CHAR(32) NOT NULL, 
	session_id CHAR(32) NOT NULL, 
	student_id CHAR(32) NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	marked_by CHAR(32), 
	marked_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_attendance_records_status CHECK (status IN ('present', 'absent', 'late')), 
	FOREIGN KEY(marked_by) REFERENCES users (id) ON DELETE SET NULL, 
	FOREIGN KEY(session_id) REFERENCES class_sessions (id) ON DELETE CASCADE, 
	FOREIGN KEY(student_id) REFERENCES students (id) ON DELETE CASCADE, 
	CONSTRAINT uq_attendance_records_session_student UNIQUE (session_id, student_id)
);

CREATE INDEX ix_attendance_records_student_session ON attendance_records (student_id, session_id);
