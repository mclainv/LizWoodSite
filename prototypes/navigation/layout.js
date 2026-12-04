// PROTOTYPE layout builders. Each returns { W, H, nodes, note } where a node is
//   { id, kind: 'item'|'fix', rec, x, y, w, h, rot, z, pin: {src,x,y,w,h,rot}|null }
// in Board pixels (pin is relative to its Item, like the old app).

export const SAVED = { W: 1500, H: 860 }; // window the saved layouts were arranged for
export const DW = 390; // design width of the portrait layouts (C and D)

export const norm = (p) => "/" + String(p).replace(/^\/+/, "");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const DEFAULT_PIN = { src: "tapes/pink_pin.png", ogWidth: 89, ogHeight: 86, initialPos: { x: 0, y: 0, rotated: 0, width: 89, height: 86 } };

// k = item scale, kp = pin scale (pins are floored so they stay tappable); keeps the pin centred where it was
function scalePin(pin, k, kp) {
  const ip = pin.initialPos;
  const cx = (ip.x + ip.width / 2) * k, cy = (ip.y + ip.height / 2) * k;
  const w = ip.width * kp, h = ip.height * kp;
  return { src: pin.src, x: cx - w / 2, y: cy - h / 2, w, h, rot: ip.rotated || 0 };
}

function itemNode(rec, i, x, y, w, rot, z, h) {
  const d = rec.defaultPosition;
  const k = w / d.width;
  const pin = rec.defaultPosition.pin || DEFAULT_PIN;
  return { id: "i" + i, kind: "item", rec, x, y, w, h: h ?? d.height * k, rot, z, pin: scalePin(pin, k, Math.max(k, 0.85)) };
}
function fixNode(rec, i, x, y, w, rot, z, h) {
  const d = rec.defaultPosition;
  return { id: "f" + i, kind: "fix", rec, x, y, w, h: h ?? d.height * (w / d.width), rot, z, pin: null };
}

// ---- the saved arrangement (landscape, A, B) -------------------------------------------------
export function savedLayout(board) {
  const nodes = [];
  board.draggableImages.forEach((r, i) => {
    const d = r.defaultPosition;
    const pin = d.pin || DEFAULT_PIN;
    nodes.push({ id: "i" + i, kind: "item", rec: r, x: d.x, y: d.y, w: d.width, h: d.height, rot: d.rotated || 0, z: d.z, pin: scalePin(pin, 1, 1) });
  });
  board.fixedImages.forEach((r, i) => {
    const d = r.defaultPosition;
    nodes.push({ id: "f" + i, kind: "fix", rec: r, x: d.x, y: d.y, w: d.width, h: d.height, rot: d.rotated || 0, z: d.z, pin: null });
  });
  return { W: SAVED.W, H: SAVED.H, nodes, note: "saved arrangement" };
}

// ---- C: automatic reflow ---------------------------------------------------------------------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hashStr = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const fileSlug = (p) => { try { p = decodeURIComponent(p); } catch {} return p.split("/").pop().replace(/\.[^.]+$/, "").toLowerCase().replace(/-design$/, ""); };
const routeSlug = (r) => { try { r = decodeURIComponent(r || ""); } catch {} return (r.split("/").filter(Boolean).pop() || "").toLowerCase(); };

