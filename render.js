import { VERT, ENV, TRACE, TAA, DOWN, UP, EXPO, FINAL } from './shaders.js';
export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false });
    if (!gl) throw new Error('webgl2');
    this.canvas = canvas; this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.bindVertexArray(gl.createVertexArray()); if (this.hdr && !this.target(4, 4)) this.hdr = false;
    this.P = {}; for (const [k, s] of Object.entries({ ENV, TRACE, TAA, DOWN, UP, EXPO, FINAL })) this.P[k] = this.program(s);
    const small = this.small = Math.min(screen.width, screen.height) < 700; this.tune = { w: .9, c: 1, k: 1.5, fi: 1, o: 60, s: .6 }; this.env = this.target(small ? 1024 : 2048, small ? 512 : 1024, true);
    this.use('ENV', this.env); gl.uniform2f(this.u('uR'), this.env.w, this.env.h); this.draw();
    gl.bindTexture(gl.TEXTURE_2D, this.env.t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    this.scale = small ? .34 : (devicePixelRatio > 1.5 ? .42 : .6); this.pmv = 0; this.x0 = this.target(1, 1); this.x1 = this.target(1, 1); this.frame = 0; this.ema = 17; this.fade = 0; this.cool = 30; this.base = 17; this.cap = 1; this.hold = 600; this.free = 0; this.drop = null;
    this.q = small ? { steps: 56, inn: 20, bounce: 4 } : { steps: 80, inn: 24, bounce: 5 };
  }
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
    const dpr = Math.min(devicePixelRatio || 1, Math.max(1, Math.sqrt((this.small ? 1.9e6 : 4.4e6) / (innerWidth * innerHeight)))), W = Math.max(1, Math.round(innerWidth * dpr)), H = Math.max(1, Math.round(innerHeight * dpr));
    const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale));
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    if (this.rt && this.rt.w === w && this.rt.h === h) return;
    const gl = this.gl, kill = t => { if (t) { gl.deleteTexture(t.t); gl.deleteFramebuffer(t.f); } };
    [this.rt, ...(this.bl || []), ...(this.bu || [])].forEach(kill);
    this.rt = this.target(w, h); if (!this.h0 || this.h0.w !== W || this.h0.h !== H) { [this.h0, this.h1].forEach(kill); this.h0 = this.target(W, H); this.h1 = this.target(W, H); this.fresh = true; } this.bl = []; this.bu = [];
    for (let k = 0, a = w >> 1, b = h >> 1; k < 6 && a > 3 && b > 3; k++, a >>= 1, b >>= 1) { this.bl.push(this.target(a, b)); this.bu.push(this.target(a, b)); }
  }
  // Aufloesung folgt der Bildzeit des Geraets. Pausen (verdeckter Tab) zaehlen nicht, und bringt weniger Aufloesung
  // nichts (Stromsparmodus, gedrosselter Bildtakt), kehrt die volle Schaerfe zurueck.
  adapt(ms) {
    if (ms > 180) return;
    this.ema += (ms - this.ema) * .15; if (--this.cool > 0) return;
    if (this.base > 18 && this.ema < this.base * .8) this.base = Math.max(17, this.ema);
    if (this.ema > this.base * 1.35 && (this.scale > .16 || this.drop)) {
      if (!this.drop) this.drop = { scale: this.scale, ema: this.ema, n: 0 };
      if ((this.drop.n >= 3 || this.scale <= .16) && this.ema > this.drop.ema * .9) { this.scale = this.drop.scale; this.base = this.ema; this.drop = null; this.cool = 60; return; }
      this.cap = this.scale * .95; this.hold = Math.min(14400, this.hold * 2); this.free = this.frame + this.hold; this.drop.n++;
      this.scale = Math.max(.16, this.scale * Math.max(.6, Math.min(.9, Math.sqrt(this.base / this.ema)))); this.cool = 30;
    } else {
      this.drop = null; if (this.frame > this.free) this.cap = 1;
      if (this.ema < this.base * 1.05 && this.frame > 120 && this.scale < this.cap) { this.scale = Math.min(this.cap, this.scale * 1.08); this.cool = 60; }
    }
  }
  render(st, dt) {
    const gl = this.gl; this.resize(); this.frame++; this.fade = Math.min(1, this.fade + dt * .4);
    const f = this.frame, hal = (i, b) => { let r = 0, k = 1; while (i > 0) { k /= b; r += k * (i % b); i = Math.floor(i / b); } return r; };
    this.use('TRACE', this.rt); const u = n => this.u(n), q = this.q, s = st.optics(), N = Math.min(64, Math.ceil(10 / this.scale ** 2)), J = [hal(f % N + 1, 2) - .5, hal(f % N + 1, 3) - .5];
    gl.uniform2f(u('uR'), this.rt.w, this.rt.h); gl.uniform2f(u('uJ'), J[0], J[1]);
    gl.uniform1f(u('uTan'), .42); gl.uniform1f(u('uPx'), .84 / Math.min(this.canvas.width, this.canvas.height) ); const go = this.ref ? 0 : 1 - Math.exp(-this.pmv * 1.5); gl.uniform1f(u('uBev'), .8 + (this.tune.k - .8) * go); gl.uniform1i(u('uFi'), this.tune.fi); gl.uniform1f(u('uD'), s.D); gl.uniform1f(u('uZ'), s.Z); gl.uniform1f(u('uTime'), st.time);
    gl.uniform1i(u('uSteps'), q.steps); gl.uniform1i(u('uIn'), q.inn); gl.uniform1i(u('uBounce'), this.tune.b || q.bounce);
    for (const k of ['A', 'F', 'F2']) gl.uniformMatrix4fv(u('u' + k), false, s[k]); for (const k of ['O', 'G', 'P', 'T', 'H', 'M', 'K']) gl.uniform4fv(u('u' + k), s[k]); gl.uniform3fv(u('uC'), s.C); gl.uniform1f(u('uB'), s.B);
    gl.uniformMatrix3fv(u('uQ'), false, s.Q);
    this.tex('uEnv', this.env.t, 0); this.draw();
    const Q = s.Q, Q0 = this.Q0 || Q, W = new Float32Array(9); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) W[c * 3 + r] = Q0[r * 3] * Q[c * 3] + Q0[r * 3 + 1] * Q[c * 3 + 1] + Q0[r * 3 + 2] * Q[c * 3 + 2];
    let zr = (this.Z0 || s.Z) / s.Z; if (zr > 1.6) zr /= 2.6; else if (zr < .625) zr *= 2.6; this.Q0 = Q; this.Z0 = s.Z; const mv = st.motion * Math.min(this.canvas.width, this.canvas.height) * .5 * dt, X = this.tune; this.pmv = mv; // mv: Bildpunkte je Bild
    this.use('TAA', this.h1); this.tex('uA', this.rt.t, 0); this.tex('uH', this.h0.t, 1); gl.uniform2f(this.u('uR'), this.canvas.width, this.canvas.height); gl.uniform2f(this.u('uJ'), J[0], J[1]); gl.uniformMatrix3fv(this.u('uW'), false, W); gl.uniform4f(this.u('uV'), s.D, .42, zr, this.D0 || s.D); this.D0 = s.D;
    gl.uniform4f(this.u('uK'), this.fresh ? 0 : this.ref ? 60 : Math.max(X.w, Math.min(5, .12 / Math.max(mv, 1e-3))), this.ref ? 50 : X.c + (6 - X.c) * Math.exp(-mv * 2.5), X.o, X.s); gl.uniform1f(this.u('uS'), Math.exp(-mv * mv * 1.5)); this.fresh = false; this.draw(); [this.h0, this.h1] = [this.h1, this.h0];
    let src = this.h0; this.bl.forEach((t, i) => { this.use('DOWN', t); this.tex('uA', src.t, 0); gl.uniform2f(this.u('uR'), t.w, t.h); gl.uniform1f(this.u('uF'), i === 0 ? 1 : 0); this.draw(); src = t; });
    for (let i = this.bl.length - 2; i >= 0; i--) { const t = this.bu[i]; this.use('UP', t); this.tex('uA', src.t, 0); this.tex('uH', this.bl[i].t, 1); gl.uniform2f(this.u('uR'), t.w, t.h); gl.uniform1f(this.u('uK'), .9); this.draw(); src = t; }
    this.use('EXPO', this.x1); this.tex('uA', this.h0.t, 0); this.tex('uH', this.x0.t, 1); gl.uniform1f(this.u('uK'), this.frame < 4 ? 1 : 1 - Math.exp(-Math.min(dt, .05) * 2.2)); this.draw(); [this.x0, this.x1] = [this.x1, this.x0];
    this.use('FINAL', null); this.tex('uE', this.x0.t, 2); this.tex('uA', this.h0.t, 0); this.tex('uB', src.t, 1); gl.uniform2f(this.u('uR'), this.canvas.width, this.canvas.height); gl.uniform1f(this.u('uT'), st.time); gl.uniform1f(this.u('uFade'), this.fade * this.fade * (s.licht || 1)); this.draw();
  }
}
