-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE staff (
	id CHAR(32) NOT NULL, 
	user_id CHAR(32) NOT NULL, 
	staff_code VARCHAR(30) NOT NULL, 
	full_name VARCHAR(120) NOT NULL, 
	date_of_birth DATE, 
	gender VARCHAR(20), 
	contact_number VARCHAR(30) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	address TEXT, 
	designation VARCHAR(100), 
	created_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	updated_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_staff_gender CHECK (gender IS NULL OR gender IN ('male', 'female', 'other')), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	UNIQUE (staff_code), 
	UNIQUE (user_id)
);
