// PROTOTYPE tool: crumples a sheet of paper once, here, and saves the movement, so the page only has to play it back.
//   bun tools/bake-crinkle.ts            writes motion/crinkle-wide.bin and motion/crinkle-tall.bin
// The sheet is a net of points that can bend but hardly stretch (position-based dynamics). Folds that go far enough stay (creases).
// A hand is a lumpy ball closing around it. File: Uint16 [points, triangles, frames, aspect*1000], then uv (Uint16), triangles (Uint16), positions (Int16, /16384).
import { writeFileSync } from "fs";
import { join } from "path";

function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// The inner loops, each a small function of its own: as one big one the engine ran them many times slower.
type F = Float64Array;
function drift(p: F, v: F, n: number, dt: number, pull: number, cx: number, cy: number) { const d = dt * 0.992, g = pull * dt; for (let i = 0; i < n * 3; i += 3) { p[i] += v[i] * d - (p[i] - cx) * g; p[i + 1] += v[i + 1] * d - (p[i + 1] - cy) * g; p[i + 2] += v[i + 2] * d; } }
function bend(p: F, I: Int32Array, L: F) { for (let k = 0; k < L.length; k++) { const i = I[k * 2], j = I[k * 2 + 1], dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12, m = (0.065 * (l - L[k])) / l; p[i] += dx * m; p[i + 1] += dy * m; p[i + 2] += dz * m; p[j] -= dx * m; p[j + 1] -= dy * m; p[j + 2] -= dz * m; if (l < L[k] * 0.93) L[k] += (l - L[k]) * 0.02; } } // folds that go far enough stay
function stretch(p: F, I: Int32Array, L: F) { for (let k = 0; k < L.length; k++) { const i = I[k * 2], j = I[k * 2 + 1], dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12, m = (0.5 * (l - L[k])) / l; p[i] += dx * m; p[i + 1] += dy * m; p[i + 2] += dz * m; p[j] -= dx * m; p[j + 1] -= dy * m; p[j + 2] -= dz * m; } }
const hash = (x: number, y: number, z: number) => ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0) & 16383;
function apart(p: F, n: number, gap: number, head: Int32Array, next: Int32Array, near: Uint8Array) { head.fill(-1); for (let k = 0; k < n; k++) { const g = hash(Math.floor(p[k * 3] / gap), Math.floor(p[k * 3 + 1] / gap), Math.floor(p[k * 3 + 2] / gap)); next[k] = head[g]; head[g] = k; } for (let a = 0; a < n; a++) push(p, a, n, gap, head, next, near); }
function push(p: F, a: number, n: number, gap: number, head: Int32Array, next: Int32Array, near: Uint8Array) { const i = a * 3, X = Math.floor(p[i] / gap), Y = Math.floor(p[i + 1] / gap), Z = Math.floor(p[i + 2] / gap), g2 = gap * gap; for (let c = 0; c < 27; c++) { let b = head[hash(X + (c % 3) - 1, Y + (((c / 3) | 0) % 3) - 1, Z + ((c / 9) | 0) - 1)]; while (b >= 0) { if (b > a) { const j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < g2 && d2 > 1e-12 && near[a * n + b] === 0) { const d = Math.sqrt(d2), m = (0.3 * (gap - d)) / d; p[i] -= dx * m; p[i + 1] -= dy * m; p[i + 2] -= dz * m; p[j] += dx * m; p[j + 1] += dy * m; p[j + 2] += dz * m; } } b = next[b]; } } } // the sheet doesn't pass through itself
function hold(p: F, q: F, n: number, cx: number, cy: number, rad: number, thick: number, lumpy: number, W: number[]) { for (let i = 0; i < n * 3; i += 3) { const x = p[i] - cx, y = p[i + 1] - cy, z = p[i + 2], l = Math.sqrt(x * x + y * y + z * z) + 1e-12; if (l > rad * (1 - 7 * lumpy)) { let b = 0; for (let w = 0; w < W.length; w += 4) b += Math.sin((W[w] * x + W[w + 1] * y + W[w + 2] * z) / l + W[w + 3]); const m = rad * (1 + lumpy * b); if (l > m) { const g = m / l; p[i] = x * g + cx; p[i + 1] = y * g + cy; p[i + 2] = z * g; q[i] += (p[i] - q[i]) * 0.5; q[i + 1] += (p[i + 1] - q[i + 1]) * 0.5; q[i + 2] += (p[i + 2] - q[i + 2]) * 0.5; } } if (p[i + 2] > thick) p[i + 2] = thick; else if (p[i + 2] < -thick) p[i + 2] = -thick; } }
function speed(p: F, q: F, v: F, n: number, dt: number) { for (let k = 0; k < n * 3; k++) { const s = ((p[k] - q[k]) / dt) * 0.996; v[k] = s > 9 ? 9 : s < -9 ? -9 : s; } }

