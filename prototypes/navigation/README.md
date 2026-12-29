# PROTOTYPE: navigation and Project pages

Throwaway code for [How should the menu, sidebar and Project pages work on desktop and phone?](https://github.com/mclainv/LizWoodSite/issues/14). Not production code and never merged.

**Preview:** https://lizwood-nav-prototype.board-adapt.workers.dev

Run it locally with `bun prototypes/navigation/serve.ts` (set `PORT` to change the port). The address it prints also works from a phone on the same Wi-Fi.

## What to look at

**B was chosen on 28 December**, and is what opens now. Two new page changes are to be judged on it, crinkle and unpinned (see below).

Four ways of getting around the whole site. Switch with the dark bar at the bottom, the left and right arrow keys, or `?variant=A` to `D`. The page you are on stays put when you switch.

| | Menu | Project page on a desktop | Project page on a phone |
| --- | --- | --- | --- |
| **A Sidebar, fixed** | Today's paper menu on Boards (five links). | Today's sidebar on the left third, Gallery on the right. Categories open with a press on the arrow, and the one you are in is open already. | A bar with the explore sign and logo. The explore sign opens the sidebar as a drawer. |
| **B One paper menu** | One menu everywhere: the torn sheet, with each Category's Projects folding out of it. Its edge peeks from the left of every page. | No sidebar. The explore sign stays in the corner; "Category → Project" is written at the top; the Gallery is one centred column. | The same, full width. |
| **C Strips** | No drawer. On a Board the explore sign drops a band of titles from the top. | Two rows stay at the top: every Category, then this Category's Projects. The Gallery is two columns. | The same two rows, scrolling sideways. One column. |
| **D Index + spread** | A full-screen sheet of lined paper with the whole site on it. | The left panel is about this Project: its Category, its title, its Description, and the Projects before and after. The Gallery scrolls on the right. | Category and title at the top, then the Gallery. |

Shared by every variant:

- **Next and previous Project** at the end of a Gallery, as the Projects' own titles. At either end of a Category, the Category's title leads back to its Board.
- **Full-size viewer** that steps through the Gallery: arrows, arrow keys, a swipe on a phone, dots for position, a close button, Escape, and a press on the backdrop.
- **Video** shows a still frame (two seconds in) and a play button, and starts with sound when pressed. See `#/fineart/organ-installation`.
- **No reloads.** Every link swaps the page in place. The second menu in the bar picks how: **crinkle** (the page you leave is scrunched into a ball and tossed; going back smooths it out again), **unpinned** (the paper stays, the pictures come off their Pins and fall, the lettering fades, and the picture you pressed becomes the Project's first picture; going back, they rise again), a sheet sliding in, the old page dropping away, a fade, or nothing.
- **Labels are links** on Boards, as decided. Here the link is guessed from the file name; the rebuild stores one per Label.
- In B, C and D the explore sign wiggles once on the first Board you see.

Boards are the same in every variant: the saved arrangement on a wide screen and the hand-made phone arrangement (variant D of the Board prototype) on an upright one.

## Not real

- The close button, the play button and the viewer's dots are plain shapes, not Liz's drawings.
- The lined paper in D is drawn with CSS, not her scan. The torn sheet in A and B is her scan, stretched.
- Contact, Instagram and LinkedIn only show a note saying what they would open.
- Images are shrunk copies; the video is a 7 MB re-encode.
- Tested in headless Chrome only, with emulated touch. Not yet tried on a real phone.

## Files

- `app.js`: router, the four variants, viewer, bar. `style.css`: all styles.
- `board.js`, `layout.js`, `data/`, `img/`, `manifest.json`: copied from the Board prototype.
- `motion/`: the two new page changes. `snapshot.js` redraws a page into a canvas, `crinkle.js` crumples it (WebGL), `unpin.js` is the other. The crumpling is worked out beforehand by `tools/bake-crinkle.ts` and saved as two files of about 300 KB, one for wide screens and one for tall ones; only the one needed is loaded.
- `tools/check-motion.mjs` works both in Chromium and WebKit, `tools/frames.ts` freezes one at several moments, `tools/time-crinkle.mjs` times its start.
- `site.json`, `nav/`: Categories, Projects and Gallery images, made by `tools/make-nav-assets.ts`.
- `tools/shots.ts`: screenshots through headless Chrome. `screenshots/`: one set per variant.
