// Zustand der Faltung. Zeiger und Finger drehen nicht die Kamera, sondern den 4D-Schnitt,
// die Winkel zwischen den Spiegelebenen und deren Abstand.
export const LAM = 2.6, NS = 6;
const I = () => new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
export function mul(a, b) { const r = new Float64Array(16); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + l] * b[c * 4 + k]; r[c * 4 + l] = s; } return r; }
export function rot(i, j, t) { const m = I(), c = Math.cos(t), s = Math.sin(t); m[i * 4 + i] = c; m[j * 4 + j] = c; m[i * 4 + j] = s; m[j * 4 + i] = -s; return m; }
function ortho(m) { for (let c = 0; c < 4; c++) { for (let k = 0; k < c; k++) { let d = 0; for (let l = 0; l < 4; l++) d += m[c * 4 + l] * m[k * 4 + l]; for (let l = 0; l < 4; l++) m[c * 4 + l] -= d * m[k * 4 + l]; } let n = 0; for (let l = 0; l < 4; l++) n += m[c * 4 + l] ** 2; n = Math.sqrt(n); for (let l = 0; l < 4; l++) m[c * 4 + l] /= n; } return m; }
const { sin, cos, exp, log, min, max, abs, floor, hypot, sqrt } = Math;
const sm = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, cl = (x, a, b) => min(b, max(a, x)), L = log(LAM);

