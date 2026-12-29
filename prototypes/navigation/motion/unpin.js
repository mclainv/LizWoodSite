// PROTOTYPE: the paper stays where it is. The pictures come off their Pins and fall, the lettering fades like ink, and the next page is pinned up in their place.
// The picture that leads to a Project glides across and becomes its first picture; going back, it returns to its Pin and the others rise again.
// What both pages share (the logo, the signs, the stars) slides from its old spot to its new one.
import { placeOf, inView, ready } from "./snapshot.js";

const rad = Math.PI / 180, f = (n) => n.toFixed(2);
/** A turn of `a` degrees about the Pin, `d` down and `x` across, for something that already sits at `turn` degrees. */
const hang = (p, a, x = 0, d = 0, s = 1, o = 0) => `translate(${f(p.px + x)}px, ${f(p.py + d)}px) rotate(${f(a)}deg) scale(${s}) translate(${f(-p.px)}px, ${f(-p.py)}px) rotate(${f(p.own + o)}deg)`;

function pieces(page) {
  const board = page.querySelector("#board"), k = board ? board.getBoundingClientRect().width / board.offsetWidth : 1, out = [];
  const add = (el, kind, img = el) => { const at = placeOf(el, page); if (!inView(at.r)) return; const own = board ? Number(/rotate\(([-\d.]+)deg\)/.exec(el.style.transform)?.[1] ?? 0) : 0, h = el.offsetHeight / 2, pin = el.querySelector?.(".pinhit"); let lx = 0, ly = -h * 0.94; if (pin) { lx = pin.offsetLeft + pin.offsetWidth / 2 - el.offsetWidth / 2; ly = pin.offsetTop + pin.offsetHeight / 2 - h; } out.push({ el, kind, src: img.src, at, own, k, pin, px: lx * Math.cos(own * rad) - ly * Math.sin(own * rad), py: lx * Math.sin(own * rad) + ly * Math.cos(own * rad) }); };
  if (board) { for (const el of board.querySelectorAll(".item")) if (!el.classList.contains("falling") && el.style.display !== "none") add(el, "paper"); for (const el of board.querySelectorAll("img.fix")) add(el, "ink"); }
  else { for (const el of page.querySelectorAll(".gimg, .video, .gal video")) add(el, "paper"); for (const el of page.querySelectorAll(".logo img, .explore img, .crumb img, .pager img")) add(el, el.classList.contains("arr") ? "mark" : "ink"); }
  return out;
}
const first = (page) => page.querySelector(".gal > *");

