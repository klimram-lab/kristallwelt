export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  // naechste Punkte zweier Strecken (Ericson, Real-Time Collision Detection 5.1.9)
  segseg(p1, q1, p2, q2) {
    const s1 = v3.sub(q1, p1), s2 = v3.sub(q2, p2), r = v3.sub(p1, p2), a = v3.dot(s1, s1), e = v3.dot(s2, s2), f = v3.dot(s2, r), cl = x => Math.min(1, Math.max(0, x));
    let s = 0, t = 0;
    if (a < 1e-12) t = e < 1e-12 ? 0 : cl(f / e);
    else { const c = v3.dot(s1, r); if (e < 1e-12) s = cl(-c / a); else { const b = v3.dot(s1, s2), k = a * e - b * b; s = k > 1e-12 ? cl((b * f - c * e) / k) : 0; t = (b * s + f) / e; if (t < 0) { t = 0; s = cl(-c / a); } else if (t > 1) { t = 1; s = cl((b - c) / a); } } }
    const c1 = v3.add(p1, v3.mul(s1, s)), c2 = v3.add(p2, v3.mul(s2, t)), d = v3.sub(c1, c2); return [c1, c2, v3.dot(d, d)];
  },
};
export const q4 = {
  mul: (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]],
  conj: q => [-q[0], -q[1], -q[2], q[3]], norm: q => { const l = Math.hypot(...q) || 1; return q.map(x => x / l); },
  axis: (a, t) => { const s = Math.sin(t / 2); return [a[0] * s, a[1] * s, a[2] * s, Math.cos(t / 2)]; },
  rotvec: v => { const l = v3.len(v); return l < 1e-9 ? [0, 0, 0, 1] : q4.axis([v[0] / l, v[1] / l, v[2] / l], l); },
  rot: (q, v) => { const u = [q[0], q[1], q[2]], t = v3.mul(v3.cross(u, v), 2); return v3.add(v3.add(v, v3.mul(t, q[3])), v3.cross(u, t)); },
  fromTo: (a, b) => { const d = v3.dot(a, b); if (d < -.9999) return [1, 0, 0, 0]; const c = v3.cross(a, b); return q4.norm([c[0], c[1], c[2], 1 + d]); },
};
