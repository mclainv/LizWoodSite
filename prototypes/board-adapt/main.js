// PROTOTYPE wiring: URL params, switcher bar, readout, choosing which layout + scale a variant uses.
import { savedLayout, reflow, portrait, turned, classify, DW } from "./layout.js";
import { mount, makeResolver } from "./board.js";
import { title } from "./touch.js";

const VARIANTS = [
  { k: "A", name: "Fit" },
  { k: "B", name: "Pan" },
  { k: "C", name: "Reflow" },
  { k: "D", name: "Portrait" },
  { k: "E", name: "Turn" },
  { k: "F", name: "One screen" },
  { k: "G", name: "Pan + map" },
  { k: "H", name: "D + rail" },
  { k: "I", name: "D + hold" },
  { k: "J", name: "D + map" },
  { k: "K", name: "I + exact touch" },
  { k: "L", name: "New Home" },
  { k: "M", name: "One tap" },
  { k: "N", name: "Pick first" },
  { k: "O", name: "Throw" },
];
const RULE = { M: "one", N: "pick", O: "throw" }; // round 6: how a finger opens and unpins (touch.js)
const RETIRED = "ABCDEFGHIJKL".split(""); // earlier rounds, settled: still open by URL, skipped by the arrows
const MAX_W = 600; // L: an upright Board stops growing at this width and sits centred, paper to the edges
const RAIL_W = 36; // H: width of the free paper margin that holds the string and pin
const BOARDS = [["Home", "HomePosition"], ["Music", "Music"], ["Concepts", "Concepts"], ["Production", "Production"], ["Fineart", "Fineart"], ["About", "About"]];

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const state = {
  variant: VARIANTS.some((v) => v.k === (params.get("variant") || "").toUpperCase()) ? params.get("variant").toUpperCase() : "M",
  board: (BOARDS.find(([a, b]) => [a, b].some((n) => n.toLowerCase() === (params.get("board") || "").toLowerCase())) || BOARDS[1])[0],
  info: params.get("info") === "1",
  fallen: new Set(),
};
const startScroll = params.has("scroll") ? Number(params.get("scroll")) : null; // test hook: ?scroll=0..1
const slop = Number(params.get("slop") || 0); // K: widen each exact touch area by this many screen px
let showMasks = params.get("show") === "1"; // K: paint the touchable cells over each Item
let masks = null, maskLoad = null; // K only: masks.json and what it cost to fetch

// round 6 settings, shared by M, N and O: the smallest touch area of a Pin (screen px) and how an unpinned Item falls
const PINS = [26, 36, 44, 52], FALLS = ["drop", "tumble", "flutter"];
const tune = { pin: PINS.includes(Number(params.get("pin"))) ? Number(params.get("pin")) : 44, fall: FALLS.includes(params.get("fall")) ? params.get("fall") : "drop" };
const newTally = () => ({ opened: 0, mistaken: 0, misses: [], pins: 0, outside: 0, furthest: 0, fell: 0, lastFall: 0 });
let tally = newTally();
const likeL = () => state.variant >= "L"; // L's Boards: the new Home, and the 600 px cap
const exactTouch = () => state.variant >= "K";
const boardFile = (name) => BOARDS.find(([a]) => a === name)[1];
const cache = {};
const getJson = async (url) => {
  if (!(url in cache)) cache[url] = fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return cache[url];
};
const manifest = await getJson("manifest.json");
const resolve = makeResolver(manifest);

let current = null; // mounted Board
let lastRender = { vw: 0, vh: 0 };
let toastTimer;

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 1800);
}

function syncUrl() {
  const u = new URL(location.href);
  u.searchParams.set("variant", state.variant);
  u.searchParams.set("board", state.board);
  if (RULE[state.variant]) { u.searchParams.set("pin", tune.pin); u.searchParams.set("fall", tune.fall); }
  history.replaceState(null, "", u);
}

