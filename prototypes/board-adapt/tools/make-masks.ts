// PROTOTYPE helper that made masks.json: a coarse map of where each Item's picture is visible, for variant K (needs ffmpeg).
// Run from this folder: bun tools/make-masks.ts
// One bit per cell, CELLS cells along the picture's longer side, rows first, most significant bit first, base64.
// A cell counts as visible if any pixel in it has alpha above 40 (the same threshold as manifest.json's "vis" box).
import { gzipSync, brotliCompressSync } from "zlib";

const CELLS = 64;
const boards = ["HomePosition", "Music", "Concepts", "Production", "Fineart", "About"];
const manifest = await Bun.file("manifest.json").json();
const norm = (p: string) => "/" + p.replace(/^\/+/, "");
const find = (p: string) => manifest[p] ?? manifest[norm(p)] ?? Object.entries(manifest).find(([k]) => norm(k).toLowerCase() === norm(p).toLowerCase())?.[1];

const masks: Record<string, { w: number; h: number; d: string }> = {};
const perBoard: Record<string, number> = {};
let filled = 0, cells = 0;
for (const b of boards) {
  const j = await Bun.file(`data/board-${b}.json`).json();
  let bytes = 0;
  for (const r of j.draggableImages) {
    const img: any = find(r.path);
    if (!img) { console.log("MISSING", r.path); continue; }
    if (!masks[img.file]) {
      const { w, h } = img;
      const buf = new Uint8Array(await Bun.$`ffmpeg -v error -i ${img.file} -f rawvideo -pix_fmt rgba -`.arrayBuffer());
      const k = CELLS / Math.max(w, h);
      const mw = Math.max(1, Math.round(w * k)), mh = Math.max(1, Math.round(h * k));
      const bits = new Uint8Array(Math.ceil((mw * mh) / 8));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (buf[(y * w + x) * 4 + 3] <= 40) continue;
        const i = Math.min(mh - 1, Math.floor((y * mh) / h)) * mw + Math.min(mw - 1, Math.floor((x * mw) / w));
        bits[i >> 3] |= 0x80 >> (i & 7);
      }
      for (let i = 0; i < mw * mh; i++) if (bits[i >> 3] & (0x80 >> (i & 7))) filled++;
      cells += mw * mh;
      masks[img.file] = { w: mw, h: mh, d: Buffer.from(bits).toString("base64") };
    }
    bytes += JSON.stringify(masks[img.file]).length;
  }
  perBoard[b] = bytes;
}
const out = JSON.stringify(masks);
await Bun.write("masks.json", out);
const n = Object.keys(masks).length;
console.log(`${n} masks, ${out.length} bytes raw, ${gzipSync(out).length} gzip, ${brotliCompressSync(out).length} brotli`);
console.log(`average ${Math.round(out.length / n)} bytes a picture; ${Math.round((100 * filled) / cells)}% of all cells are visible`);
console.log("mask bytes per Board (raw JSON):", perBoard);
