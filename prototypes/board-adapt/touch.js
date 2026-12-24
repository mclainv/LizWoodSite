// PROTOTYPE, round 6 (issue #11): three ways a finger opens, moves and unpins an Item. Variants M, N, O; all sit on L's Boards.
// Kept from issue #21: a swipe scrolls even on an Item, press and hold or a sideways pull picks it up, an Item is touched only where you can see it.
//   M One tap     tap the picture = open, tap the Pin = it falls
//   N Pick first  the first tap only brings the piece forward, with a big Pin and a tag naming where it leads; the second tap chooses
//   O Throw       M, and a piece let go while moving fast tears off the Board
// What is being touched is worked out with sums, not by the browser's hit test, so every rule about sizes is in hitAt().

const HOLD_MS = 280, SLOP = 9, EDGE = 84, EDGE_MAX = 15;
const THROW = 900; // O: screen px a second at release that counts as a throw
const rad = (d) => (d * Math.PI) / 180;

// opts: { rule: 'one'|'pick'|'throw', target: screen px, fall: 'drop'|'tumble'|'flutter', edgeBottom, onOpen(route, info), onHome, onPin(info), onFall }
export function attachTouch({ scroller, board, layout, s, mode, vw, vh, side, nodes, els, maskOf, bitsOf, resolve, fallen, opts }) {
  const { rule, target, fall: fallStyle, edgeBottom, onOpen, onHome, onPin, onFall } = opts;
  let topZ = 100000;
  let picked = null, tag = null; // N: the piece brought forward by a first tap, and its tag
  const gone = (n) => n.falling || fallen.has(n.id);
  const items = [...nodes.values()].filter((n) => n.kind === "item");
  const signs = [...nodes.values()].filter((n) => n.kind === "fix" && n.link);
  board.classList.add("sums");
  board.classList.toggle("scrolls", mode === "scroll");

  // ---- where things are, in Board units ------------------------------------------------------
  const toBoard = (cx, cy) => { const r = board.getBoundingClientRect(); return [(cx - r.left) / s, (cy - r.top) / s]; };
  // a Board point as seen from an upright piece, measured from its centre
  const local = (n, X, Y) => {
    const dx = X - (n.x + n.w / 2), dy = Y - (n.y + n.h / 2), a = rad(-n.rot), c = Math.cos(a), k = Math.sin(a);
    return [dx * c - dy * k, dx * k + dy * c];
  };
  const onPicture = (n, X, Y) => {
    const [lx, ly] = local(n, X, Y), u = lx / n.w + 0.5, v = ly / n.h + 0.5;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
    const m = maskOf.get(n.id);
    if (!m) return true;
    const i = Math.floor(v * m.h) * m.w + Math.floor(u * m.w);
    return !!(bitsOf(m)[i >> 3] & (0x80 >> (i & 7)));
  };
  // the drawn part of the Pin (its picture has empty margins), from the Item's centre, upright; grow > 1 when N has picked the piece
  const pinBox = (n) => {
    const p = n.pin, r = p && resolve(p.src);
    if (!r) return null;
    const [x0, y0, x1, y1] = r.vis || [0, 0, 1, 1], g = n.grow || 1, a = rad(p.rot);
    const ox = ((x0 + x1) / 2 - 0.5) * p.w * g, oy = ((y0 + y1) / 2 - 0.5) * p.h * g;
    return { x: p.x + p.w / 2 - n.w / 2 + ox * Math.cos(a) - oy * Math.sin(a), y: p.y + p.h / 2 - n.h / 2 + ox * Math.sin(a) + oy * Math.cos(a),
      w: (x1 - x0) * p.w * g, h: (y1 - y0) * p.h * g, rot: p.rot };
  };
  // the touch area of a Pin: at least `target` screen px each way, but never more than half the picture's short side unless the Pin is drawn bigger
  const pinArea = (n, b) => {
    const want = n === picked ? Math.max(target, 56) / s : Math.min(target / s, 0.5 * Math.min(n.w, n.h));
    return { w: Math.max(b.w, want), h: Math.max(b.h, want) };
  };
  const pinAt = (n, X, Y) => {
    const b = pinBox(n);
    if (!b) return null;
    const [lx, ly] = local(n, X, Y), a = rad(-b.rot), dx = lx - b.x, dy = ly - b.y;
    const u = Math.abs(dx * Math.cos(a) - dy * Math.sin(a)), v = Math.abs(dx * Math.sin(a) + dy * Math.cos(a)), t = pinArea(n, b);
    const off = Math.hypot(Math.max(0, u - b.w / 2), Math.max(0, v - b.h / 2)) * s; // screen px outside the drawn Pin
    return { hit: u <= t.w / 2 && v <= t.h / 2, off, far: Math.hypot(dx, dy) };
  };
  const pinCentre = (n) => { const b = pinBox(n), a = rad(n.rot); return [n.x + n.w / 2 + b.x * Math.cos(a) - b.y * Math.sin(a), n.y + n.h / 2 + b.x * Math.sin(a) + b.y * Math.cos(a)]; };
  const covered = (n, X, Y) => items.some((o) => o !== n && !gone(o) && o.z > n.z && onPicture(o, X, Y));
  const signBox = (n) => { const [x0, y0, x1, y1] = resolve(n.rec.path)?.vis || [0, 0, 1, 1]; return { x: ((x0 + x1) / 2 - 0.5) * n.w, y: ((y0 + y1) / 2 - 0.5) * n.h, w: (x1 - x0) * n.w, h: (y1 - y0) * n.h }; };
  const onSign = (n, X, Y, min) => { const [lx, ly] = local(n, X, Y), b = signBox(n); return Math.abs(lx - b.x) <= Math.max(b.w, min) / 2 && Math.abs(ly - b.y) <= Math.max(b.h, min) / 2; };

  // What is under this Board point? 1. the nearest Pin whose touch area it is in, if that Pin can be seen. 2. the top picture or Label there.
  // 3. a Label close by, when the finger landed on bare paper. 4. nothing: the Board.
  function hitAt(X, Y) {
    let pin = null, near = Infinity;
    for (const n of items) {
      if (gone(n)) continue;
      const p = pinAt(n, X, Y);
      if (!p) continue;
      near = Math.min(near, p.off);
      if (p.hit && (!pin || p.far < pin.far) && !covered(n, ...pinCentre(n))) pin = { type: "pin", n, off: p.off, far: p.far };
    }
    if (pin) return pin;
    let top = null;
    for (const n of items) if (!gone(n) && (!top || n.z > top.n.z) && onPicture(n, X, Y)) top = { type: "picture", n };
    for (const n of signs) if ((!top || n.z > top.n.z) && onSign(n, X, Y, 0)) top = { type: "sign", n };
    if (!top) for (const n of signs) if (onSign(n, X, Y, 44 / s)) top = { type: "sign", n };
    return top ? { ...top, near } : { type: "board", near };
  }

  // ?show=1 or the "show" chip: paint every Pin's touch area
  if (opts.show) for (const n of items) {
    const b = pinBox(n), el = els.get(n.id);
    if (!b || !el) continue;
    const t = pinArea(n, b), d = document.createElement("div");
    d.className = "pinarea";
    d.style.cssText = `left:${n.w / 2 + b.x - t.w / 2}px;top:${n.h / 2 + b.y - t.h / 2}px;width:${t.w}px;height:${t.h}px;transform:rotate(${b.rot}deg)`;
    el.append(d);
  }

  // ---- N: a picked piece -----------------------------------------------------------------------
  function putBack() {
    if (!picked) return;
    const el = els.get(picked.id);
    el.classList.remove("picked");
    el.style.transform = `rotate(${picked.rot}deg)`;
    const pin = el.querySelector(".pinhit > img");
    if (pin) pin.style.scale = "";
    picked.grow = 1;
    picked = null;
    tag?.remove();
    tag = null;
  }
  function pick(n) {
    putBack();
    picked = n;
    const el = els.get(n.id), b = pinBox(n), pin = el.querySelector(".pinhit > img");
    n.z = ++topZ;
    el.style.zIndex = n.z;
    el.classList.add("picked");
    el.style.transform = `rotate(${n.rot}deg) scale(1.05)`;
    if (b && pin) { n.grow = Math.min(3, Math.max(1.25, 40 / (Math.max(b.w, b.h) * s))); pin.style.scale = n.grow; }
    if (!n.rec.route) return;
    tag = document.createElement("div");
    tag.className = "tag";
    tag.textContent = `${title(n.rec.route)} \u2192`;
    board.append(tag);
    // under the piece, but always on the screen: clamp to the Board's width and to the part in view
    const w = tag.offsetWidth, h = tag.offsetHeight, k = 1 / s, a = rad(n.rot);
    const bh = Math.abs(n.w * Math.sin(a)) + Math.abs(n.h * Math.cos(a));
    const x = Math.max(4 * k, Math.min(layout.W - (w + 4) * k, n.x + n.w / 2 - (w * k) / 2));
    const viewBottom = toBoard(0, vh - edgeBottom)[1];
    const y = Math.min(n.y + n.h / 2 + bh / 2 - 10 * k, viewBottom - (h + 8) * k, layout.H - (h + 4) * k);
    tag.style.cssText = `left:${x}px;top:${y}px;z-index:${topZ + 1};transform:scale(${k}) rotate(-2deg)`;
  }

  // ---- the fall --------------------------------------------------------------------------------
  // "drop" is Home's fall today, copied from the old app: ten copies of one small animation, a step every 16 ms, a short pause first.
  // Measured here in Board units, so a fall looks the same however large the Board is drawn. throwV: starting speed in screen px a second.
  function fall(n, throwV) {
    if (gone(n)) return;
    if (picked === n) putBack();
    const el = els.get(n.id);
    n.falling = true;
    el.classList.add("falling");
    const b = pinBox(n), lean = b && Math.abs(b.x) > n.w * 0.06 ? Math.sign(b.x) : Math.random() < 0.5 ? -1 : 1; // the heavy side swings down
    let age = 0, v = 0, y = 0, x = 0, turn = 0, acc = 0, last = performance.now();
    const vx0 = throwV ? throwV[0] / s / 62.5 : 0, vy0 = throwV ? throwV[1] / s / 62.5 : 0, t0 = last;
    const step = () => {
      age++;
      if (throwV) { v += 0.55; x += vx0; y += vy0 + v * 0.9; turn += Math.max(-7, Math.min(7, vx0 * 0.35)); return; }
      if (age <= 5) return;
      v += 0.04 * (1 - Math.exp(-age * 0.02));
      if (fallStyle === "flutter") {
        const f = age - 5;
        y += 5.4 * (1 - Math.exp(-f * 0.045)) * (0.72 + 0.28 * Math.cos(f * 0.16));
        x = Math.sin(f * 0.08) * 34 * Math.min(1, f / 25) * lean;
        turn = Math.sin(f * 0.08 + 0.9) * 15 * Math.min(1, f / 25) * lean;
      } else {
        y += 10 * v;
        if (fallStyle === "tumble") turn += v * 0.62 * lean;
      }
    };
    const X = n.x, Y = n.y;
    const tick = (t) => {
      if (!el.isConnected) return;
      acc += Math.min(60, t - last);
      last = t;
      while (acc >= 16) { step(); acc -= 16; }
      n.x = X + x; n.y = Y + y;
      el.style.left = n.x + "px"; el.style.top = n.y + "px";
      el.style.transform = `rotate(${n.rot + turn}deg)`;
      const r = el.getBoundingClientRect();
      if (r.top > Math.min(vh, board.getBoundingClientRect().bottom) || r.right < -20 || r.left > vw + 20) {
        el.style.display = "none";
        fallen.add(n.id);
        onFall({ ms: performance.now() - t0 });
      } else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---- the finger ------------------------------------------------------------------------------
  let cur = null, edgeRaf = 0;
  const elOf = (c) => els.get(c.n.id);
  const place = (c) => {
    c.n.x = c.nx + (c.px - c.sx) / s;
    c.n.y = c.ny + (c.py - c.sy + scroller.scrollTop - c.st0) / s;
    const el = elOf(c);
    el.style.left = c.n.x + "px"; el.style.top = c.n.y + "px";
  };
  const edgeTick = () => {
    edgeRaf = 0;
    const c = cur;
    if (mode !== "scroll" || !c || c.type !== "drag") return;
    const low = vh - edgeBottom - EDGE;
    const v = c.py < EDGE ? -EDGE_MAX * Math.min(1, (EDGE - c.py) / EDGE) : c.py > low ? EDGE_MAX * Math.min(1, (c.py - low) / EDGE) : 0;
    if (!v) return;
    const before = scroller.scrollTop;
    scroller.scrollTop = before + v;
    if (scroller.scrollTop !== before) place(c);
    edgeRaf = requestAnimationFrame(edgeTick);
  };
  const lift = (c, x, y) => {
    clearTimeout(c.timer);
    putBack();
    c.type = "drag"; c.sx = c.px = x; c.sy = c.py = y; c.st0 = scroller.scrollTop; c.trail = [];
    c.n.z = ++topZ;
    const el = elOf(c);
    el.style.zIndex = c.n.z;
    el.classList.remove("pressed");
    el.classList.add("lifted", "dragging");
    el.style.transform = `rotate(${c.n.rot}deg) scale(1.06)`;
    navigator.vibrate?.(12);
  };
  const drop = (c) => {
    clearTimeout(c.timer);
    const el = c.n && els.get(c.n.id);
    if (!el) return;
    el.classList.remove("lifted", "dragging", "pressed");
    if (c.type === "drag") el.style.transform = `rotate(${c.n.rot}deg)`;
  };
  // a piece let go past the edge of the Board slides back until its middle is on the Board, so it can always be picked up again
  const keepOnBoard = (n) => {
    const x = Math.max(-side, Math.min(layout.W + side, n.x + n.w / 2)) - n.w / 2, y = Math.max(0, Math.min(layout.H, n.y + n.h / 2)) - n.h / 2;
    if (x === n.x && y === n.y) return;
    const el = els.get(n.id);
    el.style.transition = "left .18s ease-out, top .18s ease-out";
    n.x = x; n.y = y;
    el.style.left = x + "px"; el.style.top = y + "px";
    setTimeout(() => (el.style.transition = ""), 200);
  };

  scroller.addEventListener("contextmenu", (e) => e.preventDefault());
  scroller.addEventListener("touchmove", (e) => { if (cur?.type === "drag") e.preventDefault(); }, { passive: false });
  // the browser sends a click after a tap; without this it would land on whatever the tap has just opened
  scroller.addEventListener("touchend", (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  const down = (e) => {
    if (cur || (e.pointerType === "mouse" && e.button !== 0)) return;
    const mouse = e.pointerType === "mouse";
    if (e.target === tag) { cur = { type: "tag", n: picked, id: e.pointerId, sx: e.clientX, sy: e.clientY }; return; }
    const h = hitAt(...toBoard(e.clientX, e.clientY));
    cur = { type: "wait", h, n: h.n, id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, nx: h.n?.x, ny: h.n?.y, mouse };
    if (mouse) e.preventDefault();
    if (h.type === "picture" || h.type === "pin") {
      const c = cur;
      els.get(h.n.id).classList.toggle("pressed", h.type === "picture");
      if (!mouse && mode === "scroll") c.timer = setTimeout(() => { if (cur === c && c.type === "wait") lift(c, c.lx, c.ly); }, HOLD_MS);
    }
  };
  const move = (e) => {
    const c = cur;
    if (!c || e.pointerId !== c.id) return;
    const dx = e.clientX - c.sx, dy = e.clientY - c.sy;
    if (c.type === "drag") {
      c.px = e.clientX; c.py = e.clientY;
      c.trail.push([e.timeStamp, e.clientX, e.clientY]); // when the finger moved, not when a busy phone got round to it
      place(c);
      if (!edgeRaf) edgeRaf = requestAnimationFrame(edgeTick);
      return;
    }
    c.lx = e.clientX; c.ly = e.clientY;
    if (Math.hypot(dx, dy) < (c.mouse ? 5 : SLOP)) return;
    const piece = c.type === "wait" && (c.h.type === "picture" || c.h.type === "pin");
    // sideways picks it up; so does any direction with a mouse, or on a Board that does not scroll. Up or down is a scroll: leave it to the browser.
    if (piece && (c.mouse || mode !== "scroll" || Math.abs(dx) > Math.abs(dy) * 1.3)) { lift(c, e.clientX, e.clientY); return; }
    drop(c);
    cur = null;
  };
  const up = (e) => {
    const c = cur;
    if (!c || e.pointerId !== c.id) return;
    cur = null;
    drop(c);
    if (c.type === "tag") return onOpen(c.n.rec.route, {});
    if (c.type === "drag") {
      const now = e.timeStamp, first = c.trail.find((p) => now - p[0] < 90), end = c.trail.at(-1);
      if (rule === "throw" && first && end && end[0] - first[0] > 8) {
        const k = 1000 / (end[0] - first[0]), vx = (end[1] - first[1]) * k, vy = (end[2] - first[2]) * k;
        if (now - end[0] < 60 && Math.hypot(vx, vy) > THROW) return fall(c.n, [vx, vy]);
      }
      return keepOnBoard(c.n);
    }
    const { h } = c;
    if (h.type === "sign") return h.n.link === "home" ? onHome() : onOpen(h.n.link, {});
    if (rule === "pick" && !c.mouse) {
      if (h.type === "board") return putBack();
      if (h.n !== picked) return pick(h.n); // a first tap, on the Pin or on the picture, only picks the piece
    }
    if (h.type === "pin") { onPin({ off: h.off }); fall(h.n); }
    else if (h.type === "picture") onOpen(h.n.rec.route, { near: h.near });
  };
  const cancel = (e) => { if (cur && e.pointerId === cur.id) { drop(cur); if (cur.type === "drag") keepOnBoard(cur.n); cur = null; } };
  scroller.addEventListener("pointerdown", down);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);

  return {
    hitAt, toBoard, pinBox, pinCentre, items, fall,
    destroy() {
      clearTimeout(cur?.timer);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    },
  };
}

export function title(route) {
  let t = (route || "").split("/").filter(Boolean).pop() || "";
  try { t = decodeURIComponent(t); } catch {}
  return t.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}
