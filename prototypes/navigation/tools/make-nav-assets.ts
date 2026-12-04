// One-off helper that made nav/ and site.json (needs ffmpeg and the old app's public/ folder).
// Run from the repo root: bun prototypes/navigation/tools/make-nav-assets.ts
import { readdirSync, mkdirSync } from "fs";

const ROOT = "prototypes/navigation";
const PUB = "lizwood-client/public";
const slug = (s: string) => s.toLowerCase().replace(/\.[a-z0-9]+$/i, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const find = (dir: string, name: string) => readdirSync(dir).find((f) => f.toLowerCase() === name.toLowerCase());

async function probe(f: string) {
  const o = await Bun.$`ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 ${f}`.text();
  const [w, h] = o.trim().split("\n")[0].split(",").map(Number);
  return { w, h };
}
const jobs: (() => Promise<void>)[] = [];
function image(src: string, out: string, max: number, q = 78) {
  const rec: any = { file: out };
  jobs.push(async () => {
    const { w, h } = await probe(src);
    const k = Math.min(1, max / Math.max(w, h));
    rec.w = Math.max(1, Math.round(w * k)); rec.h = Math.max(1, Math.round(h * k));
    mkdirSync(`${ROOT}/${out.slice(0, out.lastIndexOf("/"))}`, { recursive: true });
    const r = await Bun.$`ffmpeg -y -v error -i ${src} -vf scale=${rec.w}:${rec.h}:flags=lanczos -c:v libwebp -quality ${q} -compression_level 5 ${ROOT + "/" + out}`.nothrow();
    console.log(r.exitCode === 0 ? "ok" : "FAIL", out, `${w}x${h} -> ${rec.w}x${rec.h}`);
  });
  return rec;
}

const MENU_ORDER = [["production", "production.png"], ["concepts", "concepts.png"], ["fineart", "fineart.png"], ["music", "music.png"]];
const site: any = { categories: [], about: image(`${PUB}/menu/${find(PUB + "/menu", "about.png")}`, "nav/menu/about.webp", 500), menuPaper: image("lizwood-client/src/assets/menu_paper.png", "nav/menu/paper.webp", 1500, 82) };
for (const [cat, menuFile] of MENU_ORDER) {
  const sdir = `${PUB}/sidebar/${cat}`;
  const c: any = { key: cat, menu: image(`${PUB}/menu/${find(PUB + "/menu", menuFile)}`, `nav/menu/${cat}.webp`, 700), title: image(`${sdir}/${find(sdir, cat + ".png")}`, `nav/title/${cat}.webp`, 600), projects: [] };
  for (const proj of readdirSync(`${PUB}/projects/${cat}`).sort()) {
    const pdir = `${PUB}/projects/${cat}/${proj}`;
    const files = readdirSync(pdir).sort(); // code-unit order, as the old build listed them
    const di = files.findIndex((f) => f.toLowerCase().includes("description"));
    if (di > -1 && di !== 1) files.splice(1, 0, files.splice(di, 1)[0]); // the Description is always second
    const p: any = { key: proj, title: image(`${sdir}/${find(sdir, proj + ".png")}`, `nav/title/${cat}/${slug(proj)}.webp`, 700), gallery: [] };
    for (const f of files) {
      const base = `nav/g/${cat}/${slug(proj)}/${slug(f)}`;
      if (/\.mp4$/i.test(f)) {
        const g: any = { video: base + ".mp4", file: base + "-poster.webp" };
        jobs.push(async () => {
          mkdirSync(`${ROOT}/${base.slice(0, base.lastIndexOf("/"))}`, { recursive: true });
          await Bun.$`ffmpeg -y -v error -i ${pdir + "/" + f} -vf scale=960:-2 -c:v libx264 -preset slow -crf 29 -c:a aac -b:a 96k -movflags +faststart ${ROOT + "/" + g.video}`;
          await Bun.$`ffmpeg -y -v error -ss 2 -i ${pdir + "/" + f} -frames:v 1 -vf scale=1280:-2 -c:v libwebp -quality 78 ${ROOT + "/" + g.file}`;
          const d = await probe(`${ROOT}/${g.file}`); g.w = d.w; g.h = d.h;
          console.log("ok video", g.video);
        });
        p.gallery.push(g);
      } else {
        const g = image(`${pdir}/${f}`, base + ".webp", 1600);
        if (f.toLowerCase().includes("description")) g.desc = true;
        p.gallery.push(g);
      }
    }
    c.projects.push(p);
  }
  site.categories.push(c);
}
let i = 0;
await Promise.all(Array.from({ length: 6 }, async () => { while (i < jobs.length) await jobs[i++](); }));
await Bun.write(`${ROOT}/site.json`, JSON.stringify(site, null, 1));
console.log("done", jobs.length, "files");
