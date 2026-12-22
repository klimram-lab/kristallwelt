// Welt: Kristalle als elastische, zerbrechliche, nachwachsende Koerper.
// Grafik UND Klang lesen dieselben Zahlen; jeder Ton hat eine sichtbare Ursache.
// Speicherplatz i == Koerper i im Klangkern.
import { v3, q4 } from './math.js';

export const N = 64;
export const HEX = 0, CUBE = 1, OCTA = 2, DODECA = 3;
export const HALITE = 0, QUARTZ = 1, DIAMOND = 2, OPAL = 3, CORUNDUM = 4, BERYL = 5, SAPPHIRE = 6;
export const LAMBDA = 3.2;                 // Selbstaehnlichkeit zwischen zwei Tiefen
const PER_GEN = 18;
const HABIT = [CUBE, HEX, OCTA, DODECA, HEX, HEX, HEX];
const DSP_MAT = [0, 1, 2, 3, 4, 5, 4];     // Saphir klingt wie Rubin: beides Korund
// Meter je Welteinheit. Kompakte harte Koerper klingen erst als Monumente hoerbar tief.
const METRE = [.72, .45, 1.9, .62, .62, .45, .62];
const STRENGTH = [.10, .20, .16, .11, .19, .15, .19]; // Bruchwinkel in rad
const OBL = [[0, 0], [.786, .618], [0, 0], [0, 0], [.875, .485], [.62, .785], [.875, .485]];

function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;

export class World {
  constructor(emit) {
    this.emit = emit;                      // (Ereignis) => Klangkern
    this.c = Array.from({ length: N }, (_, i) => ({ i, on: false }));
    this.q = q4.mul(q4.axis([0, 0, 1], -.35), q4.axis([1, 0, 0], -1.25)); this.w = [0, .05, 0]; this.wPrev = [0, 0, 0];
    this.zoom = 0; this.zoomV = 0; this.level = 0; this.time = 0; this.seed = 11;
    this.flash = []; this.touching = new Map(); this.rand = rng(77);
    this.gens = new Set(); this.idle = 6; this.activity = 0; this.inside = 0;
    this.syncGens(true);
  }
  // ---- Generationen: jede Tiefe ist ein eigenes Mineral ------------------------
  scale(g) { return Math.exp(this.zoom) * Math.pow(LAMBDA, this.level - g); }
  presence(g) {                            // [Wuchs, Schlankheit]
    const l = Math.log(this.scale(g)) / Math.log(LAMBDA);
    return [smooth(-1.75, -1.02, l), 1 - smooth(.50, 1.20, l)];
  }
  syncGens(first) {
    for (let g = Math.max(0, this.level - 2); g <= this.level + 2; g++) {
      const [a, b] = this.presence(g), want = a > .001 && b > .001;
      if (want && !this.gens.has(g)) { if (this.free() >= PER_GEN) { this.gens.add(g); this.spawnGen(g, first); } }
      else if (!want && this.gens.has(g)) { this.gens.delete(g); for (const c of this.c) if (c.on && c.gen === g) this.drop(c, true); }
    }
    for (const g of [...this.gens]) if (g < this.level - 2 || g > this.level + 2) { this.gens.delete(g); for (const c of this.c) if (c.on && c.gen === g) this.drop(c, true); }
  }
  free() { let k = 0; for (const c of this.c) if (!c.on) k++; return k; }
  slot() { return this.c.find(c => !c.on); }
  drop(c, all) { if (!c.on) return; c.on = false; this.emit({ type: 1, body: c.i }); if (!all) for (const k of this.c) if (k.on && k.parent === c) this.detach(k); }

