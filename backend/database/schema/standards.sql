-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE standards (
	id CHAR(32) NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	is_active BOOLEAN DEFAULT (1) NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (name)
);

CREATE UNIQUE INDEX uq_standards_name_lower ON standards (lower(name));
