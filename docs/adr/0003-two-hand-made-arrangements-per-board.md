---
status: accepted
---

# Two hand-made Arrangements per Board, stored in Board units

Every Board has a desktop Arrangement and a phone Arrangement, both composed by hand, so Liz arranges each Board twice. We accepted that because the ways of avoiding it were tried on a phone and looked worse. Positions are stored in Board units rather than screen pixels or percentages: the desktop Board is 1500 by 860 units, the size Liz's saved layouts were made for, and the phone Board is 390 units wide and as tall as its pieces need. The page scales the whole Board to the screen, so nothing stored depends on a screen size.

## Considered options

- **One arrangement, panned sideways on a phone.** Rejected because about three quarters of the Board is off screen at any time, and visitors would miss content.
- **One arrangement, turned or rearranged automatically for phones.** Rejected because Liz could not fix a result she dislikes, and Labels landed on stars and Items.
- **One arrangement, shrunk to fit a phone.** Rejected because Items come out about 60 pixels wide.
- **One stored document per Arrangement.** Simpler to read, but two people editing the same Board would overwrite each other's whole Arrangement. With one row per piece, the last change wins only for the piece that was moved.

## Consequences

- Upright screens, tablets included, show the phone Arrangement at up to 600 pixels wide. Every other screen shows the whole desktop Arrangement scaled to fit.
- What a piece is belongs to the piece: its picture, link, text for screen readers and Pin. Where it sits belongs to each Arrangement: centre, width, rotation and place in the stack.
- Height is never stored. It follows from the picture's real proportions, so a piece cannot be stretched.
- A Pin is shared by both Arrangements. Its spot is a fraction of the picture, and its size is in Board units, so it is about as large on a phone as on a desktop.
- Everything except stars and arrows is on both Arrangements. The build has to enforce this, since the table definitions alone do not.
- The Header and the Credit are not stored with any Board. Their places, one for each kind of Arrangement, are in the code.
- A phone Board has no stored height. It ends a fixed distance below its lowest piece.
