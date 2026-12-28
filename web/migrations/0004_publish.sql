-- What Publish and Discard need to know. 0003 adds where an Item's picture can
-- be seen.

-- One row. Every change to the Draft adds one to it, so that nobody publishes or
-- discards something other than what they were shown.
CREATE TABLE draft (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL DEFAULT 0
) STRICT;
INSERT INTO draft (id) VALUES (1);

ALTER TABLE published ADD COLUMN started_at TEXT; -- when its build was last asked for
ALTER TABLE published ADD COLUMN failed_at TEXT; -- its build failed, or couldn't be asked for
ALTER TABLE published ADD COLUMN live_at TEXT; -- when the daily job first found it live

-- Set by a discard on the files the live site doesn't use: their 30 days start
-- again, so that what was discarded can still be got back from its backup. A
-- column of its own, so that added_at stays the day the file was uploaded.
ALTER TABLE media ADD COLUMN discarded_at TEXT;
