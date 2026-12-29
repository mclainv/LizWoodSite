// PROTOTYPE helper: a page change frozen at several moments, as one contact sheet.
//   bun tools/frames.ts <out.jpg> <motion> <fromPath> <toPath> <w> <h> <columns> <moments, 0-1 for crinkle, ms for unpin> [dpr] [selector or x,y to press]
import { spawn } from "child_process";
import { writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
const [out, motion, a, b, W, H, cols, times, dpr = "1", full = ""] = process.argv.slice(2), w = +W, h = +H, port = process.env.PORT ?? "3000", dbg = 9900 + Math.floor(Math.random() * 90000) % 20000;
const proc = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--hide-scrollbars", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader", `--remote-debugging-port=${dbg}`, `--user-data-dir=${join(tmpdir(), "proto-frames-" + dbg)}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)); let t: any; for (let i = 0; i < 60 && !t; i++) { await sleep(150); try { t = (await (await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find((x: any) => x.type === "page"); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r)); let id = 0; const wait = new Map<number, (v: any) => void>();
ws.onmessage = (e) => { const m = JSON.parse(String(e.data)); if (m.id) { wait.get(m.id)?.(m.result ?? m); wait.delete(m.id); } if (m.method === "Runtime.exceptionThrown") console.log("PAGE ERROR", m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (m.method === "Runtime.consoleAPICalled" && m.params.type !== "log") console.log("console." + m.params.type, m.params.args.map((x: any) => x.value ?? x.description).join(" ")); };
const send = (method: string, params: any = {}) => new Promise<any>((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }), ev = async (x: string) => { const r = await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) console.log("JS ERROR", r.exceptionDetails.exception?.description); return r.result?.value; };
await send("Runtime.enable"); await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: +dpr, mobile: w < 700 });
await send("Page.navigate", { url: `http://localhost:${port}/?variant=B&motion=${motion}#${a}` });
for (let i = 0; i < 60; i++) { await sleep(150); if (await ev("!!window.__nav && document.querySelectorAll('.page img').length > 1 && [...document.images].every((i) => i.complete)")) break; }
await ev("document.getElementById('bar').style.display = 'none'; document.getAnimations().forEach((a) => a.finish()); window.__hold = 0"); if (motion === "crinkle") await ev("document.getElementById('menuLayer').style.display = 'none'");
await sleep(300); await ev(`window.__nav.go(${JSON.stringify(b)})`); for (let i = 0; i < 40; i++) { await sleep(150); if (await ev(`!!window.__${motion}`)) break; if (i === 39) { console.log('the motion never started'); proc.kill(); process.exit(1); } } await sleep(400);
const shots: string[] = []; for (const m of times.split(",")) { await ev(`window.__${motion}(${m})`); await sleep(60); const s = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); shots.push(s.data); }
if (full) shots.forEach((s, i) => writeFileSync(out.replace(".jpg", `-${i}.jpg`), Buffer.from(s, "base64")));
const n = shots.length, c = +cols, tw = Math.floor(1560 / c), th = Math.round((tw * h) / w), rows = Math.ceil(n / c); await send("Emulation.setDeviceMetricsOverride", { width: 1560, height: rows * (th + 4), deviceScaleFactor: 1, mobile: false }); await send("Page.navigate", { url: "about:blank" }); await sleep(100);
await ev(`document.body.style.cssText='margin:0;background:#222;display:grid;gap:4px;grid-template-columns:repeat(${c},1fr)'; 0`); for (const s of shots) await ev(`(async()=>{const i=new Image();i.src='data:image/jpeg;base64,${s}';i.style.width='100%';document.body.append(i);await i.decode()})()`);
writeFileSync(out, Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 86 })).data, "base64")); console.log(out, n, "moments"); ws.close(); proc.kill(); process.exit(0);
