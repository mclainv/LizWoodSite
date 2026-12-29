// PROTOTYPE: the page you leave is scrunched into a ball and tossed away. Going back, the ball comes in and is smoothed flat again.
// The movement of the paper was worked out beforehand by tools/bake-crinkle.ts; here it is only played, lit and shaded with WebGL.
import { snapshot, ready } from "./snapshot.js";

let gl, view, prog = {}, tex = {}, buf = {}, fbo = {}, shots = document.createElement("canvas"), sheets = {}, failed = false;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

const QUAD = `#version 300 es
out vec2 v; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); v = p; gl_Position = vec4(p*2.-1.,0.,1.); }`;
// small folds: flat facets at three sizes, each tilted its own way, stored as a tilt
const FOLDS = `#version 300 es
precision highp float; in vec2 v; out vec4 o;
vec2 h(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
vec3 cells(vec2 p, float n){ p*=n; vec2 i=floor(p); float b=9.,b2=9.; vec2 id; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 c=vec2(x,y), k=mod(i+c,n), q=c+h(k+n)*.92-fract(p); float d=dot(q,q); if(d<b){b2=b;b=d;id=k;} else if(d<b2)b2=d; } return vec3(h(id+7.3)*2.-1., sqrt(b2)-sqrt(b)); }
void main(){ vec3 a=cells(v,7.), b=cells(v+.37,17.), c=cells(v+.71,41.); vec2 t=a.xy*.5+b.xy*.34+c.xy*.16; float line=(1.-smoothstep(0.,.05,a.z))*.5+(1.-smoothstep(0.,.07,b.z))*.35+(1.-smoothstep(0.,.1,c.z))*.15; o=vec4(t*.5+.5,line,1.); }`;
const SHEET_V = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec4 n; layout(location=2) in vec2 uv;
uniform vec2 size; uniform float D; uniform vec4 thrown; out vec3 P; out vec3 N; out vec2 U; out float A;
void main(){ vec3 q=p; if(thrown.w>0.) q=vec3(p.xy+thrown.xy*(p.z+thrown.z),0.); float w=(D-q.z)/D; P=p; N=n.xyz; A=n.w; U=uv; gl_Position=vec4(q.x*2./size.x,-q.y*2./size.y,-q.z/D*w,w); }`;
const SHEET_F = `#version 300 es
precision highp float; in vec3 P; in vec3 N; in vec2 U; in float A; uniform sampler2D page, folds; uniform float amt, tight; uniform vec2 rep; out vec4 o;
const vec3 L = vec3(-.42,-.58,.70);
void main(){ bool front=gl_FrontFacing; vec3 g=normalize(cross(dFdx(P),dFdy(P))); if(g.z<0.) g=-g; vec3 s=normalize(N); if(!front) s=-s; if(dot(s,g)<0.) s=g;
  vec4 f=texture(folds,U*rep); vec3 n=normalize(mix(s,g,.45)+vec3((f.xy*2.-1.)*.62*amt,0.));
  float d=dot(n,L)/L.z, e=d-1.; float shade=1.+(e<0.? e*.6 : e*.30)*smoothstep(0.,.25,amt);
  shade*=1.-.13*f.z*amt; shade*=mix(1.,A,tight);
  vec3 c=front? texture(page,U).rgb : vec3(.905,.88,.835)*(.985+.03*f.x);
  shade=max(shade,.3); vec3 lit=c*mix(vec3(shade), pow(vec3(shade),vec3(.86,.98,1.12)), amt); float hi=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),18.)*.07*amt; o=vec4(min(lit+hi,1.),1.); }`;
const FLAT_F = `#version 300 es
precision mediump float; out vec4 o; void main(){ o=vec4(0.,0.,0.,1.); }`;
const BLUR_F = `#version 300 es
precision highp float; in vec2 v; uniform sampler2D t; uniform vec2 d; uniform float k; out vec4 o;
void main(){ float a=0.,w=0.; for(int i=-7;i<=7;i++){ float g=exp(-float(i*i)/22.); a+=texture(t,v+d*float(i)).a*g; w+=g; } o=vec4(0.,0.,0.,a/w*k); }`;

function program(v, f) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); return { p, u: new Proxy({}, { get: (c, k) => (c[k] ??= gl.getUniformLocation(p, k)) }) }; }
function texture(mip, wrap) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const a of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, a, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); return t; }
function target(name, w, h) { const f = (fbo[name] ??= { t: texture(), f: gl.createFramebuffer() }); if (f.w !== w || f.h !== h) { gl.bindTexture(gl.TEXTURE_2D, f.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.t, 0); f.w = w; f.h = h; } return f; }

async function sheet(tall) { const k = tall ? "tall" : "wide"; return (sheets[k] ??= fetch(`motion/crinkle-${k}.bin`).then((r) => r.arrayBuffer()).then((b) => { const [n, tris, frames, a] = new Uint16Array(b, 0, 4); let o = 8; const uv = new Uint16Array(b, o, n * 2); o += n * 4; const idx = new Uint16Array(b, o, tris * 3); o += tris * 6; return { n, frames, aspect: a / 1000, uv, idx, pos: new Int16Array(b, o, n * 3 * frames) }; })); }

/** Everything slow, done once and ahead of time: the shaders, the small folds and the movement for this shape of screen. */
export async function prepare() {
  if (failed) return false;
  try {
    if (!gl) {
      view = document.createElement("canvas"); view.id = "crinkle"; view.hidden = true; document.body.append(view);
      gl = view.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "high-performance" }); if (!gl) throw Error("no WebGL2");
      view.addEventListener("webglcontextlost", () => { gl = null; view.remove(); prog = {}; tex = {}; buf = {}; fbo = {}; });
      prog = { folds: program(QUAD, FOLDS), sheet: program(SHEET_V, SHEET_F), cast: program(SHEET_V, FLAT_F), blur: program(QUAD, BLUR_F) };
      buf = { vao: gl.createVertexArray(), p: gl.createBuffer(), n: gl.createBuffer(), uv: gl.createBuffer(), idx: gl.createBuffer(), none: gl.createVertexArray() };
      gl.bindVertexArray(buf.vao); for (const [i, b, s, ty, no] of [[0, buf.p, 3, gl.FLOAT, false], [1, buf.n, 4, gl.FLOAT, false], [2, buf.uv, 2, gl.UNSIGNED_SHORT, true]]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, ty, no, 0, 0); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buf.idx);
      tex.page = texture(true); tex.folds = texture(true, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.folds, 0); gl.viewport(0, 0, 1024, 1024); gl.useProgram(prog.folds.p); gl.bindVertexArray(buf.none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.bindTexture(gl.TEXTURE_2D, tex.folds); gl.generateMipmap(gl.TEXTURE_2D);
    }
    await sheet(innerHeight > innerWidth); return true;
  } catch (e) { console.warn("crinkle:", e.message); failed = true; return false; }
}

// Two grips and a toss. t runs from 0 (flat) to 1 (gone).
const GRIP = (t) => 0.4 * smooth(-0.04, 0.3, t) + 0.6 * smooth(0.22, 0.62, t) - 0.4 * smooth(-0.04, 0.3, 0) * (1 - clamp(t / 0.1));
function draw(S, t, o) {
  const { W, H, dpr, flip, side } = o, U = Math.sqrt(W * H), D = 2.6 * Math.max(W, H), c = GRIP(t), u = clamp((t - 0.52) / 0.48), w0 = Math.sqrt(S.aspect), n = S.n;
  const f = c * (S.frames - 1), a = Math.min(S.frames - 2, Math.floor(f)), k = f - a, A = a * n * 3, B = A + n * 3, even = smooth(0, 0.75, c), near = U * 1.22, sx = mix(W / w0, near, even) / 16384, sy = mix(H * w0, near, even) / 16384, sz = mix(U, near, even) / 16384;
  // the toss: a small lift first, then down and out to one side, turning
  const lift = U * 0.34 * Math.sin(Math.PI * clamp(u * 1.15)) + U * 0.03 * even, end = H / 2 + U * 0.36, tx = side * U * 0.52 * u * u + side * U * 0.05 * u, ty = -U * 0.62 * u + (end + U * 0.62) * u * u, spin = 3.1 * u * u + 0.5 * u, tip = 1.5 * u;
  const cz = Math.cos(side * spin), szn = Math.sin(side * spin), cxr = Math.cos(tip), sxr = Math.sin(tip), P = (o.P ??= new Float32Array(n * 3)), N = (o.N ??= new Float32Array(n * 4)); const pos = S.pos, R = 0.18 * U;
  for (let i = 0; i < n; i++) { const j = i * 3; let x = (pos[A + j] + (pos[B + j] - pos[A + j]) * k) * sx, y = (pos[A + j + 1] + (pos[B + j + 1] - pos[A + j + 1]) * k) * sy, z = (pos[A + j + 2] + (pos[B + j + 2] - pos[A + j + 2]) * k) * sz; if (flip & 1) x = -x; if (flip & 2) y = -y; const r = Math.hypot(x, y, z) / R; N[i * 4 + 3] = 0.5 + 0.5 * smooth(0.28, 0.86, r); let y2 = y * cxr - z * sxr, z2 = y * sxr + z * cxr; P[j] = x * cz - y2 * szn + tx; P[j + 1] = x * szn + y2 * cz + ty; P[j + 2] = z2 + lift; }
  for (let i = 0; i < n; i++) N[i * 4] = N[i * 4 + 1] = N[i * 4 + 2] = 0;
  const I = S.idx, odd = flip === 1 || flip === 2 ? -1 : 1; for (let i = 0; i < I.length; i += 3) { const p = I[i] * 3, q = I[i + 1] * 3, r = I[i + 2] * 3, ax = P[q] - P[p], ay = P[q + 1] - P[p + 1], az = P[q + 2] - P[p + 2], bx = P[r] - P[p], by = P[r + 1] - P[p + 1], bz = P[r + 2] - P[p + 2], x = (ay * bz - az * by) * -odd, y = (az * bx - ax * bz) * -odd, z = (ax * by - ay * bx) * -odd; for (const v of [I[i], I[i + 1], I[i + 2]]) { N[v * 4] += x; N[v * 4 + 1] += y; N[v * 4 + 2] += z; } }
  gl.bindVertexArray(buf.vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf.p); gl.bufferData(gl.ARRAY_BUFFER, P, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, buf.n); gl.bufferData(gl.ARRAY_BUFFER, N, gl.DYNAMIC_DRAW);
  const uniforms = (p, cast) => { gl.useProgram(p.p); gl.uniform2f(p.u.size, W, H); gl.uniform1f(p.u.D, D); gl.uniform4f(p.u.thrown, ...cast); };
  // its shadow on the page underneath, softer the higher it is
  const q = 5, bw = Math.ceil(W / q), bh = Math.ceil(H / q), one = target("a", bw, bh), two = target("b", bw, bh); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.viewport(0, 0, bw, bh);
  gl.bindFramebuffer(gl.FRAMEBUFFER, one.f); gl.clear(gl.COLOR_BUFFER_BIT); uniforms(prog.cast, [0.42, 0.62, U * (0.012 + 0.05 * even), 1]); gl.drawElements(gl.TRIANGLES, I.length, gl.UNSIGNED_SHORT, 0);
  const soft = (0.35 + 1.1 * even + 1.6 * clamp(lift / (U * 0.34))) * (U / 1100), blur = (from, to, dx, dy, s) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.useProgram(prog.blur.p); gl.bindVertexArray(buf.none); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform1i(prog.blur.u.t, 0); gl.uniform2f(prog.blur.u.d, dx, dy); gl.uniform1f(prog.blur.u.k, s); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  gl.bindFramebuffer(gl.FRAMEBUFFER, two.f); gl.clear(gl.COLOR_BUFFER_BIT); blur(one, two.f, soft / bw, 0, 1);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, view.width, view.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); blur(two, null, 0, soft / bh, 0.4 * mix(1, 0.6, clamp(lift / (U * 0.34))) * smooth(0, 0.06, c));
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.frontFace(odd > 0 ? gl.CCW : gl.CW); gl.bindVertexArray(buf.vao); uniforms(prog.sheet, [0, 0, 0, 0]); const s = prog.sheet.u; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.page); gl.uniform1i(s.page, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.folds); gl.uniform1i(s.folds, 1); gl.uniform1f(s.amt, smooth(0, 0.42, c)); gl.uniform1f(s.tight, smooth(0.45, 0.95, c)); gl.uniform2f(s.rep, W / U * 1.15, H / U * 1.15); gl.drawElements(gl.TRIANGLES, I.length, gl.UNSIGNED_SHORT, 0); gl.activeTexture(gl.TEXTURE0);
}

/** Copies a page onto the sheet. */
function print(page, dpr) { snapshot(page, shots, dpr); gl.bindTexture(gl.TEXTURE_2D, tex.page); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, shots); gl.generateMipmap(gl.TEXTURE_2D); }
/** Copies it once while nobody is waiting: the first copy of a picture is the slow one, and the next is made when the page is left. */
export async function warm(page) { if (page.isConnected && (await prepare()) && view.hidden) print(page, Math.min(2, devicePixelRatio || 1)); }

/** `from` is the page being left, `to` the one arriving; both are in place, `to` underneath. */
export function crinkle(from, to, { back = false, hold = window.__hold } = {}) {
  let over, stop = false; const done = new Promise((r) => (over = r)), finish = () => { if (stop) return; stop = true; view && (view.hidden = true); from.style.visibility = ""; to.style.visibility = ""; over(); };
  (async () => {
    let mark = performance.now(); const step = (n) => { const t = performance.now(); window.__steps?.push([n, t - mark]); mark = t; };
    if (back) { to.style.visibility = "visible"; to.style.zIndex = -1; }
    if (!(await prepare())) return finish(); step("prepare");
    const dpr = Math.min(2, devicePixelRatio || 1); if (!back) print(from, dpr); step("copy"); await ready(to, 200); step("pictures"); if (stop) return; if (back) print(to, dpr); step("copy");
    const S = await sheet(innerHeight > innerWidth), W = innerWidth, H = innerHeight, o = { W, H, dpr, flip: Math.floor(Math.random() * 4), side: Math.random() < 0.5 ? -1 : 1 };
    if (hold != null) Object.assign(o, { flip: 0, side: 1 });
    view.width = shots.width; view.height = shots.height;
    const uv = flipped(S, o.flip); gl.bindVertexArray(buf.vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf.uv); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, S.idx, gl.STATIC_DRAW);
    draw(S, back ? 1 : 0, o); view.hidden = false; to.style.zIndex = ""; if (!back) from.style.visibility = "hidden"; step("first frame");
    if (hold != null) { window.__crinkle = (t) => { draw(S, t, o); gl.finish(); }; window.__crinkle(hold); return; }
    const ms = back ? 900 : 1050; let t0, seen = 0; const frame = (now) => { if (stop) return; t0 ??= now; if (++seen === 6 && now - t0 > 150) { view.width >>= 1; view.height >>= 1; } /* a slow graphics chip gets half the detail */ const x = clamp((now - t0) / ms); draw(S, back ? 1 - (x < 0.3 ? x * 1.25 : 0.375 + 0.625 * (1 - Math.pow(1 - (x - 0.3) / 0.7, 1.7))) : x, o); x < 1 ? requestAnimationFrame(frame) : finish(); }; requestAnimationFrame(frame);
  })().catch((e) => { console.warn("crinkle:", e); finish(); });
  return { done, finish };
}
const flipped = (S, flip) => { if (!flip) return S.uv; const u = S.uv.slice(); for (let i = 0; i < u.length; i += 2) { if (flip & 1) u[i] = 65535 - u[i]; if (flip & 2) u[i + 1] = 65535 - u[i + 1]; } return u; };