async function render(keep) {
  const vw = window.innerWidth, vh = window.innerHeight;
  lastRender = { vw, vh };
  const board = await getJson(`data/board-${boardFile(state.board)}.json`);
  const landscape = vw > vh;
  const hasText = board.fixedImages.some((r) => classify(r) === "text"); // About is paragraphs, not a pile: E and F are not built for it
  let layout, mode, s, sub, warn = false, pinned = null, aid = null;
  if (landscape) {
    layout = savedLayout(board);
    s = Math.min(vw / layout.W, vh / layout.H);
    mode = "fit";
    sub = RULE[state.variant] ? "sideways" : "landscape: same for all";
  } else if (state.variant === "A") {
    layout = savedLayout(board);
    s = vw / layout.W;
    mode = "fit";
    sub = "upright";
  } else if (state.variant === "B") {
    layout = savedLayout(board);
    s = vh / layout.H;
    mode = "pan";
    sub = "upright";
  } else if (state.variant === "C") {
    layout = reflow(board, state.board, (p) => resolve(p)?.vis);
    s = vw / layout.W;
    mode = "scroll";
    sub = "upright";
  } else if (state.variant === "E" && hasText) {
    layout = reflow(board, state.board, (p) => resolve(p)?.vis);
    s = vw / layout.W;
    mode = "scroll";
    sub = "text Board: not built (C)";
    warn = true;
  } else if (state.variant === "E") {
    // the saved arrangement turned on its side: scroll down, pieces about as big as in D
    layout = turned(board, state.board, (p) => resolve(p)?.vis, { sy: 1.05 });
    s = vw / layout.W;
    mode = "scroll";
    sub = "upright: turned, scrolls";
  } else if (state.variant === "F" && hasText) {
    layout = reflow(board, state.board, (p) => resolve(p)?.vis);
    s = vw / layout.W;
    mode = "scroll";
    sub = "text Board: not built (C)";
    warn = true;
  } else if (state.variant === "F") {
    // the same turn, shrunk until the whole Board fits this screen: nothing scrolls
    const Hd = Math.floor((DW * vh) / vw);
    // tighter vertical spacing lets the pieces be bigger; take the loosest spacing that still gives decent-sized pieces
    const fit = (sy) => {
      const make = (k) => turned(board, state.board, (p) => resolve(p)?.vis, { k, sy, compact: true });
      let lo = 0.2, hi = 0.95;
      for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (make(mid).H <= Hd) lo = mid; else hi = mid; }
      return { k: lo, layout: make(lo) };
    };
    let pick = null;
    for (const sy of [0.85, 0.72, 0.6]) { pick = fit(sy); if (pick.k >= 0.42) break; }
    layout = pick.layout;
    layout.H = Hd;
    s = vw / layout.W;
    mode = "fit";
    sub = "upright: turned, no scroll";
  } else if (state.variant === "G") {
    // B, with Explore / Logo / Contact pinned to the screen and a small map of the whole Board
    layout = savedLayout(board);
    pinned = layout.nodes.filter((n) => ["logo", "explore", "contact"].includes(classify(n.rec)));
    layout.nodes = layout.nodes.filter((n) => !pinned.includes(n));
    s = vh / layout.H;
    mode = "pan";
    sub = "upright: map + pinned header";
  } else {
    const spec = await getJson(`data/portrait-${state.board}${likeL() && state.board === "Home" ? "2" : ""}.json`);
    if (spec) {
      layout = portrait(board, spec);
      sub = "hand layout (D)";
    } else {
      layout = reflow(board, state.board, (p) => resolve(p)?.vis);
      sub = "no hand layout (C)";
      warn = true;
    }
    // round 3: D with something to help the scrolling (a touch that starts on an Item drags it, and Items cover most of the screen)
    aid = { H: "rail", I: "hold", J: "map", K: "hold", L: "hold", M: "hold", N: "hold", O: "hold" }[state.variant] || null;
    if (aid) sub = { rail: "margin + pin on a string", hold: "swipe scrolls, hold lifts", map: "map strip" }[aid] + (spec ? "" : " (C)");
    if (exactTouch()) {
      // round 4: I, but an Item is only touched where its picture is visible
      sub = "hold, exact touch, edge scroll" + (slop ? ` +${slop}px` : "");
      if (RULE[state.variant]) sub = { one: "Pin tap = falls", pick: "2nd tap acts", throw: "or fling it off" }[RULE[state.variant]];
      if (!masks) {
        const t0 = performance.now();
        masks = await getJson("masks.json");
        const e = performance.getEntriesByName(new URL("masks.json", location.href).href).pop();
        maskLoad = { ms: performance.now() - t0, wire: e?.transferSize || 0, raw: e?.decodedBodySize || 0 };
      }
    }
    s = (aid === "rail" ? vw - RAIL_W : likeL() ? Math.min(vw, MAX_W) : vw) / layout.W;
    mode = "scroll";
  }

  if (mode === "scroll" && layout.H * s < vh) layout.H = Math.ceil(vh / s); // short Boards still fill the screen with paper
  const prevFrac = keep && current ? current.scroller.scrollLeft / Math.max(1, current.scroller.scrollWidth - current.scroller.clientWidth) : null;
  const prevFracY = keep && current ? current.scroller.scrollTop / Math.max(1, current.scroller.scrollHeight - current.scroller.clientHeight) : null;
  const rule = RULE[state.variant];
  if (rule) {
    if (!masks) masks = await getJson("masks.json"); // also held sideways, where the older variants had none
    linkSigns(layout, board);
  }
  $("tune").hidden = !rule;
  current?.destroy();
  current = mount({
    stage: $("stage"), layout, s, mode, vw, vh, resolve, fallen: state.fallen,
    onToast: toast, onFall: () => { updateReadout(); mapRefresh?.(); },
    ox: aid === "rail" ? 0 : undefined, hold: aid === "hold",
    bleed: likeL(),
    touch: rule ? { rule, target: tune.pin, fall: tune.fall, edgeBottom: 106, show: showMasks, onOpen: openPage, onHome, onPin, onFall: (f) => { tally.fell++; tally.lastFall = f.ms; updateReadout(); } } : null,
    maskFor: (rule || (exactTouch() && !landscape)) && masks ? (file) => masks[file] : null, slop, showMasks,
    edge: exactTouch() && params.get("edge") !== "0" ? { bottom: 64 } : null, // 64 = this prototype's bar; the real site has nothing there
  });
  current.layout = layout;
  current.view = { vw, vh, mode, landscape, s };

  // starting position / scroll restore
  const sc = current.scroller;
  if (mode === "pan") {
    const maxX = sc.scrollWidth - sc.clientWidth;
    if (startScroll != null) sc.scrollLeft = startScroll * maxX;
    else if (prevFrac != null) sc.scrollLeft = prevFrac * maxX;
    else if (pinned) sc.scrollLeft = 0;
    else {
      const logo = layout.nodes.find((n) => /lw-logo/i.test(n.rec.path));
      sc.scrollLeft = Math.max(0, Math.min(maxX, (logo ? logo.x + logo.w / 2 : layout.W / 2) * s - vw / 2));
    }
  } else if (mode === "scroll") {
    const maxY = sc.scrollHeight - sc.clientHeight;
    if (startScroll != null) sc.scrollTop = startScroll * maxY;
    else if (prevFracY != null) sc.scrollTop = prevFracY * maxY;
  }
  // G extras: pinned header + map
  $("pinhead").textContent = "";
  let drawMapView = () => {};
  if (pinned) {
    for (const n of pinned) {
      const role = classify(n.rec), img = document.createElement("img");
      img.src = resolve(n.rec.path).file;
      img.alt = n.rec.alt || "";
      const w = n.w * s * (role === "logo" ? 0.82 : 0.6);
      img.style.cssText = `width:${w}px;top:${role === "logo" ? 6 : 2}px;` + (role === "explore" ? "left:2px" : role === "contact" ? "right:2px" : `left:${(vw - w) / 2}px`);
      $("pinhead").append(img);
    }
  }
  const mapAxis = pinned ? "x" : aid === "map" ? "y" : null;
  $("map").hidden = !mapAxis;
  $("map").className = mapAxis === "y" ? "side" : "";
  if (mapAxis) {
    const map = $("map"), MW = mapAxis === "x" ? 164 : 56, m = MW / layout.W;
    map.style.width = MW + "px";
    map.style.height = layout.H * m + "px";
    const fillMap = () => {
      map.querySelector(".mini")?.remove();
      const mini = current.board.cloneNode(true);
      mini.removeAttribute("id");
      mini.className = "mini";
      mini.style.transform = `scale(${m})`;
      map.prepend(mini);
    };
    fillMap();
    drawMapView = () => {
      const v = map.querySelector(".view");
      if (mapAxis === "x") v.style.cssText = `top:0;bottom:0;left:${(sc.scrollLeft / s) * m}px;width:${(vw / s) * m}px`;
      else v.style.cssText = `left:0;right:0;top:${(sc.scrollTop / s) * m}px;height:${(vh / s) * m}px`;
    };
    const jump = (e) => {
      const r = map.getBoundingClientRect();
      if (mapAxis === "x") sc.scrollLeft = ((e.clientX - r.left) / m) * s - vw / 2;
      else sc.scrollTop = ((e.clientY - r.top) / m) * s - vh / 2;
    };
    map.onpointerdown = (e) => { map.setPointerCapture(e.pointerId); jump(e); };
    map.onpointermove = (e) => { if (map.hasPointerCapture(e.pointerId)) jump(e); };
    mapRefresh = () => setTimeout(fillMap, 0);
  } else mapRefresh = null;
  // H: a strip of bare paper down the right edge (always free to swipe on) with a pin on a string; drag the pin to scroll
  const rail = $("rail");
  rail.hidden = aid !== "rail";
  let drawRail = () => {};
  if (aid === "rail") {
    const top = 10, len = vh - top - 70 - 44; // stops above the switcher bar; 44 = thumb height
    let d = `M${RAIL_W / 2} ${top}`;
    for (let y = top + 22; y < top + len + 44; y += 22) d += ` L${(RAIL_W / 2 + Math.sin(y * 0.9) * 1.6).toFixed(1)} ${y}`;
    rail.querySelector("svg").setAttribute("viewBox", `0 0 ${RAIL_W} ${vh}`);
    rail.querySelector("path").setAttribute("d", d);
    const thumb = rail.querySelector(".thumb");
    thumb.querySelector("img").src = resolve("/tapes/pink_pin.png").file;
    const maxY = () => sc.scrollHeight - sc.clientHeight;
    drawRail = () => { thumb.style.top = top + (maxY() ? sc.scrollTop / maxY() : 0) * len + "px"; };
    let off = 0;
    thumb.onpointerdown = (e) => { thumb.setPointerCapture(e.pointerId); off = e.clientY - thumb.getBoundingClientRect().top; thumb.classList.add("on"); e.preventDefault(); };
    thumb.onpointermove = (e) => { if (thumb.hasPointerCapture(e.pointerId)) sc.scrollTop = Math.max(0, Math.min(1, (e.clientY - off - top) / len)) * maxY(); };
    thumb.onpointerup = thumb.onpointercancel = () => thumb.classList.remove("on");
  }
  const hint = () => {
    drawRail();
    const pan = mode === "pan";
    const max = sc.scrollWidth - sc.clientWidth;
    $("hintL").hidden = !pan || sc.scrollLeft < 24;
    $("hintR").hidden = !pan || sc.scrollLeft > max - 24;
    $("progress").hidden = !pan || !!pinned;
    if (mapAxis) drawMapView();
    if (pan && !pinned) {
      const i = $("progress").firstElementChild;
      i.style.left = (sc.scrollLeft / sc.scrollWidth) * 100 + "%";
      i.style.width = (sc.clientWidth / sc.scrollWidth) * 100 + "%";
    }
  };
  sc.addEventListener("scroll", hint, { passive: true });
  hint();

  $("label").firstElementChild.textContent = `${state.variant} - ${VARIANTS.find((v) => v.k === state.variant).name}`;
  const small = $("label").lastElementChild;
  small.textContent = sub;
  small.className = warn ? "warn" : "";
  $("boardPick").value = state.board;
  updateReadout(board);
}