function bake(aspect: number, seed: number, target = 1700, FRAMES = 26) {
  const R = rng(seed), w = Math.sqrt(aspect), h = 1 / w, cell = Math.sqrt(1 / target), nx = Math.round(w / cell) + 1, ny = Math.round(h / cell) + 1, n = nx * ny;
  const p = new Float64Array(n * 3), q = new Float64Array(n * 3), v = new Float64Array(n * 3), at = (i: number, j: number) => j * nx + i;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { // a jittered net, so folds don't line up with a grid
    const k = at(i, j), jx = i > 0 && i < nx - 1 ? (R() - 0.5) * 0.62 : 0, jy = j > 0 && j < ny - 1 ? (R() - 0.5) * 0.62 : 0;
    p[k * 3] = ((i + jx) / (nx - 1) - 0.5) * w; p[k * 3 + 1] = ((j + jy) / (ny - 1) - 0.5) * h;
  }
  const flat = p.slice(), dist = (a: number, b: number, s = p) => Math.hypot(s[a * 3] - s[b * 3], s[a * 3 + 1] - s[b * 3 + 1], s[a * 3 + 2] - s[b * 3 + 2]);
  const tris: number[] = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); if (dist(a, d) < dist(b, c)) tris.push(a, d, b, a, c, d); else tris.push(a, c, b, b, c, d); }
  const edges = new Map<string, number[]>();
  for (let t = 0; t < tris.length; t += 3) for (let e = 0; e < 3; e++) { const a = tris[t + e], b = tris[t + ((e + 1) % 3)], o = tris[t + ((e + 2) % 3)], key = a < b ? a + "," + b : b + "," + a; const got = edges.get(key); got ? got.push(o) : edges.set(key, [Math.min(a, b), Math.max(a, b), o]); }
  const E: [number, number, number][] = [], B: [number, number, number, number][] = [];
  for (const [a, b, c, d] of edges.values()) { E.push([a, b, dist(a, b)]); if (d !== undefined) B.push([c, d, dist(c, d), dist(c, d)]); }
  for (let i = E.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [E[i], E[j]] = [E[j], E[i]]; }

  // slow bumps in the air and a lumpy hand, both made of a few waves
  const waves = Array.from({ length: 9 }, () => ({ x: (R() - 0.5) * 22, y: (R() - 0.5) * 22, p: R() * 6.28, a: 0.4 + R() * 0.6 })), lumps = Array.from({ length: 7 }, () => ({ d: [R() - 0.5, R() - 0.5, R() - 0.5].map((c) => c * 9), p: R() * 6.28 })).flatMap((o) => [...o.d, o.p]);
  const cx = (R() - 0.5) * 0.12 * w, cy = (R() - 0.5) * 0.12 * h; // the hand closes a little off centre
  for (let k = 0; k < n; k++) p[k * 3 + 2] = 0.004 * waves.reduce((s, o) => s + o.a * Math.sin(o.x * flat[k * 3] + o.y * flat[k * 3 + 1] + o.p), 0) + (R() - 0.5) * 0.002;

  const SIM = 150, SUB = 22, dt = 1 / 60 / SUB, gap = cell * 0.72, RB = +(process.env.RB ?? 0.145), SQ = +(process.env.SQ ?? 0.12), R0 = Math.hypot(w, h) / 2 + 0.02;
  const head = new Int32Array(16384), next = new Int32Array(n);
  const nearBy = new Uint8Array(n * n); for (const [a, b] of E) nearBy[a * n + b] = 1; for (const [a, b] of B) nearBy[Math.min(a, b) * n + Math.max(a, b)] = 1;
  const Ei = Int32Array.from(E.flatMap(([a, b]) => [a * 3, b * 3])), El = Float64Array.from(E, (e) => e[2]), Bi = Int32Array.from(B.flatMap(([a, b]) => [a * 3, b * 3])), Bl = Float64Array.from(B, (b) => b[2]);
  const every: Float64Array[] = [flat.slice()], ease = (x: number) => x * x * (3 - 2 * x);
  for (let f = 0; f < SIM; f++) {
    const t = (f + 1) / SIM, c = ease(Math.min(1, t * 1.06)), rad = R0 + (RB - R0) * c, open = 0.035 + 0.3 * Math.pow(t, 1.25), thick = Math.min(rad, t < 0.62 ? open : open + (SQ - open) * ease((t - 0.62) / 0.38));
    const pull = 1.25 * Math.sin(Math.PI * Math.min(1, t * 1.05)); // drawn in from everywhere at once, so it crinkles all over before it is a ball
    for (let s = 0; s < SUB; s++) {
      q.set(p); drift(p, v, n, dt, pull, cx * c, cy * c);
      for (let it = 0; it < 2; it++) { bend(p, Bi, Bl); stretch(p, Ei, El); }
      if (s % 2 === 0) apart(p, n, gap, head, next, nearBy);
      hold(p, q, n, cx * c, cy * c, rad, thick, 0.034 * c, lumps);
      speed(p, q, v, n, dt);
    }
    const g = p.slice(); for (let k = 0; k < n; k++) { g[k * 3] -= cx * c; g[k * 3 + 1] -= cy * c; } every.push(g);
  }
  // keep the moments that are equally far apart in movement, so that played evenly the paper moves evenly
  const gone = [0]; for (let f = 1; f < every.length; f++) { let d = 0; for (let k = 0; k < n; k++) d += Math.hypot(every[f][k * 3] - every[f - 1][k * 3], every[f][k * 3 + 1] - every[f - 1][k * 3 + 1], every[f][k * 3 + 2] - every[f - 1][k * 3 + 2]); gone.push(gone[f - 1] + d / n); }
  const out = Array.from({ length: FRAMES }, (_, i) => { const want = (gone.at(-1)! * i) / (FRAMES - 1); let f = 1; while (f < gone.length - 1 && gone[f] < want) f++; const t = (want - gone[f - 1]) / (gone[f] - gone[f - 1] || 1); return every[f - 1].map((v0, k) => v0 + (every[f][k] - v0) * t); });
  let worst = 0, sum = 0; for (const [a, b, l] of E) { const s = Math.abs(dist(a, b) / l - 1); worst = Math.max(worst, s); sum += s; }
  let r = 0; for (let k = 0; k < n; k++) r = Math.max(r, Math.hypot(p[k * 3] - cx, p[k * 3 + 1] - cy, p[k * 3 + 2]));
  // how round the ball is: its thinnest and thickest direction among a few hundred
  let lo = 9, hi = 0; for (let i = 0; i < 400; i++) { const z = 1 - (2 * i + 1) / 400, a = i * 2.39996, c = Math.sqrt(1 - z * z), d = [c * Math.cos(a), c * Math.sin(a), z]; let far = 0; for (let k = 0; k < n; k++) far = Math.max(far, (p[k * 3] - cx) * d[0] + (p[k * 3 + 1] - cy) * d[1] + p[k * 3 + 2] * d[2]); lo = Math.min(lo, far); hi = Math.max(hi, far); } let waist = 9; for (let i = 0; i < 400; i++) { const z = 1 - (2 * i + 1) / 400, a = i * 2.39996, c = Math.sqrt(1 - z * z), d = [c * Math.cos(a), c * Math.sin(a), z]; let far = 0; for (let k = 0; k < n; k++) { const x = p[k * 3] - cx, y = p[k * 3 + 1] - cy, l = Math.hypot(x, y, p[k * 3 + 2]); if ((x * d[0] + y * d[1] + p[k * 3 + 2] * d[2]) / l > 0.93) far = Math.max(far, l); } waist = Math.min(waist, far); }
  console.log(`RB ${RB} SQ ${SQ} seed ${seed}: roundness ${(lo / hi).toFixed(2)}, deepest dent ${(waist / hi).toFixed(2)} (1 is a perfect ball)`);
  console.log(`aspect ${aspect}: ${nx}x${ny} = ${n} points, ${tris.length / 3} triangles, ${out.length} frames; ball radius ${r.toFixed(3)}; stretch mean ${((100 * sum) / E.length).toFixed(1)}% worst ${(100 * worst).toFixed(0)}%`);
  const top = new Uint16Array([n, tris.length / 3, out.length, Math.round(aspect * 1000)]), uv = new Uint16Array(n * 2), pos = new Int16Array(n * 3 * out.length);
  for (let k = 0; k < n; k++) { uv[k * 2] = Math.round((flat[k * 3] / w + 0.5) * 65535); uv[k * 2 + 1] = Math.round((flat[k * 3 + 1] / h + 0.5) * 65535); }
  out.forEach((g, f) => g.forEach((c, k) => (pos[f * n * 3 + k] = Math.round(Math.max(-1.99, Math.min(1.99, c)) * 16384))));
  return Buffer.concat([top, uv, new Uint16Array(tris), pos].map((a) => Buffer.from(a.buffer)));
}
const dir = join(import.meta.dir, "../motion");
const [only, seedArg, outArg] = process.argv.slice(2); // for example: wide 21 C:/somewhere/else.bin
for (const [name, aspect, seed] of ([["wide", 1.6, 28], ["tall", 0.5, 11]] as const).filter(([k]) => !only || k === only)) { const t = performance.now(), b = bake(aspect, seedArg ? +seedArg : seed); writeFileSync(outArg ?? join(dir, `crinkle-${name}.bin`), b); console.log(`  ${name}: ${(b.length / 1024).toFixed(0)} KB, gzipped ${(Bun.gzipSync(b).length / 1024).toFixed(0)} KB, ${((performance.now() - t) / 1000).toFixed(1)} s`); }
