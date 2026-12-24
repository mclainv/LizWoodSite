// PROTOTYPE helper: headless Chrome with several phone-sized tabs at once.
import { spawn, spawnSync } from "child_process";
import { tmpdir } from "os";
import { join } from "path";
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// every call gives up after 8 s, so a stuck page fails its own check and not the whole run
async function connect(url: string) {
  const ws = new WebSocket(url); await new Promise((r, x) => { ws.onopen = r; ws.onerror = x; });
  let id = 0; const pending = new Map<number, (v: any) => void>(); const errors: string[] = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(String(e.data));
    if (m.id) { pending.get(m.id)?.(m.result ?? m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  };
  const send = (method: string, params: any = {}) => new Promise<any>((r, x) => { const n = ++id, t = setTimeout(() => x(new Error("no answer to " + method)), 8000); pending.set(n, (v) => { clearTimeout(t); r(v); }); ws.send(JSON.stringify({ id: n, method, params })); });
  return { send, errors };
}
export async function browser() {
  const dbg = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
    ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", `--remote-debugging-port=${dbg}`, `--user-data-dir=${join(tmpdir(), "proto-" + dbg)}`, "about:blank"], { stdio: "ignore" });
  let ver: any; const until = Date.now() + 20000;
  while (!ver && Date.now() < until) { try { ver = await (await fetch(`http://127.0.0.1:${dbg}/json/version`)).json(); } catch { await sleep(150); } }
  if (!ver) { proc.kill(); throw new Error("Chrome did not start"); }
  const root = await connect(ver.webSocketDebuggerUrl);
  const base = `http://localhost:${process.env.PORT ?? 3000}/`;
  return {
    close: () => { spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"], { stdio: "ignore", timeout: 5000 }); proc.kill(); }, // kill() alone can leave Chrome running on Windows
    // pictures: false leaves them out. Where everything sits comes from the data, so gestures behave the same and the machine stays quick enough to time them.
    async tab(w: number, h: number, pictures = true) {
      // a window of its own: a tab in the background gets no frames and answers no touches
      const { targetId } = await root.send("Target.createTarget", { url: "about:blank", newWindow: true, width: w, height: h });
      const { send, errors } = await connect(`ws://127.0.0.1:${dbg}/devtools/page/${targetId}`);
      await send("Runtime.enable"); await send("Page.enable");
      if (!pictures) { await send("Network.enable"); await send("Network.setBlockedURLs", { urls: ["*.webp", "*.jpg"] }); }
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: true });
      await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
      await send("Emulation.setFocusEmulationEnabled", { enabled: true });
      const evalJs = async (expression: string) => { const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "eval failed"); return r.result?.value; };
      return {
        send, evalJs, errors,
        async open(query: string, images = true) {
          await evalJs("window.__proto = null"); errors.length = 0;
          const nav = await send("Page.navigate", { url: base + "?" + query }); if (nav.errorText || nav.error) throw new Error("cannot reach " + base + " (is PORT set?)");
          const ready = `!!window.__proto?.current?.view${images ? " && [...document.images].every(i => i.complete)" : ""}`;
          for (let i = 0; i < 160; i++) { await sleep(60); if (errors.length) break; try { if (await evalJs(ready)) return; } catch {} }
          throw new Error("page did not load: " + query + " " + errors.join(" | ") + " " + (await evalJs("JSON.stringify({cur: !!window.__proto?.current?.view, waiting: [...document.images].filter(i => !i.complete).map(i => i.src)})")));
        },
        touch: (type: string, pts: number[][], timestamp?: number) => send("Input.dispatchTouchEvent", { type, timestamp, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) }),
      };
    },
  };
}
