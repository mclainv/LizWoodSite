-- Where an Item's picture can be seen, so a finger on a see-through part goes to
-- whatever is underneath. JSON: { "w", "h", "cells" }, one bit for each cell of
-- a grid of w by h over the picture, rows first, in base64. NULL: all of it.
ALTER TABLE media ADD COLUMN visible TEXT CHECK (visible IS NULL OR json_valid(visible));
