import { N, LAMBDA } from './world.js';
import { v3, q4 } from './math.js';
import { VERT, ENV, TRACE, TAA, DOWN, UP, FINAL } from './shaders.js';

export const CAM = 5.2, TAN = .42;
// rgb = Absorption je Welteinheit (Beer-Lambert), w = Brechungsindex n(gruen)
const MAT = [[.02, .02, .015, 1.544], [.03, .02, .02, 1.548], [.01, .01, .01, 2.42], [.25, .16, .10, 1.45], [.35, 6.2, 4.4, 1.768], [4.6, .45, 2.6, 1.58], [4.2, 2.3, .28, 1.769]];
// rgb = Eigenleuchten bei Erregung, w = halbe Dispersion (n blau - n rot)/2, bewusst 5- bis 10-fach ueberhoeht
const EMI = [[.5, .6, .9, .050], [.45, .6, 1, .040], [.6, .8, 1, .110], [.4, .8, .7, .034], [1.6, .12, .16, .046], [.15, 1.2, .45, .040], [.2, .35, 1.5, .046]];
const CORE = [[1, .50, .22], [.35, .62, 1], [.60, .78, 1], [.5, 1, .72], [1, .34, .36], [.9, .7, 1]];

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false });
    if (!gl) throw new Error('webgl2');
    this.canvas = canvas; this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.bindVertexArray(gl.createVertexArray());
    if (this.hdr && !this.target(4, 4)) this.hdr = false;
    this.P = {}; for (const [k, s] of Object.entries({ ENV, TRACE, TAA, DOWN, UP, FINAL })) this.P[k] = this.program(s);
    this.data = new Float32Array(N * 5 * 4); this.ct = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.ct);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 5, N); this.nearest();
    const small = Math.min(screen.width, screen.height) < 700; this.env = this.target(small ? 1024 : 2048, small ? 512 : 1024, true);
    this.sky = this.target(this.env.w, this.env.h);
    for (const [t, b] of [[this.env, 0], [this.sky, 1]]) { this.use('ENV', t); gl.uniform2f(this.u('uR'), t.w, t.h); gl.uniform1f(this.u('uBg'), b); this.draw(); }
    gl.bindTexture(gl.TEXTURE_2D, this.env.t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.bindTexture(gl.TEXTURE_2D, this.sky.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    this.scale = small ? .40 : (devicePixelRatio > 1.5 ? .5 : .8); this.steps = small ? 11 : 16; this.frame = 0; this.ema = 16; this.fade = 0; this.cool = 0;
  }
  nearest() { const gl = this.gl; for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); }
  program(fs) {
    const gl = this.gl, p = gl.createProgram(), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; };
    if (!this.hdr) fs = fs.replace('#version 300 es', '#version 300 es\n#define LDR');
    const a = sh(gl.VERTEX_SHADER, VERT), b = sh(gl.FRAGMENT_SHADER, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error((gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + gl.getProgramInfoLog(p));
    return { p, u: {} };
  }
  u(n) { const c = this.cur; return n in c.u ? c.u[n] : c.u[n] = this.gl.getUniformLocation(c.p, n); }
  target(w, h, mip) {
    const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, this.hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE ? { t, f, w, h } : null;
  }
  use(name, to) { const gl = this.gl; this.cur = this.P[name]; gl.useProgram(this.cur.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : this.canvas.width, to ? to.h : this.canvas.height); }
  tex(n, t, k) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(this.u(n), k); }
  draw() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
  resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2), W = Math.max(1, Math.round(innerWidth * dpr)), H = Math.max(1, Math.round(innerHeight * dpr));
    const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    if (this.rt && this.rt.w === w && this.rt.h === h) return;
    const gl = this.gl, kill = t => { if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } };
    [this.rt, this.h0, this.h1, ...(this.bl || []), ...(this.bu || [])].forEach(kill);
    this.rt = this.target(w, h); this.h0 = this.target(w, h); this.h1 = this.target(w, h); this.bl = []; this.bu = []; this.fresh = true;
    for (let k = 0, a = w >> 1, b = h >> 1; k < 6 && a > 3 && b > 3; k++, a >>= 1, b >>= 1) { this.bl.push(this.target(a, b)); this.bu.push(this.target(a, b)); }
  }
  // Aufloesung folgt der Bildzeit des Geraets
  adapt(ms) {
    this.ema += (Math.min(ms, 100) - this.ema) * .1; if (--this.cool > 0) return;
    if (this.ema > 23 && this.scale > .22) { this.cap = this.scale * .95; this.scale = Math.max(.22, this.scale * Math.max(.6, Math.min(.9, Math.sqrt(16 / this.ema)))); this.cool = 18; this.ema = 17; }
    else if (this.ema < 17.6 && this.frame > 240 && this.scale * 1.08 < (this.cap || 1)) { this.scale *= 1.08; this.cool = 200; }
  }
  upload(world) {
    // Reihenfolge = Vorrang der Medien: tiefere Generation und Einschluesse zuletzt
    const L = world.c.filter(c => c.on && c.vis).sort((a, b) => (a.free ? 99 : a.gen) - (b.free ? 99 : b.gen) || (a.mat === b.mat ? a.i - b.i : a.H < b.H ? 1 : -1)), d = this.data; let n = 0;
    for (const c of L) {
      const z = q4.rot(c.Qw, [0, 0, 1]), x = q4.rot(c.Qw, [1, 0, 0]), o = n * 20, e = Math.max(Math.abs(c.lo), Math.abs(c.hi));
      const br = c.type === 0 ? Math.hypot(e, c.r * 1.25) : c.type === 1 ? Math.hypot(e, c.r * 1.42) : c.type === 2 ? c.h * 1.01 : c.h * 1.12;
      d.set([...c.Cw, br, ...z, c.r, ...x, c.type, c.lo, c.hi, c.tilt[0], c.tilt[1], c.h, c.glow + c.stress * c.stress * .7, c.seed, c.mat], o); n++;
    }
    const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.ct); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 5, N, gl.RGBA, gl.FLOAT, d);
    return n;
  }
  render(world, dt) {
    const gl = this.gl; this.resize(); const n = this.upload(world); this.frame++; this.fade = Math.min(1, this.fade + dt * .45);
    const f = this.frame, hal = (i, b) => { let r = 0, k = 1; while (i > 0) { k /= b; r += k * (i % b); i = Math.floor(i / b); } return r; };
    this.use('TRACE', this.rt);
    gl.uniform2f(this.u('uR'), this.rt.w, this.rt.h); gl.uniform2f(this.u('uJ'), hal(f % 8 + 1, 2) - .5, hal(f % 8 + 1, 3) - .5);
    gl.uniform3f(this.u('uCam'), 0, 0, CAM); gl.uniform1f(this.u('uTan'), TAN); gl.uniform1f(this.u('uTime'), world.time); gl.uniform1i(this.u('uN'), n); gl.uniform1i(this.u('uSteps'), this.steps);
    this.tex('uC', this.ct, 0); this.tex('uEnv', this.env.t, 1); this.tex('uSky', this.sky.t, 2);
    const eq = q4.mul(q4.axis([0, 1, 0], world.time * .011 + .6), q4.axis([1, 0, 0], .25 * Math.sin(world.time * .017))), m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].flatMap(a => q4.rot(eq, a)); gl.uniformMatrix3fv(this.u('uER'), false, m);
    const L = new Float32Array(24), C = new Float32Array(18); let k = 0; const put = (p, r, c, e) => { if (k > 5) return; L.set([...p, r], k * 4); C.set(c.map(x => x * e), k * 3); k++; };
    const beat = 1 + .12 * Math.sin(world.time * .7) + .5 * world.activity;
    for (let g = Math.max(0, world.level - 1); g <= world.level + 1 && k < 3; g++) { const s = world.scale(g), [a, b] = world.presence(g); if (a * b > .01) put(q4.rot(world.q, v3.mul([.05, .08, .1 + .2 * Math.sin(world.time * .13)], s)), .14 * s, CORE[(g + world.level * 0) % 6], .085 * s * a * b * beat); }
    for (const e of world.flash.slice(-3)) put(e.p, .035, e.col, .05 * e.e);
    gl.uniform4fv(this.u('uL'), L); gl.uniform3fv(this.u('uLc'), C); gl.uniform4fv(this.u('uM'), MAT.flat()); gl.uniform4fv(this.u('uE'), EMI.flat()); this.draw();
    this.use('TAA', this.h1); this.tex('uA', this.rt.t, 0); this.tex('uH', this.h0.t, 1); gl.uniform1f(this.u('uK'), this.fresh ? 1 : .22); this.fresh = false; this.draw(); [this.h0, this.h1] = [this.h1, this.h0];
    let src = this.h0; this.bl.forEach((t, i) => { this.use('DOWN', t); this.tex('uA', src.t, 0); gl.uniform2f(this.u('uR'), t.w, t.h); gl.uniform1f(this.u('uF'), i === 0 ? 1 : 0); this.draw(); src = t; });
    for (let i = this.bl.length - 2; i >= 0; i--) { const t = this.bu[i]; this.use('UP', t); this.tex('uA', src.t, 0); this.tex('uH', this.bl[i].t, 1); gl.uniform2f(this.u('uR'), t.w, t.h); gl.uniform1f(this.u('uK'), .9); this.draw(); src = t; }
    this.use('FINAL', null); this.tex('uA', this.h0.t, 0); this.tex('uB', src.t, 1); gl.uniform2f(this.u('uR'), this.canvas.width, this.canvas.height); gl.uniform1f(this.u('uT'), world.time); gl.uniform1f(this.u('uFade'), this.fade * this.fade); this.draw();
  }
}
