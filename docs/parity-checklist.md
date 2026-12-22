# Parity checklist for the current site

What lizwood.world does today, written so the rebuild can be judged against it. Terms are from [`GLOSSARY.md`](../GLOSSARY.md).

- **Keep** lines are unmarked: the rebuild has to do the same thing, or do it better on purpose.
- **Drop** marks a bug or an accident. Leave it behind instead of copying it.
- Seven lines were once marked **Decide**, because the code did not show whether the behaviour was meant. All seven are settled: each is now a keep or a **Drop** that says what replaces it, and the answers are listed under [Decided](#decided).

**How this was checked.** The app was read in full at commit `f6c4d82`, and the public pages of the live site were exercised on 2026-12-02 with a scripted desktop browser at several window sizes. Phone results come from emulated touch in that browser, not a real phone. The Editor was read but not operated, because it writes straight to the live database; every Editor line is from the code.

**How lines are signed off.** Each pull request that builds something lists the lines it delivers and how each is proven: the name of a test, "checked by hand on the preview", or "checked on a real phone". The developer ticks those lines here when merging. For a **Drop** line, a tick means the old behaviour is confirmed gone. The new site replaces the old one only when every line is ticked. Swiping, holding and dragging by touch always need a check on a real iPhone.

## Routes

- [ ] `/` shows the Home Board.
- [ ] `/music`, `/concepts`, `/production` and `/fineart` each show that Category's Board.
- [ ] `/about` shows the About Board. It is a Board like the others, but About is not a Category and has no Projects.
- [ ] `/<category>/<project>` shows a Project page. There are 21 Projects: 3 in concepts, 7 in fineart, 6 in music, 5 in production.
- [ ] `/edit` and `/<board>/edit` (including `/about/edit`) open the Editor for that Board. Nothing on the site links to them.
- [ ] Any other address shows a not-found page.
- [ ] A direct visit or a refresh works on every route.
- [ ] `http://` and `www.` redirect to `https://lizwood.world`.
- [ ] **Drop**: the not-found page is a bare "404 Not Found" heading with no way back, and the server answers 200 for it.
- [ ] **Drop**: an unknown Project address (for example `/concepts/man-skirt`) shows the sidebar next to an empty Gallery instead of the not-found page. The check exists in `src/ProjectLoader.tsx` but is commented out.
- [ ] **Drop**: routes are case-sensitive (`/Music` is not found) while image addresses are not.
- [ ] **Drop**: `/production/thesis/edit`, `/production/clam/edit` and `/production/sex/edit` show the single word "ProjectEditor". They are a stub for three Projects that do not exist.
- [ ] **Drop**: every route serves the same empty HTML shell with the title "Liz Wood" and one description, so a shared link to a Project previews as the generic site.

## Every Board

### Appearance

- [ ] The paper background fills the window.
- [ ] Each image sits at its saved position, size, rotation and stacking order.
- [ ] Each Item carries its Pin, at the Pin's saved position, size and rotation relative to the Item. There are 26 Pin images (pins, tapes, clips) in `public/tapes`.
- [ ] On a screen wider than it is tall, the page never scrolls. Decided: on an upright screen the phone Arrangement scrolls down ([ADR 0003](adr/0003-two-hand-made-arrangements-per-board.md)).
- [ ] Every Board repeats a shared set of Fixtures: the logo, the explore sign, the contact sign, the site credit and about 28 hand-drawn stars. Decided: the logo, both signs and the credit sit in one uniform place on every Board, and only the stars keep positions of their own.
- [ ] Home also has the welcome speech bubble, Liz's portrait, the social signs and one hand-lettered label with an arrow per Category.
- [ ] Category Boards have a hand-lettered Category title, and a hand-lettered label per Project with arrows pointing at its Items.
- [ ] The About Board is mostly Fixtures: four hand-lettered paragraphs, a signature and a fair-use note, plus one Item.

### Fitting the window

- [ ] At a window about 1,500 wide and 860 tall the whole Board is visible at full size. This is the size the layouts were arranged for.
- [ ] **Drop**: the Board is scaled by window height only, in 14 steps (0.6 at 500 tall up to 1.5 at 1,300 tall), in `src/styles/shared.css`. Window width is ignored.
- [ ] **Drop**: a window narrower than the scaled Board cuts the Board off with no way to reach the rest. Observed: at 1280 by 720 the right 77 pixels and the bottom 22 are cut off; at 800 wide almost half the Board is unreachable.
- [ ] **Drop**: a window shorter than 500 gets no scaling at all, so the bottom of the Board is cut off.
- [ ] **Drop**: above 860 tall the Board grows from the left edge instead of the centre, leaving an empty strip on the right (about 100 pixels at 1920 by 1080).
- [ ] **Drop**: on a phone held upright (390 by 844) the Board is shown at 95% and about two thirds of its images are off screen and unreachable.

### Loading

- [ ] One request fetches a Board's whole layout.
- [ ] **Drop**: until that request answers, the Board is blank paper with no sign of loading. Then every image appears at once and fills in at full file size.
- [ ] **Drop**: if the request fails the Board stays blank; the error goes only to the browser console.
- [ ] **Drop**: images are served at their original size (many are 8 to 14 MB), whatever size they are shown at.

## Items

### Dragging

- [ ] Pressing an Item and moving more than 5 pixels drags it. The Item follows the pointer and its Pin travels with it.
- [ ] Dragging keeps working while the pointer is outside the Item, until the button is released.
- [ ] Items keep their rotation while dragged.
- [ ] Nothing a visitor moves is saved. Reloading, or coming back to the Board, restores Liz's layout. The Home speech bubble tells visitors this: drag and drop to make your own moodboard, click the logo to reset.
- [ ] **Drop**: there is no touch support. A finger drag does nothing (emulated).
- [ ] **Drop**: when the Board is scaled, the Item does not stay under the pointer. Moving the pointer 100 pixels moves the Item 85 at 1280 by 720 and 122 at 1920 by 1080.
- [ ] **Drop**: an Item can be dragged entirely off the Board and cannot be got back without reloading.

### Bringing an Item to the front

- [ ] The intent is that pressing an Item lifts it above the others.
- [ ] **Drop**: it does the opposite. The first Item pressed drops behind every other Item and every Fixture, because the counter in `src/components/images/Draggable.jsx` starts at 1 while saved stacking values start at 21. Each later press goes one step higher, so it takes dozens of presses before anything actually comes to the front (the highest saved value is 89 on Home and 201 on Production).

### Opening an Item's link

- [ ] Pressing and releasing an Item without dragging opens its link. On Home each Item opens a Category; on a Category Board each Item opens a Project. Several Items can open the same destination.
- [ ] Tapping an Item on a phone opens its link too (emulated).
- [ ] **Drop**: opening an Item's link reloads the whole site, unlike the menu, which changes page in place.
- [ ] **Drop**: Items are not links to the browser, so they cannot be opened in a new tab, reached by keyboard, or read as links by a screen reader.
- [ ] **Drop**: one Concepts Item links to `/concepts/man-skirt`, which is not a Project (the Project is `man-skirts`).
- [ ] An Item may have no link. Pressing it then does nothing; it only moves and falls.
- [ ] The links Liz sets on Items open Categories and Projects only.
- [ ] **Drop**: the one About Item, Liz's signed polaroid, has no link. Decided: it opens her Instagram in a new tab. This is the single Item that opens an outside address, and the developer wires it in.

### Unpinning and the fall

- [ ] Clicking an Item's Pin unpins it. The Item pauses for a moment (about a tenth of a second), then falls straight down, gathering speed, with its Pin still attached and its rotation unchanged.
- [ ] It disappears once its top edge passes the bottom of the window, and stays gone until the page is reloaded.
- [ ] A falling Item cannot be dragged or opened.
- [ ] Other Items are unaffected, and several can fall at once.
- [ ] Clicking a Pin does not open the Item's link.
- [ ] Tapping a Pin on a phone unpins the Item too (emulated).
- [ ] **Drop**: Pins are small targets for a finger. 56 of the 62 are under 44 pixels across their narrow side, and 36 are under 24.
- [ ] The fall is the quick drop Home has today: about 1.5 seconds to fall 620 pixels, pause included. Decided: every Board uses that one speed.
- [ ] **Drop**: the speed of the fall depends on how many Items the Board has, which is an accident: every Item on the Board starts its own copy of the animation for the one that was unpinned. Observed: the lone About Item takes 3.2 seconds to fall 390 pixels; a Home Item (10 Items) takes 1.5 seconds to fall 620; a Concepts Item (16 Items) takes 1.3 seconds to fall 480.

## Fixtures

- [ ] Fixtures cannot be dragged or unpinned.
- [ ] The explore sign opens the menu.
- [ ] The logo goes to Home. On Home this resets the Board.
- [ ] The contact sign starts an email to Liz (the address is in `src/components/images/Fixed.jsx`).
- [ ] On Home, the LinkedIn and Instagram signs open her profiles in a new tab, and her portrait goes to the About Board.
- [ ] All other Fixtures do nothing when clicked, including the "New York, NY" sign and signs that caption no Items, such as "Styling" and "Art direction" on the Production Board.
- [ ] **Drop**: which Fixture does what is decided by searching the image's file name for a word. On the Fine art Board the "AV installation" label opens Liz's Instagram, because its file name contains "insta".
- [ ] **Drop**: clickable Fixtures are plain images with a click handler, so they are invisible to keyboards and screen readers.
- [ ] **Drop**: Labels look like headings for the Items next to them but are not clickable. Decided: a Label opens the Category or Project of the Items beside it. Each Label stores its own link, set the same way as an Item's; nothing is worked out from its file name or from which Item is nearest.

## Cursors

- [ ] The whole site uses Liz's hand-drawn cursor instead of the system arrow.
- [ ] Anything that acts on a click shows the hand-drawn pointing hand: links, clickable Fixtures, Pins, Gallery images and the full-size viewer.
- [ ] Items show the hand-drawn grabbing hand.
- [ ] The grabbing hand is shown whenever the pointer is over an Item, not only while dragging, and there is no separate open-hand cursor. Decided: keep.

## Menu

- [ ] The menu is a sheet of lined paper, 300 pixels wide and 80% of the window tall, that slides in from the left in 0.3 seconds when the explore sign is clicked.
- [ ] It lists hand-lettered links in this order: Production, Concept Development, Fine Art, Music, About.
- [ ] A link grows slightly and fades a little under the pointer.
- [ ] Choosing a link closes the menu and shows that Board without reloading the site.
- [ ] Clicking anywhere outside the menu closes it.
- [ ] The menu is available on every Board, and is not on Project pages, where the sidebar takes its place.
- [ ] **Drop**: Escape does not close the menu, there is no close button, and nothing about it is reachable by keyboard.
- [ ] **Drop**: a sixth link, Contact, is in the code but hidden, and points at `/contact`, which does not exist.
- [ ] **Drop**: the explore sign is the only way to open the menu, so on a screen where that sign is cut off there is no navigation.

## Project pages

### Layout

- [ ] The window is split into a sidebar on the left third and the Gallery on the right two thirds, both on the paper background.
- [ ] **Drop**: the split is the same on a phone, which leaves a 130-pixel sidebar and a 260-pixel Gallery at 390 wide.
- [ ] A Project page shows no typed title and no typed text. The Project's name appears only as the highlighted sidebar entry, and its Description is an image in the Gallery. Decided: keep the look.
- [ ] **Drop**: a Project's name and the words of its Description exist only as pictures. Decided: both are also stored as text, used for the browser tab, link previews and screen readers, and not shown on the page.

### Sidebar

- [ ] The logo at the top goes to Home.
- [ ] Below it are the four Categories as hand-lettered titles, in alphabetical order (concepts, fineart, music, production). Each goes to its Category's Board. About is not listed.
- [ ] Pointing at a Category reveals its Projects beneath it as hand-lettered titles, sliding and fading in. Each goes to that Project.
- [ ] The current Project's title has a black outline.
- [ ] **Drop**: Projects are revealed only on hover, so they cannot be reached by touch or keyboard, and the current Project's Category is not opened for you.
- [ ] **Drop**: every sidebar link reloads the whole site.
- [ ] **Drop**: the sidebar cannot scroll. Opening the longest Category (fine art, 7 Projects) at 864 tall pushes the bottom of the list off screen.

### Gallery

- [ ] The Gallery is a single column of full-width images that scrolls on its own; the sidebar stays put.
- [ ] Order is by file name. Files are numbered (`1…`, `2…`) to set it.
- [ ] Each Project has one Description image. It is always shown second, wherever its file name sorts.
- [ ] A video plays inline, with the browser's controls, and does not loop. One Project has a video today (the organ installation, a 92 MB file that sorts first).
- [ ] **Drop**: a Project's content is whatever files are in its folder under `public/projects`, baked into the app when the site is built. Changing a Gallery means changing files and redeploying.
- [ ] **Drop**: alternative text is the file name (for example "1hearts-tanktop").
- [ ] **Drop**: a video file whose extension is in capitals (`.MP4`) is silently left out, and a `.mov` file would be shown as a broken image.
- [ ] **Drop**: the video starts playing by itself, muted, as soon as the page opens. Decided: it shows a still frame and starts, with sound, only when the visitor presses play.

### Full-size viewer

- [ ] Clicking a Gallery image opens it large, centred on a dark, blurred backdrop over the whole window.
- [ ] Clicking anywhere, including on the image, closes it.
- [ ] **Drop**: Escape does not close it, and there is no close button.
- [ ] **Drop**: there is no way to step to the next or previous image without closing the viewer. Decided: the viewer steps through the Gallery in order, by arrows, arrow keys and a swipe on a phone.

## The Editor

Read from the code, not operated. A Board's Editor shows that Board with every Item and Fixture editable. The menu is absent and Fixtures do not act on clicks.

### What it can do

- [ ] Drag any Item or Fixture to a new position.
- [ ] Liz controls which image overlaps which: pressing an image raises it, and the stacking order is saved with the layout.
- [ ] Clicking an image without dragging selects it: a dashed outline and four handles appear. Clicking again deselects it.
- [ ] Resize from the bottom-right handle. The smallest size is 30 by 30.
- [ ] Rotate from the top-right handle. Holding Shift snaps to steps of 10 degrees.
- [ ] Reset from the top-left handle: size and rotation go back to what they were when the page loaded. Position does not.
- [ ] Delete from the red bottom-left handle: removes the image from the Board.
- [ ] Drag an Item's Pin to a new spot on the Item.
- [ ] With the Item selected, the Pin gets three small handles: swap to the next of the 26 Pin images, rotate, and resize (smallest 10 by 10).
- [ ] "Save Positions" stores the position, size, rotation, stacking order and Pin of every image on that Board in one go, and reports success or failure in a browser alert.

### What it cannot do

These are gaps the rebuild is meant to close, listed so nobody looks for them in the old code.

- [ ] Add an image to a Board. Today a developer edits and runs `helpers/add-images-project.js`.
- [ ] Change an Item's link or any image's alternative text.
- [ ] Create, rename or remove a Project, or change a Gallery. Today a developer adds files under `public/projects` and `public/sidebar` and redeploys.
- [ ] Undo, or preview a Board as visitors see it.
- [ ] Work by touch.

### Bugs and accidents

- [ ] **Drop**: delete acts on the live database at once, with no confirmation and no undo, and does not wait for "Save Positions".
- [ ] **Drop**: nothing warns about unsaved changes when leaving.
- [ ] **Drop**: resizing stretches the image freely unless Shift is held, and Shift locks to different proportions depending on the image: the original proportions for Items on Category Boards, a square for Items on Home, and the current (possibly already stretched) proportions for every Fixture. My inference is that this is where the 48 stretched images in the saved layouts come from.
- [ ] **Drop**: rotation follows how far the pointer travels right and down, not the angle around the image, so it does not feel like turning the image.
- [ ] **Drop**: the Editor Board is scaled by window height like the public one, so images do not stay under the pointer on most screens.
- [ ] **Drop**: raising an image is unreliable. Each visit to the Editor starts counting stacking numbers again from 21, while saved numbers run as high as 201, so a pressed image lands above the ones pressed earlier in that visit but below anything saved with a higher number before.
- [ ] **Drop**: the Home Editor and the Category Editor are two near-identical copies of one file.

## Site-wide

- [ ] The browser tab reads "Liz Wood" and shows the site's favicon. Apple touch and Android icons are provided.
- [ ] Simple Analytics records visits. It is added by a Netlify extension at deploy time, not by the app's code, so a move away from Netlify has to re-add it.
- [ ] Image addresses work whatever the letter case. File names mix `.png` and `.PNG`, and the code does not always match them (`/menu/about.png` is `about.PNG` on disk). Netlify matches them anyway; another host may not.
- [ ] **Drop**: the web app manifest has an empty name.
- [ ] **Drop**: the Inter and Raleway web fonts are loaded on every page, but the site shows almost no text of its own: the not-found heading and the Editor's one button.
- [ ] **Drop**: Items, Pins and clickable Fixtures cannot be reached by keyboard and are not announced as controls to a screen reader. What the hook should mean for those visitors is an open question on the map, not a parity item.

## Dead code, not to be ported

- The `getProjectData`, `getMenuStructure` and `getProjectImages` functions. Nothing calls them, and they fail on the live site.
- The `Projects` database collection, which holds one placeholder record.
- `src/components/images/Resizable.jsx`, `src/components/layouts/projectLayout.tsx`, `src/config.ts`, `src/reportWebVitals.js` and the empty `src/pages/notfound/Editor.jsx`.
- `public/test.json`, an early layout export served publicly.
- The committed copies of `src/data/menuStructure.ts` and `src/data/projectImages.ts`, which are regenerated on every start and build.

## Decided

These seven were marked **Decide** until the developer settled them on Liz's behalf on 2026-12-03, in [Which unclear behaviours of the current site are intended?](https://github.com/mclainv/LizWoodSite/issues/15). The lines above carry the same answers in place.

1. **Fall speed.** One speed on every Board: the quick drop Home has today.
2. **The About Item.** Liz's signed polaroid opens her Instagram in a new tab, wired in by the developer. Otherwise an Item's link is optional, and the links Liz sets open only Categories and Projects.
3. **Labels.** A Label opens the Category or Project of the Items beside it, through a link stored on the Label itself. Signs that caption nothing stay plain.
4. **Grabbing cursor.** Kept: the grabbing hand shows whenever the pointer is over an Item.
5. **Project title and text.** The page keeps its look, with no typed text. The Project's name and the words of its Description are also stored as text for the browser tab, link previews and screen readers.
6. **Video.** It waits for the visitor to press play, and plays with sound.
7. **Full-size viewer.** It steps to the next and previous image.

Left to the prototypes: the exact fall on a phone (touch), and the video's still frame and how stepping looks (navigation and Project pages).
