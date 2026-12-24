// PROTOTYPE Board renderer + pointer interaction (drag Item, tap Pin to drop, tap Item for a toast, mouse pan).
// Drawing rules copied from the old app's Draggable.jsx / Fixed.jsx: absolute left/top, rotate() about the element centre,
// Pin absolutely positioned inside its Item and rotated about its own centre.

import { norm } from "./layout.js";
import { attachTouch } from "./touch.js";

export function makeResolver(manifest) {
  const lower = new Map();
  for (const [k, v] of Object.entries(manifest)) lower.set(norm(k).toLowerCase(), v);
  return (p) => manifest[p] || manifest[norm(p)] || lower.get(norm(p).toLowerCase()) || null;
}

const PAPER_ASPECT = 3300 / 5100; // height / width of paper.jpg

let topZ = 100000;

// opts: { stage, layout, s, mode: 'fit'|'pan'|'scroll', vw, vh, resolve, fallen:Set, onToast, onFall, ox?: left offset override, hold?: bool,
//         maskFor?: (file) => mask, slop?: screen px, showMasks?: bool, edge?: { bottom: px covered at the bottom of the screen } }
// edge (variant K, scrolling Boards): an Item held near the top or bottom of the screen carries the Board along, so it can be moved anywhere.
// maskFor (variant K): an Item is only touched where its picture is visible. A touch on a see-through part goes to the Item underneath, or to the Board.
// hold: a touch on an Item no longer drags at once. Up/down scrolls the page; pressing and holding (HOLD_MS) lifts the Item, and so does pulling it sideways.
export function mount(opts) {
  const { stage, layout, s, mode, vw, vh, resolve, fallen, onToast, onFall, hold, maskFor, slop = 0, showMasks, edge, bleed } = opts;
  const stats = { tests: 0, ms: 0, through: 0 };
  const maskOf = new Map(); // Item id -> { w, h, d: base64, bits?: Uint8Array } from masks.json
  const { W, H } = layout;
  stage.textContent = "";

  const scroller = document.createElement("div");
  scroller.id = "scroller";
  if (mode === "pan") scroller.className = "pan-x";
  if (mode === "scroll") scroller.className = "pan-y";

  const sw = W * s, sh = H * s;
  const ox = opts.ox ?? Math.max(0, (vw - sw) / 2), oy = Math.max(0, (vh - sh) / 2);
  const sizer = document.createElement("div");
  sizer.id = "sizer";
  sizer.style.cssText = `width:${sw}px;height:${sh}px;margin:${oy}px 0 0 ${ox}px`;
  if (mode === "scroll") sizer.style.marginBottom = "0";

  const board = document.createElement("div");
  board.id = "board";
  board.style.cssText = `width:${W}px;height:${H}px;transform:scale(${s})`;
  if (mode !== "fit") board.classList.add("clip");
  if (hold) board.classList.add("hold");
  const side = bleed && mode === "scroll" ? ox / s : 0; // L: Board px of bare paper on each side when the Board is narrower than the screen
  if (side) { board.classList.remove("clip"); board.style.overflowY = "clip"; board.style.overflowX = "visible"; }

  // paper
  if (mode === "pan") {
    const p = document.createElement("div");
    p.className = "paper";
    p.style.cssText = `top:0;height:100%;background-size:cover`;
    board.append(p);
  } else if (mode === "scroll") {
    const stripH = (W + 2 * side) * PAPER_ASPECT;
    for (let i = 0, y = 0; y < H; i++, y += stripH) {
      const p = document.createElement("div");
      p.className = "paper" + (i % 2 ? " flip" : "");
      p.style.cssText = `top:${y}px;height:${stripH + 1}px` + (side ? `;left:${-side}px;width:${W + 2 * side}px` : "");
      board.append(p);
    }
  }

  const els = new Map();
  const nodes = new Map();
  let missing = 0;
  for (const n of layout.nodes) {
    const img = resolve(n.rec.path);
    if (!img) { missing++; console.warn("no image for", n.rec.path); continue; }
    nodes.set(n.id, n);
    const box = document.createElement("div");
    box.className = n.kind === "item" ? "item" : "fix";
    box.dataset.id = n.id;
    box.style.cssText = `left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px;z-index:${n.z};transform:${n.tf || `rotate(${n.rot}deg)`}`;
    if (fallen.has(n.id)) box.style.display = "none";
    const pic = document.createElement("img");
    pic.src = img.file;
    pic.alt = n.rec.alt || "";
    pic.draggable = false;
    pic.decoding = "async";
    if (n.kind === "item") {
      pic.className = "pic";
      box.append(pic);
      const mask = maskFor?.(img.file);
      if (mask) {
        maskOf.set(n.id, mask);
        if (showMasks) box.append(maskPicture(mask));
      }
      const pr = resolve(n.pin.src);
      if (pr) {
        // tap target: at least ~26 screen px, but never more than 60% of the Item
        const cx = n.pin.x + n.pin.w / 2, cy = n.pin.y + n.pin.h / 2;
        const hw = Math.min(Math.max(n.pin.w, 26 / s), n.w * 0.6), hh = Math.min(Math.max(n.pin.h, 26 / s), n.h * 0.6);
        const hit = document.createElement("div");
        hit.className = "pinhit";
        hit.style.cssText = `left:${cx - hw / 2}px;top:${cy - hh / 2}px;width:${hw}px;height:${hh}px`;
        const pimg = document.createElement("img");
        pimg.src = pr.file;
        pimg.alt = "pin";
        pimg.draggable = false;
        pimg.style.cssText = `left:${(hw - n.pin.w) / 2}px;top:${(hh - n.pin.h) / 2}px;width:${n.pin.w}px;height:${n.pin.h}px;transform:rotate(${n.pin.rot}deg)`;
        hit.append(pimg);
        box.append(hit);
      }
      els.set(n.id, box);
    } else {
      // Fixture: the <img> itself is the positioned element (as in Fixed.jsx)
      pic.className = "fix" + (n.halo ? " halo" : "");
      pic.style.cssText = box.style.cssText;
      pic.dataset.id = n.id;
      board.append(pic);
      continue;
    }
    board.append(box);
  }
  sizer.append(board);
  scroller.append(sizer);
  stage.append(scroller);

  // ---- exact touch areas (variant K) ---------------------------------------------------------
  function bitsOf(m) { return (m.bits ??= Uint8Array.from(atob(m.d), (c) => c.charCodeAt(0))); }
  // is the Item's picture visible under this screen point? Undo the Board's scale and the Item's rotation, then look the cell up.
  function visibleAt(n, cx, cy) {
    const m = maskOf.get(n.id);
    if (!m) return true;
    const t0 = performance.now();
    const br = board.getBoundingClientRect();
    const dx = (cx - br.left) / s - (n.x + n.w / 2), dy = (cy - br.top) / s - (n.y + n.h / 2);
    const a = (-n.rot * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
    const u = (dx * cos - dy * sin) / n.w + 0.5, v = (dx * sin + dy * cos) / n.h + 0.5;
    const bits = bitsOf(m), col = Math.floor(u * m.w), row = Math.floor(v * m.h);
    const rx = Math.ceil((slop / (n.w * s)) * m.w), ry = Math.ceil((slop / (n.h * s)) * m.h); // ?slop= widens the touch by that many screen px
    let hit = false;
    for (let y = Math.max(0, row - ry); y <= Math.min(m.h - 1, row + ry) && !hit; y++)
      for (let x = Math.max(0, col - rx); x <= Math.min(m.w - 1, col + rx); x++) {
        const i = y * m.w + x;
        if (bits[i >> 3] & (0x80 >> (i & 7))) { hit = true; break; }
      }
    stats.tests++;
    stats.ms += performance.now() - t0;
    return hit;
  }
  // ?show=1: paint the touchable cells over the picture, to see why a touch did or did not land
  function maskPicture(m) {
    const c = document.createElement("canvas");
    c.width = m.w; c.height = m.h; c.className = "maskpic";
    const g = c.getContext("2d"), bits = bitsOf(m);
    g.fillStyle = "rgba(212,51,43,.38)";
    for (let i = 0; i < m.w * m.h; i++) if (bits[i >> 3] & (0x80 >> (i & 7))) g.fillRect(i % m.w, Math.floor(i / m.w), 1, 1);
    return c;
  }

  // ---- pointer interaction -------------------------------------------------------------------
  // round 6 (M, N, O): everything a finger does lives in touch.js instead
  if (opts.touch) {
    const touch = attachTouch({ scroller, board, layout, s, mode, vw, vh, side, nodes, els, maskOf, bitsOf, resolve, fallen, opts: opts.touch });
    return { scroller, board, s, ox, oy, missing, nodes, stats, masked: maskOf.size, maskOf, touch, destroy: touch.destroy };
  }
  let cur = null;
  const HOLD_MS = 280;
  // put a dragged Item under the pointer: screen delta / scale = Board delta, plus however far the Board has scrolled since the drag began
  const place = (c) => {
    c.n.x = c.nx + (c.px - c.sx) / s;
    c.n.y = c.ny + (c.py - c.sy + scroller.scrollTop - c.st0) / s;
    c.el.style.left = c.n.x + "px";
    c.el.style.top = c.n.y + "px";
  };
  const EDGE = 84, EDGE_MAX = 15; // screen px from the edge where scrolling starts; fastest speed in px a frame, reached at the very edge
  let edgeRaf = 0;
  const edgeTick = () => {
    edgeRaf = 0;
    const c = cur;
    if (!edge || mode !== "scroll" || !c || c.type !== "drag" || !c.moved) return;
    const low = vh - edge.bottom - EDGE;
    const v = c.py < EDGE ? -EDGE_MAX * Math.min(1, (EDGE - c.py) / EDGE) : c.py > low ? EDGE_MAX * Math.min(1, (c.py - low) / EDGE) : 0;
    if (!v) return;
    const before = scroller.scrollTop;
    scroller.scrollTop = before + v;
    if (scroller.scrollTop !== before) place(c);
    edgeRaf = requestAnimationFrame(edgeTick); // keeps going while the finger rests in the zone, where no move events arrive
  };
  const lift = (c) => {
    c.type = "drag"; c.moved = true; c.lifted = true; c.st0 = scroller.scrollTop; c.px = c.sx; c.py = c.sy;
    c.n.z = ++topZ; c.el.style.zIndex = c.n.z;
    c.el.classList.add("lifted");
    c.el.style.transform = `rotate(${c.n.rot}deg) scale(1.06)`;
    navigator.vibrate?.(12);
  };
  const settle = (c) => { clearTimeout(c.timer); if (c.lifted) { c.el.classList.remove("lifted"); c.el.style.transform = `rotate(${c.n.rot}deg)`; } };
  board.addEventListener("contextmenu", (e) => e.preventDefault()); // a long press on a picture must not open the browser's image menu
  // once an Item is in the hand the page must not scroll under it (the touch began on an element that allows vertical panning)
  board.addEventListener("touchmove", (e) => { if (hold && cur && cur.type === "drag") e.preventDefault(); }, { passive: false });
  board.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    let itemEl = e.target.closest(".item");
    let isPin = !!e.target.closest(".pinhit");
    if (maskFor && itemEl && !isPin) {
      // walk down the pile under the finger to the first Item whose picture (or Pin) is really there
      const top = itemEl;
      itemEl = null;
      for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
        const it = el.closest?.(".item");
        if (!it || !it.dataset.id || !board.contains(it) || it.classList.contains("falling")) continue;
        if (el.closest(".pinhit")) { itemEl = it; isPin = true; break; }
        if (el.classList.contains("pic") && visibleAt(nodes.get(it.dataset.id), e.clientX, e.clientY)) { itemEl = it; break; }
      }
      if (itemEl !== top) stats.through++;
    }
    if (itemEl && itemEl.dataset.id) {
      if (itemEl.classList.contains("falling")) return;
      const n = nodes.get(itemEl.dataset.id);
      cur = { type: isPin ? "pin" : "drag", n, el: itemEl, id: e.pointerId, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, st0: scroller.scrollTop, nx: n.x, ny: n.y, moved: false };
      if (hold && !isPin && e.pointerType !== "mouse") {
        // wait: a still finger lifts the Item after HOLD_MS; until then the browser is free to scroll
        const c = cur;
        c.type = "wait";
        c.timer = setTimeout(() => { if (cur === c && c.type === "wait") { c.sx = c.lx ?? c.sx; c.sy = c.ly ?? c.sy; lift(c); } }, HOLD_MS);
        return;
      }
      if (!isPin) { n.z = ++topZ; itemEl.style.zIndex = n.z; }
      e.preventDefault();
    } else if (e.pointerType === "mouse") {
      // desktop testing: drag empty Board to pan the scroller (touch uses native scrolling)
      cur = { type: "pan", id: e.pointerId, sx: e.clientX, sy: e.clientY, sl: scroller.scrollLeft, st: scroller.scrollTop, moved: false };
      e.preventDefault();
    }
  });
  const move = (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    const dx = e.clientX - cur.sx, dy = e.clientY - cur.sy;
    if (cur.type === "wait") {
      cur.lx = e.clientX; cur.ly = e.clientY;
      if (Math.hypot(dx, dy) < 9) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.3) { cur.sx = e.clientX; cur.sy = e.clientY; clearTimeout(cur.timer); lift(cur); } // a sideways pull picks it up
      else { clearTimeout(cur.timer); cur = null; } // up or down: it is a scroll, leave it to the browser
      return;
    }
    if (!cur.moved && Math.hypot(dx, dy) > 6) cur.moved = true;
    if (!cur.moved) return;
    if (cur.type === "drag") {
      cur.px = e.clientX; cur.py = e.clientY;
      place(cur);
      cur.el.classList.add("dragging");
      if (edge && !edgeRaf) edgeRaf = requestAnimationFrame(edgeTick);
    } else if (cur.type === "pan") {
      scroller.scrollLeft = cur.sl - dx;
      scroller.scrollTop = cur.st - dy;
    }
  };
  const up = (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    const c = cur;
    cur = null;
    if (c.timer || c.lifted) settle(c);
    if (c.type === "wait") onToast(c.n.rec.route ? `would open ${c.n.rec.route}` : "Item has no route (nothing to open)");
    else if (c.type === "drag") {
      c.el.classList.remove("dragging");
      if (!c.moved) onToast(c.n.rec.route ? `would open ${c.n.rec.route}` : "Item has no route (nothing to open)");
    } else if (c.type === "pin" && !c.moved) fall(c.n, c.el);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  const cancel = () => { if (cur?.el) { cur.el.classList.remove("dragging"); settle(cur); } cur = null; };
  window.addEventListener("pointercancel", cancel);

  // simple gravity: acceleration in screen px, converted to Board px; gone once its top leaves the screen / Board
  function fall(n, el) {
    el.classList.add("falling");
    let vy = 0, last = performance.now(), age = 0;
    const spin = (Math.random() < 0.5 ? -1 : 1) * 0.08;
    let extra = 0;
    const tick = (t) => {
      const dt = Math.min(40, t - last) / 16.67;
      last = t;
      age += dt;
      if (age > 4) {
        vy += 0.7 * dt;
        n.y += (vy * dt) / s;
        extra += spin * vy * dt;
        el.style.top = n.y + "px";
        el.style.transform = `rotate(${n.rot + extra}deg)`;
      }
      const limit = mode === "fit" ? vh : Math.min(vh, board.getBoundingClientRect().bottom);
      if (el.getBoundingClientRect().top > limit) {
        el.style.display = "none";
        fallen.add(n.id);
        onFall();
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  return {
    scroller, board, s, ox, oy, missing, nodes, stats, masked: maskOf.size, visibleAt, maskOf,
    destroy() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    },
  };
}
