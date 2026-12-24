// PROTOTYPE: pictures of each fall partway down, its path.   PORT=3000 bun tools/falls.ts <folder>
import { writeFileSync, mkdirSync } from "fs";
import { browser, sleep } from "./cdp.ts";
const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
const b = await browser();
const save = async (t: any, n: string) => writeFileSync(`${dir}/${n}.jpg`, Buffer.from((await t.send("Page.captureScreenshot", { format: "jpeg", quality: 80 })).data, "base64"));
await Promise.all([...["drop", "tumble", "flutter"].map(async (f) => {
  const t = await b.tab(390, 844); await t.open(`variant=M&board=Music&scroll=0&fall=${f}`);
  await t.evalJs(`(() => { const c = __proto.current, n = c.touch.items.find(n => n.id === 'i4'), x = n.x, y = n.y, t0 = performance.now(); window.path = []; c.touch.fall(n);
    const f = () => { const el = c.board.querySelector('[data-id="i4"]'); path.push([Math.round(performance.now() - t0), Math.round(n.x - x), Math.round(n.y - y), Math.round(parseFloat(el.style.transform.slice(7)) - n.rot)]); if (el.style.display !== 'none') requestAnimationFrame(f); }; f(); })()`);
  await sleep(700); await save(t, "fall-" + f); await sleep(2600);
  const p = await t.evalJs("path"); console.log(f, "gone after", p.at(-1)[0], "ms; ms/x/y/turn:", p.filter((_: any, i: number) => i % Math.ceil(p.length / 9) === 0).map((r: any) => r.join("/")).join("  "));
})]);
b.close(); process.exit(0);
