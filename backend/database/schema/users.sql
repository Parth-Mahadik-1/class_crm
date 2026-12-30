-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE users (
	id CHAR(32) NOT NULL, 
	login_id VARCHAR(100) NOT NULL, 
	password_hash VARCHAR(255) NOT NULL, 
	role VARCHAR(20) NOT NULL, 
	is_active BOOLEAN DEFAULT (1) NOT NULL, 
	must_change_password BOOLEAN DEFAULT (1) NOT NULL, 
	token_version INTEGER DEFAULT '1' NOT NULL, 
	created_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	updated_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_users_role CHECK (role IN ('admin', 'student', 'staff'))
);

CREATE INDEX ix_users_role ON users (role);

CREATE UNIQUE INDEX uq_users_login_id_lower ON users (lower(login_id));
