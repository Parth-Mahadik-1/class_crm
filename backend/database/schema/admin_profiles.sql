-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE admin_profiles (
	id CHAR(32) NOT NULL, 
	user_id CHAR(32) NOT NULL, 
	full_name VARCHAR(120) NOT NULL, 
	email VARCHAR(255), 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	UNIQUE (user_id)
);
