// PROTOTYPE: M, N and O with emulated touch.   PORT=3000 bun tools/check-touch.ts [folder for screenshots, slower]
import { writeFileSync, mkdirSync } from "fs";
import { browser, sleep } from "./cdp.ts";
const dir = process.argv[2]; if (dir) mkdirSync(dir, { recursive: true });
const b = await browser(), lines: string[] = [];
const say = (v: string, name: string, ok: any, note = "") => { const l = `${ok ? "ok  " : "FAIL"} ${v} ${name} ${note}`; lines.push(l); console.log(l); };
// screen point of a kind, for the first Item in view that has one: 'pin' (its centre), 'near' (in the Pin's area but off the drawn Pin), 'picture', 'sign', 'board'
const find = (kind: string, skip = "") => `(() => { const c = __proto.current, t = c.touch;
  for (let y = 120; y < innerHeight - 150; y += 5) for (let x = 30; x < innerWidth - 30; x += 5) { const h = t.hitAt(...t.toBoard(x, y));
    if ((h.n && h.n.id === '${skip}') || document.elementFromPoint(x, y)?.className === 'tag') continue;
    if ('${kind}' === 'pin' ? h.type === 'pin' && h.off === 0 : '${kind}' === 'near' ? h.type === 'pin' && h.off > 8 : '${kind}' === 'sign' ? h.type === 'sign' && h.n.link !== 'home' : '${kind}' === 'picture' ? h.type === 'picture' && h.near > 20 : h.type === '${kind}')
      return { x, y, id: h.n?.id, nx: h.n?.x, ny: h.n?.y, route: h.n?.rec.route || h.n?.link }; } return null; })()`;
