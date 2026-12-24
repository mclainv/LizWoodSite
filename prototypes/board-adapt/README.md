# PROTOTYPE: how should a Board adapt from desktop to an upright phone?

**PROTOTYPE. Throwaway code. Not for production, not reviewed, no tests.** It exists to answer one question for a portfolio site:
how should a corkboard page ("Board": paper background, pinned images at absolute pixel positions, arranged for a ~1500 x 860 window)
adapt from a wide desktop down to a phone held upright? A developer and the artist flip between the variants on real phones and judge.

Round 1 was A to D. The verdict: B and D were the best. B looks familiar but hides content off to the sides; D is tidy on Music but its Home
lost the pile. Round 2 (E, F, G) tries to keep B's familiar arrangement without the sideways hiding.

## Run

```
bun prototypes/board-adapt/serve.ts          # PORT=3000 by default; PORT=4000 bun ... to change
```

It binds 0.0.0.0 and prints a local URL and a LAN URL. Open the LAN URL on a phone on the same Wi-Fi.
No build step: the folder is plain HTML + ES modules + CSS with relative URLs, so it also works on any static host
(`img/` is 6.9 MB, `data/` holds the Board JSON).

## URL params

- `?variant=A` to `O` (default M). A to L are settled rounds: they still open by URL, but the arrows only cycle M, N and O.
- `?board=Home|Music|Concepts|Production|Fineart|About` (default Music)
- `&info=1` opens the readout. `&scroll=0..1` is a test hook (start position).
- K only: `&show=1` paints each Item's touchable cells in red; `&slop=8` widens every touch area by that many screen px; `&edge=0` switches edge scrolling off.
- M, N, O: `&pin=26|36|44|52` smallest touch area of a Pin in screen px, `&fall=drop|tumble|flutter`, `&show=1` paints every touch area (Pins blue, pictures red).
  The small bar above the main one changes the same three things.

The pill at the bottom is prototype chrome, not part of the design: left/right arrows (or keyboard left/right) cycle variants and update the URL,
the picker changes Board, `reset` re-pins everything, `i` toggles a readout (viewport, orientation, scale, Board size, Item/Fixture counts).

## What is shown

**Screens wider than tall (desktop, laptop, landscape phone): all variants are identical.** The one saved arrangement (1500 x 860),
uniformly scaled to fit both width and height, centred, paper filling the rest. Turn the phone upright to compare.

**Screens taller than wide:**

- **A Fit**: the saved arrangement scaled to the screen width. Everything visible, tiny (a typical Item is about 60 px wide on a 390 px screen). No cropping.
- **B Pan**: the saved arrangement scaled to the screen height, so the Board is about 3.8x the screen width. Swipe sideways; dragging empty Board pans, dragging an Item moves it.
  Starts with the logo in view, with edge arrows and a progress bar at the top.
- **C Reflow**: automatic rearrangement computed from the saved layout (see `layout.js`, `reflow()`), vertical scroll. Keeps each Item's rotation, Pin and
  relative size; stagger, slight overlap, stars sprinkled; drops decorative Fixtures (arrows, unmatched labels, most stars). Works for all six Boards.
- **D Portrait**: a second, hand-written arrangement for a 390-wide phone (`data/portrait-<Board>.json`), scaled with screen width.
  Exists for every Board. Home and Music came first; Concepts, Production, Fineart and About were added after round 3, in the same manner as Music:
  each Project's Items clustered together with its caption beside them. Production puts its Styling Projects under the Styling sign and the rest under Art direction.
  About is the paragraphs stacked at full width, so its lettering is small (the first paragraph is a 1198 px wide picture drawn at 382 px).

Round 2:

- **E Turn**: the saved arrangement turned on its side (`layout.js`, `turned()`). A piece at (x, y) on the wide Board goes to (y, x) on a tall one, so
  left becomes top and every piece keeps its neighbours; pictures stay upright. Explore, logo and Contact become a header, Home's welcome bubble and figure
  an intro row, socials and credit a footer. Labels are moved to free paper beside the Items they name and their arrows re-aimed. Vertical scroll,
  pieces about as big as in D. Home is about 1.7 screens, Music about 1.9 (390 x 844). No second arrangement to make by hand.
- **F One screen**: the same turn, shrunk until the whole Board fits the screen. Nothing scrolls, so nothing can be missed and a touch never has to
  choose between dragging and scrolling. The cost is size: pieces are about 100 px wide on a 390 x 844 screen, less on a shorter one.
- **G Pan + map**: B, with Explore, logo and Contact pinned to the screen and a small map of the whole Board in the corner. A red frame shows the part
  in view; tap or drag the map to jump. Starts at the left edge.

