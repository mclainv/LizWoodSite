-- Throwaway table for the scaffold's round-trip check. Replaced by the real schema.
CREATE TABLE scaffold_check (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  written_at TEXT NOT NULL,
  written_by TEXT NOT NULL
);
