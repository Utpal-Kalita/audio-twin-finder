-- Remember which close matches each person was already emailed about, and when.
ALTER TABLE entries ADD COLUMN similar_notified TEXT NOT NULL DEFAULT '[]'; -- JSON array of pair hashes
ALTER TABLE entries ADD COLUMN similar_notified_at TEXT;