Round 3, D plus help with scrolling. In D a touch that starts on an Item drags it, and Items cover most of the screen, so the page is hard to scroll
(issue #21). Each of these is D's hand arrangement with one aid:

- **H D + rail**: a 36 px strip of bare paper down the right edge, always free to swipe on, with a Pin on a string as the scroll bar. Drag the Pin to scroll
  fast. The Board is drawn about 9% smaller to make room. Items behave as in D.
- **I D + hold**: no extra chrome. A swipe up or down scrolls even when it starts on an Item. To move an Item, press and hold it for 0.28 s until it
  lifts (it grows a little, gains a shadow, and the phone buzzes where supported), or pull it sideways. A quick tap still opens it; Pins are unchanged.
- **J D + map**: a strip on the right edge showing the whole Board in miniature, with a red frame around the part in view. Tap or drag it to move. Items behave as in D.

Round 4, after the verdict that I is the scroll rule (tried on an iPhone in Safari):

- **K I + exact touch**: I, but an Item is only touched where its picture is visible. A tap, hold or sideways pull on a see-through part of a cut-out
  goes to the Item underneath if one is visible there, and otherwise to the Board (so it scrolls). Pins are unchanged. The readout (`i`) shows what the
  masks cost to load and how long each touch test took. Compare with I on Music, where the shirts are the cut-outs: 52 of the 62 Item pictures have no
  see-through part at all, so K and I only differ on the other 10.
  How it works: `tools/make-masks.ts` writes `masks.json` once, a grid of one bit per cell (64 cells along the longer side) saying where each picture is
  visible. On a touch, `board.js` walks down the pile under the finger and looks the cell up. The browser never reads the pictures' pixels.
  Measured: 35 KB of JSON for 62 pictures, 1.9 KB gzipped (about 570 bytes a picture raw); a touch test takes about 3 microseconds; the mask agrees with
  the real picture at 98.8% of sampled points, and every disagreement is the mask being one cell generous at an edge.

  K also has **edge scrolling**: an Item held within 84 px of the top of the screen, or of the top of this prototype's bar, carries the Board along (faster the
  closer to the edge, up to about 900 px a second), and stays under the finger while it does. Without it an Item cannot be carried from one screenful of a
  two-screen Board to the other.

Round 5, after the verdict that upright screens get a second, hand-made arrangement (D with K's touch rules):

- **L New Home**: K, with two changes. Home is recomposed (`data/portrait-Home2.json`) so its Items overlap in a pile again, with each Label at the right
  edge pointing into it; about 1.9 screens tall on a 390 x 844 phone, where D's is 2.3. And an upright Board stops growing at 600 px wide and sits centred, with
  paper to the edges, so an upright tablet gets the phone arrangement at a sensible size. The other Boards are D's. K keeps the old Home to compare.

Round 6, how a finger opens, moves and unpins an Item (issue #11). All on L's Boards, with K's scroll and hold rules. Code: `touch.js`.

- **M One tap**: tap the picture to open it, tap its Pin and it falls. The Pin's touch area is larger than the drawn Pin.
- **N Pick first**: the first tap opens nothing. It brings the piece forward with a bigger Pin and a paper tag naming where it leads. The second tap chooses:
  the tag or the picture opens, the Pin drops it, bare paper puts it back. Touch only; a mouse behaves as in M.
- **O Throw**: M, and a piece let go while moving faster than 900 px a second tears off the Board.

The same in all three: a swipe that starts on a Pin scrolls (in K and L it did nothing); Labels, the logo and the signs can be tapped; a piece let go past the edge
slides back until its middle is on the Board; on a sideways phone nothing scrolls, so a pull in any direction picks a piece up at once.
"Opening" shows a stand-in page, and coming back resets the Board, as the parity checklist says, so a mistaken tap costs what it would cost on the real site.
Press "Back, I didn't mean to open that" after a mistake: the readout (`i`) then says how many px from the nearest Pin the finger landed.

Which one a touch means: the nearest visible Pin whose touch area it is in, then the top picture or Label there, then a Label close by. A Pin's area is at least
the chosen size each way, but never more than half the picture's short side unless the Pin is drawn bigger.

The falls: **drop** is Home's fall today, copied from the old app's arithmetic (620 px in 1.4 s, straight down); **tumble** is the same speed, turning towards the
side its Pin is on; **flutter** sways like a sheet of paper and takes nearly twice as long. All are in Board units.

`bun tools/measure-touch.ts` measures the touch areas on every Board, `bun tools/check-touch.ts` runs 94 emulated-touch checks, `bun tools/falls.ts <folder>` records
the falls. All three need the prototype served and `PORT` set to its port.

E and F are not built for About (it is paragraphs, not a pile): they fall back to C there and the bar says so.

## Interaction

Pointer events (mouse and touch). Drag an Item and it follows the pointer exactly at any scale and comes to the front. Tap a Pin and the Item falls off the bottom
until reset. Tap an Item without moving: toast "would open <route>". Fixtures do nothing. In C and D the page scrolls vertically, but a touch that starts on an
Item drags the Item instead of scrolling (deliberate: that conflict is part of what testers should feel). Scroll with a touch that starts on empty paper.

## Deliberately rough

- Not tested on real touch hardware by the author (only emulated touch in desktop Chrome). Please report what feels wrong.
- Images are resized copies (`img/`, webp) made by `tools/make-assets.ts` from the old app's public folder; the Board JSON is a copy of the real export.
- Item positions are not persisted; resizing re-lays-out but keeps fallen Items.
- C is a heuristic: labels can overlap an Item they belong to, About overlaps its own text a little, and Boards are unchecked beyond a look at each.
- D is hand-composed by guesswork (the real arrangement would be made by the artist); D positions are plain numbers in the JSON.
- Pin tap area is padded to about 26 screen px, so in A the tap target is larger than the drawn Pin.
- The old app (`lizwood-client/`) is untouched; no routes are opened.

- E and F are tuned on Home and Music; Concepts, Production and Fineart were only glanced at. Label placement is a search for free paper, not a design.
- G's and J's maps cover part of the Board, and are redrawn only when a finger lifts.
- H, I and J were exercised with emulated touch in headless Chrome (pin drag, swipe on an Item, hold then drag, sideways pull, tap, map tap). How they feel on a real phone,
  especially I on iPhone Safari, is exactly what needs judging.
- I with a mouse drags at once, as before: the hold rule is for touch only.

`screenshots/` holds the headless-Chrome captures (emulated 390x844 phone, plus wide screens) used while building this.
`bun tools/shots.ts <outDir> <name>:<variant>:<board>:<w>:<h>[:<scroll>] ...` retakes them (set PORT to the server's port).
