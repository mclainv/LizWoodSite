// PROTOTYPE check: how long each step before the first moving frame takes. node tools/time-crinkle.mjs <node_modules> [slow-down factor]
import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const pw = createRequire(pathToFileURL(process.argv[2] + "/x.js"))("playwright-core"), b = await pw.chromium.launch({ channel: "chrome", args: ["--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
for (const [n, o] of [["computer", { viewport: { width: 1440, height: 900 } }], ["phone", { ...pw.devices["iPhone 15"] }]]) { delete o.defaultBrowserType; const c = await b.newContext(o), p = await c.newPage(); if (process.argv[3]) await (await c.newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: +process.argv[3] });
  await p.goto(`http://localhost:${process.env.PORT}/?variant=B&motion=crinkle#/music`); await p.waitForFunction(() => window.__nav && [...document.images].every((i) => i.complete)); await p.waitForTimeout(1500);
  console.log(n, await p.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"), e = g.getExtension("WEBGL_debug_renderer_info"); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
  for (const path of ["/music/hole-merch", "/music", "/fineart", "/"]) { await p.evaluate((x) => { window.__steps = []; window.__nav.go(x); }, path); await p.waitForTimeout(2200); console.log(" ", path, (await p.evaluate(() => window.__steps)).map(([a, t]) => `${a} ${t.toFixed(0)}`).join(", ")); } await c.close(); }
await b.close();