// ---- round 6: links, the stand-in Project page, and the tally ----------------------------------
// Which signs open something. The real site stores a link with each Label; here it is matched by name, once, for the prototype.
function linkSigns(layout, board) {
  const slug = (p) => { try { p = decodeURIComponent(p); } catch {} return p.split("/").pop().replace(/\.[^.]+$/, "").toLowerCase().replace(/-design$/, ""); };
  const routes = [...new Set(board.draggableImages.map((r) => r.route).filter(Boolean))];
  for (const n of layout.nodes) {
    if (n.kind !== "fix") continue;
    const role = classify(n.rec), name = slug(n.rec.path);
    if (role === "logo") n.link = "home";
    else if (role === "explore") n.link = "/the-menu";
    else if (role === "contact") n.link = "/an-email-to-Liz";
    else if (role === "social" && /insta|linkedin/.test(name)) n.link = "/" + name;
    else if (/liz-print/.test(name)) n.link = "/about";
    else if (role === "label") n.link = routes.find((r) => slug(r) === name) || routes.find((r) => slug(r).startsWith(name) || name.startsWith(slug(r))) || null;
  }
}
let opened = null;
function openPage(route, info) {
  if (!route) return toast("This one has no link: nothing to open");
  tally.opened++;
  opened = info;
  $("sheet").querySelector("b").textContent = title(route);
  $("sheet").querySelector("small").textContent = route;
  $("sheet").hidden = false;
  history.pushState({ sheet: true }, ""); // so the phone's own back button and edge swipe behave as they would on the real site
  updateReadout();
}
window.addEventListener("popstate", () => {
  if ($("sheet").hidden) return;
  $("sheet").hidden = true;
  state.fallen.clear(); // coming back to a Board restores Liz's layout (parity checklist)
  render(true);
});
$("backOk").onclick = () => history.back();
$("backOops").onclick = () => { tally.mistaken++; if (opened?.near < 80) tally.misses.push(Math.round(opened.near)); history.back(); };
function onHome() { state.fallen.clear(); render(true); toast("The logo goes Home, and re-pins everything"); }
function onPin({ off }) { tally.pins++; if (off > 0.5) { tally.outside++; tally.furthest = Math.max(tally.furthest, off); } updateReadout(); }
function drawTune() { $("tunePin").textContent = `Pin area ${tune.pin}`; $("tuneFall").textContent = `Fall: ${tune.fall}`; $("tuneShow").classList.toggle("on", showMasks); }
$("tunePin").onclick = () => { tune.pin = PINS[(PINS.indexOf(tune.pin) + 1) % PINS.length]; drawTune(); syncUrl(); render(true); };
$("tuneFall").onclick = () => { tune.fall = FALLS[(FALLS.indexOf(tune.fall) + 1) % FALLS.length]; drawTune(); syncUrl(); state.fallen.clear(); render(true); toast({ drop: "Straight down, as Home does today", tumble: "The same speed, turning as it goes", flutter: "Like a sheet of paper, slower" }[tune.fall]); };
$("tuneShow").onclick = () => { showMasks = !showMasks; drawTune(); render(true); };

