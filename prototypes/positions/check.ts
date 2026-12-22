import { Database } from "bun:sqlite"; import { corners, bounds, phoneHeight, FIXED, PHONE_FOOT, type Pl } from "./lib.ts";
const [exp, proto, out] = process.argv.slice(2); const j = (p: string) => Bun.file(p).json(); const man = await j(`${proto}/manifest.json`);
const low = new Map(Object.entries(man).map(([k, v]) => ["/" + k.replace(/^\/+/, "").toLowerCase(), v as any])); const res = (p: string) => low.get("/" + p.replace(/^\/+/, "").toLowerCase());
const B = [["home", "HomePosition", "Home2"], ["music", "Music", "Music"], ["concepts", "Concepts", "Concepts"], ["production", "Production", "Production"], ["fineart", "Fineart", "Fineart"], ["about", "About", "About"]];
const gone = (p: string) => /explore\.|contact\.|lw-logo|site-credit/i.test(p); const labels = /\/assets\/(concepts|fineart|music|production|artistdev)\.|^\/(music|conceptdevelopment|production|fineart)\//i;
const db = new Database(`${out}/check.sqlite`, { create: true }); db.exec("PRAGMA foreign_keys=ON"); db.exec(await Bun.file(`${import.meta.dir}/schema.sql`).text());
const pic = (p: string) => { const m = res(p); if (!m) throw new Error("no picture " + p); db.query("INSERT OR IGNORE INTO picture VALUES (?,?,?,?)").run(m.file, m.file, m.w, m.h); return m; };
const r1 = (n: number) => Math.round(n * 10) / 10, r4 = (n: number) => Math.round(n * 1e4) / 1e4; let maxShift = 0, resized = 0, worst: any[] = [], pinShift = 0, flips = 0, pieces = 0; const all: Record<string, { desktop: Pl[]; phone: Pl[] }> = {};
const t0 = performance.now();
db.exec("BEGIN");
for (const [slug, f, pf] of B) {
  const b = await j(`${exp}/board-${f}.json`), ph = await j(`${proto}/data/portrait-${pf}.json`);
  const recs = [...b.draggableImages.map((r: any) => ({ r, item: true })), ...b.fixedImages.map((r: any) => ({ r, item: false }))].filter(({ r }) => !gone(r.path));
  const order = [...recs].map((e, i) => ({ e, i })).sort((a, c) => a.e.r.defaultPosition.z - c.e.r.defaultPosition.z || a.i - c.i).map((x) => x.e); // ties: later in the page is in front, as today
  const conv = (cx: number, cy: number, w: number, h: number, m: any) => ({ x: r1(cx), y: r1(cy), w: r1(Math.sqrt((w * h * m.w) / m.h)) }); // keep the centre and the area, drop the stretch
  for (const { r, item } of recs) { const d = r.defaultPosition, m = pic(r.path), kind = item ? "item" : /^\/?(stars|arrows)\//.test(r.path) ? "decoration" : labels.test("/" + r.path.replace(/^\//, "")) ? "label" : "plain"; const id = `${slug}:${r.path}`; pieces++;
    let pin: any[] = [null, null, null, null, null]; if (item) { const p = d.pin, pm = pic(p.src), i = p.initialPos; pin = [pm.file, r4((i.x + i.width / 2) / d.width), r4((i.y + i.height / 2) / d.height), r1(Math.sqrt((i.width * i.height * pm.w) / pm.h)), i.rotated || 0]; pinShift = Math.max(pinShift, Math.abs(pin[1] * d.width - i.x - i.width / 2)); }
    db.query("INSERT INTO piece VALUES (?,?,?,?,?,?,?,?,?,?,?)").run(id, slug, kind, m.file, r.alt, r.route ?? null, ...pin);
    const c = conv(d.x + d.width / 2, d.y + d.height / 2, d.width, d.height, m), st = order.findIndex((o) => o.r === r) + 1; db.query("INSERT INTO placement VALUES (?,?,?,?,?,?,?,0,NULL)").run(id, "desktop", c.x, c.y, c.w, d.rotated || 0, st);
    maxShift = Math.max(maxShift, Math.abs(c.x - d.x - d.width / 2), Math.abs(c.y - d.y - d.height / 2)); const dw = c.w / d.width - 1; if (Math.abs(dw) > 0.025) { resized++; worst.push([id, Math.round(dw * 100)]); } }
  const pn = ph.nodes.filter((n: any) => !gone(n.p)); const ord = [...pn].sort((a: any, c: any) => (a.z ?? 0) - (c.z ?? 0));
  for (const n of pn) { const rec = recs.find((e) => e.r.path === n.p)!.r, d = rec.defaultPosition, m = res(n.p), h = n.w * (d.height / d.width), c = conv(n.x + n.w / 2, n.y + h / 2, n.w, h, m); db.query("INSERT INTO placement VALUES (?,?,?,?,?,?,?,0,NULL)").run(`${slug}:${n.p}`, "phone", c.x, c.y, c.w, n.r ?? (d.rotated || 0), ord.indexOf(n) + 1); }
  const read = (arr: string): Pl[] => (db.query(`SELECT p.id, kind, link, pic.file, pic.width pw, pic.height phh, x, y, l.width w, rotation r, stack, pin_picture_id, pin_x, pin_y, pin_width, pin_rotation FROM piece p JOIN placement l ON l.piece_id=p.id JOIN picture pic ON pic.id=coalesce(l.picture_id,p.picture_id) WHERE board=? AND arrangement=? ORDER BY stack`).all(slug, arr) as any[]).map((q) => ({ ...q, asp: q.pw / q.phh, vis: Object.values(man).find((v: any) => v.file === q.file)!.vis, pin: q.pin_picture_id && { file: q.pin_picture_id, x: q.pin_x, y: q.pin_y, w: q.pin_width, r: q.pin_rotation } }));
  all[slug] = { desktop: read("desktop"), phone: read("phone") };
  const dd = all[slug].desktop; for (let a = 0; a < order.length; a++) if (dd[a].id !== `${slug}:${order[a].r.path}`) flips++;
  const over = dd.filter((p) => { const q = bounds(p); return q[0] < 0 || q[1] < 0 || q[2] > 1500 || q[3] > 860; }).map((p) => p.id), pov = all[slug].phone.filter((p) => { const q = bounds(p); return q[0] < -1 || q[2] > 391; }).map((p) => { const q = bounds(p); return `${p.id}(${Math.round(q[0])}..${Math.round(q[2])})`; });
  console.log(`${slug}: phone height now ${ph.height}, by the rule ${phoneHeight(all[slug].phone)} | past the desktop edge: ${over.join(", ") || "none"} | past the phone edge: ${pov.join(", ") || "none"}`);
}
db.exec("COMMIT");
console.log(`\n${pieces} pieces, ${(db.query("SELECT count(*) n FROM placement").get() as any).n} placements, built in ${Math.round(performance.now() - t0)} ms; database ${Bun.file(`${out}/check.sqlite`).size / 1024} KB`);
console.log(`largest centre shift ${maxShift.toFixed(2)} units, pin shift ${pinShift.toFixed(2)}, stacking order changes ${flips}; ${resized} pictures change width by over 2.5% when unstretched, worst:`, worst.sort((a, c) => Math.abs(c[1]) - Math.abs(a[1])).slice(0, 6).map((x) => `${x[0]} ${x[1]}%`).join(", "));
const miss = db.query("SELECT count(*) n FROM piece WHERE kind<>'decoration' AND (SELECT count(*) FROM placement WHERE piece_id=piece.id)<>2").get() as any; console.log("non-decorations without both placements:", miss.n);
for (const [w, q] of [["Item without Pin", "INSERT INTO piece SELECT 'x1',board,kind,picture_id,alt,link,NULL,NULL,NULL,NULL,NULL FROM piece WHERE kind='item' LIMIT 1"], ["Pin on a Label", "INSERT INTO piece SELECT 'x2',board,'label',picture_id,alt,link,pin_picture_id,pin_x,pin_y,pin_width,pin_rotation FROM piece WHERE kind='item' LIMIT 1"], ["zero width", "UPDATE placement SET width=0"], ["third arrangement", "UPDATE placement SET arrangement='tablet'"]]) { let ok = "ACCEPTED"; try { db.exec(q); } catch { ok = "refused"; } console.log(`  ${w}: ${ok}`); }
await Bun.write(`${out}/result.json`, JSON.stringify({ all, shots: {}, FIXED, PHONE_FOOT, heights: Object.fromEntries(B.map(([s]) => [s, phoneHeight(all[s].phone)])) })); db.close();
