// PROTOTYPE: redraws a page into a canvas. Everything on this site is a picture, lettering included, so walking its images gives an exact copy
// without a screenshot library. Used as the print on the sheet of paper that crinkle.js crumples.
const paper = new Image(); paper.src = "paper.jpg";
const linear = (el, stop) => { let m = new DOMMatrix(); for (let e = el; e && e !== stop; e = e.parentElement) { const c = getComputedStyle(e); let l = new DOMMatrix(); if (c.rotate && c.rotate !== "none") l = l.rotate(parseFloat(c.rotate)); if (c.scale && c.scale !== "none") { const [a, b = a] = c.scale.split(" ").map(Number); l = l.scale(a, b); } if (c.transform !== "none") l = l.multiply(new DOMMatrix(c.transform)); m = l.multiply(m); } m.e = m.f = 0; return m; };

/** Where a picture really is on screen: its centre, drawn size, turn and scale. A turned box's centre is the centre of its outline. */
export function placeOf(el, stop) { const r = el.getBoundingClientRect(), m = linear(el, stop), k = Math.hypot(m.a, m.b); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: el.offsetWidth * k, h: el.offsetHeight * k, turn: (Math.atan2(m.b, m.a) * 180) / Math.PI, k, m, r }; }
export const inView = (r) => r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;

function cover(c, img, w, h) { if (!img.naturalWidth) return; const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), a = img.naturalWidth * k, b = img.naturalHeight * k; c.drawImage(img, (w - a) / 2, (h - b) / 2, a, b); }
export function snapshot(page, canvas, dpr) {
  const w = innerWidth, h = innerHeight, c = canvas.getContext("2d", { alpha: false }); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.imageSmoothingQuality = "high"; c.fillStyle = "#d9d2c4"; c.fillRect(0, 0, w, h); cover(c, paper, w, h);
  for (const s of page.querySelectorAll(".paper")) { const r = s.getBoundingClientRect(); if (!inView(r)) continue; c.save(); c.translate(r.left, r.top + (s.classList.contains("flip") ? r.height : 0)); if (s.classList.contains("flip")) c.scale(1, -1); if (paper.naturalWidth) c.drawImage(paper, 0, 0, r.width, r.height); c.restore(); }
  const board = page.querySelector("#board"), depth = (el) => { let e = el; while (e && e.parentElement !== board) e = e.parentElement; return e ? Number(getComputedStyle(e).zIndex) || 0 : 0; };
  const list = [...page.querySelectorAll("img")].filter((i) => i.complete && i.naturalWidth && i.offsetWidth && inView(i.getBoundingClientRect())).map((el, i) => ({ el, i, z: board?.contains(el) ? depth(el) : 0 })).sort((a, b) => a.z - b.z || a.i - b.i);
  for (const { el } of list) { const p = placeOf(el, page), { m } = p, s = getComputedStyle(el); let iw = el.offsetWidth, ih = el.offsetHeight; if (s.objectFit === "contain") { const k = Math.min(iw / el.naturalWidth, ih / el.naturalHeight); iw = el.naturalWidth * k; ih = el.naturalHeight * k; }
    c.save(); c.globalAlpha = Number(s.opacity); c.transform(m.a, m.b, m.c, m.d, p.x, p.y); c.drawImage(el, -iw / 2, -ih / 2, iw, ih); c.restore(); }
  for (const s of page.querySelectorAll(".play")) { const r = s.getBoundingClientRect(); if (!inView(r)) continue; const x = r.left + r.width / 2, y = r.top + r.height / 2; c.fillStyle = "rgba(241,236,223,.93)"; c.beginPath(); c.arc(x, y, r.width / 2, 0, 7); c.fill(); c.fillStyle = "#111"; c.beginPath(); c.moveTo(x - 9, y - 20); c.lineTo(x + 21, y); c.lineTo(x - 9, y + 20); c.fill(); }
  return canvas;
}
/** Resolves once the pictures in view can be drawn, or after `ms` at the latest. */
export const ready = (page, ms) => Promise.race([Promise.allSettled([paper, ...page.querySelectorAll("img")].filter((i) => i === paper || inView(i.getBoundingClientRect()) || !i.complete).slice(0, 90).map((i) => i.decode())), new Promise((r) => setTimeout(r, ms))]);
