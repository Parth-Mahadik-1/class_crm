-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE batches (
	id CHAR(32) NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	standard_id CHAR(32) NOT NULL, 
	is_active BOOLEAN DEFAULT (1) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(standard_id) REFERENCES standards (id) ON DELETE RESTRICT, 
	CONSTRAINT uq_batches_id_standard_id UNIQUE (id, standard_id), 
	CONSTRAINT uq_batches_standard_name UNIQUE (standard_id, name)
);

CREATE INDEX ix_batches_standard_id ON batches (standard_id);

CREATE UNIQUE INDEX uq_batches_standard_name_lower ON batches (standard_id, lower(name));
