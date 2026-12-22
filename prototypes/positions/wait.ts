import { waitingSpot } from "./lib.ts"; const [slug, arr] = process.argv.slice(2) as any; const { all } = await Bun.file("result.json").json(); const ps = all[slug][arr];
const links = [...new Set(ps.filter((p: any) => p.kind === "item" && p.link).map((p: any) => p.link))]; const out: any[] = [];
for (const link of [...links, null]) for (const asp of [1.5, 0.667]) { const t = performance.now(); const s = waitingSpot(ps, arr, { asp, vis: [0, 0, 1, 1], link: link as any, kind: "item", id: "new", file: "" }) as any; out.push({ link, asp, ...s, ms: performance.now() - t }); }
await Bun.write(`w-${slug}-${arr}.json`, JSON.stringify(out));