export function unpin(from, to, { back = false, press, hero } = {}) {
  let over, stopped = false; const done = new Promise((r) => (over = r)), all = [];
  let under; const finish = () => { if (stopped) return; stopped = true; for (const a of all) a.cancel(); under?.remove(); to.style.isolation = ""; over(); };
  (async () => {
    await ready(to, 260); if (stopped) return;
    const W = innerWidth, H = innerHeight, rnd = (a, b) => a + Math.random() * (b - a), go = (el, frames, o) => { const a = el.animate(frames, o); all.push(a); return a; }, olds = pieces(from), news = pieces(to);
    // one sheet of paper under both pages
    // the old page's own strips of paper move underneath the new page's things, so nothing shared is dimmed by them
    from.style.background = "none"; to.style.isolation = "isolate"; under = document.createElement("div"); under.style.cssText = "position:fixed;inset:0;z-index:-1;pointer-events:none"; to.prepend(under);
    for (const s of from.querySelectorAll(".paper")) { const r = s.getBoundingClientRect(); if (inView(r)) { const c = document.createElement("div"); c.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;background:url(paper.jpg) center / 100% 100%;${s.classList.contains("flip") ? "transform:scaleY(-1)" : ""}`; under.append(c); } s.style.visibility = "hidden"; }
    const strips = to.querySelectorAll("#board .paper"); if (strips.length) for (const s of strips) go(s, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, fill: "backwards" }); else go(under, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: "both" });
    const [px, py] = press ?? [W / 2, H * 0.4], far = Math.hypot(W, H), wave = (p, ms) => (ms * Math.hypot(p.at.x - px, p.at.y - py)) / far;

    // the picture that leads there
    const boardSide = back ? news : olds, projectSide = back ? olds : news, big = hero && projectSide.find((p) => p.el === first(back ? from : to)), moved = new Set(), shape = (p) => Math.abs(Math.log((p.at.w * big.at.h) / (p.at.h * big.at.w)));
    // the one that was pressed; from a Label or the menu, the one shaped like the Project's first picture, if there is one
    const leads = big ? boardSide.filter((p) => p.kind === "paper" && hero(p.el)) : [], item = (!back && press && leads.find((p) => p.el === document.elementsFromPoint?.(px, py).find((e) => e.closest(".item"))?.closest(".item"))) || leads.filter((p) => shape(p) < 0.16).sort((a, b) => shape(a) - shape(b))[0];
    if (item) { const [o, n] = back ? [big, item] : [item, big]; moved.add(o).add(n); const t = { duration: 620, delay: 40, easing: "cubic-bezier(.45, .02, .16, 1)", fill: "both" };
      const path = (me, you) => `translate(${f((you.at.x - me.at.x) / me.k)}px, ${f((you.at.y - me.at.y) / me.k)}px) rotate(${f(you.own)}deg) scale(${you.at.w / me.at.w})`, rest = (me) => `translate(0px, 0px) rotate(${f(me.own)}deg) scale(1)`;
      o.el.style.zIndex = 1e9; go(o.el, [{ transform: rest(o) }, { transform: path(o, n) }], t); const [x0, x1, y0, y1] = shape(item) < 0.16 ? [0.9, 0.99, 0.8, 0.88] : [0.3, 0.5, 0.16, 0.36]; go(o.el, [{ opacity: 1 }, { opacity: 1, offset: x0 }, { opacity: 0, offset: x1 }, { opacity: 0 }], { ...t, easing: "linear" }); // the same picture stays solid until it has landed; two different ones change over on the way
      go(n.el, [{ transform: path(n, o) }, { transform: rest(n) }], t); go(n.el, [{ opacity: 0 }, { opacity: 0, offset: y0 }, { opacity: 1, offset: y1 }, { opacity: 1 }], { ...t, easing: "linear" });
      if (item.pin) go(item.pin, back ? [{ opacity: 0, transform: "translateY(-26px) scale(1.5)" }, { opacity: 1, transform: "none" }] : [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(60px) rotate(50deg)" }], { duration: back ? 220 : 300, delay: back ? 600 : 0, easing: back ? "ease-in" : "ease-in", fill: "both" }); }

    // what both pages share slides over, each to the nearest one like it
    const ink = news.filter((p) => p.kind === "ink"); for (const o of olds.filter((p) => p.kind === "ink")) { const m = ink.filter((p) => p.src === o.src && !moved.has(p)).sort((a, b) => Math.hypot(a.at.x - o.at.x, a.at.y - o.at.y) - Math.hypot(b.at.x - o.at.x, b.at.y - o.at.y))[0]; if (!m) continue; moved.add(m).add(o); o.el.style.visibility = "hidden";
      const turn = m.own + o.at.turn - m.at.turn; go(m.el, [{ transform: `translate(${f((o.at.x - m.at.x) / m.k)}px, ${f((o.at.y - m.at.y) / m.k)}px) rotate(${f(turn)}deg) scale(${o.at.w / m.at.w})` }, { transform: `translate(0px, 0px) rotate(${f(m.own)}deg) scale(1)` }], { duration: 560, delay: 60, easing: "cubic-bezier(.45, .02, .16, 1)", fill: "backwards" }); }

    // off they come: a swing on the last hold, then down
    for (const p of olds) { if (moved.has(p)) continue; if (p.kind !== "paper") { go(p.el, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "both", easing: "ease-out" }); continue; }
      const lean = p.px * p.k > 2 ? -1 : p.px * p.k < -2 ? 1 : Math.random() < 0.5 ? -1 : 1, a = lean * rnd(5, 11), drop = (H - p.at.r.top + p.at.r.height * 0.3 + 30) / p.k, time = 330 + 260 * Math.sqrt((H - p.at.r.top) / H), swing = 95 / (95 + time);
      go(p.el, [{ transform: hang(p, 0), easing: "ease-out" }, { transform: hang(p, a), offset: swing, easing: "cubic-bezier(.5, 0, .95, .62)" }, { transform: hang(p, a * rnd(1.6, 3.4), (rnd(-24, 24) + lean * 10) / p.k, drop) }], { duration: 95 + time, delay: wave(p, 190), fill: "both" }); }

    // and up go the new ones: pressed on from close by, or risen from below when going back
    const start = olds.some((p) => p.kind === "paper") ? 250 : 80; for (const p of news) { if (moved.has(p)) continue; const d = start + wave(p, 260) + rnd(0, 50); if (p.kind !== "paper") { go(p.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: start + 60, fill: "backwards" }); continue; }
      const s = Math.random() < 0.5 ? -1 : 1, a = s * rnd(3, 6), settle = [{ transform: hang(p, -a * 0.55), offset: 0.66, easing: "ease-in-out" }, { transform: hang(p, a * 0.25), offset: 0.84, easing: "ease-in-out" }, { transform: hang(p, 0) }];
      if (back) go(p.el, [{ transform: hang(p, a * 4, rnd(-20, 20) / p.k, (H - p.at.r.top + p.at.r.height * 0.3 + 30) / p.k), easing: "cubic-bezier(.12, .62, .3, 1)" }, { transform: hang(p, a, 0, -10 / p.k), offset: 0.52, easing: "ease-in-out" }, ...settle], { duration: 760, delay: Math.max(0, d - 130), fill: "backwards" });
      else { go(p.el, [{ transform: hang(p, a, 0, -16 / p.k, 1.16), easing: "cubic-bezier(.3, 0, .5, 1)" }, { transform: hang(p, a), offset: 0.36, easing: "ease-in-out" }, ...settle], { duration: 640, delay: d, fill: "backwards" }); go(p.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay: d, fill: "backwards" }); if (p.pin) go(p.pin, [{ opacity: 0, transform: "translateY(-22px) scale(1.7)" }, { opacity: 1, transform: "none" }], { duration: 170, delay: d + 130, easing: "ease-in", fill: "backwards" }); } }
    window.__unpin = (t) => { for (const a of all) { a.pause(); a.currentTime = t; } };
    if (window.__hold != null) return window.__unpin(0);
    await Promise.allSettled(all.map((a) => a.finished)); finish();
  })().catch((e) => { console.warn("unpin:", e); finish(); });
  return { done, finish };
}
