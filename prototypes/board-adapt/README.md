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

- `?variant=A|B|C|D|E|F|G` (default A)
- `?board=Home|Music|Concepts|Production|Fineart|About` (default Music)
- `&info=1` opens the readout. `&scroll=0..1` is a test hook (start position).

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
  Exists for **Music** and **Home** only. Other Boards fall back to C and the bar says "no hand layout (C)".

Round 2:

- **E Turn**: the saved arrangement turned on its side (`layout.js`, `turned()`). A piece at (x, y) on the wide Board goes to (y, x) on a tall one, so
  left becomes top and every piece keeps its neighbours; pictures stay upright. Explore, logo and Contact become a header, Home's welcome bubble and figure
  an intro row, socials and credit a footer. Labels are moved to free paper beside the Items they name and their arrows re-aimed. Vertical scroll,
  pieces about as big as in D. Home is about 1.7 screens, Music about 1.9 (390 x 844). No second arrangement to make by hand.
- **F One screen**: the same turn, shrunk until the whole Board fits the screen. Nothing scrolls, so nothing can be missed and a touch never has to
  choose between dragging and scrolling. The cost is size: pieces are about 100 px wide on a 390 x 844 screen, less on a shorter one.
- **G Pan + map**: B, with Explore, logo and Contact pinned to the screen and a small map of the whole Board in the corner. A red frame shows the part
  in view; tap or drag the map to jump. Starts at the left edge.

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
- G's map covers a corner of the Board, and is redrawn only when a finger lifts.

`screenshots/` holds the headless-Chrome captures (emulated 390x844 phone, plus wide screens) used while building this.
`bun tools/shots.ts <outDir> <name>:<variant>:<board>:<w>:<h>[:<scroll>] ...` retakes them (set PORT to the server's port).
