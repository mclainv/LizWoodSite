# PROTOTYPE: what does the Editor look like, and how does it feel?

**PROTOTYPE. Throwaway code, never merged.** It answers "What does the Editor look like, and how does it feel on a desktop and on a phone?" (issue #22) with
three Editors on one page, switchable with `?variant=`. They work on Liz's real Boards and Projects. Nothing is saved: a reload starts over.

```
bun prototypes/editor/serve.ts        # PORT=3100 by default; prints an address for a phone on the same Wi-Fi
```

- **A Desk**: the Board fills the screen, and tools appear beside the piece you pick. Boards and Projects are behind the paper menu. Clicking the same spot again steps down the pile.
- **B Studio**: Boards and Projects down the left, the Board in the middle, everything about the picked piece on the right. With nothing picked, a front-to-back list of the Board.
- **C Both at once**: the computer and phone views side by side, one row of tools that never moves. "Spread" lays an overlapping pile out to choose from.

The look is a separate choice (`&look=ink|soft|night`), so any layout can be seen in any look. Other parameters: `&board=home|music|...`, `&arr=desktop|phone`,
`&page=projects|removed`, `&fail=1` (the first Publish fails, to see that screen).

Sample work is seeded so every screen has something in it: two moved pictures and an unplaced one on Music, an unfinished Project, and an old removal.
Description words are filler, and Project names are made from their folder names. Where a new piece waits in the other view is a rough guess, not the rule from issue #12.

`tools/check.ts` works the Editors with a headless mouse and fingers; `tools/shots.ts` takes screenshots. Both need the prototype served and `PORT` set.
