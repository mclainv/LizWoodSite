// PROTOTYPE wiring: URL params, switcher bar, readout, choosing which layout + scale a variant uses.
import { savedLayout, reflow, portrait, SAVED } from "./layout.js";
import { mount, makeResolver } from "./board.js";

const VARIANTS = [
  { k: "A", name: "Fit" },
  { k: "B", name: "Pan" },
  { k: "C", name: "Reflow" },
  { k: "D", name: "Portrait" },
];
const BOARDS = [["Home", "HomePosition"], ["Music", "Music"], ["Concepts", "Concepts"], ["Production", "Production"], ["Fineart", "Fineart"], ["About", "About"]];

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const state = {
  variant: VARIANTS.some((v) => v.k === (params.get("variant") || "").toUpperCase()) ? params.get("variant").toUpperCase() : "A",
  board: (BOARDS.find(([a, b]) => [a, b].some((n) => n.toLowerCase() === (params.get("board") || "").toLowerCase())) || BOARDS[1])[0],
  info: params.get("info") === "1",
  fallen: new Set(),
};
const startScroll = params.has("scroll") ? Number(params.get("scroll")) : null; // test hook: ?scroll=0..1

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
  history.replaceState(null, "", u);
}

async function render(keep) {
  const vw = window.innerWidth, vh = window.innerHeight;
  lastRender = { vw, vh };
  const board = await getJson(`data/board-${boardFile(state.board)}.json`);
  const landscape = vw > vh;
  let layout, mode, s, sub, warn = false;
  if (landscape) {
    layout = savedLayout(board);
    s = Math.min(vw / layout.W, vh / layout.H);
    mode = "fit";
    sub = "landscape: same for all";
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
  } else {
    const spec = await getJson(`data/portrait-${state.board}.json`);
    if (spec) {
      layout = portrait(board, spec);
      sub = "hand layout (D)";
    } else {
      layout = reflow(board, state.board, (p) => resolve(p)?.vis);
      sub = "no hand layout (C)";
      warn = true;
    }
    s = vw / layout.W;
    mode = "scroll";
  }

  if (mode === "scroll" && layout.H * s < vh) layout.H = Math.ceil(vh / s); // short Boards still fill the screen with paper
  const prevFrac = keep && current ? current.scroller.scrollLeft / Math.max(1, current.scroller.scrollWidth - current.scroller.clientWidth) : null;
  const prevFracY = keep && current ? current.scroller.scrollTop / Math.max(1, current.scroller.scrollHeight - current.scroller.clientHeight) : null;
  current?.destroy();
  current = mount({
    stage: $("stage"), layout, s, mode, vw, vh, resolve, fallen: state.fallen,
    onToast: toast, onFall: () => updateReadout(),
  });
  current.layout = layout;
  current.view = { vw, vh, mode, landscape, s };

  // starting position / scroll restore
  const sc = current.scroller;
  if (mode === "pan") {
    const maxX = sc.scrollWidth - sc.clientWidth;
    if (startScroll != null) sc.scrollLeft = startScroll * maxX;
    else if (prevFrac != null) sc.scrollLeft = prevFrac * maxX;
    else {
      const logo = layout.nodes.find((n) => /lw-logo/i.test(n.rec.path));
      sc.scrollLeft = Math.max(0, Math.min(maxX, (logo ? logo.x + logo.w / 2 : layout.W / 2) * s - vw / 2));
    }
  } else if (mode === "scroll") {
    const maxY = sc.scrollHeight - sc.clientHeight;
    if (startScroll != null) sc.scrollTop = startScroll * maxY;
    else if (prevFracY != null) sc.scrollTop = prevFracY * maxY;
  }
  const hint = () => {
    const pan = mode === "pan";
    const max = sc.scrollWidth - sc.clientWidth;
    $("hintL").hidden = !pan || sc.scrollLeft < 24;
    $("hintR").hidden = !pan || sc.scrollLeft > max - 24;
    $("progress").hidden = !pan;
    if (pan) {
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
    `Pin long side on screen ~${Math.round(med(pw))}px (tap area >= 26px)`,
    `Fixtures ${fixes.length}/${fx} shown, ${fx - fixes.length} dropped`,
    current.missing ? `MISSING images: ${current.missing}` : "",
  ].filter(Boolean).join("\n");
}

function setVariant(i) {
  state.variant = VARIANTS[(i + VARIANTS.length) % VARIANTS.length].k;
  state.fallen.clear();
  syncUrl();
  render();
  if (window.innerWidth > window.innerHeight) toast("Landscape: every variant is the same fit-to-screen Board. Turn upright to compare.");
}
const idx = () => VARIANTS.findIndex((v) => v.k === state.variant);

// ---- bar -----------------------------------------------------------------------------------
for (const [name] of BOARDS) {
  const o = document.createElement("option");
  o.value = o.textContent = name;
  $("boardPick").append(o);
}
$("prev").onclick = () => setVariant(idx() - 1);
$("next").onclick = () => setVariant(idx() + 1);
$("boardPick").onchange = (e) => { state.board = e.target.value; state.fallen.clear(); syncUrl(); render(); };
$("reset").onclick = () => { state.fallen.clear(); render(true); };
$("info").onclick = () => { state.info = !state.info; updateReadout(); };
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "SELECT") return;
  if (e.key === "ArrowLeft") setVariant(idx() - 1);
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

syncUrl();
render();