const st = `(() => { const c = __proto.current; return { top: c.scroller.scrollTop, sheet: !document.getElementById('sheet').hidden, title: document.querySelector('#sheet b').textContent, fell: c.touch.items.filter(n => n.falling).map(n => n.id), tag: document.querySelector('.tag')?.textContent, picked: document.querySelector('.picked')?.dataset.id, pos: Object.fromEntries(c.touch.items.map(n => [n.id, [n.x, n.y, n.rot]])) }; })()`;
async function run(v: string, w: number, h: number, board: string) {
  if (v === "show") { const t = await b.tab(w, h, !!dir); for (const bd of board.split(" ")) { await t.open(`variant=M&board=${bd}&show=1&scroll=0.4`); say("show", `${bd} loads with its Pin areas painted`, (await t.evalJs("document.querySelectorAll('.pinarea').length === __proto.current.touch.items.length")) && !t.errors.length); if (dir) writeFileSync(`${dir}/areas-${bd}.jpg`, Buffer.from((await t.send("Page.captureScreenshot", { format: "jpeg", quality: 80 })).data, "base64")); } return; }
  const t = await b.tab(w, h, !!dir), name = `${v} ${board} ${w}x${h}`, land = w > h;
  const open = () => t.open(`variant=${v}&board=${board}&scroll=0`), S = () => t.evalJs(st), P = (k: string, skip = "") => t.evalJs(find(k, skip));
  const shot = async (n: string) => { if (dir) try { writeFileSync(`${dir}/${n}.jpg`, Buffer.from((await t.send("Page.captureScreenshot", { format: "jpeg", quality: 80 })).data, "base64")); } catch { console.log("no picture: " + n); } };
  const tap = async (p: any) => { await t.touch("touchStart", [[p.x, p.y]]); await sleep(60); await t.touch("touchEnd", []); await sleep(80); };
  const drag = async (p: any, dx: number, dy: number, o: any = {}) => { const n = o.n ?? 12, t0 = Date.now() / 1000, at = (i: number) => (o.stamp ? t0 + (i * o.stamp) / 1000 : undefined); await t.touch("touchStart", [[p.x, p.y]], at(0)); await sleep(o.hold ?? 20);
    for (let i = 1; i <= n; i++) { await t.touch("touchMove", [[p.x + (dx * i) / n, p.y + (dy * i) / n]], at(i)); await sleep(o.gap ?? 16); } await sleep(o.rest ?? 0); await t.touch("touchEnd", [], at(n + 1)); await sleep(120); };
  await open(); await shot(`${v}-${board}-${w}x${h}`);
  let p = await P("picture"), a: any;
  if (!land) { await drag(p, 0, -90); a = await S(); say(name, "swipe on an Item scrolls, Item stays", a.top > 40 && a.pos[p.id][1] === p.ny, `scrolled ${Math.round(a.top)}`);
    await open(); p = await P("pin"); if (p) { await drag(p, 0, -90); a = await S(); say(name, "swipe on a Pin scrolls, nothing falls", a.top > 40 && !a.fell.length, `scrolled ${Math.round(a.top)}`); } }
  await open(); p = await P("picture"); await drag(p, 0, 80, { hold: land ? 20 : 360, rest: 200 }); a = await S();
  say(name, land ? "a pull down moves it at once" : "hold then pull down moves it", Math.abs(a.pos[p.id][1] - p.ny) > 30 && a.top === 0 && !a.sheet && !a.fell.length, `moved ${Math.round(a.pos[p.id][1] - p.ny)}`);
  await open(); p = await P("picture"); const side = p.x < w / 2 ? 1 : -1; await drag(p, 60 * side, 0, { rest: 200 }); a = await S();
  say(name, "slow sideways pull moves it", Math.abs(a.pos[p.id][0] - p.nx) > 20 && !a.fell.length, `moved ${Math.round(a.pos[p.id][0] - p.nx)}`);
  await open(); p = await P("picture"); await drag(p, Math.min(420, w * 0.45) * side, 10, { n: 5, gap: 4, stamp: 16 }); await sleep(60); a = await S();
  say(name, v === "O" ? "a fast let-go throws it off" : "a fast let-go does not throw it", a.fell.includes(p.id) === (v === "O"));
  await open(); p = await P("picture"); await tap(p); await sleep(200); a = await S();
  if (v === "N") { say(name, "first tap picks, nothing opens", a.picked === p.id && a.tag && !a.sheet, a.tag); await shot(`N-picked-${board}-${w}x${h}`);
    const tg = await t.evalJs(`(() => { const r = document.querySelector('.tag').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, r: r.right, b: r.bottom, h: r.height }; })()`);
    say(name, "tag is on screen and 44 px tall", tg.l >= 0 && tg.r <= w && tg.b <= h && tg.h >= 44, `${Math.round(tg.h)} px`);
    await tap(tg); a = await S(); say(name, "tap on the tag opens", a.sheet, a.title);
    await open(); await tap(p); await sleep(220);
    const pc = await t.evalJs(`(() => { const c = __proto.current, n = c.nodes.get('${p.id}'), r = c.board.getBoundingClientRect(), [x, y] = c.touch.pinCentre(n); return { x: r.left + x * c.s, y: r.top + y * c.s }; })()`);
    await tap(pc); a = await S(); say(name, "then a tap on its Pin drops it", a.fell.includes(p.id) && !a.sheet);
    await open(); await tap(p); await sleep(200); const e = await P("board"); if (e) { await tap(e); a = await S(); say(name, "a tap on bare paper puts it back", !a.picked && !a.tag); }
  } else { say(name, "tap opens", a.sheet, a.title); await shot(`${v}-sheet-${w}x${h}`);
    await t.evalJs("document.getElementById('backOk').click()"); await sleep(300); a = await S(); say(name, "back closes it", !a.sheet);
    for (const k of ["pin", "near"]) { await open(); p = await P(k); if (!p) { say(name, `tap ${k}`, true, "none in view"); continue; } await tap(p); await sleep(150); a = await S(); say(name, k === "pin" ? "tap on a Pin drops it" : "tap just off the Pin drops it too", a.fell.includes(p.id) && !a.sheet); }
    await shot(`${v}-falling-${w}x${h}`); }
  await open(); p = await P("sign"); if (p) { await tap(p); a = await S(); say(name, "tap on a sign opens it", a.sheet, p.route); }
  for (const f of v === "M" ? ["drop", "tumble", "flutter"] : []) { await t.open(`variant=M&board=${board}&fall=${f}`); p = await P("pin"); if (!p) continue; await tap(p); let r = ""; for (let i = 0; i < 40 && r !== "none"; i++) { await sleep(120); r = await t.evalJs(`document.querySelector('.item[data-id="${p.id}"]').style.display`); } say(name, `${f} ends off the screen`, r === "none"); }
  if (t.errors.length) say(name, "page errors", false, t.errors.join(" | "));
}
const jobs: any[] = [["M", 390, 844, "Music"], ["N", 390, 844, "Music"], ["O", 390, 844, "Music"], ["M", 390, 664, "Home"], ["N", 390, 664, "Home"], ["M", 844, 390, "Music"], ["N", 844, 390, "Music"], ["O", 820, 1180, "Concepts"], ["show", 390, 844, "Home Music Concepts Production Fineart About"]];
// four at a time: more than that and the machine is too slow for the 280 ms hold to be told from a swipe
await Promise.all([0, 1, 2, 3].map(async () => { for (let a; (a = jobs.shift()); ) await run(...(a as [string, number, number, string])).catch((e) => say(a.join(" "), "crashed", false, String(e).split("\n")[0])); }));
b.close();
console.log(`${lines.filter((l) => l.startsWith("ok")).length} ok, ${lines.filter((l) => l.startsWith("FAIL")).length} failed`);
process.exit(0);
