-- Taste lists (the poster's OWN Wrapped top artists/songs) and similar-match support.
ALTER TABLE entries ADD COLUMN top_artists TEXT NOT NULL DEFAULT '[]'; -- JSON array of normalized names
ALTER TABLE entries ADD COLUMN top_songs   TEXT NOT NULL DEFAULT '[]';
ALTER TABLE matches ADD COLUMN kind TEXT NOT NULL DEFAULT 'exact';      -- 'exact' | 'similar'
ALTER TABLE matches ADD COLUMN similarity INTEGER;                     -- 0..100
ALTER TABLE matches ADD COLUMN requested_by TEXT;                       -- entry id that asked (similar only)
