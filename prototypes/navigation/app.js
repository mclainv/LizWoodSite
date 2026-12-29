// PROTOTYPE: four ways of getting around the site, on the same pages. Throwaway code, no build step.
// Pages live in the hash (#/music/hole-merch); ?variant=A..D and ?motion= pick what is being judged.
import { savedLayout, portrait, norm } from "./layout.js";
import { mount, makeResolver } from "./board.js";
import { crinkle, prepare, warm } from "./motion/crinkle.js";
import { unpin } from "./motion/unpin.js";

const VARIANTS = [
  { k: "A", name: "Sidebar, fixed", sub: "today, with the bugs fixed" },
  { k: "B", name: "One paper menu", sub: "one menu everywhere" },
  { k: "C", name: "Strips", sub: "titles across the top, no drawer" },
  { k: "D", name: "Index + spread", sub: "full-screen index, Project panel" },
];
const MOTIONS = [["crinkle", "crinkle"], ["unpin", "unpinned"], ["sheet", "sheet slides"], ["drop", "page drops"], ["fade", "fade"], ["cut", "no motion"]];
const BOARDS = { "": ["HomePosition", "Home"], music: ["Music", "Music"], concepts: ["Concepts", "Concepts"], production: ["Production", "Production"], fineart: ["Fineart", "Fineart"], about: ["About", "About"] };
const JUMPS = [["/", "Home Board"], ["/music", "Music Board"], ["/about", "About Board"], ["/music/hole-merch", "Project: 4 images"], ["/concepts/paint-it-black", "Project: 8 images"], ["/fineart/organ-installation", "Project: video"], ["/fineart/boys-with-hoops", "Project: 2 images"]];

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const state = {
  variant: VARIANTS.some((v) => v.k === (params.get("variant") || "").toUpperCase()) ? params.get("variant").toUpperCase() : "B",
  motion: MOTIONS.some(([k]) => k === params.get("motion")) ? params.get("motion") : "crinkle",
};
const json = (u) => fetch(u).then((r) => r.json());
const [site, manifest] = await Promise.all([json("site.json"), json("manifest.json")]);
const boards = {}, portraits = {};
await Promise.all(Object.entries(BOARDS).map(async ([key, [file, name]]) => { boards[key] = await json(`data/board-${file}.json`); portraits[key] = await json(`data/portrait-${name}.json`); }));
const resolve = makeResolver(manifest);
const MENU_ORDER = site.categories; // Production, Concept Development, Fine Art, Music (the paper menu's order)
const ALPHA_ORDER = [...site.categories].sort((a, b) => a.key.localeCompare(b.key)); // the sidebar's order today

// ---- tiny DOM helpers ---------------------------------------------------------------------------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v; else if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat().filter((k) => k != null && k !== false));
  return el;
}
const pic = (rec, cls, alt = "") => h("img", { src: rec.file, width: rec.w, height: rec.h, class: cls, alt, draggable: "false", decoding: "async" });
const art = (path) => resolve(path);
const words = (key) => key.replace(/-/g, " ");
const link = (path, cls, ...kids) => h("a", { href: "#" + encodeURI(path), class: cls, onclick: (e) => { e.preventDefault(); go(path); } }, ...kids);
const arrow = (dir) => h("img", { src: art("/arrows/arrow4.png").file, class: "arr " + dir, alt: "", draggable: "false" });

// ---- routing --------------------------------------------------------------------------------------
function parse() {
  const p = decodeURI(location.hash.replace(/^#\/?/, "")).split("/").filter(Boolean);
  if (!p.length) return { type: "board", key: "", path: "/", depth: 0 };
  if (p.length === 1 && p[0] in BOARDS) return { type: "board", key: p[0], path: "/" + p[0], depth: 1 };
  const cat = site.categories.find((c) => c.key === p[0]);
  const pi = cat && p.length === 2 ? cat.projects.findIndex((x) => x.key === p[1]) : -1;
  if (pi > -1) return { type: "project", cat, pi, project: cat.projects[pi], path: `/${cat.key}/${p[1]}`, depth: 2 + pi / 100 };
  return { type: "missing", path: "/" + p.join("/"), depth: 1 };
}
function go(path) {
  if (parse().path === path) return closeMenu();
  location.hash = encodeURI(path);
}
window.addEventListener("hashchange", () => render());

let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2000);
}

