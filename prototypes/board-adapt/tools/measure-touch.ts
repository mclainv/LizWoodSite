// PROTOTYPE: for every Board, how much of each Item is Pin and how much opens it, at several Pin sizes.   PORT=3000 bun tools/measure-touch.ts
import { browser } from "./cdp.ts";
const BOARDS = ["Home", "Music", "Concepts", "Production", "Fineart", "About"], PINS = [26, 36, 44, 52];
const b = await browser();
const probe = `(() => {
  const c = __proto.current, t = c.touch, s = c.s, L = c.layout, step = 4 / s, cols = Math.floor(L.W / step), rows = Math.floor(L.H / step);
  const pin = {}, prev = {}, best = {}; let row = {};
  for (let y = 0; y < rows; y++) { const now = new Map(); for (let x = 0; x < cols; x++) {
    const h = t.hitAt((x + .5) * step, (y + .5) * step);
    if (h.type === 'pin') pin[h.n.id] = (pin[h.n.id] || 0) + 1;
    if (h.type === 'picture') { const id = h.n.id, g = (xx, m) => { const v = m?.get(xx); return v && v[0] === id ? v[1] : 0; };
      const k = 1 + Math.min(g(x - 1, now), g(x, row.m), g(x - 1, row.m)); now.set(x, [id, k]); best[id] = Math.max(best[id] || 0, k); }
  } row.m = now; }
  return t.items.map((n) => { const bx = t.pinBox(n); return { id: n.id, path: n.rec.path.split('/').pop(), short: Math.round(Math.min(bx.w, bx.h) * s), pinPx: Math.round(Math.sqrt(pin[n.id] || 0) * 4), open: (best[n.id] || 0) * 4 }; });
})()`;
const jobs: any[] = [];
for (const [w, h] of [[390, 844], [844, 390]]) for (const board of BOARDS) jobs.push({ w, h, board });
const out = await Promise.all(jobs.map(async (j) => {
  const t = await b.tab(j.w, j.h, false), res: any = {};
  for (const p of PINS) { await t.open(`variant=M&board=${j.board}&pin=${p}`, false); res[p] = await t.evalJs(probe); }
  return { ...j, res };
}));
b.close();
for (const way of ["upright 390x844", "sideways 844x390"]) {
  const mine = out.filter((o) => way.includes(`${o.w}x${o.h}`));
  console.log(`\n${way}: ${mine.reduce((a, o) => a + o.res[44].length, 0)} Items`);
  const drawn = mine.flatMap((o) => o.res[44].map((r: any) => r.short)).sort((a, c) => a - c);
  console.log(`  drawn Pin, short side: ${drawn[0]} to ${drawn.at(-1)} px, median ${drawn[drawn.length >> 1]}; under 24: ${drawn.filter((d) => d < 24).length}, under 44: ${drawn.filter((d) => d < 44).length}`);
  for (const p of PINS) {
    const all = mine.flatMap((o) => o.res[p].map((r: any) => ({ ...r, board: o.board })));
    const px = all.map((r) => r.pinPx).sort((a, c) => a - c), bad = all.filter((r) => r.open < 44), hid = all.filter((r) => !r.pinPx);
    console.log(`  area ${p}: touchable Pin as a square ${px[0]} to ${px.at(-1)} px, median ${px[px.length >> 1]}; Pins out of reach ${hid.length}${hid.length ? " (" + hid.map((r) => r.board + "/" + r.path).join(", ") + ")" : ""}; no 44 px square left to open ${bad.length}${bad.length ? " (" + bad.map((r) => `${r.board}/${r.path} ${r.open}`).join(", ") + ")" : ""}`);
  }
}
process.exit(0);
