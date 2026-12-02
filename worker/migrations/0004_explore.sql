-- Taste Explorer: opt-in, taste-only public profiles (prd.md §6.12).
ALTER TABLE entries ADD COLUMN explore_opt_in INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_entries_explore ON entries (explore_opt_in, status);