// ---- shared pieces --------------------------------------------------------------------------------
const logoLink = (cls = "") => link("/", "logo " + cls, pic(art("/assets/LW-LOGO.PNG"), "", "Liz Wood, home"));
const exploreBtn = (cls = "") => h("button", { class: "explore " + cls, "aria-label": "Open the menu", onclick: openMenu }, pic(art("/assets/EXPLORE.PNG"), "", ""));
const closeBtn = () => h("button", { class: "close", "aria-label": "Close", onclick: () => closeMenu() }, "×");

// Categories with their Projects folded under them. opt: { order, art: 'menu'|'title', open: 'current'|'all', about, r }
function tree(opt) {
  const r = opt.r;
  const cats = opt.order.map((c) => {
    const isOpen = opt.open === "all" || (r.type === "project" && r.cat === c) || (r.type === "board" && r.key === c.key);
    const el = h("div", { class: "cat" + (isOpen ? " open" : "") },
      h("div", { class: "row" },
        link("/" + c.key, "cattitle" + (r.type === "board" && r.key === c.key ? " here" : ""), pic(opt.art === "menu" ? c.menu : c.title, "", words(c.key))),
        opt.open !== "all" && h("button", { class: "fold", "aria-label": "Show the Projects in " + c.key, onclick: () => el.classList.toggle("open") }, arrow("fold"))),
      h("ul", { class: "projs" }, c.projects.map((p) => h("li", {}, link(`/${c.key}/${p.key}`, "proj" + (r.type === "project" && r.project === p ? " here" : ""), pic(p.title, "", words(p.key)))))));
    return el;
  });
  return h("nav", { class: "tree" }, cats, opt.about && link("/about", "about" + (r.type === "board" && r.key === "about" ? " here" : ""), pic(site.about, "", "About")));
}

// Previous and next Project in the same Category. At either end the Category's own title leads back to its Board.
function pager(r) {
  const prev = r.cat.projects[r.pi - 1], next = r.cat.projects[r.pi + 1];
  const back = () => link("/" + r.cat.key, "ttl catback", pic(r.cat.title, "", "Back to " + words(r.cat.key)));
  return h("nav", { class: "pager", "aria-label": "More in " + words(r.cat.key) },
    h("div", { class: "side prev" }, arrow("left"), prev ? link(`/${r.cat.key}/${prev.key}`, "ttl", pic(prev.title, "", "Previous: " + words(prev.key))) : back()),
    h("div", { class: "side next" }, next ? link(`/${r.cat.key}/${next.key}`, "ttl", pic(next.title, "", "Next: " + words(next.key))) : back(), arrow("right")));
}

// The Gallery's pieces in order. Images open the full-size viewer; a video shows a still frame until it is pressed.
function gallery(r, { skipDesc = false } = {}) {
  const stills = r.project.gallery.filter((g) => !g.video);
  return r.project.gallery.filter((g) => !(skipDesc && g.desc)).map((g) => {
    if (g.video) {
      const box = h("button", { class: "video", "aria-label": "Play the video" }, pic(g, "", "Still from the video"), h("span", { class: "play" }));
      box.onclick = () => { const v = h("video", { src: g.video, controls: true, playsinline: true, poster: g.file }); box.replaceWith(v); v.play(); };
      return box;
    }
    const img = pic(g, "gimg" + (g.desc ? " desc" : ""), g.desc ? "Description of " + words(r.project.key) : words(r.project.key));
    img.tabIndex = 0;
    img.onclick = () => openViewer(stills, stills.indexOf(g));
    img.onkeydown = (e) => { if (e.key === "Enter") img.onclick(); };
    return img;
  });
}

// ---- Board pages (the same in every variant: saved arrangement on a wide screen, hand arrangement on an upright one) ----
function fixtureLink(rec, boardKey) {
  const p = norm(rec.path).toLowerCase(), base = p.split("/").pop().replace(/\.[a-z]+$/, "");
  if (base === "explore") return { menu: true };
  if (base === "lw-logo") return { go: "/" };
  if (base === "contact") return { toast: "Would open an email to Liz" };
  if (p.includes("/socials/insta")) return { toast: "Would open Liz's Instagram" };
  if (p.includes("/socials/linkedin")) return { toast: "Would open Liz's LinkedIn" };
  if (p.startsWith("/assets/") && site.categories.some((c) => c.key === base)) return base === boardKey ? null : { go: "/" + base };
  const b = base.replace(/-design$/, ""); // Labels: decided to become links; here guessed from the file name, in the rebuild each stores its own
  for (const c of site.categories) if (c.projects.some((x) => x.key === b)) return { go: `/${c.key}/${b}` };
  return null;
}
let cued = false;
function boardPage(page, r, vw, vh) {
  const stage = h("div", { class: "stage" });
  page.append(stage);
  const board = boards[r.key];
  let layout, s, mode;
  if (vw > vh) { layout = savedLayout(board); s = Math.min(vw / layout.W, vh / layout.H); mode = "fit"; }
  else { layout = portrait(board, portraits[r.key]); s = vw / layout.W; mode = "scroll"; if (layout.H * s < vh) layout.H = Math.ceil(vh / s); }
  const m = mount({
    stage, layout, s, mode, vw, vh, resolve, fallen: new Set(), onFall() {},
    itemRoutes: true,
    onOpen: (n) => (n.rec.route ? go(n.rec.route) : toast("Would open Liz's Instagram in a new tab")),
    fixLink: (n) => fixtureLink(n.rec, r.key),
    onFix: (n, l) => (l.menu ? openMenu() : l.go ? go(l.go) : toast(l.toast)),
  });
  if (state.variant !== "A" && !cued) { cued = true; stage.classList.add("cue"); } // B, C, D: the explore sign beckons once
  return () => m.destroy();
}