let mapRefresh = null; // G: redraw the map after an Item moves or falls
window.__proto = { get current() { return current; } }; // test hook for the headless checks
window.addEventListener("pointerup", () => { mapRefresh?.(); if (exactTouch()) updateReadout(); });

let boardData = null;
async function updateReadout(board) {
  if (board) boardData = board;
  const ro = $("readout");
  $("info").classList.toggle("on", state.info);
  ro.hidden = !state.info;
  if (!state.info || !current || !boardData) return;
  const { vw, vh, mode, landscape, s } = current.view;
  const L = current.layout;
  const items = L.nodes.filter((n) => n.kind === "item");
  const fixes = L.nodes.filter((n) => n.kind === "fix");
  const sw = items.map((n) => n.w * s).sort((a, b) => a - b);
  const pw = items.filter((n) => n.pin).map((n) => Math.max(n.pin.w, n.pin.h) * s).sort((a, b) => a - b);
  const med = (a) => (a.length ? a[Math.floor(a.length / 2)] : 0);
  const fx = boardData.fixedImages.length;
  const gone = state.fallen.size;
  ro.textContent = [
    `viewport ${vw}x${vh} @${devicePixelRatio}x  ${landscape ? "landscape" : "portrait"}`,
    `variant ${state.variant}  mode ${landscape ? "fit-both (landscape)" : mode}`,
    `scale ${s.toFixed(3)}  (${L.note.split(";")[0]})`,
    `Board ${L.W}x${L.H}px -> ${Math.round(L.W * s)}x${Math.round(L.H * s)} on screen`,
    `Items ${items.length - gone}/${boardData.draggableImages.length} shown, ${gone} fallen`,
    `Item width on screen ${Math.round(sw[0])}-${Math.round(sw[sw.length - 1])}px (median ${Math.round(med(sw))})`,
    `Pin long side on screen ~${Math.round(med(pw))}px (tap area >= ${RULE[state.variant] ? tune.pin : 26}px)`,
    `Fixtures ${fixes.length}/${fx} shown, ${fx - fixes.length} dropped`,
    current.missing ? `MISSING images: ${current.missing}` : "",
    maskLoad && exactTouch() ? `masks.json ${maskLoad.raw} B (${maskLoad.wire} B on the wire) in ${maskLoad.ms.toFixed(0)} ms; ${current.masked} Items masked` : "",
    RULE[state.variant] ? `opened ${tally.opened}, by mistake ${tally.mistaken}${tally.misses.length ? ` (px from the nearest Pin: ${tally.misses.join(", ")})` : ""}` : "",
    RULE[state.variant] ? `Pin taps ${tally.pins}: ${tally.outside} landed outside the drawn Pin, furthest ${tally.furthest.toFixed(0)}px` : "",
    RULE[state.variant] && tally.fell ? `${tally.fell} fell, the last in ${(tally.lastFall / 1000).toFixed(1)}s` : "",
    exactTouch() && !RULE[state.variant] ? `touch tests ${current.stats.tests}, ${current.stats.tests ? ((current.stats.ms / current.stats.tests) * 1000).toFixed(0) : 0} us each; ${current.stats.through} touches went through a gap` : "",
  ].filter(Boolean).join("\n");
}

