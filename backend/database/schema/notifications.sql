-- Auto-generated from the live database by `flask export-sql`.
-- Do NOT edit manually: Flask-Migrate migrations remain the source of truth.

CREATE TABLE notifications (
	id CHAR(32) NOT NULL, 
	user_id CHAR(32) NOT NULL, 
	title VARCHAR(150) NOT NULL, 
	message TEXT NOT NULL, 
	dedup_key VARCHAR(160), 
	created_at DATETIME DEFAULT (CURRENT_TIMESTAMP) NOT NULL, 
	read_at DATETIME, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	CONSTRAINT uq_notifications_user_dedup UNIQUE (user_id, dedup_key)
);

CREATE INDEX ix_notifications_user_created ON notifications (user_id, created_at);

CREATE INDEX ix_notifications_user_id ON notifications (user_id);
