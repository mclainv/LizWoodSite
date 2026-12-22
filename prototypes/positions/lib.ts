export type Pl = { id: string; kind: string; link: string | null; file: string; asp: number; vis: number[]; x: number; y: number; w: number; r: number; stack: number; pin?: any; waiting?: boolean };
export const DESK = { W: 1500, H: 860 }, PHONE_W = 390, PHONE_FOOT = 104;
// Header and credit: one place per kind of Arrangement, in code. Rects used as keep-out zones.
export const FIXED = { desktop: [["/assets/EXPLORE.PNG", 18, 8, 125], ["/assets/LW-LOGO.PNG", 652, 26, 196], ["/assets/CONTACT.PNG", 1322, 1, 152], ["/home/site-credit.png", 370, 816, 760]], phone: [["/assets/EXPLORE.PNG", 8, 6, 74], ["/assets/LW-LOGO.PNG", 118, 8, 154], ["/assets/CONTACT.PNG", 308, 6, 76]] } as any;
export const corners = (p: any, vis = p.vis) => { const h = p.w / p.asp, a = (p.r * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return [[vis[0], vis[1]], [vis[2], vis[1]], [vis[2], vis[3]], [vis[0], vis[3]]].map(([u, v]) => { const dx = (u - 0.5) * p.w, dy = (v - 0.5) * h; return [p.x + dx * c - dy * s, p.y + dx * s + dy * c]; }); };
export const bounds = (p: any) => { const c = corners(p), X = c.map((q) => q[0]), Y = c.map((q) => q[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
const G = 5;
const cellsOf = (p: any, W: number, H: number) => { const c = corners(p), b = bounds(p), out: number[] = []; const cols = Math.ceil(W / G);
  for (let gy = Math.max(0, Math.floor(b[1] / G)); gy * G < Math.min(H, b[3]); gy++) for (let gx = Math.max(0, Math.floor(b[0] / G)); gx * G < Math.min(W, b[2]); gx++) {
    const px = gx * G + G / 2, py = gy * G + G / 2; let inn = true;
    for (let i = 0; i < 4 && inn; i++) { const [ax, ay] = c[i], [bx, by] = c[(i + 1) % 4]; if ((bx - ax) * (py - ay) - (by - ay) * (px - ax) < 0) inn = false; }
    if (inn) out.push(gy * cols + gx); } return out; };
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
export const phoneHeight = (ps: Pl[]) => Math.round(Math.max(...ps.map((p) => bounds(p)[3])) + PHONE_FOOT);
// Where a picture shows while it waits. Returns the placement and which rule found it.
export function waitingSpot(ps: Pl[], arr: "desktop" | "phone", n: { asp: number; vis: number[]; link: string | null; kind: string; id: string; file: string }) {
  const W = arr === "desktop" ? DESK.W : PHONE_W, H = arr === "desktop" ? DESK.H : phoneHeight(ps) - PHONE_FOOT + 20, cols = Math.ceil(W / G);
  const hard = new Uint8Array(cols * Math.ceil(H / G) + cols), soft = new Uint8Array(hard.length), item = new Int16Array(hard.length).fill(-1);
  const items = ps.filter((p) => p.kind === "item"), size = items.map((p) => cellsOf(p, W, H).length);
  for (const p of ps) if (p.kind === "label" || p.kind === "plain" || /arrows\//.test(p.file)) { const m = 6 / p.w, mh = (6 * p.asp) / p.w; for (const c of cellsOf({ ...p, vis: [p.vis[0] - m, p.vis[1] - mh, p.vis[2] + m, p.vis[3] + mh] }, W, H)) hard[c] = 1; }
  [...items].sort((a, b) => a.stack - b.stack).forEach((p) => { const i = items.indexOf(p); for (const c of cellsOf(p, W, H)) item[c] = i; }); // topmost visible Item per cell
  const seen = new Array(items.length).fill(0); for (const v of item) if (v >= 0) seen[v]++;
  const top = arr === "desktop" ? 150 : 110, bot = arr === "desktop" ? 806 : H;
  const inside = (b: number[]) => b[0] >= 4 && b[2] <= W - 4 && b[1] >= top && b[3] <= bot;
  const sibs = n.link ? items.filter((p) => p.link === n.link) : [], area = median((sibs.length ? sibs : items).map((p) => (p.w * p.w) / p.asp));
  const rot = sibs.length ? (sibs[0].r > 0 ? -5 : 5) : 4, stack = Math.max(...ps.map((p) => p.stack)) + 1;
  const mk = (x: number, y: number, k: number, r = rot) => ({ ...n, x, y, w: Math.sqrt(area * n.asp) * k, r, stack, waiting: true }) as Pl;
  const maxHide = n.kind === "label" ? 0 : 0.2;
  for (const k of [1, 0.9, 0.8, 0.7, 0.6]) { let best: any = null;
    for (const s of sibs) { const sb = bounds(s), sw = (sb[2] - sb[0]) / 2, sh = (sb[3] - sb[1]) / 2; const pb = bounds(mk(0, 0, k)), pw = (pb[2] - pb[0]) / 2, ph = (pb[3] - pb[1]) / 2;
      for (let deg = 0; deg < 360; deg += 10) for (const f of [0.95, 0.85, 0.75]) { const a = (deg * Math.PI) / 180, c = Math.cos(a), si = Math.sin(a); const d = Math.min((sw + pw) / Math.max(1e-6, Math.abs(c)), (sh + ph) / Math.max(1e-6, Math.abs(si))) * f;
        const p = mk(s.x + c * d, s.y + si * d, k); if (!inside(bounds(p))) continue; const cs = cellsOf(p, W, H); let h = 0, cost = 0; const hid = new Map<number, number>();
        for (const q of cs) { if (hard[q]) { h++; break; } if (soft[q]) cost += 3; if (item[q] >= 0) hid.set(item[q], (hid.get(item[q]) ?? 0) + 1); }
        if (h) continue; let bad = false; for (const [i, v] of hid) { if (v / Math.max(1, seen[i]) > maxHide) bad = true; cost += v; } if (bad) continue;
        if (!best || cost < best.cost) best = { cost, p, hid: Math.max(0, ...[...hid].map(([i, v]) => v / seen[i])) }; } }
    if (best) return { rule: "beside", k, ...best }; }
  if (arr === "phone") { const p = mk(W / 2, 0, 1, 0); const h = p.w / p.asp; p.y = H + h / 2; return { rule: "bottom", k: 1, p, hid: 0 }; }
  for (let k = 1; k >= 0.3; k -= 0.05) for (let y = top; y < bot; y += 15) for (let x = 0; x < W; x += 15) { const p = mk(x, y, k, 0); if (!inside(bounds(p))) continue; if (cellsOf(p, W, H).every((q) => !hard[q] && !soft[q] && item[q] < 0)) return { rule: "free patch", k: +k.toFixed(2), p, hid: 0 }; }
  return { rule: "NONE", k: 0, p: mk(750, 430, 0.6), hid: 1 };
}