function setVariant(i, dir = 1) {
  const at = (j) => VARIANTS[((j % VARIANTS.length) + VARIANTS.length) % VARIANTS.length].k;
  while (RETIRED.includes(at(i))) i += dir;
  state.variant = at(i);
  state.fallen.clear();
  tally = newTally();
  syncUrl();
  render();
  if (RULE[state.variant]) return toast({ one: "Tap a picture to open it, tap its Pin to let it fall", pick: "Tap a piece to pick it out, then tap its Pin or the tag", throw: "As One tap, and you can throw a piece off the Board" }[RULE[state.variant]]);
  if (window.innerWidth > window.innerHeight) toast("Landscape: every variant is the same fit-to-screen Board. Turn upright to compare.");
  else if (state.variant === "H") toast("Swipe the margin, or drag the pin down its string");
  else if (state.variant === "I") toast("Swipe anywhere to scroll. Press and hold a piece to pick it up, or pull it sideways");
  else if (state.variant === "J") toast("Drag the little map to move around");
  else if (state.variant === "L") toast("K's touch rules, Home recomposed as a pile, and on a tablet the Board stops growing at 600 px wide");
  else if (state.variant === "K") toast("Like I, but a piece is only touched where you can see it. Hold one and carry it to the top or bottom edge");
}
const idx = () => VARIANTS.findIndex((v) => v.k === state.variant);

// ---- bar -----------------------------------------------------------------------------------
for (const [name] of BOARDS) {
  const o = document.createElement("option");
  o.value = o.textContent = name;
  $("boardPick").append(o);
}
$("prev").onclick = () => setVariant(idx() - 1, -1);
$("next").onclick = () => setVariant(idx() + 1);
$("boardPick").onchange = (e) => { state.board = e.target.value; state.fallen.clear(); syncUrl(); render(); };
$("reset").onclick = () => { state.fallen.clear(); render(true); };
$("info").onclick = () => { state.info = !state.info; updateReadout(); };
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "SELECT") return;
  if (e.key === "ArrowLeft") setVariant(idx() - 1, -1);
  if (e.key === "ArrowRight") setVariant(idx() + 1);
});
let rt;
const onResize = () => {
  clearTimeout(rt);
  rt = setTimeout(() => {
    if (window.innerWidth !== lastRender.vw || window.innerHeight !== lastRender.vh) render(true);
  }, 120);
};
window.addEventListener("resize", onResize);
window.addEventListener("orientationchange", onResize);

drawTune();
syncUrl();
render();
