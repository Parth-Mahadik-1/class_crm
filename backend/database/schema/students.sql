-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE students (
	id CHAR(32) NOT NULL, 
	user_id CHAR(32) NOT NULL, 
	student_code VARCHAR(30) NOT NULL, 
	full_name VARCHAR(120) NOT NULL, 
	date_of_birth DATE, 
	gender VARCHAR(20), 
	contact_number VARCHAR(30) NOT NULL, 
	email VARCHAR(255), 
	address TEXT, 
	standard_id CHAR(32) NOT NULL, 
	batch_id CHAR(32) NOT NULL, 
	created_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	updated_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_students_gender CHECK (gender IS NULL OR gender IN ('male', 'female', 'other')), 
	CONSTRAINT fk_students_batch_belongs_to_standard FOREIGN KEY(batch_id, standard_id) REFERENCES batches (id, standard_id) ON DELETE RESTRICT, 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(standard_id) REFERENCES standards (id) ON DELETE RESTRICT, 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	UNIQUE (student_code), 
	UNIQUE (user_id)
);

CREATE INDEX ix_students_batch_id ON students (batch_id);

CREATE INDEX ix_students_standard_id ON students (standard_id);
