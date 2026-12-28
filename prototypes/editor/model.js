// PROTOTYPE state: one Draft in memory, undo, what changed, publish, discard, recently removed. Nothing is saved; a reload starts over.
export const W = 1500, H = 860, PW = 390, FOOT = 104;
const data = await (await fetch("data.json")).json(); export const masks = await (await fetch("masks.json")).json();
export const { pics, header, pins, stars, arrows } = data;
export const BOARDS = [["home", "Home"], ["production", "Production"], ["concepts", "Concept development"], ["fineart", "Fine art"], ["music", "Music"], ["about", "About"]];
export const CATS = BOARDS.slice(1, 5), boardName = (b) => BOARDS.find((x) => x[0] === b)[1], ARR = { desktop: "computer", phone: "phone" };
const clone = (x) => structuredClone(x), q = new URLSearchParams(location.search);
export const day = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
// A's two side panes: the menu on the left, the phone view on the right. This browser remembers them, unless the address fixes them (&menu=0|1 &phone=0|1).
// With nothing remembered, a wide window starts with both open and a smaller one with neither.
const fixed = q.has("menu") || q.has("phone"); let kept = {}; try { kept = JSON.parse(localStorage.getItem("ed-panes")) ?? {}; } catch {}
const starts = (k) => (q.has(k) ? q.get(k) === "1" : kept[k] ?? innerWidth >= 1500);
export const S = {
  doc: { pieces: data.pieces, projects: data.projects, removed: [] }, live: null, past: [], future: [], saving: false,
  pub: { state: "idle", at: "12 December" }, // idle | sending | live | failed
  ui: { variant: q.get("variant") || "A", look: q.get("look") || "", board: q.get("board") || "music", arr: q.get("arr") || "desktop", page: q.get("page") || "board", project: q.get("project"), sel: null, part: "piece", here: [], tool: null, panel: q.get("panel"), menu: starts("menu"), phone: starts("phone"), zoom: { desktop: 1, phone: 1 }, spread: null, note: null, frame: "laptop" },
};
const subs = new Set(); let raf = 0; export const on = (f) => (subs.add(f), () => subs.delete(f)); export const emit = () => { raf ||= requestAnimationFrame(() => { raf = 0; subs.forEach((f) => f()); }); };
export const go = (o) => { if ("board" in o || "page" in o || "arr" in o) Object.assign(S.ui, { sel: null, tool: null, spread: null, note: null, part: "piece", here: [] }); if ("board" in o) S.ui.zoom = { desktop: 1, phone: 1 }; Object.assign(S.ui, o); emit(); };
// Look at the other view and keep the piece that was picked, if it is there too (stars and arrows belong to one view).
export const view = (arr) => { const id = S.ui.sel; go({ arr }); if (S.doc.pieces[id]?.[arr]) S.ui.sel = id; };
export const tight = () => innerWidth < 1000; // room for one side pane, not two
export function pane(k, open) { S.ui[k] = open; if (open && tight()) S.ui[k === "menu" ? "phone" : "menu"] = false; if (!S.ui.phone && S.ui.arr === "phone") view("desktop"); if (!fixed) try { localStorage.setItem("ed-panes", JSON.stringify({ menu: S.ui.menu, phone: S.ui.phone })); } catch {} emit(); }

// ---- the Draft ----
let t; const touched = () => { S.saving = true; clearTimeout(t); t = setTimeout(() => { S.saving = false; emit(); }, 600); if (S.pub.state === "live") S.pub.state = "idle"; emit(); };
export function begin(label) { const before = S.doc; S.doc = clone(before); let used = false; return { set(f) { used = true; f(S.doc); emit(); }, end() { if (!used) { S.doc = before; return; } S.past.push({ label, doc: before }); S.future = []; touched(); } }; }
export const commit = (label, f) => { const g = begin(label); g.set(f); g.end(); };
export const undo = () => { const p = S.past.pop(); if (!p) return; S.future.push({ label: p.label, doc: S.doc }); S.doc = p.doc; tidy(); };
export const redo = () => { const p = S.future.pop(); if (!p) return; S.past.push({ label: p.label, doc: S.doc }); S.doc = p.doc; tidy(); };
const tidy = () => { if (S.ui.sel && !S.doc.pieces[S.ui.sel]) Object.assign(S.ui, { sel: null, tool: null }); if (S.ui.project && !S.doc.projects[S.ui.project] && S.ui.page === "project") S.ui.page = "projects"; touched(); };

