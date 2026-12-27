// PROTOTYPE one-off: joins the converted Boards (prototypes/positions) with the Projects of the navigation prototype into data.json, and makes small Gallery pictures.
//   bun tools/make-data.ts <navigation prototype folder>     (from prototypes/editor; needs ffmpeg)
import { existsSync, mkdirSync } from "fs"; import { dirname } from "path";
const nav = process.argv.slice(2)[0]; const j = (p: string) => Bun.file(p).json();
const { all, FIXED } = await j("tools/boards-converted.json"), site = await j("tools/site.json"), manifest = await j("../board-adapt/manifest.json");
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const pics: any = {}; for (const v of Object.values(manifest) as any[]) pics[v.file] = { w: v.w, h: v.h, vis: v.vis };
const small = new Map<string, string>(); const NAMES: any = { concepts: "Concept development", fineart: "Fine art", music: "Music", production: "Production" };
const projects: any = {}, title = (s: string) => s.replace(/(^|-)([a-z])/g, (_, a, b) => (a ? " " : "") + b.toUpperCase()).replace(/\b(And|The|To|On|A|Who|With|Without)\b/g, (w) => w.toLowerCase()).replace(/^./, (c) => c.toUpperCase());
for (const c of site.categories) for (const p of c.projects) { const id = `${c.key}/${slug(p.key)}`; const g = p.gallery.map((x: any, i: number) => { const f = x.file.replace(/^nav\/g\//, "g/"); small.set(x.file, f); pics[f] = { w: x.w, h: x.h, vis: [0, 0, 1, 1] }; return { id: `${id}#${i}`, pic: f, video: !!x.video, desc: !!x.desc, alt: "" }; });
  const t = p.title.file.replace(/^nav\/title\//, "title/"); pics[t] = { w: p.title.w, h: p.title.h, vis: [0, 0, 1, 1] };
  projects[id] = { id, category: c.key, name: title(slug(p.key)).replace("Cassidy S", "Cassidy's"), titlePic: t, descPic: g.find((x: any) => x.desc)?.pic ?? null, descText: "Sample words. The real ones are typed out when the content is carried over.", gallery: g.filter((x: any) => !x.desc).map(({ desc, ...x }: any, i: number) => ({ ...x, alt: `${title(slug(p.key))}, picture ${i + 1}` })) }; }
const link = (l: string | null) => { if (!l) return null; const [a, b] = l.replace(/^\//, "").split("/"); if (!b) return { category: a }; const id = `${a}/${slug(b === "man-skirt" ? "man-skirts" : b)}`; return projects[id] ? { project: id } : null; };
const EXP: any = { home: "HomePosition", music: "Music", concepts: "Concepts", production: "Production", fineart: "Fineart", about: "About" }; const pieces: any = {};
for (const b of Object.keys(all)) { const e = await j(`../board-adapt/data/board-${EXP[b]}.json`), alt = new Map([...e.draggableImages, ...e.fixedImages].map((r: any) => [r.path, r.alt]));
  for (const arr of ["desktop", "phone"]) for (const p of all[b][arr]) { const base = slug(p.file.split("/").pop().replace(/\.(png|jpe?g)\.webp$/, "")); let l = link(p.link);
    if (p.kind === "label" && !l) { const hit = Object.keys(projects).find((k) => k === `${b}/${base}`); l = hit ? { project: hit } : NAMES[base] && b === "home" ? { category: base } : null; }
    const q = (pieces[p.id] ??= { id: p.id, board: b, kind: p.kind, pic: p.file, alt: alt.get(p.id.slice(b.length + 1)) ?? "", link: l, pin: p.pin ? { pic: p.pin.file, x: p.pin.x, y: p.pin.y, w: p.pin.w, r: p.pin.r } : null, desktop: null, phone: null });
    q[arr] = { x: p.x, y: p.y, w: p.w, r: p.r, stack: p.stack, waiting: false }; } }
const lower = new Map(Object.entries(manifest).map(([k, v]: any) => [k.toLowerCase(), v.file])); const header: any = {}; for (const a of ["desktop", "phone"]) header[a] = FIXED[a].map(([p, x, y, w]: any) => ({ pic: lower.get(p.toLowerCase()), x, y, w }));
const listed = (re: RegExp) => Object.keys(pics).filter((k) => re.test(k)).sort();
await Bun.write("data.json", JSON.stringify({ pics, projects, pieces, header, pins: listed(/^img\/tapes\//), stars: listed(/^img\/stars\/star\d*\.png/), arrows: listed(/^img\/arrows\//) }));
const jobs = [...small].filter(([, to]) => !existsSync(to)); await Promise.all(Array.from({ length: 6 }, async () => { for (let k; (k = jobs.pop()); ) { mkdirSync(dirname(k[1]), { recursive: true }); await Bun.$`ffmpeg -y -v error -i ${nav + "/" + k[0]} -vf scale=560:-2 -c:v libwebp -quality 74 ${k[1]}`; } }));
console.log(Object.keys(pieces).length, "pieces", Object.keys(projects).length, "projects", small.size, "gallery pictures; missing pictures:", Object.values(pieces).filter((p: any) => !pics[p.pic]).length, "; labels without a link:", Object.values(pieces).filter((p: any) => p.kind === "label" && !p.link).map((p: any) => p.id).join(", "));
