// Zustand der Faltung. Zeiger und Finger drehen nicht die Kamera, sondern den 4D-Schnitt,
// die Winkel zwischen den Spiegelebenen und deren Abstand.
export const LAM = 2.6;
const I = () => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export function mul(a, b) { const r = new Float64Array(16); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + l] * b[c * 4 + k]; r[c * 4 + l] = s; } return r; }
export function rot(i, j, t) { const m = I(), c = Math.cos(t), s = Math.sin(t); m[i * 4 + i] = c; m[j * 4 + j] = c; m[i * 4 + j] = s; m[j * 4 + i] = -s; return m; }
function ortho(m) { for (let c = 0; c < 4; c++) { for (let k = 0; k < c; k++) { let d = 0; for (let l = 0; l < 4; l++) d += m[c * 4 + l] * m[k * 4 + l]; for (let l = 0; l < 4; l++) m[c * 4 + l] -= d * m[k * 4 + l]; } let n = 0; for (let l = 0; l < 4; l++) n += m[c * 4 + l] ** 2; n = Math.sqrt(n); for (let l = 0; l < 4; l++) m[c * 4 + l] /= n; } return m; }
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export class Fold {
  constructor() {
    this.time = 0; this.iter = 1; this.target = .27; this.A = mul(rot(0, 2, .5), mul(rot(1, 2, .35), mul(rot(0, 3, .42), rot(1, 3, .27))));
    this.tilt = [.05, -.04]; this.roll = 0;              // Lage der Hauptachse
    this.a = [.9, .4, 0]; this.at = [.9, .4, 0];        // Phasen der inneren Faltung und ihre Ziele
    this.zoom = .35; this.zv = 0; this.press = 0; this.pressT = 0; this.crack = 0; this.crackV = 0; this.dir = [0, 0]; this.speed = 0; this.hits = [];
    this.pr = Array.from({ length: 64 }, (_, i) => { const y = 1 - 2 * (i + .5) / 64, r = Math.sqrt(1 - y * y), p = i * 2.399963, d = .75 + 1.0 * ((i * .618034) % 1); return { p: [Math.cos(p) * r * d, y * d, Math.sin(p) * r * d], s: null }; });
    this.vals();
  }
  vals() {
    const [x, y, z] = this.a, p = this.press, c = this.crack;
    this.F = mul(rot(0, 3, .30 * Math.sin(x)), mul(rot(1, 2, .34 * Math.sin(y * .83 + .5)), rot(0, 1, .22 * Math.sin(z + x * .37))));
    const g = .085 * Math.sin(x * .71 + y * .53), h = .07 * Math.sin(y * 1.13 - x * .29);
    this.G = [g + c * .16 - p * .05, h + c * .10 - p * .05, h * .6 + c * .06, g * .5 - p * .03];
    this.hab = .5 + .5 * Math.sin(x * .47 - y * .61 + .8); this.sz = 1.02 + (this.bias || 0) + .10 * Math.sin(y * .57 + z) + .08 * p - .10 * c;
    this.s = 1.92 + .16 * Math.sin(x * .39 + 1.1); this.O = [1.0, .55 + .20 * Math.sin(y * .47), .28 + .2 * Math.sin(x * .53 + 2), .10];
    this.Z = Math.exp(this.zoom); this.B = .53 + .10 * Math.sin(x * .29 + y * .35);
  }
  optics() {
    const u = .5 + .5 * Math.sin(this.a[0] * .33 + this.a[1] * .41), n = 1.34 + .55 * u * u + .12 * this.press; // Eis .. Quarz .. fast Diamant
    return { D: 4.2, B: this.B, far: [1.3, 2.7], Q: new Float32Array(this.q3()), Z: this.Z, A: new Float32Array(this.A), F: new Float32Array(this.F), O: this.O, G: this.G, P: [this.s, this.hab, this.sz, 2.42], M: [n, .022 + .07 * u, .34 + .5 * u + .3 * this.press, this.press], K: [.20 - .08 * u, .10, .07 + .06 * u, .20 + .16 * this.press + .35 * this.crack] };
  }
  q3() { const [a, b] = this.tilt, m = mul(rot(0, 1, this.roll), mul(rot(1, 2, a), rot(0, 2, b))); return [0, 1, 2].flatMap(c => [m[c * 4], m[c * 4 + 1], m[c * 4 + 2]]); }
  // ---- Bewegung ------------------------------------------------------------------------
  // dx, dy in Bildschirmbreiten. Waagrecht und senkrecht greifen an verschiedenen Ebenenpaaren
  // des 4D-Raums an, darum oeffnet sich der Kristall in jede Richtung anders.
  drag(dx, dy, gain = 1) {
    this.at[0] += dx * 4.6 * gain; this.at[1] += dy * 4.6 * gain; this.at[2] += (dx - dy) * 1.7 * gain;
    const n = Math.hypot(dx, dy); if (n < 1e-5) return; this.px = (this.px || 0) + dx * gain; this.py = (this.py || 0) + dy * gain;
  }
  strike(x, y, e) { this.crackV += 5.5 * e; this.hits.push([x, y, .8, e]); }
  step(dt, emit) {
    dt = Math.min(dt, .05); this.time += dt; const L = Math.log(LAM), old = [...this.a];
    this.at[0] += dt * .035; this.at[1] += dt * .024; this.at[2] += dt * .013;                   // lebt auch unberuehrt
    const k = 1 - Math.exp(-dt * 5.5); for (let i = 0; i < 3; i++) this.a[i] += (this.at[i] - this.a[i]) * k;
    const d = this.a.map((v, i) => v - old[i]);
    this.A = ortho(mul(mul(rot(0, 3, d[0] * .23), mul(rot(1, 3, d[1] * .21), mul(rot(2, 3, d[2] * .19), rot(0, 2, d[0] * .05)))), this.A));
    this.zoom += this.zv * dt; this.zv *= Math.exp(-dt * 2.6); this.deep = (this.deep || 0) + this.zv * dt; while (this.zoom >= L) this.zoom -= L; while (this.zoom < 0) this.zoom += L;
    // Umschlag der Richtung: das Gitter reisst auf
    const ux = (this.px || 0) / dt, uy = (this.py || 0) / dt, v0 = this.dir, sp0 = Math.hypot(...v0), sp1 = Math.hypot(ux, uy); this.px = this.py = 0; this.cool = Math.max(0, (this.cool || 0) - dt);
    if (sp0 > .55 && sp1 > .55 && (ux * v0[0] + uy * v0[1]) < -.35 * sp0 * sp1 && !this.cool) { this.cool = .22; this.strike(ux / sp1, -uy / sp1, Math.min(1, .25 + (sp0 + sp1) * .13)); this.dir = [ux, uy]; }
    const kd = 1 - Math.exp(-dt * 9); this.dir = [v0[0] + (ux - v0[0]) * kd, v0[1] + (uy - v0[1]) * kd];
    const op = this.press; this.press += (this.pressT - this.press) * (1 - Math.exp(-dt * (this.pressT > this.press ? 1.15 : 7)));
    this.crackV += (-95 * this.crack - 11 * this.crackV) * dt; this.crack += this.crackV * dt;
    this.vals(); this.Qc = null;
    // Geschwindigkeit der Faltung, wie sie der Klang erfaehrt
    const v = Math.hypot(...d) / dt, dp = Math.max(0, this.press - op) / dt, raw = Math.min(1.2, Math.max(0, v - .06) * .30 + Math.abs(this.zv) * .32 + dp * .75 + Math.abs(this.crackV) * .05); this.speed += (raw - this.speed) * (1 - Math.exp(-dt * 22));
    // 64 Messpunkte im selben Feld: wechselt einer die Seite, ist dort wirklich eine Flaeche durchgezogen
    let inn = 0, cx = 0, cy = 0, cz = 0; for (const p of this.pr) { const s = this.map(p.p) < 0; if (s) inn++; if (p.s !== null && s !== p.s) { cx += p.p[0]; cy += p.p[1]; cz += p.p[2]; if (raw > .02) emit.crossing(s, p.p, Math.min(1, raw)); } p.s = s; }
    // Dichteregler: haelt Materie und Leere im Gleichgewicht, egal wohin gefaltet wird
    const f = inn / 64; this.fill = (this.fill ?? f) + (f - (this.fill ?? f)) * (1 - Math.exp(-dt * 3)); this.bias = Math.max(-.6, Math.min(.35, (this.bias || 0) + (this.target - this.fill) * dt * .9));
    const m = 1 - Math.exp(-dt * 10); this.md = this.md || [0, 0, 1]; const c = Math.hypot(cx, cy, cz), w = c > .01 ? [cx / c, cy / c, cz / c] : [this.dir[0] * .4, -this.dir[1] * .4, .4]; this.md = this.md.map((q, i) => q + (w[i] - q) * m);
    for (const h of this.hits.splice(0)) emit.fracture(h, h[3]);
    emit.params(Math.min(1.1, this.speed), Math.min(1, this.press * .7 + this.speed * .22), 1 - Math.exp(-Math.abs(this.deep) * .45), Math.min(1, .25 + .6 * this.press + .5 * this.fill), this.md);
  }
  // Dasselbe Abstandsfeld wie im Shader, fuer die Klangproben
  map(y) {
    { const Q = this.Qc || (this.Qc = this.q3()); y = hex([Q[0] * y[0] + Q[3] * y[1] + Q[6] * y[2], Q[1] * y[0] + Q[4] * y[1] + Q[7] * y[2], Q[2] * y[0] + Q[5] * y[1] + Q[8] * y[2]]); }
    const A = this.A, p = [0, 0, 0, 0]; for (let l = 0; l < 4; l++) p[l] = A[l] * y[0] + A[4 + l] * y[1] + A[8 + l] * y[2];
    let g = Math.max(y[0], .62 * y[0] + .7846 * y[2]); const L = Math.log(LAM), k = Math.floor(Math.log(Math.max(g, 1e-6) / this.Z) / L), sc = this.Z * Math.exp(k * L); for (let l = 0; l < 4; l++) p[l] *= this.B / sc; fold4(p); g /= sc;
    const far = sm(1.3, 2.7, sc), sz = this.sz * (1 - far) - far * .35, s = this.s; let m = 1; const q = [0, 0, 0, 0];
    for (let i = 0; i < this.iter; i++) { for (let l = 0; l < 4; l++) p[l] -= this.G[l]; for (let l = 0; l < 4; l++) q[l] = (this.F[l] * p[0] + this.F[4 + l] * p[1] + this.F[8 + l] * p[2] + this.F[12 + l] * p[3]) * s - this.O[l] * (s - 1); m *= s; for (let l = 0; l < 4; l++) p[l] = q[l]; fold4(p); }
    const o = (p[0] + p[1]) * Math.SQRT1_2; let d = Math.max(p[0] + (o - p[0]) * this.hab - sz, (p[0] + p[1] + p[2]) * .57735 - sz * 1.22) / (m * this.B); d = Math.max(d, 1.05 - g, g - 2.42); return Math.min(d, Math.min(g - 1, LAM - g) + .03) * sc;
  }
}
function hex(p) { p = p.map(Math.abs); const t = p[0] * .5 - p[1] * .8660254; if (t < 0) { p[0] -= t; p[1] += t * 1.7320508; } p[1] = Math.abs(p[1]); return p; }
function srt(p) { for (let i = 0; i < 4; i++) p[i] = Math.abs(p[i]); const s = (i, j) => { if (p[i] < p[j]) { const t = p[i]; p[i] = p[j]; p[j] = t; } }; s(0, 1); s(2, 3); s(0, 2); s(1, 3); s(1, 2); }
function fold4(p) { srt(p); const t = .5 * (p[0] - p[1] - p[2] - p[3]); if (t < 0) { p[0] -= t; p[1] += t; p[2] += t; p[3] += t; srt(p); } }
export { ortho };
