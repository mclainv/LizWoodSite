-- The Draft: the whole site as Liz last left it (docs/adr/0004). Visitors never
-- see these tables. They see the newest published copy, at the end of this file.
-- The live site keeps running on these tables while a newer version is sent
-- out, so later migrations may only add to them.

-- Every image and video. A file is never overwritten and its key never reused.
CREATE TABLE media (
  id TEXT PRIMARY KEY,
  file TEXT NOT NULL UNIQUE, -- its key in the media bucket
  kind TEXT NOT NULL DEFAULT 'image' CHECK (kind IN ('image', 'video')),
  width INTEGER NOT NULL CHECK (width > 0), -- real size in pixels: the only source of a picture's proportions
  height INTEGER NOT NULL CHECK (height > 0),
  added_at TEXT NOT NULL DEFAULT (datetime('now'))
) STRICT;

CREATE TABLE project (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL, -- Categories are in the code
  slug TEXT NOT NULL CHECK (slug <> '' AND slug NOT GLOB '*[^a-z0-9''-]*'),
  name TEXT NOT NULL CHECK (name <> ''),
  title_media_id TEXT REFERENCES media (id),
  description_media_id TEXT REFERENCES media (id),
  description_text TEXT NOT NULL DEFAULT '',
  UNIQUE (category, slug)
) STRICT;

-- The Gallery. The Description's image belongs to the Project, not here.
CREATE TABLE gallery_entry (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  media_id TEXT NOT NULL REFERENCES media (id),
  alt TEXT NOT NULL DEFAULT '',
  position REAL NOT NULL
) STRICT;
CREATE INDEX gallery_entry_project ON gallery_entry (project_id);

-- Addresses a Project used to have. Each leads to wherever it is now.
CREATE TABLE forward (
  category TEXT NOT NULL,
  slug TEXT NOT NULL CHECK (slug <> '' AND slug NOT GLOB '*[^a-z0-9''-]*'),
  project_id TEXT NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  PRIMARY KEY (category, slug)
) STRICT;
CREATE INDEX forward_project ON forward (project_id);

-- What a piece on a Board is, whichever Arrangement it is seen in (docs/adr/0003).
CREATE TABLE piece (
  id TEXT PRIMARY KEY,
  board TEXT NOT NULL, -- 'home', 'about' or a Category's address
  kind TEXT NOT NULL CHECK (kind IN ('item', 'label', 'plain', 'decoration')),
  media_id TEXT NOT NULL REFERENCES media (id),
  alt TEXT NOT NULL DEFAULT '',
  -- It opens a Project, a Board, an outside address, or nothing.
  link_project_id TEXT REFERENCES project (id) ON DELETE CASCADE,
  link_board TEXT,
  link_url TEXT,
  -- An Item's Pin: its centre as a fraction of the picture, its width in Board units.
  pin_media_id TEXT REFERENCES media (id),
  pin_x REAL,
  pin_y REAL,
  pin_width REAL CHECK (pin_width > 0),
  pin_rotation REAL,
  CHECK ((link_project_id IS NOT NULL) + (link_board IS NOT NULL) + (link_url IS NOT NULL) <= 1),
  CHECK (
    (pin_media_id IS NOT NULL) + (pin_x IS NOT NULL) + (pin_y IS NOT NULL) + (pin_width IS NOT NULL)
      + (pin_rotation IS NOT NULL) = CASE kind WHEN 'item' THEN 5 ELSE 0 END
  )
) STRICT;
CREATE INDEX piece_link_project ON piece (link_project_id);

-- Where a piece sits in one Arrangement, in Board units.
CREATE TABLE placement (
  piece_id TEXT NOT NULL REFERENCES piece (id) ON DELETE CASCADE,
  arrangement TEXT NOT NULL CHECK (arrangement IN ('desktop', 'phone')),
  x REAL NOT NULL, -- the centre of the picture
  y REAL NOT NULL,
  width REAL NOT NULL CHECK (width > 0),
  rotation REAL NOT NULL DEFAULT 0, -- degrees
  stack REAL NOT NULL, -- higher is in front; Items and Fixtures share one order
  waiting INTEGER NOT NULL DEFAULT 0 CHECK (waiting IN (0, 1)),
  media_id TEXT REFERENCES media (id), -- set only when this Arrangement shows a different picture
  PRIMARY KEY (piece_id, arrangement)
) STRICT, WITHOUT ROWID;

-- Recently removed. One entry holds everything a removal took.
CREATE TABLE removal (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('project', 'gallery_entry', 'piece')),
  name TEXT NOT NULL,
  removed_at TEXT NOT NULL DEFAULT (datetime('now')),
  removed_by TEXT NOT NULL,
  contents TEXT NOT NULL CHECK (json_valid(contents)), -- the rows it took, by table, as in a published copy
  off_site_at TEXT -- set by the publish that took it off the site; its 30 days count from here
) STRICT;

-- A Project that can be published. Any other is Unfinished, and stays in the Draft.
CREATE VIEW finished_project AS
SELECT * FROM project
WHERE title_media_id IS NOT NULL
  AND description_media_id IS NOT NULL
  AND trim(description_text, ' ' || char(9, 10, 13)) <> ''
  AND EXISTS (SELECT 1 FROM gallery_entry WHERE project_id = project.id);

-- The published copies. Every build reads the newest that isn't withdrawn.
CREATE TABLE published (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  published_at TEXT NOT NULL DEFAULT (datetime('now')),
  published_by TEXT NOT NULL,
  site TEXT NOT NULL CHECK (json_valid(site)), -- its form is PublishedCopy in src/content/published-copy.ts
  withdrawn_at TEXT -- set when Liz discards a copy that never went live
) STRICT;
