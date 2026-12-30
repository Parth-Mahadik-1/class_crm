-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE class_sessions (
	id CHAR(32) NOT NULL, 
	batch_id CHAR(32) NOT NULL, 
	session_date DATE NOT NULL, 
	label VARCHAR(60) NOT NULL, 
	created_by CHAR(32), 
	created_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	updated_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(batch_id) REFERENCES batches (id) ON DELETE RESTRICT, 
	FOREIGN KEY(created_by) REFERENCES users (id) ON DELETE SET NULL, 
	CONSTRAINT uq_class_sessions_batch_date_label UNIQUE (batch_id, session_date, label)
);

CREATE INDEX ix_class_sessions_batch_date ON class_sessions (batch_id, session_date);

CREATE UNIQUE INDEX uq_class_sessions_batch_date_label_lower ON class_sessions (batch_id, session_date, lower(label));
