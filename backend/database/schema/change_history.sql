-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE "change_history" (
	id CHAR(32) NOT NULL, 
	entity_type VARCHAR(30) NOT NULL, 
	entity_id CHAR(32) NOT NULL, 
	action VARCHAR(30) NOT NULL, 
	old_values JSON, 
	new_values JSON, 
	changed_by CHAR(32), 
	changed_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_change_history_action CHECK (action IN ('create', 'update', 'activate', 'deactivate', 'delete', 'undo')), 
	CONSTRAINT ck_change_history_entity_type CHECK (entity_type IN ('student', 'staff', 'standard', 'batch', 'class_session')), 
	FOREIGN KEY(changed_by) REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX ix_change_history_entity ON change_history (entity_type, entity_id, changed_at);
