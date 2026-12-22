-- PROTOTYPE of the stored form. Units are Board units: desktop Board 1500 x 860, phone Board 390 wide and as tall as its pieces need.
CREATE TABLE picture (
  id TEXT PRIMARY KEY, file TEXT NOT NULL UNIQUE,
  width INTEGER NOT NULL CHECK (width > 0), height INTEGER NOT NULL CHECK (height > 0)  -- real pixels; the only source of proportions
) STRICT;
CREATE TABLE piece (
  id TEXT PRIMARY KEY, board TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('item','label','plain','decoration')),
  picture_id TEXT NOT NULL REFERENCES picture(id),
  alt TEXT NOT NULL DEFAULT '', link TEXT,
  pin_picture_id TEXT REFERENCES picture(id),
  pin_x REAL, pin_y REAL,          -- the Pin's centre, as a fraction of the picture's width and height
  pin_width REAL, pin_rotation REAL, -- Board units and degrees, the same in both Arrangements
  CHECK ((kind = 'item') = (pin_picture_id IS NOT NULL)),
  CHECK ((pin_picture_id IS NULL) = (pin_x IS NULL OR pin_y IS NULL OR pin_width IS NULL OR pin_rotation IS NULL))
) STRICT;
CREATE TABLE placement (
  piece_id TEXT NOT NULL REFERENCES piece(id) ON DELETE CASCADE,
  arrangement TEXT NOT NULL CHECK (arrangement IN ('desktop','phone')),
  x REAL NOT NULL, y REAL NOT NULL,  -- the picture's centre, in Board units
  width REAL NOT NULL CHECK (width > 0), rotation REAL NOT NULL DEFAULT 0, -- height always follows from the picture
  stack REAL NOT NULL,               -- higher is in front; Items and Fixtures share one order
  waiting INTEGER NOT NULL DEFAULT 0 CHECK (waiting IN (0,1)),
  picture_id TEXT REFERENCES picture(id), -- only when this Arrangement shows a different picture
  PRIMARY KEY (piece_id, arrangement)
) STRICT, WITHOUT ROWID;
