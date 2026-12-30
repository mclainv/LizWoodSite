-- The ready-made files the Editor offers: the Pins, and the stars and arrows.
-- They stay in the bucket even when nothing uses them. NULL: any other file.
ALTER TABLE media ADD COLUMN ready TEXT CHECK (ready IN ('pin', 'star', 'arrow'));