  make(o) {
    const c = this.slot(); if (!c) return null;
    const i = c.i, r = this.rand;
    Object.assign(c, {
      on: true, i, mat: QUARTZ, gen: 0, parent: null, p: [0, 0, 0], ql: [0, 0, 0, 1], H: 1, R: .2, grow: 1, growTo: 1, growRate: .3, delay: 0,
      zlo: -9, zhi: 9, cutLo: null, cutHi: null, tilt: [0, 0], seed: r(), th: [0, 0, 0], tv: [0, 0, 0], stress: 0, press: 0, press0: 0, glow: 0,
      strength: 1, free: false, X: [0, 0, 0], V: [0, 0, 0], Q: [0, 0, 0, 1], W: [0, 0, 0], age: 0, life: 1e9, fade: 1, s: 1, thin: 1, heal: 0, damp: 0, grab: null, sent: '', sentStress: 0,
    }, o);
    c.type = HABIT[c.mat];
    // Weibull-Streuung der Festigkeit (Modul 6): kein Kristall bricht wie der andere
    c.strength = STRENGTH[c.mat] * Math.pow(-Math.log(1 - r() * .98 - .01), 1 / 6) * (1 + .5 * smooth(.5, .1, c.H));
    return c;
  }
  spawnGen(g, first) {
    const r = rng(this.seed * 131 + g * 7919 + 3), theme = [QUARTZ, HALITE, DIAMOND, BERYL, CORUNDUM, OPAL][g % 6];
    const list = [], add = o => { const c = this.make({ gen: g, growTo: 1, grow: first ? 1 : .02, delay: first ? 0 : r() * .8, ...o }); if (c) list.push(c); return c; };
    const dirQ = (d, roll) => q4.mul(q4.fromTo([0, 0, 1], d), q4.axis([0, 0, 1], roll));
    const accent = [CORUNDUM, BERYL, SAPPHIRE, OPAL, DIAMOND];
    if (theme === HALITE) {
      // Wuerfel auf Wuerfeln, alle im selben Gitter: Halit waechst parallel
      const root = add({ mat: HALITE, H: .50, R: .50, p: [0, 0, -.50] }); if (!root) return;
      const cs = []; for (let k = 0; k < 8; k++) cs.push([k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1]);
      const l1 = [];
      for (const s of cs) { const h = .20 + .13 * r(); l1.push([add({ parent: root, mat: HALITE, H: h, R: h * (.85 + .3 * r()), p: [s[0] * (.44 + .1 * r()), s[1] * (.44 + .1 * r()), .5 + s[2] * (.44 + .1 * r()) - h] }), s, h]); }
      for (const [c, s, h] of l1) if (c) { const k = h * .5, t = [...s]; t[Math.floor(r() * 3)] *= -1; add({ parent: c, mat: r() < .12 ? OPAL : HALITE, H: k, R: k, p: [t[0] * h, t[1] * h, h + t[2] * h - k] }); }
      return;
    }
    if (theme === DIAMOND) {
      // Oktaeder an den Ecken des Oktaeders: Sierpinski in natuerlicher Tracht
      const root = add({ mat: DIAMOND, H: .72, R: .72, p: [0, 0, -.72] }); if (!root) return;
      const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], l1 = [];
      for (const d of D) { const h = .36; l1.push([add({ parent: root, mat: DIAMOND, H: h, R: h, p: [d[0] * .78, d[1] * .78, .72 + d[2] * .78 - h] }), d, h]); }
      let left = PER_GEN - 7;
      for (const [c, d, h] of l1) for (const e of D) if (c && left > 0 && v3.dot(d, e) >= 0 && r() < .55) { const k = .18; left--; add({ parent: c, mat: r() < .2 ? SAPPHIRE : DIAMOND, H: k, R: k * (.4), p: [e[0] * .39, e[1] * .39, h + e[2] * .39 - k] }); }
      return;
    }
    if (theme === OPAL) {
      const root = add({ mat: OPAL, H: .62, R: .62, p: [0, 0, -.62] });
      for (let k = 0; k < 11; k++) { const d = v3.norm([r() - .5, r() - .5, r() - .5]), h = .16 + .26 * r() * r(); add({ parent: root, mat: k % 4 === 3 ? DIAMOND : OPAL, H: h, R: h, p: v3.add(v3.mul(d, .60), [0, 0, .62]), ql: dirQ(d, r() * 6) }); }
      return;
    }
    // Nadelstufe: Hauptkristall, Strahlen, Seitentriebe unter dem Prismenwinkel
    const root = add({ mat: theme, H: theme === CORUNDUM ? 1.05 : 1.35, R: theme === CORUNDUM ? .42 : .36, p: [0, 0, -1.05] }); if (!root) return;
    const n1 = 9, l1 = [];
    for (let k = 0; k < n1; k++) {
      const y = 1 - 2 * (k + .5) / n1, a = k * 2.39996 + r() * .5, s = Math.sqrt(1 - y * y);
      const d = v3.norm([Math.cos(a) * s + (r() - .5) * .3, Math.sin(a) * s + (r() - .5) * .3, y * .8 + (r() - .5) * .2]);
      const H = .50 + .62 * Math.pow(r(), .8), R = H * (.15 + .13 * r() * r()) * (theme === CORUNDUM ? 1.7 : 1);
      const mat = theme === CORUNDUM ? (k & 1 ? SAPPHIRE : CORUNDUM) : k === 2 ? accent[g % 5] : k === 5 ? accent[(g + 1) % 5] : theme;
      const sz = mat === DIAMOND || mat === OPAL ? .24 : H;
      l1.push(add({ parent: root, mat, H: sz, R: mat === DIAMOND || mat === OPAL ? sz : R, p: v3.add(v3.mul(d, sz === H ? .10 : .42), [0, 0, 1.0 + y * .35]), ql: dirQ(d, r() * 6) }));
    }
    for (let k = 0; k < PER_GEN - n1 - 1; k++) {
      const P = k < 2 ? root : l1[k % n1]; if (!P || P.type !== HEX) continue;
      const a = Math.floor(r() * 6) * Math.PI / 3, z = P.H * (.7 + .8 * r()), tilt = .65 + .5 * r();
      const d = [Math.cos(a) * Math.sin(tilt), Math.sin(a) * Math.sin(tilt), Math.cos(tilt)], H = P.H * (P === root ? .22 : .34) * (.8 + .6 * r());
      add({ parent: P, mat: r() < .14 ? accent[Math.floor(r() * 3)] : P.mat, H, R: H * (.20 + .12 * r()), p: [Math.cos(a) * P.R * .55, Math.sin(a) * P.R * .55, z], ql: dirQ(d, r() * 6) });
    }
  }

  // ---- Zeitschritt -----------------------------------------------------------------
  step(dt) {
    dt = Math.min(dt, .05); this.time += dt;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let k = 0; k < sub; k++) this.sub(dt / sub);
    this.zoomV *= Math.exp(-dt * 3.2); this.zoom += this.zoomV * dt;
    const zt = this.zoom + this.level * Math.log(LAMBDA), dz = zt - (this.zt ?? zt);
    if (this.level === 0 && this.zoom < -.35) { this.zoom += (-.35 - this.zoom) * (1 - Math.exp(-dt * 8)); if (this.zoomV < 0) this.zoomV *= .5; }
    const L = Math.log(LAMBDA);
    if (this.zoom > L) { this.zoom -= L; this.level++; } else if (this.zoom < 0 && this.level > 0) { this.zoom += L; this.level--; }
    // Bruchstuecke treiben im selben Raum: beim Tauchen wachsen sie mit
    this.zt = this.zoom + this.level * L; const k = Math.exp(this.zt - zt + dz); if (Math.abs(k - 1) > 1e-6) for (const c of this.c) if (c.on && c.free) { c.X = v3.mul(c.X, k); c.s0 *= k; if (c.s0 > 5 || c.s0 < .08) c.life = 0; if (c.s0 > 12) this.drop(c); }
    this.syncGens(false); this.grow(dt); this.sound(dt);
    for (const f of this.flash) f.e *= Math.exp(-dt * f.k);
    this.flash = this.flash.filter(f => f.e > .01);
    this.activity *= Math.exp(-dt * .5); this.idleLife(dt);
  }
  sub(dt) {
    // Eigendrehung: klingt auf ein ruhiges Schweben aus
    const wd = [.012, .045, 0], k = Math.exp(-dt * .9);
    if (!this.held) for (let a = 0; a < 3; a++) this.w[a] = wd[a] + (this.w[a] - wd[a]) * k;
    this.q = q4.norm(q4.mul(q4.rotvec(v3.mul(this.w, dt)), this.q));
    const dw = v3.sub(this.w, this.wPrev); this.wPrev = [...this.w];
    this.pose();
    for (const c of this.c) {
      if (!c.on) continue; c.age += dt;
      if (c.free) {
        const drag = Math.exp(-dt * .35), d = v3.len(c.X) + 1e-5;
        const pull = d > 1.1 ? -.16 * (d - 1.1) : .10;                          // schwebt, faellt nicht
        c.V = v3.mul(v3.add(c.V, v3.mul(c.X, pull / d * dt * 1.4)), drag); c.W = v3.mul(c.W, Math.exp(-dt * .25));
        if (c.grab) { const e = v3.sub(c.grab.target, v3.add(c.X, q4.rot(c.Q, c.grab.local))); c.V = v3.add(v3.mul(c.V, Math.exp(-dt * 9)), v3.mul(e, dt * 60)); }
        c.X = v3.add(c.X, v3.mul(c.V, dt)); c.Q = q4.norm(q4.mul(q4.rotvec(v3.mul(c.W, dt)), c.Q));
        continue;
      }
      if (!c.parent && c.type === HEX && !c.grab) { /* Wurzel: sehr steif */ }
      // Gedaempfter Biegeschwinger am Fuss. Traegheit: der Fuss dreht, die Spitze bleibt zurueck.
      const f0 = (c.type === HEX ? 2.6 : 5) * Math.pow(.6 / Math.max(.12, c.H), .5) * (c.parent ? 1 : 2.2), w0 = 6.283 * f0, z = .055;
      const A = this.axis(c), wp = v3.sub(dw, v3.mul(A, v3.dot(dw, A)));
      c.tv = v3.sub(c.tv, v3.mul(wp, .34));
      let t = [0, 0, 0];
      if (c.grab) { // Finger zieht: Drehmoment zum Zielpunkt
        const g = c.grab, tip = v3.add(c.B, q4.rot(c.Qw, v3.mul(g.local, c.sg))), arm = v3.sub(tip, c.B), al = Math.max(.02, v3.dot(arm, arm));
        const want = v3.mul(v3.cross(arm, v3.sub(g.target, tip)), 1 / al), wl = v3.len(want);
        t = v3.mul(want, w0 * w0 * 1.6 * Math.min(1, 1.2 / Math.max(wl, 1e-5)));
        c.tv = v3.mul(c.tv, Math.exp(-dt * 14));
      }
      for (let a = 0; a < 3; a++) c.tv[a] += (-w0 * w0 * c.th[a] - 2 * z * w0 * c.tv[a] + t[a]) * dt;
      c.th = v3.add(c.th, v3.mul(c.tv, dt));
      const bend = v3.len(c.th) / c.strength;
      c.stress = Math.max(bend, c.press);
      if (c.stress >= 1 && c.grow > .25 && c.age > .4 && (c.press >= 1 || c.grab || this.time > (this.nextBreak || 0))) this.fracture(c, Math.min(1, .45 + .4 * v3.len(c.tv) / 6 + .35 * c.press));
      else if (bend > 1) c.th = v3.mul(c.th, 1 / bend);
    }
    this.collide(dt);
  }
  axis(c) { return q4.rot(c.Qw || [0, 0, 0, 1], [0, 0, 1]); }
  // Vorwaertskinematik: Kinder sitzen auf ihren Eltern und biegen sich mit
  pose() {
    const done = new Set();
    const go = c => {
      if (done.has(c)) return; done.add(c);
      const [a, b] = c.gen >= 0 ? this.presence(c.gen) : [1, 1];
      c.sg = c.free ? c.s0 : this.scale(c.gen); c.thin = c.free ? c.fade : b;
      if (c.free) { c.Qw = c.Q; c.g = c.fade; c.Cw = c.X; c.B = v3.sub(c.X, v3.mul(q4.rot(c.Q, [0, 0, 1]), c.H * c.sg)); }
      else {
        let Pq, Pp;
        if (c.parent && c.parent.on) { go(c.parent); Pq = c.parent.Qw; Pp = c.parent.B; } else { Pq = this.q; Pp = [0, 0, 0]; }
        c.B = v3.add(Pp, q4.rot(Pq, v3.mul(c.p, c.sg)));
        c.Qw = q4.norm(q4.mul(q4.rotvec(c.th), q4.mul(Pq, c.ql)));
        c.g = c.grow * a;
      }
      // Wuchs skaliert vom Fuss aus
      const s = c.sg * Math.max(1e-4, c.g);
      c.h = c.H * s; c.r = c.R * s * Math.max(1e-3, c.thin);
      c.Cw = v3.add(c.B, v3.mul(q4.rot(c.Qw, [0, 0, 1]), c.h)); if (c.free) c.Cw = c.X;
      c.lo = Math.max(-c.H, c.cutLo ?? -9) * s; c.hi = Math.min(c.H, c.cutHi ?? 9) * s;
      const e = c.type === HEX ? .82 : .55; const ax = q4.rot(c.Qw, [0, 0, 1]);
      const cr = c.type === HEX ? c.r : c.h * .82, a0 = Math.min(c.hi, c.lo + cr * .5), a1 = Math.max(c.lo, c.hi - cr * e);
      c.cr = cr; c.a = v3.add(c.Cw, v3.mul(ax, Math.min(a0, a1))); c.b = v3.add(c.Cw, v3.mul(ax, Math.max(a0, a1)));
      c.vis = c.on && s > 2e-3 && c.thin > .01 && c.hi - c.lo > 1e-3;
      c.mass = c.r * c.r * (c.hi - c.lo) * 8 + 1e-5;
    };
    for (const c of this.c) if (c.on) go(c);
  }
  pointVel(c, p) {
    if (c.free) return v3.add(c.V, v3.cross(c.W, v3.sub(p, c.X)));
    return v3.add(v3.cross(this.w, p), v3.cross(c.tv, v3.sub(p, c.B)));
  }
  related(a, b) { return a.parent === b || b.parent === a || (a.parent && a.parent === b.parent && a.type !== HEX); }
  collide(dt) {
    const L = this.c, seen = this.touching;
    for (let i = 0; i < N; i++) { const a = L[i]; if (!a.on || !a.vis || a.thin < .5) continue;
      for (let j = i + 1; j < N; j++) { const b = L[j]; if (!b.on || !b.vis || b.thin < .5) continue;
        if (!a.free && !b.free && (a.gen !== b.gen || this.related(a, b))) continue;
        if (!a.free && !b.free && v3.len(a.tv) + v3.len(b.tv) < .05) continue;
        const key = i * N + j, R = a.cr + b.cr;
        const [pa, pb, d2] = v3.segseg(a.a, a.b, b.a, b.b);
        const st = seen.get(key);
        if (d2 > R * R * 1.05) { if (st) seen.delete(key); continue; }
        const d = Math.sqrt(d2) + 1e-6, pen = R - d;
        if (!st) { seen.set(key, { rest: a.free || b.free ? 0 : pen, t: this.time, hit: false }); if (!a.free && !b.free) continue; if (a.age < .25 || b.age < .25) { seen.get(key).rest = pen; continue; } }
        const s = seen.get(key), over = pen - s.rest;
        if (s.rest > 0 && over < -.002) s.rest = Math.max(0, pen);
        if (over <= .0015) continue;
        const n = v3.mul(v3.sub(pa, pb), 1 / d), p = v3.mul(v3.add(pa, pb), .5);
        const rv = v3.sub(this.pointVel(a, p), this.pointVel(b, p)), vn = v3.dot(rv, n), vt = v3.len(v3.sub(rv, v3.mul(n, vn)));
        const ma = a.free ? 1 / a.mass : .25 / a.mass, mb = b.free ? 1 / b.mass : .25 / b.mass;
        if (vn < -.015) {
          const J = -(1 + .55) * vn / (ma + mb);
          this.kick(a, p, v3.mul(n, J)); this.kick(b, p, v3.mul(n, -J));
          if (-vn > .03 && this.time - (s.last || -1) > .035) {
            s.last = this.time; const v = -vn;
            this.emit({ type: 2, body: a.i, other: b.i, at: this.along(a, p), impulse: .02 + .3 * Math.min(1, v) * Math.sqrt(Math.min(a.mass, b.mass) * 6), speed: v * 1.4 });
            if (v > .3) this.spark(p, v * 1.2, a.mat); a.glow += v * .4; b.glow += v * .4;
          }
        }
        if (a.free || b.free) { const push = over * Math.min(1, dt * 14); if (a.free) a.X = v3.add(a.X, v3.mul(n, push)); if (b.free) b.X = v3.sub(b.X, v3.mul(n, push)); }
        if (vt > .02) { // Reiben: Tangentialgeschwindigkeit bei anliegendem Kontakt
          this.emit({ type: 3, body: a.i, other: b.i, at: this.along(a, p), force: Math.min(7, .5 + over * 90), speed: Math.min(.14, vt * .16) });
          const T = v3.mul(v3.sub(rv, v3.mul(n, vn)), -Math.min(1, dt * 3) / (ma + mb)); this.kick(a, p, T); this.kick(b, p, v3.mul(T, -1));
        }
        // Verwachsen: ein treibendes Stueck kommt zur Ruhe und wird Teil der Stufe
        const f = a.free && !b.free ? a : b.free && !a.free ? b : null, o = f === a ? b : a;
        if (f && f.age > 3.5 && !f.grab && v3.len(rv) < .09 && o.gen === this.level && f.H * f.s0 > .05) this.fuse(f, o);
      } }
  }
  kick(c, p, J) {
    if (c.free) { const m = 1 / c.mass; c.V = v3.add(c.V, v3.mul(J, m)); const l = Math.max(.02, (c.hi - c.lo) ** 2 / 9); c.W = v3.add(c.W, v3.mul(v3.cross(v3.sub(p, c.X), J), m / l)); const w = v3.len(c.W); if (w > 7) c.W = v3.mul(c.W, 7 / w); }
    else { const arm = v3.sub(p, c.B), l = Math.max(.03, (c.hi - c.lo) ** 2); c.tv = v3.add(c.tv, v3.mul(v3.cross(arm, J), Math.min(8, .5 / (c.mass * l)))); const w = v3.len(c.tv); if (w > 9) c.tv = v3.mul(c.tv, 9 / w); }
  }
  along(c, p) { const z = v3.dot(v3.sub(p, c.Cw), q4.rot(c.Qw, [0, 0, 1])); return Math.min(1, Math.max(.03, (z - c.lo) / Math.max(1e-4, c.hi - c.lo))); }

  // ---- Bruch: dieselbe Schnittebene oben und unten, die Haelften passen zusammen -------
  fracture(c, energy, at) {
    const r = this.rand, len = Math.min(c.H, c.cutHi ?? 9) - Math.max(-c.H, c.cutLo ?? -9), lo = Math.max(-c.H, c.cutLo ?? -9);
    // Biegemoment am groessten am Fuss; harte Koerper spalten an Gitterebenen
    const u = at ?? (c.type === HEX ? .16 + .34 * r() * r() + (c.parent ? 0 : .3) : .42 + .2 * r()), z = lo + len * u;
    c.press = 0; c.stress = 0; this.nextBreak = this.time + .10 + .5 * r();
    const amp = c.mat === QUARTZ || c.mat === OPAL ? .55 : 0;                // muschelig gegen spaltbar
    if (!c.cutHi && !c.cutLo) c.tilt = c.type === OCTA ? [0, 0] : [(r() - .5) * amp, (r() - .5) * amp];
    const f = this.slot(), A = this.axis(c);
    const tv = v3.mul(c.tv, 1), base = c.B;
    c.th = v3.mul(c.th, -.35); c.tv = v3.mul(c.tv, -.5);
    if (f) {
      const v0 = v3.add(this.pointVel(c, c.Cw), v3.mul(A, .10 + .5 * energy * r()));
      this.make({ mat: c.mat, gen: -1, H: c.H, R: c.R * Math.max(.05, c.thin), grow: c.g, seed: c.seed, tilt: [...c.tilt], cutLo: z, cutHi: c.cutHi, free: true });
      Object.assign(f, { X: [...c.Cw], Q: [...c.Qw], V: v3.add(v0, v3.mul([r() - .5, r() - .5, r() - .5], .25 * energy)), W: v3.add(v3.mul(tv, .35), v3.mul([r() - .5, r() - .5, r() - .5], 1.6 * energy)), s0: c.sg * c.g, life: 11 + 10 * r(), glow: 1.2 * energy, seed: c.seed });
      // Schwerpunkt des Bruchstuecks als Drehpunkt waere genauer; Mittelachse genuegt dem Auge
      if (c.grab) { f.grab = c.grab; f.grab.local = v3.mul(q4.rot(q4.conj(f.Q), v3.sub(c.grab.target, f.X)), .5); c.grab.c = f; c.grab = null; }
      for (const k of this.c) if (k.on && k.parent === c && k.p[2] - c.H > z) this.detach(k, energy);
    }
    c.cutHi = z; c.heal = 1.2 + 2.2 * r(); c.glow = 1.4 * energy; c.strength *= .9 + .25 * r();
    this.pose();
    const p = v3.add(base, v3.mul(A, (z + c.H) * c.sg * c.g));
    this.spark(p, 1.6 + 2.2 * energy, c.mat);
    if (f) this.sendBody(f, true);
    this.emit({ type: 5, body: c.i, other: f ? f.i : -1, at: u, value: energy });
    this.sendBody(c, true); this.activity += energy;
    // Stosswelle: Nachbarn schwingen, manche knacken nach
    for (const k of this.c) if (k.on && !k.free && k !== c && k.gen === c.gen) { const d = v3.len(v3.sub(k.Cw, p)); k.tv = v3.add(k.tv, v3.mul([r() - .5, r() - .5, r() - .5], 1.3 * energy / (.4 + d * d))); }
  }
  detach(c, energy = .3) {
    const r = this.rand; if (!c.on || c.free) return;
    c.s0 = c.sg * c.g; c.R *= Math.max(.05, c.thin); c.free = true; c.X = [...c.Cw]; c.Q = [...c.Qw]; c.V = v3.add(this.pointVel({ ...c, free: false }, c.Cw), v3.mul([r() - .5, r() - .5, r() - .5], .5 * energy)); c.W = v3.mul([r() - .5, r() - .5, r() - .5], 2 * energy);
    c.parent = null; c.gen = -1; c.age = 0; c.life = 8 + 8 * r(); c.heal = 0; c.th = [0, 0, 0];
  }
  fuse(f, o) {
    const s = this.scale(o.gen), qi = q4.conj(o.Qw);
    const k = f.s0 / s; f.H *= k; f.R *= k; if (f.cutLo != null) f.cutLo *= k; if (f.cutHi != null) f.cutHi *= k;
    f.free = false; f.parent = o; f.gen = o.gen; f.grow = 1; f.growTo = 1; f.life = 1e9; f.fade = 1;
    f.ql = q4.mul(qi, f.Q); const B = v3.sub(f.X, v3.mul(q4.rot(f.Q, [0, 0, 1]), f.H * s));
    f.p = v3.mul(q4.rot(qi, v3.sub(B, o.B)), 1 / s); f.th = [0, 0, 0]; f.tv = [0, 0, 0]; f.age = 0; f.weld = 1.6; f.glow = .8;
    this.spark(f.X, .8, f.mat);
  }
  spark(p, e, mat) {
    // Fraktolumineszenz: brechende Kristalle blitzen wirklich blauweiss, Rubin rot
    const col = [[.55, .7, 1], [.62, .78, 1], [.75, .9, 1], [.5, 1, .8], [1, .22, .28], [.45, 1, .62], [.35, .5, 1]][mat];
    this.flash.push({ p: [...p], e, k: 3.5, col }); if (this.flash.length > 6) this.flash.shift();
  }

  // ---- Wachstum ------------------------------------------------------------------------
  grow(dt) {
    for (const c of this.c) {
      if (!c.on) continue; let g = 0;
      c.glow = Math.min(1.6, c.glow) * Math.exp(-dt * 1.6); if (!c.pressing) c.press *= Math.exp(-dt * 5);
      if (c.free) { if (c.age > c.life && !c.grab) { c.fade -= dt * .22; g = .25; if (c.fade <= .02) { this.drop(c); continue; } } }
      else {
        if (c.delay > 0) { c.delay -= dt; }
        else if (c.grow < c.growTo) { c.grow = Math.min(c.growTo, c.grow + dt * c.growRate * (.25 + c.grow)); g = .8 * (1 - c.grow) + .15; }
        if (c.cutHi != null) {
          if (c.heal > 0) c.heal -= dt;
          else { // Die Wunde waechst zu, mit einem Trieb, den es vorher nicht gab
            if (!c.sprout) { c.sprout = true; this.sprout(c); }
            c.cutHi += dt * c.H * .16; g = .9; c.glow = Math.max(c.glow, .25);
            if (c.cutHi >= c.H) { c.cutHi = null; c.sprout = false; }
          }
        }
        if (c.weld > 0) { c.weld -= dt; g = Math.max(g, .7); }
      }
      if (g !== (c.g0 || 0)) { if (Math.abs(g - (c.g0 || 0)) > .04 || g === 0) { c.g0 = g; this.emit({ type: 6, body: c.i, value: g }); } }
    }
  }
  sprout(c) {
    if (this.free() < 6 || c.gen !== this.level || c.H < .12) return; const r = this.rand, compact = c.type !== HEX;
    const n = 1 + (r() < .45 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const a = Math.floor(r() * 6) * Math.PI / 3, t = compact ? 0 : .35 + .5 * r(), d = [Math.cos(a) * Math.sin(t), Math.sin(a) * Math.sin(t), Math.cos(t)];
      const H = c.H * (.32 + .3 * r()), z = (c.cutHi + c.H);
      this.make({ parent: c, gen: c.gen, mat: c.mat, H, R: H * (compact ? 1 : c.R / c.H * (1 + .5 * r())), grow: .02, growRate: .22, p: [d[0] * c.R * .5, d[1] * c.R * .5, Math.max(0, z - .1 * H)], ql: compact ? [0, 0, 0, 1] : q4.mul(q4.fromTo([0, 0, 1], v3.norm(d)), q4.axis([0, 0, 1], a)) });
    }
  }
  idleLife(dt) { // Auch unberuehrt lebt die Stufe: selten waechst irgendwo ein Kristall nach
    this.idle -= dt; if (this.idle > 0) return; this.idle = 7 + 12 * this.rand();
    let n = 0; for (const c of this.c) if (c.on && !c.free && c.gen === this.level) n++;
    const L = this.c.filter(c => c.on && !c.free && c.gen === this.level && c.cutHi == null && (c.type === HEX || c.type === CUBE) && c.H > .2);
    if (n < 12) this.idle = 1.6;
    if (n < 24 && L.length && this.free() > 14) { const c = L[Math.floor(this.rand() * L.length)]; c.cutHi = null; const save = c.cutHi; c.cutHi = -c.H * (1 - 1.2 * this.rand()); this.sprout(c); c.cutHi = save; }
  }

  // ---- Klang: Koerperzustand nur bei Aenderung -----------------------------------------------
  sound(dt) {
    this.tick = (this.tick || 0) + 1; let inside = 0;
    for (const c of this.c) {
      if (!c.on) continue;
      if (c.vis || c.sent) this.sendBody(c, false);
      const s = c.free ? 0 : Math.min(1, c.stress) * smooth(.02, .1, c.h);
      if (Math.abs(s - c.sentStress) > .006 || (s === 0 && c.sentStress > 0)) { c.sentStress = s; this.emit({ type: 4, body: c.i, value: s }); }
    }
    this.inside += ((this.camIn ? 1 : 0) - this.inside) * (1 - Math.exp(-dt * 2));
    const q = Math.round(this.inside * 20) / 20; if (q !== this.sentIn) { this.sentIn = q; this.emit({ type: 7, body: 0, value: q }); }
  }
  sendBody(c, force) {
    const m = METRE[c.mat], gw = c.free ? 1 : .55 + .45 * c.grow, len = Math.max(.02, (Math.min(c.H, c.cutHi ?? 9) - Math.max(-c.H, c.cutLo ?? -9)) * gw * (c.free ? c.s0Rel ?? 1 : 1));
    const type = c.type, L = type === HEX ? len * m : Math.cbrt(len * 4 * c.H * c.H * gw * gw) * m * (type === CUBE ? 1 : .5), R = type === HEX ? c.R * gw * m * .92 : L * .5;
    const p = c.Cw || [0, 0, 0], x = p[0] * .75, y = p[1] * .75, z = (5.2 - p[2]) * .30, damp = c.grab || c.pressing ? .5 : 0;
    const key = `${(L * 400) | 0},${(R * 3000) | 0},${(x * 12) | 0},${(y * 12) | 0},${(z * 8) | 0},${damp},${c.free}`;
    if (!force && key === c.sent) return; c.sent = key;
    this.emit({ type: 0, body: c.i, material: DSP_MAT[c.mat], shape: type, length: L, radius: R, mount: c.free ? 0 : 1, damp, x, y, z });
  }

  // ---- Zeigen und Treffen: exakter Strahl gegen konvexes Polyeder (wie im Shader) ------------
  ray(c, o, d) {
    const qi = q4.conj(c.Qw), lo = q4.rot(qi, v3.sub(o, c.Cw)), ld = q4.rot(qi, d); let tn = -1e9, tf = 1e9;
    const slab = (x, y, z, a, b) => { const q = ld[0] * x + ld[1] * y + ld[2] * z || 1e-9, p = lo[0] * x + lo[1] * y + lo[2] * z; let t1 = (a - p) / q, t2 = (b - p) / q; if (t1 > t2) [t1, t2] = [t2, t1]; if (t1 > tn) tn = t1; if (t2 < tf) tf = t2; };
    const h = c.h, r = c.r; slab(c.tilt[0], c.tilt[1], 1, c.lo, c.hi);
    if (c.type === HEX) { const [sa, ca] = OBL[c.mat]; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; slab(Math.cos(a), Math.sin(a), 0, -r, r); } for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; slab(Math.cos(a) * sa, Math.sin(a) * sa, ca, -h * ca, h * ca); } }
    else if (c.type === CUBE) { slab(1, 0, 0, -r, r); slab(0, 1, 0, -r, r); }
    else if (c.type === OCTA) { const e = h; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) slab(a, b, 1, -e, e); }
    else { const e = h * .86, u = .8507, v = .5257; slab(0, u, v, -e, e); slab(0, u, -v, -e, e); slab(u, v, 0, -e, e); slab(u, -v, 0, -e, e); slab(v, 0, u, -e, e); slab(-v, 0, u, -e, e); }
    return tn < tf && tf > 0 ? (tn > 0 ? tn : tf) : -1;
  }
  pick(o, d, fat) {
    let best = null, bt = 1e9;
    for (const c of this.c) if (c.on && c.vis && c.thin > .4) { const t = this.ray(c, o, d); if (t > 0 && t < bt) { bt = t; best = c; } }
    if (!best && fat) { // Fingerkuppe: naechste Nadel in Reichweite
      let bd = fat; for (const c of this.c) if (c.on && c.vis && c.thin > .4) { const e = v3.add(o, v3.mul(d, 12)), [p, q, d2] = v3.segseg(o, e, c.a, c.b), m = Math.sqrt(d2) - c.cr; if (m < bd) { bd = m; best = c; bt = v3.len(v3.sub(p, o)); } }
    }
    return best ? { c: best, t: bt, p: v3.add(o, v3.mul(d, bt)) } : null;
  }
  strike(hit, power) {
    const c = hit.c, at = this.along(c, hit.p); c.glow += .5 * power; this.activity += .1;
    this.emit({ type: 2, body: c.i, other: -1, at, impulse: .02 + .14 * power, speed: .4 + 1.6 * power });
    const n = v3.mul(hit.d, power * c.mass * (c.free ? .5 : .35)); this.kick(c, hit.p, n);
    this.spark(hit.p, .35 + .4 * power, c.mat);
  }
}