// ---- reading it ----
export const asp = (pic) => pics[pic].w / pics[pic].h;
export const on2 = (b, arr, d = S.doc) => Object.values(d.pieces).filter((p) => p.board === b && p[arr]).sort((a, c) => a[arr].stack - c[arr].stack);
export const spin = (x, y, deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
export const bounds = (g, pic) => { const v = pics[pic].vis, h = g.w / asp(pic), c = [[0, 1], [2, 1], [2, 3], [0, 3]].map(([i, j]) => { const [x, y] = spin((v[i] - 0.5) * g.w, (v[j] - 0.5) * h, g.r); return [g.x + x, g.y + y]; }), X = c.map((k) => k[0]), Y = c.map((k) => k[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; };
export const phoneH = (b) => Math.max(660, Math.round(Math.max(...on2(b, "phone").map((p) => bounds(p.phone, p.pic)[3]), 0) + FOOT));
const KIND = { item: "Picture", label: "Label", plain: "Fixed picture", decoration: "Star or arrow" }; export const kindName = (p) => (p.kind === "decoration" ? (/arrows/.test(p.pic) ? "Arrow" : "Star") : KIND[p.kind]);
export const pieceName = (p) => (p.kind === "decoration" ? kindName(p) : p.alt || `${kindName(p)}, no description`);
export const linkName = (l) => (!l ? "Nothing" : l.project ? S.doc.projects[l.project]?.name ?? "A removed Project" : boardName(l.category));
export const needs = (p) => [!p.titlePic && "a title image", !p.descPic && "a Description image", p.descPic && !p.descText.trim() && "the Description's words", !p.gallery.length && "at least one picture or video"].filter(Boolean);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function changes() {
  const { doc, live } = S, held = Object.values(doc.projects).filter((p) => needs(p).length), heldIds = new Set(held.map((p) => p.id)), hid = (p) => p.link?.project && heldIds.has(p.link.project), boards = [], projects = [];
  for (const [b, name] of BOARDS) { const now = Object.values(doc.pieces).filter((p) => p.board === b && !hid(p)), was = Object.values(live.pieces).filter((p) => p.board === b), n = { moved: 0, edited: 0, added: 0, removed: 0 };
    for (const p of now) { const o = live.pieces[p.id]; if (!o) n.added++; else { if (!same(o.desktop, p.desktop) || !same(o.phone, p.phone)) n.moved++; if (!same([o.alt, o.link, o.pin, o.pic], [p.alt, p.link, p.pin, p.pic])) n.edited++; } }
    n.removed = was.filter((p) => !doc.pieces[p.id]).length; const text = Object.entries(n).filter((e) => e[1]).map(([k, v]) => `${v} ${k}`).join(", "); if (text) boards.push({ board: b, name, text }); }
  for (const p of Object.values(doc.projects)) if (!heldIds.has(p.id)) { const o = live.projects[p.id]; if (!o) projects.push({ id: p.id, name: p.name, text: "new" }); else if (!same(o, p)) projects.push({ id: p.id, name: p.name, text: o.name !== p.name ? `renamed from ${o.name}` : o.category !== p.category ? `moved to ${boardName(p.category)}` : "edited" }); }
  for (const o of Object.values(live.projects)) if (!doc.projects[o.id]) projects.push({ name: o.name, text: "removed" });
  const all = Object.values(doc.pieces).filter((p) => !hid(p)), waiting = all.flatMap((p) => ["desktop", "phone"].filter((a) => p[a]?.waiting).map((arr) => ({ p, arr })));
  const alts = all.filter((p) => p.kind !== "decoration" && !p.alt.trim()), galts = Object.values(doc.projects).filter((p) => !heldIds.has(p.id) && p.gallery.some((g) => !g.alt.trim()));
  return { boards, projects, held, waiting, alts, galts, any: boards.length + projects.length > 0 };
}

// ---- changing it ----
export const uid = (p) => p + Math.random().toString(36).slice(2, 8), topOf = (b, arr, d = S.doc) => Math.max(0, ...on2(b, arr, d).map((p) => p[arr].stack));
export function restack(id, arr, how) { const list = on2(S.doc.pieces[id].board, arr), i = list.findIndex((p) => p.id === id), g = list[i][arr], over = (a, b) => { const A = bounds(a[arr], a.pic), B = bounds(b[arr], b.pic); return A[0] < B[2] && B[0] < A[2] && A[1] < B[3] && B[1] < A[3]; };
  // forward and back step past the next piece it really touches, not past a star at the far end of the Board
  const st = (k) => list[k]?.[arr].stack; let to; if (how === "front") to = st(list.length - 1) + 1; else if (how === "back") to = st(0) - 1; else if (how === "forward") { let k = i + 1; while (k < list.length && !over(list[i], list[k])) k++; if (k >= list.length) return; to = k + 1 < list.length ? (st(k) + st(k + 1)) / 2 : st(k) + 1; } else { let k = i - 1; while (k >= 0 && !over(list[i], list[k])) k--; if (k < 0) return; to = k > 0 ? (st(k) + st(k - 1)) / 2 : st(k) - 1; }
  if (to !== g.stack) commit(how === "front" || how === "forward" ? "bring forward" : "send back", (d) => { d.pieces[id][arr].stack = to; }); }
export function reorder(arr, ids) { const st = ids.map((id) => S.doc.pieces[id][arr].stack).sort((a, b) => b - a); commit("change what is in front", (d) => ids.forEach((id, i) => { d.pieces[id][arr].stack = st[i]; })); }
const drop = (d, ids) => ids.map((id) => { const p = d.pieces[id]; delete d.pieces[id]; return p; });
export function removePiece(id) { const p = S.doc.pieces[id]; commit("remove", (d) => { d.removed.unshift({ id: uid("r"), name: pieceName(p), what: `${kindName(p)} on ${boardName(p.board)}`, pic: p.pic, pieces: drop(d, [id]), until: null }); }); go({ sel: null, tool: null }); }
export function removeProject(id) { const p = S.doc.projects[id]; commit("remove Project", (d) => { const ps = drop(d, Object.values(d.pieces).filter((x) => x.link?.project === id).map((x) => x.id)); delete d.projects[id]; d.removed.unshift({ id: uid("r"), name: p.name, what: `Project in ${boardName(p.category)}` + (ps.length ? `, with ${ps.length} on Boards` : ""), pic: p.gallery[0]?.pic ?? p.titlePic, pieces: ps, project: p, until: null }); }); go({ page: "projects", panel: null }); }
export function removeShot(pid, gid) { const p = S.doc.projects[pid], i = p.gallery.findIndex((g) => g.id === gid), g = p.gallery[i]; commit("remove picture", (d) => { d.projects[pid].gallery.splice(i, 1); d.removed.unshift({ id: uid("r"), name: g.alt || "Gallery picture", what: `Gallery of ${p.name}`, pic: g.pic, pieces: [], shot: { pid, g, i }, until: null }); }); }
export const restore = (rid) => commit("restore", (d) => { const i = d.removed.findIndex((r) => r.id === rid), r = d.removed.splice(i, 1)[0]; if (r.project) d.projects[r.project.id] = r.project; for (const p of r.pieces) d.pieces[p.id] = p; if (r.shot) d.projects[r.shot.pid]?.gallery.splice(r.shot.i, 0, r.shot.g); });
// A new piece is placed where she is looking, and waits in the other Arrangement.
export function addPiece({ pic, kind, alt = "", link = null, at }) { const { board, arr } = S.ui, id = uid("p"), other = arr === "desktop" ? "phone" : "desktop", size = { item: [230, 150], label: [170, 120], plain: [200, 140], decoration: [48, 34] }[kind], w = (a) => { const k = size[a === "desktop" ? 0 : 1]; return asp(pic) >= 1 ? k : k * Math.sqrt(asp(pic)); };
  commit("add", (d) => { const put = (a, waiting) => { const sib = link?.project && Object.values(d.pieces).find((p) => p.board === board && p[a] && p.link?.project === link.project && p.kind === "item"), c = waiting ? (sib ? [sib[a].x + 40, sib[a].y + 50] : a === "phone" ? [PW / 2, phoneH(board) - 40] : [W / 2, H / 2]) : at ?? [a === "phone" ? PW / 2 : W / 2, a === "phone" ? 320 : H / 2]; return { x: c[0], y: c[1], w: w(a), r: kind === "item" ? -3 : 0, stack: topOf(board, a, d) + 1, waiting }; };
    d.pieces[id] = { id, board, kind, pic, alt, link, pin: kind === "item" ? { pic: pins.find((p) => /pink_pin/.test(p)) ?? pins[0], x: 0.5, y: 0.02, w: 26, r: 0 } : null, desktop: null, phone: null, [arr]: put(arr, false), ...(kind !== "decoration" && { [other]: put(other, true) }) }; }); go({ panel: null }); S.ui.sel = id; emit(); return id; }
export function newProject(name, category) { const id = uid("n"); commit("new Project", (d) => { d.projects[id] = { id, category, name, titlePic: null, descPic: null, descText: "", gallery: [] }; }); go({ page: "project", project: id, panel: null }); }
export const edit = (id, label, o) => commit(label, (d) => Object.assign(d.projects[id], o));
export async function takeFiles(files, { video = false } = {}) { const ok = [], bad = []; for (const f of files) { const mb = f.size / 1048576, mov = /\.mov$/i.test(f.name) || f.type === "video/quicktime";
    if (mov) { bad.push(`${f.name} is an iPhone video (.mov). Only .mp4 works here, so send it to your developer.`); continue; } if (f.type.startsWith("video/") && !video) { bad.push(`${f.name} is a video. Videos go in a Gallery, not here.`); continue; } if (!f.type.startsWith("image/") && f.type !== "video/mp4") { bad.push(`${f.name} isn't a picture this can use.`); continue; } if (mb > (video && f.type === "video/mp4" ? 100 : 30)) { bad.push(`${f.name} is ${Math.round(mb)} MB. The limit is ${f.type === "video/mp4" ? 100 : 30} MB.`); continue; }
    const src = URL.createObjectURL(f), isV = f.type === "video/mp4"; const dim = await new Promise((r) => { const el = document.createElement(isV ? "video" : "img"); el[isV ? "onloadedmetadata" : "onload"] = () => r([el.videoWidth || el.naturalWidth, el.videoHeight || el.naturalHeight]); el.onerror = () => r(null); el.src = src; }); if (!dim) { bad.push(`${f.name} couldn't be read.`); continue; } pics[src] = { w: dim[0], h: dim[1], vis: [0, 0, 1, 1] }; ok.push({ pic: src, video: isV }); } return { ok, bad }; }

// ---- publishing ----
const strip = (d) => { const c = clone(d), held = new Set(Object.values(c.projects).filter((p) => needs(p).length).map((p) => p.id)); for (const id of held) delete c.projects[id]; for (const p of Object.values(c.pieces)) if (p.link?.project && held.has(p.link.project)) delete c.pieces[p.id]; return c; };
export function publish() { S.pub = { ...S.pub, state: "sending" }; const copy = strip(S.doc); emit(); setTimeout(() => { if (q.get("fail") && !S.pub.tried) S.pub = { ...S.pub, state: "failed", tried: true }; else { S.live = copy; for (const r of S.doc.removed) r.until ??= day(30); S.pub = { state: "live", at: "just now" }; } emit(); }, 4500); }
export function discard() { const held = Object.values(S.doc.projects).filter((p) => needs(p).length && !S.live.projects[p.id]); commit("discard changes", (d) => { const keep = Object.values(d.pieces).filter((p) => held.some((h) => h.id === p.link?.project)); d.pieces = clone(S.live.pieces); d.projects = clone(S.live.projects); for (const h of held) d.projects[h.id] = h; for (const p of keep) d.pieces[p.id] = p; d.removed = d.removed.filter((r) => r.until); }); go({ page: S.ui.page === "project" ? "projects" : S.ui.page, panel: null }); }

// ---- a Draft that is already in use, so every screen has something to show (sample work, not Liz's) ----
S.live = clone(S.doc); { const d = S.doc, m = d.pieces["music:/music/poster.png"]; m.desktop.x += 14; m.desktop.r = -9; d.pieces["music:/music/shirt-heart.png"].desktop.y += 12;
  const shot = d.projects["music/band-styling"].gallery[0].pic; d.pieces.sample1 = { id: "sample1", board: "music", kind: "item", pic: shot, alt: "", link: { project: "music/band-styling" }, pin: { pic: pins.find((p) => /tape1\./.test(p)), x: 0.5, y: 0.02, w: 60, r: -4 }, desktop: { x: 1392, y: 590, w: 128, r: 6, stack: 400, waiting: false }, phone: { x: 300, y: 1010, w: 120, r: 5, stack: 400, waiting: true } };
  const g = d.projects["production/homage-to-new-york"].gallery; d.projects.sample2 = { id: "sample2", category: "production", name: "Winter shoot (sample)", titlePic: null, descPic: null, descText: "", gallery: g.slice(1).map((x, i) => ({ ...x, id: "s" + i, alt: "" })) };
  d.removed.push({ id: "r0", name: "Old tour poster (sample)", what: "Picture on Music", pic: "img/music/poster.png.webp", pieces: [], until: day(11) }); }
window.__ed = { S, go, undo, redo, publish, discard, changes, addPiece, removePiece, removeProject, restore, restack };
