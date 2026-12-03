// PROTOTYPE helper: phone-sized screenshots through headless Chrome (real waits, exact viewport).
//   bun tools/shots.ts <outDir> <name>:<variant>:<board>:<w>:<h>[:<scroll 0..1>] ...
// Needs the prototype served (PORT, default 3000) and Chrome installed. CHROME=path overrides the binary.
import { spawn } from "child_process";
import { mkdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const [outDir, ...jobs] = process.argv.slice(2);
const port = process.env.PORT ?? "3000";
const chrome = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const dbg = 9300 + Math.floor(Math.random() * 500);
mkdirSync(outDir, { recursive: true });
const proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${dbg}`, `--user-data-dir=${join(tmpdir(), "proto-shots-" + dbg)}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let target: any;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find((t: any) => t.type === "page"); } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map<number, (v: any) => void>();
ws.onmessage = (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id && pending.has(m.id)) { pending.get(m.id)!(m.result); pending.delete(m.id); }
  if (m.method === "Runtime.exceptionThrown") console.log("  PAGE ERROR:", m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type !== "log") console.log("  console." + m.params.type, m.params.args.map((a: any) => a.value ?? a.description).join(" "));
};
const send = (method: string, params: any = {}) => new Promise<any>((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
await send("Runtime.enable");
await send("Page.enable");
for (const job of jobs) {
  const [name, variant, board, w, h, scroll] = job.split(":");
  await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 700 });
  await send("Page.navigate", { url: `http://localhost:${port}/?variant=${variant}&board=${board}${scroll ? "&scroll=" + scroll : ""}` });
  for (let i = 0; i < 40; i++) {
    await sleep(250);
    const r = await send("Runtime.evaluate", { expression: "document.querySelectorAll('#board img').length > 3 && [...document.images].every(i => i.complete)", returnByValue: true });
    if (r.result?.value) break;
  }
  await sleep(400);
  const info = await send("Runtime.evaluate", { expression: "(() => { const s = document.getElementById('scroller'); return `scroll ${s.scrollWidth}x${s.scrollHeight} in ${innerWidth}x${innerHeight}`; })()", returnByValue: true });
  const shot = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(outDir, name + ".png"), Buffer.from(shot.data, "base64"));
  console.log(name, info.result?.value);
}
ws.close();
proc.kill();