// ---- Project pages, one builder per variant -------------------------------------------------------
const projectPage = {
  // A: today's page. Sidebar on the left third, Gallery on the right; on a phone the sidebar becomes a drawer behind the explore sign.
  A(page, r, phone) {
    if (phone) page.append(h("header", { class: "topbar" }, exploreBtn(), logoLink()), h("div", { class: "gal" }, gallery(r)), pager(r));
    else page.append(h("aside", { class: "side" }, logoLink(), tree({ order: ALPHA_ORDER, art: "title", open: "current", r })), h("div", { class: "gal" }, gallery(r), pager(r)));
  },
  // B: no sidebar. The explore sign stays in the corner, a line of two titles says where you are, the Gallery is one centred column.
  B(page, r) {
    page.append(
      h("div", { class: "corner" }, exploreBtn()),
      h("div", { class: "col" },
        logoLink(),
        h("div", { class: "crumb" }, link("/" + r.cat.key, "ccat", pic(r.cat.title, "", words(r.cat.key))), arrow("right"), h("span", { class: "cproj" }, pic(r.project.title, "", words(r.project.key)))),
        h("div", { class: "gal" }, gallery(r)),
        pager(r)));
  },
  // C: two rows of titles stay at the top: every Category, then this Category's Projects. The Gallery is two columns on a wide screen.
  C(page, r) {
    const row2 = h("div", { class: "row projects" }, r.cat.projects.map((p) => link(`/${r.cat.key}/${p.key}`, "proj" + (p === r.project ? " here" : ""), pic(p.title, "", words(p.key)))));
    page.append(
      h("div", { class: "strip" },
        h("div", { class: "row cats" }, logoLink(), MENU_ORDER.map((c) => link("/" + c.key, "cattitle" + (c === r.cat ? " here" : ""), pic(c.title, "", words(c.key)))), link("/about", "about", pic(site.about, "", "About"))),
        row2),
      h("div", { class: "gal" }, gallery(r)),
      pager(r));
    // on a narrow screen both rows scroll sideways: start each one centred on where you are
    requestAnimationFrame(() => page.querySelectorAll(".strip .here").forEach((el) => { const row = el.parentElement; row.scrollLeft = el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2; }));
  },
  // D: the side panel is about this Project (its Category, its title, its Description, what comes before and after), not a site menu.
  D(page, r, phone) {
    const desc = r.project.gallery.find((g) => g.desc);
    const head = [link("/" + r.cat.key, "dcat", pic(r.cat.title, "", words(r.cat.key))), h("h1", { class: "dtitle" }, pic(r.project.title, "", words(r.project.key)))];
    if (phone) page.append(h("div", { class: "corner" }, exploreBtn()), logoLink(), ...head, h("div", { class: "gal" }, gallery(r)), pager(r));
    else page.append(
      h("aside", { class: "panel" }, h("div", { class: "prow" }, exploreBtn(), logoLink()), head, desc && h("div", { class: "ddesc" }, gallery({ ...r, project: { ...r.project, gallery: [desc] } })), pager(r)),
      h("div", { class: "gal" }, gallery(r, { skipDesc: true })));
  },
};

