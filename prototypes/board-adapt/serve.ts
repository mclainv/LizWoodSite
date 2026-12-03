// PROTOTYPE static server: bun prototypes/board-adapt/serve.ts   (PORT=3000 by default)
import { networkInterfaces } from "os";
import { join, normalize } from "path";

const root = import.meta.dir;
const port = Number(process.env.PORT ?? 3000);

Bun.serve({
  port,
  hostname: "0.0.0.0",
  async fetch(req) {
    let path = decodeURIComponent(new URL(req.url).pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = Bun.file(normalize(join(root, path)));
    if (!normalize(join(root, path)).startsWith(root) || !(await file.exists())) return new Response("not found", { status: 404 });
    return new Response(file, { headers: { "Cache-Control": "no-cache" } });
  },
});

console.log(`PROTOTYPE board-adapt\n  local: http://localhost:${port}/?variant=A&board=Music`);
for (const list of Object.values(networkInterfaces()))
  for (const n of list ?? []) if (n.family === "IPv4" && !n.internal) console.log(`  LAN:   http://${n.address}:${port}/?variant=A&board=Music`);