export const FORM = { stufen: 1, drehung: 1, dichte: 1, brechung: 1, feuer: 1, schiller: 1, licht: 1, masse: 1, leben: 1 };
export class Fold {
  constructor() {
    this.time = 0; this.target = .27; this.A = mul(rot(0, 2, .5), mul(rot(1, 2, .35), mul(rot(0, 3, .42), rot(1, 3, .27))));
    this.tilt = [.05, -.04]; this.roll = 0;              // Lage der Hauptachse
    this.R = I(); this.w = [0, 0, 0]; this.slip = 0; this.back = 0; this.brake = 0; // raeumliche Drehung des ganzen Koerpers: Lage und Drehimpuls
    this.a = [.9, .4, 0]; this.at = [.9, .4, 0];        // Phasen der inneren Faltung und ihre Ziele
    this.zoom = .35; this.oct = 0; this.zv = 0; this.ev = 0; // Naehe, Schalenzaehler, Stuelptempo, Stuelpphase
    this.needle = 0; this.nt = 0; this.facet = .42; this.ft = .42; // Nadel (+) / Blaettchen (-), Facettenreichtum
    this.form = { ...FORM }; // vom Reglerpult: Faktoren auf die Formeln der Gestalt
    this.press = 0; this.pressT = 0; this.crack = 0; this.crackV = 0; this.dir = [0, 0]; this.speed = 0; this.motion = 0; this.calm = 0; this.hits = [];
    this.S = Array.from({ length: NS }, () => ({})); this.U = { A: new Float32Array(16 * NS), F: new Float32Array(16 * NS), F2: new Float32Array(16 * NS), O: new Float32Array(4 * NS), G: new Float32Array(4 * NS), P: new Float32Array(4 * NS), T: new Float32Array(4 * NS) };
    this.pr = Array.from({ length: 64 }, (_, i) => { const y = 1 - 2 * (i + .5) / 64, r = Math.sqrt(1 - y * y), p = i * 2.399963, d = .75 + 1.0 * ((i * .618034) % 1); return { p: [cos(p) * r * d, y * d, sin(p) * r * d], s: null }; });
    this.vals();
  }
  // Jede Schale hat eine Kennung, die ihr beim Eintauchen bleibt. Aus ihr folgen Tracht, Stufenbau und Lage im 4D-Raum.
  vals() {
    const [x, y, z] = this.a, p = this.press, c = this.crack, fa = this.facet, U = this.U, fd = this.form.drehung; this.Z = exp(this.zoom);
    this.B = .53 + .10 * sin(x * .29 + y * .35);
    const n = this.needle, H = n > 0 ? [1 - .42 * n, 1 + .75 * n, 1 + .60 * n] : [1 + .28 * n, 1 + .28 * n, 1 - .55 * n]; this.H = [...H, max(...H)];
    this.C = [1.42 - .34 * fa, 1.62 - .50 * fa, 0];
    for (let j = 0; j < NS; j++) {
      const k = 1 - j, id = k - this.oct, e = id * 1.7, sc = this.Z * exp(k * L), far = sm(1.3, 2.7, sc), S = this.S[j], X = x + e, Y = y + id * 2.3, ph = this.ev + .5 * (sin(this.ev * .8 - id * 1.1) + sin(id * 1.1));
      // Stuelpen: Doppeldrehung durch die vierte Achse. Innen wandert nach aussen, Schale fuer Schale versetzt
      S.A = mul(mul(rot(2, 3, ph * .9 + .35 * sin(e)), rot(0, 3, ph * .55)), this.A);
      S.F = mul(rot(0, 3, .30 * fd * sin(X)), mul(rot(1, 2, .34 * fd * sin(Y * .83 + .5)), rot(0, 1, .22 * fd * sin(z + X * .37))));
      const l2 = sm(.40, 1, fa) * sm(.2, 1.05, sc) * .7 * (1 - .34 * this.back); // kleine Schalen bleiben schlicht, sonst zerfallen sie in Bildrauschen
      S.F2 = mul(rot(0, 2, .40 * l2 * sin(Y * .6 + 1)), rot(1, 3, .36 * l2 * cos(X * .7)));
      const g = .085 * sin(X * .71 + Y * .53), h = .07 * sin(Y * 1.13 - X * .29); S.G = [g + c * .16 - p * .05, h + c * .10 - p * .05, h * .6 + c * .06, g * .5 - p * .03];
      const s = 1.92 + .16 * sin(X * .39 + 1.1); S.O = [1.0, .55 + .20 * sin(Y * .47), .28 + .2 * sin(X * .53 + 2), .10];
      const hab = .5 + .5 * sin(X * .47 - Y * .61 + .8), sz = (1.02 + (this.bias || 0) + .10 * sin(Y * .57 + z) + .08 * p - .10 * c) * (1 - far) - far * .35;
      S.P = [s, hab, sz, l2];
      const far2 = this.form.stufen * (1 - .3 * this.back), st = min(1, far2 * sm(.0, .5, sin(e * 1.3 + this.ev * .7 + X * .31 + .9))), pit = min(1, far2 * sm(-.1, .5, sin(e * 2.1 - this.ev * .5 + Y * .37 + 2.2))); // glatte Flaechen und gestufte wechseln sich ab
      S.T = [sc < .1 ? 0 : st * (1 - far), sc < .1 ? 0 : pit * (1 - far), .088 + .024 * sin(X * .43 + 1) - .022 * fa, -.10 + .17 * sin(Y * .51 + e + this.ev * .6)]; S.sc = sc;
      U.A.set(S.A, j * 16); U.F.set(S.F, j * 16); U.F2.set(S.F2, j * 16); U.O.set(S.O, j * 4); U.G.set(S.G, j * 4); U.P.set(S.P, j * 4); U.T.set(S.T, j * 4);
    }
  }
  optics() {
    const u = .5 + .5 * sin(this.a[0] * .33 + this.a[1] * .41), fo = this.form, n = max(1.12, 1 + (.34 + .55 * u * u + .12 * this.press) * fo.brechung); // Eis .. Quarz .. fast Diamant
    return { ...this.U, D: 4.2 + this.back, B: this.B, Q: new Float32Array(this.q3()), Z: this.Z, H: this.H, C: this.C, licht: fo.licht, M: [n, (.036 + .075 * u) * fo.feuer, (.34 + .5 * u + .3 * this.press) * fo.schiller, this.press], K: [.075 - .03 * u, .035, .025 + .02 * u, .20 + .16 * this.press + .35 * this.crack] };
  }
  q3() { const [a, b] = this.tilt, m = mul(mul(rot(0, 1, this.roll), mul(rot(1, 2, a), rot(0, 2, b))), this.R); return [0, 1, 2].flatMap(c => [m[c * 4], m[c * 4 + 1], m[c * 4 + 2]]); }
  // ---- Bewegung ------------------------------------------------------------------------
  // dx, dy in Bildschirmbreiten. Waagrecht und senkrecht greifen an verschiedenen Ebenenpaaren
  // des 4D-Raums an, darum oeffnet sich der Kristall in jede Richtung anders.
  drag(dx, dy, gain = 1) {
    this.at[0] += dx * 4.6 * gain; this.at[1] += dy * 4.6 * gain; this.at[2] += (dx - dy) * 1.7 * gain; this.move(dx, dy, gain);
  }
  // Waehrend des Stuelpens formt der Zeiger: rechts Nadeln, links Blaettchen, hinauf mehr, hinab weniger Facetten
  shape(dx, dy) { this.nt = cl(this.nt + dx * 2.6, -1, 1); this.ft = cl(this.ft - dy * 2.2, 0, 1); this.move(dx, dy, .5); }
  move(dx, dy, gain) { if (hypot(dx, dy) < 1e-5) return; this.px = (this.px || 0) + dx * gain; this.py = (this.py || 0) + dy * gain; }
  // Der Kristall hat Masse. Ein Zug in Laufrichtung gibt Schwung, ein Zug dagegen rutscht durch wie bei einer Ratsche.
  // Quer zur Laufrichtung lenkt er. dx, dy wie bei drag; twist: Drehung zweier Finger
  push(dx, dy, twist = 0) {
    const q = hypot(dx, dy), w = this.w; this.w[2] = cl(w[2] + twist * 2.2, -7, 7); if (q < 1e-6) return; let ax = dy / q, ay = dx / q; const W = hypot(w[0], w[1]), al = W > .01 ? (ax * w[0] + ay * w[1]) / W : 1; let e = q;
    if (W > .55 && al < -.2) { this.slip = min(1, this.slip + q * 5); return; }                 // rutscht durch, nichts bremst
    if (W > .55 && al < .5) { const k = al * W; ax -= al * w[0] / W * (al < 0 ? 1 : 0); ay -= al * w[1] / W * (al < 0 ? 1 : 0); }
    const g = 6.5 / sqrt(this.form.masse) * e / (1 + W * .16); w[0] += ax * g; w[1] += ay * g; const n = hypot(w[0], w[1]); if (n > 9) { w[0] *= 9 / n; w[1] *= 9 / n; }
    this.at[0] += dx * 2.4; this.at[1] += dy * 2.4; this.px = (this.px || 0) + dx * .5; this.py = (this.py || 0) + dy * .5;
  }
  // Doppeltippen: ein Stoss, der den ganzen Koerper in Drehung versetzt. Der Ort bestimmt die Achse
  whirl(x, y) { const W = hypot(this.w[0], this.w[1]); let ax = -y, ay = x; const q = hypot(ax, ay); if (q < .18) { if (W > .4) { ax = this.w[0] / W; ay = this.w[1] / W; } else { ax = .25; ay = 1; } } else { ax /= q; ay /= q; }
    if (W > .8 && ax * this.w[0] + ay * this.w[1] < 0) { ax = -ax; ay = -ay; } this.w[0] += ax * 4.2; this.w[1] += ay * 4.2; this.w[2] += (ay > 0 ? -1 : 1) * .5; this.crackV += 1.6; this.spun = (this.spun || 0) + 1; }
  turn(dt) {
    const w = this.w, W = hypot(...w); this.slip *= exp(-dt * 8); const fr = exp(-dt * (this.brake ? 6.5 : (.20 + .10 / (.35 + W)) / this.form.masse)); for (let i = 0; i < 3; i++) w[i] *= fr;
    // Kommt er zur Ruhe, richtet er seine Hauptachse wieder zum Auge aus, wie ein Pendel mit Schwerpunkt
    const m = this.R, az = [m[2], m[6], m[10]], s = az[2] < 0 ? -1 : 1, k = 1.5 * exp(-W * 1.6); w[0] += k * s * -az[1] * -1 * dt; w[1] += k * s * -az[0] * dt; if (W < 1.2) { const d = exp(-dt * .5); w[0] *= d; w[1] *= d; w[2] *= d; }
    const n = hypot(...w) * dt; if (n > 1e-7) { const h = w.map(v => v * dt); this.R = ortho(mul(this.R, mul(rot(0, 1, -h[2]), mul(rot(1, 2, -h[0]), rot(0, 2, h[1]))))); }
    this.spin = W; this.back += (2.6 * sm(.5, 2.4, W) - this.back) * (1 - exp(-dt * (W > 1 ? 1.6 : .7))); // im Schwung weicht der Blick zurueck: der ganze Koerper wird sichtbar
    this.at[0] += w[1] * dt * .10; this.at[1] += w[0] * dt * .10; this.at[2] += W * dt * .03;
  }
  strike(x, y, e) { this.crackV += 5.5 * e; this.hits.push([x, y, .8, e]); }
  step(dt, emit) {
    dt = min(dt, .05); this.time += dt; this.turn(dt); const old = [...this.a], on = this.needle, of = this.facet, idle = (.12 + .88 * exp(-this.calm * .8)) * this.form.leben;
    this.at[0] += dt * .035 * idle; this.at[1] += dt * .024 * idle; this.at[2] += dt * .013 * idle;                   // lebt auch unberuehrt
    const k = 1 - exp(-dt * 5.5); for (let i = 0; i < 3; i++) this.a[i] += (this.at[i] - this.a[i]) * k; this.needle += (this.nt - this.needle) * k; this.facet += (this.ft - this.facet) * k;
    const d = this.a.map((v, i) => v - old[i]);
    this.A = ortho(mul(mul(rot(0, 3, d[0] * .23), mul(rot(1, 3, d[1] * .21), mul(rot(2, 3, d[2] * .19), rot(0, 2, d[0] * .05)))), this.A));
    this.ev += this.zv * 1.5 * dt; this.zoom += this.zv * .22 * dt; this.zv *= exp(-dt * 2.4); this.deep = (this.deep || 0) + this.zv * dt; while (this.zoom >= L) { this.zoom -= L; this.oct++; } while (this.zoom < 0) { this.zoom += L; this.oct--; }
    // Umschlag der Richtung: das Gitter reisst auf
    const ux = (this.px || 0) / dt, uy = (this.py || 0) / dt, v0 = this.dir, sp0 = hypot(...v0), sp1 = hypot(ux, uy); this.px = this.py = 0; this.cool = max(0, (this.cool || 0) - dt);
    if (sp0 > .55 && sp1 > .55 && (ux * v0[0] + uy * v0[1]) < -.35 * sp0 * sp1 && !this.cool) { this.cool = .3; this.strike(ux / sp1, -uy / sp1, min(1, .15 + (sp0 + sp1) * .11)); this.dir = [ux, uy]; }
    const kd = 1 - exp(-dt * 9); this.dir = [v0[0] + (ux - v0[0]) * kd, v0[1] + (uy - v0[1]) * kd];
    const op = this.press; this.press += (this.pressT - this.press) * (1 - exp(-dt * (this.pressT > this.press ? 1.15 : 7)));
    this.crackV += (-95 * this.crack - 11 * this.crackV) * dt; this.crack += this.crackV * dt;
    this.vals(); this.Qc = null;
    // Geschwindigkeit der Faltung, wie sie der Klang erfaehrt
    const v = hypot(...d) / dt, dp = max(0, this.press - op) / dt, dn = (abs(this.needle - on) + abs(this.facet - of)) / dt, raw = min(1.2, max(0, v - .06) * .30 + abs(this.zv) * .16 + dp * .75 + dn * .25 + abs(this.crackV) * .05); this.speed += (raw - this.speed) * (1 - exp(-dt * 22));
    this.motion = v * .22 + max(0, this.spin - .06) * .5 + abs(this.zv) * 1.4 + dn * .5 + dp * .3 + abs(this.crackV) * .16; this.calm = raw > .03 ? 0 : this.calm + dt; // Kantentempo, steuert die Bildschaerfung
    // 64 Messpunkte im selben Feld: wechselt einer die Seite, ist dort wirklich eine Flaeche durchgezogen
    let inn = 0, cx = 0, cy = 0, cz = 0; for (const p of this.pr) { const s = this.map(p.p) < 0; if (s) inn++; if (p.s !== null && s !== p.s) { cx += p.p[0]; cy += p.p[1]; cz += p.p[2]; if (raw > .02) emit.crossing(s, p.p, min(1, raw)); } p.s = s; }
    // Dichteregler: haelt Materie und Leere im Gleichgewicht, egal wohin gefaltet wird
    const f = inn / 64, er = this.target * this.form.dichte - (this.fill ?? f); this.fill = (this.fill ?? f) + (f - (this.fill ?? f)) * (1 - exp(-dt * 3)); this.bias = cl((this.bias || 0) + (abs(er) > .05 || raw > .03 ? er * dt * .9 : 0), -.28, .35);
    const m = 1 - exp(-dt * 10); this.md = this.md || [0, 0, 1]; const c = hypot(cx, cy, cz), w = c > .01 ? [cx / c, cy / c, cz / c] : [this.dir[0] * .4, -this.dir[1] * .4, .4]; this.md = this.md.map((q, i) => q + (w[i] - q) * m);
    for (const h of this.hits.splice(0)) emit.fracture(h, h[3]);
    emit.params(min(1.1, this.speed), min(1, this.press * .7 + this.speed * .18), 1 - exp(-abs(this.deep) * .45), min(1, .25 + .6 * this.press + .5 * this.fill), this.md, this.dir[0], -this.dir[1], this.zv, this.ev, this.spin, this.w[1] < 0 ? -1 : 1);
  }
  // Dasselbe Abstandsfeld wie im Shader, fuer die Klangproben
  map(y) {
    const Q = this.Qc || (this.Qc = this.q3()); let h = hex([Q[0] * y[0] + Q[3] * y[1] + Q[6] * y[2], Q[1] * y[0] + Q[4] * y[1] + Q[7] * y[2], Q[2] * y[0] + Q[5] * y[1] + Q[8] * y[2]]);
    let g = max(h[0], .62 * h[0] + .7846 * h[2]); const k = floor(log(max(g, 1e-6) / this.Z) / L), sc = this.Z * exp(k * L), { A, F, F2, G, O, P, T } = this.S[cl(1 - k, 0, NS - 1)]; h = h.map(v => v / sc); g /= sc;
    const ap = (M, p) => [0, 1, 2, 3].map(l => M[l] * p[0] + M[4 + l] * p[1] + M[8 + l] * p[2] + M[12 + l] * p[3]), B = this.B, H = this.H;
    let q = ap(A, [h[0] * H[0] * B, h[1] * H[1] * B, h[2] * H[2] * B, 0]); fold4(q); let s = P[0], m = s; q = ap(F, q.map((v, l) => v - G[l])).map((v, l) => v * s - O[l] * (s - 1)); fold4(q);
    if (P[3] > .01) { s = 1 + .85 * P[3]; m *= s; const O2 = [O[1], O[0], O[2], O[3]]; q = ap(F2, q).map((v, l) => v * s - O2[l] * (s - 1) * .9); fold4(q); }
    const sz = P[2], f2 = (q[0] + q[1]) * Math.SQRT1_2, u = q[0] + (f2 - q[0]) * P[1]; let d = max(u - sz, (q[0] + q[1] + q[2]) * .57735 - sz * this.C[0], (q[0] + q[1] + q[2] + q[3]) * .5 - sz * this.C[1]);
    if (T[1] > .01) { const v = max(q[1], (q[1] + q[2]) * Math.SQRT1_2), a = T[2], b = a * 1.3, n = cl(floor((sz - a - u - v + .62) / (a + b)), 0, 3), n2 = min(n + 1, 3), pit = min(max(sz - (n + 1) * a - u, v - .62 + n * b), max(sz - (n2 + 1) * a - u, v - .62 + n2 * b)); d += (max(d, -pit) - d) * T[1]; }
    d /= m * B * H[3]; let cap = g - 2.42, inn = 1.05 - g;
    if (T[0] > .01) { const so = max(stair(h[0], h[2], 2.46, T[2] * 1.9), h[0] - 2.40), si = stair(h[0], h[2], 1.17, T[2] * 1.1); cap += (so - cap) * T[0]; inn += (-si - inn) * T[0]; const rib = max(so, -so - .30, (.57735 * h[0] - h[1]) * .8660254 - T[3]); d = max(min(d, rib + (1 - T[0]) * .4), cap, inn); } else d = max(d, cap, inn);
    return min(d, min(g - 1, LAM - g) + .03) * sc;
  }
}
function stair(x, z, c, dz) { const dx = 1.2655 * dz, x0 = c / .62, n = max(floor((z - x + x0) / (dx + dz)), 0); return min(max(x - x0 + n * dx, z - n * dz), max(x - x0 + (n + 1) * dx, z - (n + 1) * dz)); }
function hex(p) { p = p.map(abs); const t = p[0] * .5 - p[1] * .8660254; if (t < 0) { p[0] -= t; p[1] += t * 1.7320508; } p[1] = abs(p[1]); return p; }
function srt(p) { for (let i = 0; i < 4; i++) p[i] = abs(p[i]); const s = (i, j) => { if (p[i] < p[j]) { const t = p[i]; p[i] = p[j]; p[j] = t; } }; s(0, 1); s(2, 3); s(0, 2); s(1, 3); s(1, 2); }
function fold4(p) { srt(p); const t = .5 * (p[0] - p[1] - p[2] - p[3]); if (t < 0) { p[0] -= t; p[1] += t; p[2] += t; p[3] += t; srt(p); } }
export { ortho };