// ---- the menu, one per variant ----------------------------------------------------------------------
const layer = $("menuLayer");
function plainLinks(r) {
  return [...MENU_ORDER.map((c) => link("/" + c.key, "big" + (r.type === "board" && r.key === c.key ? " here" : ""), pic(c.menu, "", words(c.key)))), link("/about", "small" + (r.key === "about" ? " here" : ""), pic(site.about, "", "About"))];
}
function buildMenu(r, phone) {
  layer.textContent = "";
  layer.className = "v" + state.variant;
  const v = state.variant;
  let menu = null;
  if (v === "A" && r.type !== "project") menu = h("nav", { class: "menu sheet short" }, closeBtn(), h("div", { class: "links" }, plainLinks(r)));
  else if (v === "A" && phone) menu = h("nav", { class: "menu drawer" }, closeBtn(), logoLink(), tree({ order: ALPHA_ORDER, art: "title", open: "current", r }));
  else if (v === "B") menu = h("nav", { class: "menu sheet tall" }, closeBtn(), h("div", { class: "scroll" }, logoLink(), tree({ order: MENU_ORDER, art: "menu", open: "current", about: true, r })));
  else if (v === "C" && r.type !== "project") menu = h("nav", { class: "menu topstrip" }, plainLinks(r));
  else if (v === "D") menu = h("nav", { class: "menu index" }, closeBtn(), logoLink(), tree({ order: MENU_ORDER, art: "menu", open: "all", about: true, r }));
  if (!menu) return;
  if (v === "B") menu.addEventListener("click", (e) => { if (!layer.classList.contains("open")) { e.preventDefault(); e.stopPropagation(); openMenu(); } }, true); // its edge peeks out: press it to open
  if (v === "D") menu.addEventListener("click", (e) => { if (e.target === menu || e.target.classList.contains("tree")) closeMenu(); }); // bare paper closes it
  layer.append(h("div", { class: "scrim", onclick: () => closeMenu() }), menu);
}
function openMenu() { if (layer.querySelector(".menu")) layer.classList.add("open"); }
function closeMenu() { layer.classList.remove("open"); }

