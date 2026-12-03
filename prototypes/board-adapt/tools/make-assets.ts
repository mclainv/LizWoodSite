// One-off helper that made img/ and manifest.json (needs ffmpeg and the old app's public/ folder).
// Run from the repo root: bun prototypes/board-adapt/tools/make-assets.ts
import { readdirSync, mkdirSync } from "fs";

const ROOT = "prototypes/board-adapt";
const PUB = "lizwood-client/public";
const boards = ["HomePosition", "Music", "Concepts", "Production", "Fineart", "About"];

function walk(d: string, base = ""): string[] {
  let out: string[] = [];
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const rel = base ? base + "/" + e.name : e.name;
    if (e.isDirectory()) out = out.concat(walk(d + "/" + e.name, rel));
    else out.push(rel);
  }
  return out;
}
const lower = new Map(walk(PUB).map((f) => [f.toLowerCase(), f]));

// stored path -> { kind, maxDisp } (largest on-Board display size over all uses)
const uses = new Map<string, { kind: string; maxDisp: number; stored: Set<string> }>();
function use(stored: string, kind: string, disp: number) {
  const key = stored.replace(/^\/+/, "").toLowerCase();
  const u = uses.get(key) ?? { kind, maxDisp: 0, stored: new Set() };
  u.maxDisp = Math.max(u.maxDisp, disp);
  u.stored.add(stored);
  if (kind === "item") u.kind = "item";
  uses.set(key, u);
}
for (const b of boards) {
  const j = await Bun.file(`${ROOT}/data/board-${b}.json`).json();
  for (const r of j.draggableImages) {
    const p = r.defaultPosition;
    use(r.path, "item", Math.max(p.width, p.height));
    use(p.pin?.src ?? "tapes/pink_pin.png", "pin", Math.max(p.pin?.initialPos.width ?? 89, p.pin?.initialPos.height ?? 86));
  }
  for (const r of j.fixedImages) use(r.path, "fixture", Math.max(r.defaultPosition.width, r.defaultPosition.height));
}

async function probe(f: string) {
  const o = await Bun.$`ffprobe -v error -show_entries stream=width,height -of csv=p=0 ${f}`.text();
  const [w, h] = o.trim().split("\n")[0].split(",").map(Number);
  return { w, h };
}

const manifest: Record<string, { file: string; w: number; h: number }> = {};
const jobs = [...uses.entries()];
let idx = 0;
async function worker() {
  while (idx < jobs.length) {
    const [key, u] = jobs[idx++];
    const real = lower.get(key);
    if (!real) { console.log("MISSING", key); continue; }
    const src = `${PUB}/${real}`;
    const { w, h } = await probe(src);
    const longest = Math.max(w, h);
    let target = longest;
    if (u.kind === "item") target = Math.min(longest, 900);
    else if (u.kind === "pin") target = Math.min(longest, 160);
    else target = Math.min(longest, Math.min(1800, Math.max(96, Math.round(u.maxDisp * 2.5))));
    const k = target / longest;
    const ow = Math.max(1, Math.round(w * k)), oh = Math.max(1, Math.round(h * k));
    const name = "img/" + key.replace(/[^a-z0-9._\/-]/g, "-") + ".webp";
    mkdirSync(`${ROOT}/${name.slice(0, name.lastIndexOf("/"))}`, { recursive: true });
    const r = await Bun.$`ffmpeg -y -v error -i ${src} -vf scale=${ow}:${oh}:flags=lanczos -c:v libwebp -quality 80 -compression_level 5 ${ROOT + "/" + name}`.nothrow();
    if (r.exitCode !== 0) { console.log("FAIL", key, r.stderr.toString()); continue; }
    // visible (alpha > 40) bounding box as fractions of the image; the reflow uses it because many Items are mostly transparent padding
    const buf = new Uint8Array(await Bun.$`ffmpeg -v error -i ${ROOT + "/" + name} -f rawvideo -pix_fmt rgba -`.arrayBuffer());
    let x0 = ow, y0 = oh, x1 = 0, y1 = 0;
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) if (buf[(y * ow + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const r3 = (v: number) => Math.round(v * 1000) / 1000;
    const vis = x1 >= x0 ? [r3(x0 / ow), r3(y0 / oh), r3((x1 + 1) / ow), r3((y1 + 1) / oh)] : [0, 0, 1, 1];
    for (const s of u.stored) {
      manifest[s] = { file: name, w: ow, h: oh, vis };
      manifest["/" + s.replace(/^\/+/, "")] = { file: name, w: ow, h: oh, vis };
    }
    console.log("ok", key, `${w}x${h} -> ${ow}x${oh}`);
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
await Bun.write(`${ROOT}/manifest.json`, JSON.stringify(manifest, null, 1));

// paper background
await Bun.$`ffmpeg -y -v error -i lizwood-client/src/assets/paper-background.JPG -vf scale=1920:-1:flags=lanczos -q:v 6 ${ROOT}/paper.jpg`;
console.log("done", Object.keys(manifest).length, "manifest keys");