export function classify(rec) {
  const p = rec.path.toLowerCase(), d = rec.defaultPosition;
  if (/lw-logo/.test(p)) return "logo";
  if (/explore/.test(p)) return "explore";
  if (/contact/.test(p)) return "contact";
  if (/site-credit/.test(p)) return "credit";
  if (/new-york/.test(p)) return "landmark";
  if (/\/socials\//.test(p)) return "social";
  if (/\/stars\//.test(p)) return "star";
  if (/\/arrows\//.test(p)) return "arrow";
  if (d.width >= 500) return "text"; // baked-in paragraphs (About)
  if (d.width * d.height >= 40000) return "feature"; // big non-pinned pictures / speech bubble
  return "label";
}

const bbox = (w, h, rot) => {
  const t = (rot * Math.PI) / 180, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
  return { bw: w * c + h * s, bh: w * s + h * c };
};

export function reflow(board, boardName, vis = () => null) {
  const rand = mulberry(hashStr(boardName));
  const R = (a, b) => a + rand() * (b - a);
  const nodes = [];
  let nid = 0;

  // 1. sort the fixtures into roles
  const fx = board.fixedImages.map((rec, i) => ({ rec, i, role: classify(rec) }));
  const byRole = (r) => fx.filter((f) => f.role === r);
  const items = board.draggableImages.map((rec, i) => ({ rec, i }));

  // 2. one global size factor so relative Item sizes survive; median Item ends up about 150px wide on a 390 canvas
  // (sizes are judged on the VISIBLE part of each image: many Items are mostly transparent padding)
  const V = (rec) => vis(rec.path) || [0, 0, 1, 1];
  const visW = (rec) => (V(rec)[2] - V(rec)[0]) * rec.defaultPosition.width;
  const ws = items.map((it) => visW(it.rec)).sort((a, b) => a - b);
  const median = ws[Math.floor(ws.length / 2)] || 200;
  const f = clamp(165 / median, 0.42, 1.6);
  const labW = (rec) => clamp(rec.defaultPosition.width * f * 1.1, 64, 120);
  const labH = (rec) => rec.defaultPosition.height * (labW(rec) / rec.defaultPosition.width);

  // 3. group Items by project (same route tail) so a project stays together; labels attach to the group they name
  const units = [];
  const groups = new Map();
  for (const it of items) {
    const key = routeSlug(it.rec.route);
    if (!key) { units.push({ members: [{ ...it, type: "item" }], key: null }); continue; }
    if (!groups.has(key)) { const u = { members: [], key }; groups.set(key, u); units.push(u); }
    groups.get(key).members.push({ ...it, type: "item" });
  }
  for (const t of byRole("text")) units.push({ members: [{ ...t, type: "text" }], key: null });
  for (const t of byRole("feature")) units.push({ members: [{ ...t, type: "feature" }], key: null });
  for (const u of units) {
    u.members.sort((a, b) => a.rec.defaultPosition.y - b.rec.defaultPosition.y || a.rec.defaultPosition.x - b.rec.defaultPosition.x);
    const cs = u.members.map((m) => m.rec.defaultPosition);
    u.cy = cs.reduce((s, d) => s + d.y + d.height / 2, 0) / cs.length;
    u.cx = cs.reduce((s, d) => s + d.x + d.width / 2, 0) / cs.length;
  }
  units.sort((a, b) => Math.floor(a.cy / 180) - Math.floor(b.cy / 180) || a.cx - b.cx);

  // 4. labels: a sign whose file name equals a group's route tail is that group's caption; the rest are decoration
  const labels = byRole("label");
  const groupLabel = new Map();
  const titles = [];
  const droppedLabels = [];
  for (const l of labels) {
    const s = fileSlug(l.rec.path);
    if (groups.has(s)) groupLabel.set(s, l);
    else if (l.rec.defaultPosition.y < 130 && l.rec.defaultPosition.width >= 190) titles.push(l);
    else droppedLabels.push(l);
  }

  // 5. header: Explore top-left, Contact top-right, Logo centred, page title tucked under the logo
  let headerBottom = 8;
  const logo = byRole("logo")[0];
  if (logo) {
    const w = Math.min(logo.rec.defaultPosition.width * 0.8, 160);
    const n = fixNode(logo.rec, nid++, (DW - w) / 2, 8, w, 0, 1500);
    nodes.push(n);
    headerBottom = n.y + n.h;
  }
  for (const [role, side] of [["explore", 0], ["contact", 1]]) {
    const e = byRole(role)[0];
    if (!e) continue;
    const w = e.rec.defaultPosition.width * 0.56;
    const n = fixNode(e.rec, nid++, side ? DW - w - 4 : 4, 4, w, 0, 1500);
    nodes.push(n);
  }
  if (titles[0]) {
    const t = titles[0].rec.defaultPosition;
    const w = Math.min(t.width, 150);
    const n = fixNode(titles[0].rec, nid++, (DW - w) / 2 + R(-6, 6), headerBottom - 10, w, t.rotated || 0, 1501);
    nodes.push(n);
    headerBottom = n.y + n.h;
  }
  headerBottom += 14;

  // 6. flow the units down two staggered columns, overlapping a little
  const colX = [DW * 0.31, DW * 0.69];
  const colB = [headerBottom, headerBottom + 34];
  const rankZ = [...board.draggableImages, ...byRole("feature").map((x) => x.rec), ...byRole("text").map((x) => x.rec)]
    .map((r) => r.defaultPosition.z).sort((a, b) => a - b);
  const zOf = (rec) => 10 + rankZ.indexOf(rec.defaultPosition.z) * 2;
  const placed = new Map(); // group key -> first placed node
  let zi = 0, lastWide = false;
  for (const u of units) {
    const lab = u.key ? groupLabel.get(u.key) : null;
    u.members.forEach((m, mi) => {
      const d = m.rec.defaultPosition;
      const [a, b, c, e] = m.type === "text" ? [0, 0, 1, 1] : V(m.rec); // thin handwriting can fall under the alpha threshold
      const vf = c - a;
      let w = m.type === "text" ? DW - 24 : d.width * f * (m.type === "feature" ? 1.1 : 1);
      if (m.type !== "text") w = Math.min(w, (m.type === "feature" ? 230 : 200) / vf);
      const h = d.height * (w / d.width);
      const rot = m.type === "text" ? 0 : d.rotated || 0;
      // rotated bounding box of the visible part, and where its centre sits relative to the box centre
      const { bw, bh } = bbox(vf * w, (e - b) * h, rot);
      const ox = ((a + c) / 2 - 0.5) * w, oy = ((b + e) / 2 - 0.5) * h;
      const tr = (rot * Math.PI) / 180;
      const rox = ox * Math.cos(tr) - oy * Math.sin(tr), roy = ox * Math.sin(tr) + oy * Math.cos(tr);
      const reserve = mi === 0 && lab ? labH(lab.rec) - 2 : 0;
      let cx, top;
      if (m.type === "text" || vf * w > 205) {
        const base = Math.max(colB[0], colB[1]) + reserve;
        cx = DW / 2 + (m.type === "text" ? 0 : R(-14, 14));
        top = base + (zi ? 4 : 0);
        colB[0] = colB[1] = top + bh;
      } else {
        const c = colB[0] <= colB[1] ? 0 : 1;
        cx = clamp(colX[c] + R(-20, 20), bw / 2 + 4, DW - bw / 2 - 4);
        top = colB[c] + reserve + (lastWide ? 6 : R(-0.2 * bh, 0));
        colB[c] = top + bh;
      }
      zi++;
      lastWide = m.type === "text" || vf * w > 205;
      const cy = top + bh / 2; // visible-centre; the box centre is offset by the rotated padding
      const x = cx - rox - w / 2, y = cy - roy - h / 2;
      const node = m.type === "item"
        ? itemNode(m.rec, nid++, x, y, w, rot, zOf(m.rec), h)
        : fixNode(m.rec, nid++, x, y, w, rot, zOf(m.rec), h);
      nodes.push(node);
      if (mi === 0 && u.key) placed.set(u.key, { node, top, cx, w: bw });
    });
  }
  // captions: sit on the top edge of their group's first Item, on the side away from its Pin
  for (const [key, l] of groupLabel) {
    const p = placed.get(key);
    if (!p) continue;
    const d = l.rec.defaultPosition;
    const w = labW(l.rec), h = labH(l.rec);
    const pinSide = p.node.pin && p.node.pin.x + p.node.pin.w / 2 < p.node.w / 2 ? -1 : 1;
    const cx = clamp(p.cx - pinSide * p.w * 0.18, w / 2 + 4, DW - w / 2 - 4);
    nodes.push(fixNode(l.rec, nid++, cx - w / 2, p.top + 6 - h, w, d.rotated || 0, 1400, h));
  }

  // 7. footer: landmark sign flanked by social icons, then the credit line
  let y = Math.max(colB[0], colB[1]) + 16;
  const lm = byRole("landmark")[0], socials = byRole("social");
  if (lm || socials.length) {
    let rowH = 0;
    if (lm) {
      const d = lm.rec.defaultPosition, w = 150, h = d.height * (w / d.width);
      nodes.push(fixNode(lm.rec, nid++, (DW - w) / 2, y, w, 0, 1500, h));
      rowH = h;
    }
    socials.forEach((s, si) => {
      const d = s.rec.defaultPosition, w = 50, h = d.height * (w / d.width);
      const x = lm ? (si % 2 ? DW / 2 + 75 + 10 : DW / 2 - 75 - 10 - w) : DW / 2 + (si - (socials.length - 1) / 2) * 70 - w / 2;
      nodes.push(fixNode(s.rec, nid++, x, y + (rowH ? rowH / 2 - h / 2 : 0), w, 0, 1500, h));
      rowH = Math.max(rowH, h);
    });
    y += rowH + 12;
  }
  const credit = byRole("credit")[0];
  if (credit) {
    const d = credit.rec.defaultPosition, w = Math.min(DW - 40, d.width), h = d.height * (w / d.width);
    nodes.push(fixNode(credit.rec, nid++, (DW - w) / 2, y, w, 0, 1500, h));
    y += h + 8;
  }
  const H = Math.ceil(y + 62); // room for the switcher bar

  // 8. sprinkle stars (one per ~95px of height, mostly near the edges)
  const stars = byRole("star");
  for (let i = stars.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [stars[i], stars[j]] = [stars[j], stars[i]]; }
  const nStars = Math.min(stars.length, Math.round(H / 95));
  const zMax = 10 + rankZ.length * 2;
  for (let i = 0; i < nStars; i++) {
    const d = stars[i].rec.defaultPosition;
    const w = d.width * R(0.7, 1), h = d.height * (w / d.width);
    const yy = headerBottom + ((i + 0.5) / nStars) * (H - 80 - headerBottom) + R(-14, 14);
    const xx = rand() < 0.72 ? (rand() < 0.5 ? R(3, 60) : R(DW - 60 - w, DW - 3 - w)) : R(80, DW - 80 - w);
    nodes.push(fixNode(stars[i].rec, nid++, xx, yy, w, d.rotated || R(-20, 20), Math.round(R(2, zMax)), h));
  }
  const dropNote = `dropped: ${byRole("arrow").length} arrows, ${droppedLabels.length} unmatched labels, ${stars.length - nStars} stars`;
  return { W: DW, H, nodes, note: "automatic reflow; " + dropNote };
}

// ---- D: hand-composed portrait arrangement ---------------------------------------------------
export function portrait(board, spec) {
  const byPath = new Map();
  board.draggableImages.forEach((rec, i) => byPath.set(rec.path, { rec, i, kind: "item" }));
  board.fixedImages.forEach((rec, i) => { if (!byPath.has(rec.path)) byPath.set(rec.path, { rec, i, kind: "fix" }); });
  const nodes = [];
  const missing = [];
  for (const n of spec.nodes) {
    const hit = byPath.get(n.p);
    if (!hit) { missing.push(n.p); continue; }
    const d = hit.rec.defaultPosition;
    const rot = n.r ?? (d.rotated || 0);
    const z = n.z ?? d.z;
    nodes.push(hit.kind === "item" ? itemNode(hit.rec, hit.i, n.x, n.y, n.w, rot, z, n.h) : fixNode(hit.rec, hit.i, n.x, n.y, n.w, rot, z, n.h));
  }
  return { W: spec.width, H: spec.height, nodes, note: "hand arrangement" + (missing.length ? `; unknown paths: ${missing.join(", ")}` : "") };
}

// ---- E / F: the saved arrangement turned on its side -------------------------------------------
// Every Item, label, arrow and star keeps its neighbours: a centre at (x, y) on the wide Board goes to (y, x) on a tall one
// (left -> top, right -> bottom), pictures stay upright, arrows are mirrored the same way so they still point at their target.
// Header, big "feature" pictures (Home's welcome bubble and figure) and the footer are re-homed, as in C.
// opt.k = size factor (default: median Item about 170px wide on a 390 canvas), opt.sy = vertical spacing factor, opt.compact = smaller header/footer.
export function turned(board, boardName, vis = () => null, opt = {}) {
  const V = (rec) => vis(rec.path) || [0, 0, 1, 1];
  const fx = board.fixedImages.map((rec, i) => ({ rec, i, role: classify(rec) }));
  const byRole = (r) => fx.filter((f) => f.role === r);
  const items = board.draggableImages.map((rec, i) => ({ rec, i, role: "item" }));
  const compact = !!opt.compact;
  const nodes = [];
  let nid = 0;

  const ws = items.map((it) => (V(it.rec)[2] - V(it.rec)[0]) * it.rec.defaultPosition.width).sort((a, b) => a - b);
  const median = ws[ws.length >> 1] || 200;
  const k = opt.k ?? clamp(170 / median, 0.42, 1.2);
  const sy = opt.sy ?? 1;

  // header: Explore, Logo, Contact, page title under the logo
  let y = 8;
  const logo = byRole("logo")[0];
  if (logo) {
    const w = Math.min(logo.rec.defaultPosition.width * 0.8, compact ? 118 : 160);
    const n = fixNode(logo.rec, nid++, (DW - w) / 2, compact ? 4 : 8, w, 0, 1500);
    nodes.push(n);
    y = n.y + n.h;
  }
  for (const [role, side] of [["explore", 0], ["contact", 1]]) {
    const e = byRole(role)[0];
    if (!e) continue;
    const w = e.rec.defaultPosition.width * (compact ? 0.46 : 0.56);
    nodes.push(fixNode(e.rec, nid++, side ? DW - w - 4 : 4, 4, w, 0, 1500));
  }
  const labels = byRole("label");
  const title = labels.find((l) => l.rec.defaultPosition.y < 130 && l.rec.defaultPosition.width >= 190);
  if (title) {
    const t = title.rec.defaultPosition;
    const w = Math.min(t.width, compact ? 120 : 150);
    const n = fixNode(title.rec, nid++, (DW - w) / 2, y - (compact ? 2 : 10), w, t.rotated || 0, 1501);
    nodes.push(n);
    y = n.y + n.h;
  }
  y += compact ? 2 : 10;

  // intro: the big un-pinned pictures side by side, sharing the width
  const feats = byRole("feature").sort((a, b) => a.rec.defaultPosition.y - b.rec.defaultPosition.y);
  let introBottom = y;
  if (feats.length) {
    const visW = (f) => (V(f.rec)[2] - V(f.rec)[0]) * f.rec.defaultPosition.width;
    const fk = Math.min(k * 1.05, (DW - 12) / feats.reduce((s, f) => s + visW(f), 0));
    const rowH = Math.max(...feats.map((f) => f.rec.defaultPosition.height * fk));
    let x = (DW - feats.reduce((s, f) => s + visW(f), 0) * fk) / 2;
    for (const f of feats) {
      const d = f.rec.defaultPosition, w = d.width * fk, h = d.height * fk;
      nodes.push(fixNode(f.rec, nid++, x - V(f.rec)[0] * w, y + (rowH - h) / 2, w, d.rotated || 0, 5, h));
      feats.rects = [...(feats.rects || []), { x0: x, y0: y + (rowH - h) / 2, x1: x + visW(f) * fk, y1: y + (rowH - h) / 2 + h }];
      x += visW(f) * fk;
    }
    introBottom = y + rowH * 0.86; // the pile tucks up under the row a little
  }

  // the pile: Items, labels, arrows and text, transposed (positions are of the VISIBLE part of each image)
  const obstacles = []; // rects labels should stay off: header, intro pictures, Items
  obstacles.push({ x0: 0, y0: 0, x1: DW, y1: y - 6 }, ...(feats.rects || []));
  const pile = [...items, ...labels.filter((l) => l !== title), ...byRole("arrow"), ...byRole("text")].map((m) => {
    const d = m.rec.defaultPosition;
    const kk = m.role === "item" ? k : m.role === "label" ? Math.max(k * 1.1, 0.5) : m.role === "arrow" ? Math.max(k, 0.5) : Math.min(k, (DW - 24) / d.width);
    const w = d.width * kk, h = d.height * kk, rot = d.rotated || 0;
    const [a, b, c, e] = m.role === "text" ? [0, 0, 1, 1] : V(m.rec);
    const { bw, bh } = bbox((c - a) * w, (e - b) * h, rot);
    const ox = ((a + c) / 2 - 0.5) * w, oy = ((b + e) / 2 - 0.5) * h, tr = (rot * Math.PI) / 180;
    const rox = ox * Math.cos(tr) - oy * Math.sin(tr), roy = ox * Math.sin(tr) + oy * Math.cos(tr);
    return { ...m, d, w, h, rot, bw, bh, rox, roy, cx: d.x + d.width / 2 + rox / kk, cy: d.y + d.height / 2 + roy / kk };
  });
  const xLo = Math.min(...pile.map((p) => p.cx));
  const cys = pile.map((p) => p.cy);
  const midY = (Math.min(...cys) + Math.max(...cys)) / 2;
  let kxFit = Infinity;
  for (const p of pile) if (Math.abs(p.cy - midY) > 1 && p.bw < DW - 8) kxFit = Math.min(kxFit, (DW / 2 - 4 - p.bw / 2) / Math.abs(p.cy - midY));
  const kx = clamp(kxFit, 0.6 * k, (compact ? 1.9 : 1.3) * k);
  let top = Infinity;
  for (const p of pile) {
    p.X = p.bw < DW - 4 ? clamp(DW / 2 + (p.cy - midY) * kx, p.bw / 2 + 2, DW - p.bw / 2 - 2) : DW / 2;
    p.Y = (p.cx - xLo) * k * sy;
    top = Math.min(top, p.Y - p.bh / 2);
  }
  for (const p of pile) p.Y += introBottom - top;
  const rectOf = (p, dx = 0, dy = 0) => ({ x0: p.X + dx - p.bw / 2, y0: p.Y + dy - p.bh / 2, x1: p.X + dx + p.bw / 2, y1: p.Y + dy + p.bh / 2 });
  const over = (r, list) => list.reduce((s, o) => s + Math.max(0, Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0)) * Math.max(0, Math.min(r.y1, o.y1) - Math.max(r.y0, o.y0)), 0) / ((r.x1 - r.x0) * (r.y1 - r.y0));
  for (const p of pile) if (p.role === "item" || p.role === "text") obstacles.push(rectOf(p));
  let pileBottom = Math.max(...pile.map((p) => p.Y + p.bh / 2));

  // Labels were at the rim of the wide Board; turned, some land on a picture. Move each to free paper beside the Items it names
  // (a label's file name equals its Items' route tail), and re-aim its arrow from the label at the nearest of those Items.
  const pileLabels = pile.filter((p) => p.role === "label");
  const pileItems = pile.filter((p) => p.role === "item");
  const arrowsOf = new Map(pileLabels.map((l) => [l, []]));
  for (const a of pile.filter((p) => p.role === "arrow")) {
    let best = null, bd = 150;
    for (const l of pileLabels) { const dd = Math.hypot(l.cx - a.cx, l.cy - a.cy); if (dd < bd) { bd = dd; best = l; } }
    if (best) arrowsOf.get(best).push(a);
  }
  const gap = (r, o) => Math.hypot(Math.max(0, o.x0 - r.x1, r.x0 - o.x1), Math.max(0, o.y0 - r.y1, r.y0 - o.y1));
  const placedLabels = [];
  const R = 240;
  for (const l of pileLabels) {
    const slug = fileSlug(l.rec.path);
    const group = pileItems.filter((p) => routeSlug(p.rec.route) === slug);
    const arrows = arrowsOf.get(l);
    const aLen = arrows.length ? Math.max(arrows[0].w, arrows[0].h) : 0;
    const g0 = arrows.length ? aLen * 0.8 : 3;
    let best = null;
    for (let dy = -R; dy <= R; dy += 8) for (let dx = -R; dx <= R; dx += 8) {
      const r = rectOf(l, dx, dy);
      if (r.x0 < 3 || r.x1 > DW - 3 || r.y1 > pileBottom + 60) continue;
      const lo = over(r, obstacles) + 8 * over(r, placedLabels);
      let cost = 700 * Math.max(0, lo - 0.04) + 0.25 * Math.hypot(dx, dy);
      if (group.length) {
        const mine = Math.min(...group.map((q) => gap(r, rectOf(q))));
        const others = Math.min(Infinity, ...pileItems.filter((q) => !group.includes(q)).map((q) => gap(r, rectOf(q))));
        cost += 1.3 * Math.abs(mine - g0) + 2 * Math.max(0, mine + 14 - others); // beside its own Items, and not nearer to someone else's
      }
      else cost += 0.75 * Math.hypot(dx, dy) + 60 * arrows.reduce((s, a) => s + over(rectOf(a, dx, dy), obstacles), 0);
      if (!best || cost < best.cost) best = { dx, dy, cost };
    }
    if (best) for (const q of [l, ...arrows]) { q.X += best.dx; q.Y += best.dy; }
    const lr = rectOf(l);
    if (group.length) {
      const target = group.reduce((m, q) => (gap(lr, rectOf(q)) < gap(lr, rectOf(m)) ? q : m));
      const tr = rectOf(target);
      for (const a of arrows) {
        const alpha = a.d.height / a.d.width > 1.5 ? -90 : -42; // which way the drawing points unrotated: the tall arrows point up, the square ones up and to the right
        let tx = clamp(l.X, tr.x0, tr.x1), ty = clamp(l.Y, tr.y0, tr.y1);
        if (Math.hypot(tx - l.X, ty - l.Y) < 1) { tx = target.X; ty = target.Y; }
        const th = Math.atan2(ty - l.Y, tx - l.X), D = Math.hypot(tx - l.X, ty - l.Y);
        const edge = Math.min(l.bw / 2 / Math.max(1e-6, Math.abs(Math.cos(th))), l.bh / 2 / Math.max(1e-6, Math.abs(Math.sin(th))));
        const dist = edge + Math.max(aLen / 2 + 1, (D - edge) / 2);
        a.X = l.X + Math.cos(th) * dist;
        a.Y = l.Y + Math.sin(th) * dist;
        a.aim = (th * 180) / Math.PI - alpha;
      }
    } else {
      for (const a of arrows) { // mirrored arrow: slide it clear of its own label
        const dx = a.X - l.X, dy = a.Y - l.Y, dl = Math.hypot(dx, dy) || 1;
        for (let i = 0; i < 20 && over(rectOf(a), [lr]) > 0.05; i++) { a.X += (dx / dl) * 5; a.Y += (dy / dl) * 5; }
      }
    }
    placedLabels.push(lr, ...arrows.map((a) => rectOf(a)));
  }

  let bottom = introBottom;
  for (const p of pile) {
    const x = p.X - p.rox - p.w / 2, yy = p.Y - p.roy - p.h / 2;
    bottom = Math.max(bottom, p.Y + p.bh / 2);
    const z = 10 + (p.d.z || 0);
    if (p.role === "item") nodes.push(itemNode(p.rec, nid++, x, yy, p.w, p.rot, z, p.h));
    else {
      const n = fixNode(p.rec, nid++, x, yy, p.w, p.rot, z + (p.role === "label" || p.role === "arrow" ? 400 : 0), p.h);
      if (p.role === "arrow" && p.aim != null) { n.rot = p.aim; n.x = p.X - p.w / 2; n.y = p.Y - p.h / 2; }
      else if (p.role === "arrow") n.tf = `matrix(0,1,1,0,0,0) rotate(${p.rot}deg)`; // mirrored across the diagonal, like its position
      if (p.role === "label" || p.role === "arrow") n.halo = true;
      nodes.push(n);
    }
  }

  // stars: same turn, spread over the whole pile
  const stars = byRole("star").filter((_, i) => !compact || i % 2 === 0);
  for (const s of stars) {
    const d = s.rec.defaultPosition, w = d.width * Math.max(k, 0.6), h = d.height * (w / d.width);
    const sx = ((d.y + d.height / 2) / SAVED.H) * (DW - w), sY = introBottom + ((d.x + d.width / 2) / SAVED.W) * (bottom - introBottom) - h / 2;
    nodes.push(fixNode(s.rec, nid++, sx, sY, w, d.rotated || 0, 10 + (d.z || 0), h));
  }

  // footer: landmark sign flanked by social icons, then the credit line
  y = bottom + (compact ? 4 : 16);
  const lm = byRole("landmark")[0], socials = byRole("social");
  if (lm || socials.length) {
    let rowH = 0;
    const lw = compact ? 110 : 150, sw = compact ? 38 : 50;
    if (lm) {
      const d = lm.rec.defaultPosition, h = d.height * (lw / d.width);
      nodes.push(fixNode(lm.rec, nid++, (DW - lw) / 2, y, lw, 0, 1500, h));
      rowH = h;
    }
    socials.forEach((s, si) => {
      const d = s.rec.defaultPosition, h = d.height * (sw / d.width);
      const x = lm ? (si % 2 ? DW / 2 + lw / 2 + 10 : DW / 2 - lw / 2 - 10 - sw) : DW / 2 + (si - (socials.length - 1) / 2) * 70 - sw / 2;
      nodes.push(fixNode(s.rec, nid++, x, y + (rowH ? rowH / 2 - h / 2 : 0), sw, 0, 1500, h));
      rowH = Math.max(rowH, h);
    });
    y += rowH + (compact ? 2 : 12);
  }
  const credit = byRole("credit")[0];
  if (credit) {
    const d = credit.rec.defaultPosition, w = Math.min(DW - 40, d.width), h = d.height * (w / d.width);
    nodes.push(fixNode(credit.rec, nid++, (DW - w) / 2, y, w, 0, 1500, h));
    y += h + 8;
  }
  return { W: DW, H: Math.ceil(y + 62), nodes, note: `saved arrangement turned on its side; size factor ${k.toFixed(2)}` };
}