// ---- the full-size viewer: steps through the Gallery by arrows, arrow keys and swipe ------------------
const viewer = $("viewer");
let view = null;
function openViewer(list, i) {
  view = { list, i };
  const img = h("img", { class: "vimg", alt: "", draggable: "false" });
  const stage = h("div", { class: "vstage" }, img);
  const dots = h("div", { class: "dots" }, list.map(() => h("i")));
  const step = (d) => { const n = view.i + d; if (n < 0 || n >= list.length) return bump(d); view.i = n; show(d); };
  const bump = (d) => { img.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-d * 26}px)` }, { transform: "translateX(0)" }], { duration: 260 }); };
  const show = (d = 0) => {
    const g = list[view.i];
    img.src = g.file; img.alt = g.desc ? "Description" : "";
    img.classList.toggle("desc", !!g.desc);
    if (d) img.animate([{ transform: `translateX(${d * 60}px)`, opacity: 0 }, { transform: "translateX(0)", opacity: 1 }], { duration: 220, easing: "ease-out" });
    [...dots.children].forEach((el, k) => el.classList.toggle("on", k === view.i));
    prev.disabled = view.i === 0; next.disabled = view.i === list.length - 1;
  };
  const prev = h("button", { class: "vnav vprev", "aria-label": "Previous image", onclick: (e) => { e.stopPropagation(); step(-1); } }, arrow("left"));
  const next = h("button", { class: "vnav vnext", "aria-label": "Next image", onclick: (e) => { e.stopPropagation(); step(1); } }, arrow("right"));
  view.step = step;
  // swipe: the image follows the finger; a long enough pull steps, a short one springs back
  let sx = null, dx = 0;
  stage.onpointerdown = (e) => { sx = e.clientX; dx = 0; };
  stage.onpointermove = (e) => { if (sx == null) return; dx = e.clientX - sx; if (Math.abs(dx) > 8) img.style.transform = `translateX(${dx}px)`; };
  stage.onpointerup = stage.onpointercancel = (e) => {
    if (sx == null) return;
    sx = null; img.style.transform = "";
    if (Math.abs(dx) > 56) step(dx < 0 ? 1 : -1);
    else if (Math.abs(dx) < 8 && e.target !== img && e.type === "pointerup") closeViewer(); // a press on the backdrop closes
  };
  viewer.textContent = "";
  viewer.append(stage, list.length > 1 && prev, list.length > 1 && next, list.length > 1 && dots, h("button", { class: "close", "aria-label": "Close", onclick: closeViewer }, "×"));
  viewer.hidden = false;
  show();
}
function closeViewer() { viewer.hidden = true; viewer.textContent = ""; view = null; }

// ---- putting a page on screen ---------------------------------------------------------------------
const pages = $("pages");
let last = null; // { el, depth, cleanup }
let running = null; // a crinkle or an unpinning on its way: another page change finishes it at once
let press = null; // where the last press was: the pictures nearest to it let go first
window.addEventListener("pointerdown", (e) => (press = [e.clientX, e.clientY]), true);
const still = matchMedia("(prefers-reduced-motion: reduce)");
function render() {
  running?.finish(); running = null;
  closeMenu(); closeViewer();
  const r = parse(), vw = innerWidth, vh = innerHeight, phone = vw < 760;
  const el = h("div", { class: "page" });
  let cleanup = null;
  if (r.type === "board") { el.classList.add("boardpage"); cleanup = boardPage(el, r, vw, vh); }
  else if (r.type === "project") { el.classList.add("proj", "v" + state.variant, phone ? "phone" : "desk"); projectPage[state.variant](el, r, phone); }
  else el.append(h("div", { class: "missing" }, logoLink(), h("p", {}, "This page is not here."), link("/", "", "Back to the Home Board")));
  const old = last;
  const dir = !old || r.depth >= old.depth ? 1 : -1;
  last = { el, route: r, depth: r.depth, cleanup, path: r.path, size: vw + "x" + vh, variant: state.variant };
  const motion = old && old.path !== r.path ? (still.matches ? "cut" : state.motion) : "cut";
  const done = () => { old?.cleanup?.(); old?.el.remove(); el.className = el.className.replace(/ ?(in|under)-\w+| ?(fwd|back)\b/g, ""); };
  if (motion === "crinkle" || motion === "unpin") {
    // the new page goes underneath; the old one is only let go of once the movement is over
    pages.prepend(el); old.el.style.pointerEvents = "none"; old.el.style.overflow = "hidden";
    const back = dir < 0, board = r.type === "board" ? r : old.route, project = r.type === "project" ? r : old.route, pair = board.type === "board" && project.type === "project";
    running = motion === "crinkle" ? crinkle(old.el, el, { back }) : unpin(old.el, el, { back, press, hero: pair && ((item) => item.dataset.route === project.path) });
    const mine = running; mine.done.then(() => { if (running === mine) running = null; done(); });
  } else if (motion === "drop") { pages.prepend(el); old.el.classList.add("out-drop"); setTimeout(done, 560); }
  else {
    pages.append(el);
    if (motion === "cut") done();
    else { el.classList.add("in-" + motion, dir > 0 ? "fwd" : "back"); setTimeout(done, motion === "sheet" ? 460 : 300); }
  }
  if (state.motion === "crinkle" && !still.matches) { const page = el; setTimeout(() => (window.requestIdleCallback ?? setTimeout)(() => { if (last.el === page && !running) warm(page); }), 1300); }
  buildMenu(r, phone);
  const v = VARIANTS.find((x) => x.k === state.variant);
  $("label").firstElementChild.textContent = `${v.k} - ${v.name}`;
  $("label").lastElementChild.textContent = v.sub;
  $("pagePick").value = JUMPS.some(([p]) => p === r.path) ? r.path : "";
  document.title = "PROTOTYPE " + v.k + " - " + (r.type === "project" ? words(r.project.key) : r.type === "board" ? BOARDS[r.key][1] : "not found");
}

// ---- the prototype bar ------------------------------------------------------------------------------
function syncUrl() {
  const u = new URL(location.href);
  u.searchParams.set("variant", state.variant);
  u.searchParams.set("motion", state.motion);
  history.replaceState(null, "", u);
}
function cycle(d) {
  const i = VARIANTS.findIndex((v) => v.k === state.variant);
  state.variant = VARIANTS[(i + d + VARIANTS.length) % VARIANTS.length].k;
  syncUrl(); render();
}
$("prev").onclick = () => cycle(-1);
$("next").onclick = () => cycle(1);
$("motionPick").append(...MOTIONS.map(([k, n]) => h("option", { value: k }, n)));
$("motionPick").value = state.motion;
$("motionPick").onchange = (e) => { state.motion = e.target.value; syncUrl(); };
$("pagePick").append(h("option", { value: "" }, "jump to…"), ...JUMPS.map(([p, n]) => h("option", { value: p }, n)));
$("pagePick").onchange = (e) => { if (e.target.value) go(e.target.value); };
window.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
  if (e.key === "Escape") return view ? closeViewer() : closeMenu();
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const d = e.key === "ArrowLeft" ? -1 : 1;
  if (view) view.step(d); else cycle(d);
});
let resizeTimer;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (last && last.size !== innerWidth + "x" + innerHeight) render(); }, 150); });

syncUrl();
render();
if (!still.matches) (window.requestIdleCallback ?? ((f) => setTimeout(f, 600)))(() => prepare());
window.__nav = { crinkle, unpin, go, last: () => last, pages, parse };
