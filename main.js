import { World } from './world.js';
import { Renderer, CAM, TAN } from './render.js';
import { Sound } from './sound.js';
import { loadCore } from './core.js';
import { v3, q4 } from './math.js';

const canvas = document.getElementById('k');
const sound = new Sound(loadCore), world = new World(e => sound.emit(e)), gfx = new Renderer(canvas);

// ---- Finger, Maus, Trackpad ----------------------------------------------------------
const F = new Map(); let last = performance.now(), pinch = null;
const ray = (x, y) => { const m = Math.min(innerWidth, innerHeight), u = (x - innerWidth / 2) / m * 2 * TAN, v = -(y - innerHeight / 2) / m * 2 * TAN; return v3.norm([u, v, -1]); };
const O = [0, 0, CAM], at = (d, z) => v3.add(O, v3.mul(d, (z - CAM) / d[2]));
const release = f => { if (f.g) { f.g.c.grab = null; f.g.c.pressing = false; f.g = null; } if (f.hit) f.hit.c.pressing = false; };

canvas.addEventListener('pointerdown', e => {
  sound.unlock(); canvas.setPointerCapture?.(e.pointerId);
  const d = ray(e.clientX, e.clientY), hit = world.pick(O, d, e.pointerType === 'touch' ? .09 : .03); if (hit) hit.d = d;
  F.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), hit, moved: 0, mode: hit ? 'still' : 'turn', p: e.pressure || .5, vx: 0, vy: 0 });
  if (F.size === 2) { for (const f of F.values()) { release(f); f.mode = 'pinch'; } pinch = null; }
  world.held = [...F.values()].some(f => f.mode === 'turn');
});
canvas.addEventListener('pointermove', e => {
  const f = F.get(e.pointerId); if (!f) return;
  const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.moved += Math.hypot(dx, dy); f.p = e.pressure || f.p;
  if (f.mode === 'pinch') { twoFingers(); return; }
  if (f.mode === 'still' && f.moved > 7) { // sofortiges Ziehen dreht, Ziehen nach kurzem Halten biegt
    f.mode = performance.now() - f.t > 220 ? 'bend' : 'turn'; if (f.hit) f.hit.c.pressing = false;
    if (f.mode === 'bend') grab(f); else world.held = true;
  }
  if (f.mode === 'turn') { f.ax = (f.ax || 0) + dx; f.ay = (f.ay || 0) + dy; }
  if (f.mode === 'bend' && f.g) f.g.target = at(ray(f.x, f.y), f.z);
});
function grab(f) {
  const c = f.hit.c; if (!c.on) return; f.z = f.hit.p[2];
  const local = v3.mul(q4.rot(q4.conj(c.Qw), v3.sub(f.hit.p, c.free ? c.X : c.B)), c.free ? 1 : 1 / c.sg); f.g = c.grab = { c, local, target: f.hit.p }; }
function twoFingers() {
  const [a, b] = [...F.values()]; if (!b) return; const s = Math.hypot(a.x - b.x, a.y - b.y), r = Math.atan2(b.y - a.y, b.x - a.x), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  if (pinch) { const dt = Math.max(.004, (performance.now() - pinch.t) / 1000), dz = Math.log(s / pinch.s) * 1.25; world.zoom += dz; world.zoomV = world.zoomV * .6 + .4 * Math.max(-3, Math.min(3, dz / dt)) * .5; let dr = r - pinch.r; if (dr > Math.PI) dr -= 2 * Math.PI; if (dr < -Math.PI) dr += 2 * Math.PI; world.w[2] = world.w[2] * .7 - dr / dt * .3; world.w[1] += (mx - pinch.mx) * .006; world.w[0] += (my - pinch.my) * .006; }
  pinch = { s, r, mx, my, t: performance.now() };
}
const up = e => {
  const f = F.get(e.pointerId); if (!f) return; F.delete(e.pointerId); const held = performance.now() - f.t;
  if (f.mode === 'still' && f.hit && f.hit.c.on && held < 320 && e.type === 'pointerup') world.strike(f.hit, Math.min(1, .25 + f.p * .6 + Math.max(0, 90 - held) / 220));
  release(f); if (f.mode === 'pinch') { for (const k of F.values()) { k.mode = 'turn'; k.hit = null; } pinch = null; }
  world.held = [...F.values()].some(k => k.mode === 'turn');
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); sound.unlock(); const k = e.deltaMode === 1 ? 18 : 1; world.zoomV = Math.max(-2.6, Math.min(2.6, world.zoomV - e.deltaY * k * (e.ctrlKey ? .022 : .0035))); }, { passive: false });
let gs = 1; for (const n of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(n, e => { e.preventDefault(); if (F.size) return; if (n === 'gesturestart') gs = e.scale; else if (n === 'gesturechange') { world.zoom += Math.log(e.scale / gs) * 1.2; gs = e.scale; } }, { passive: false });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { // ohne Zeigegeraet spielbar
  const k = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]; sound.unlock();
  if (k) { world.w[0] += k[0] * 1.2; world.w[1] += k[1] * 1.2; } else if (e.key === '+' || e.key === '=') world.zoomV += .6; else if (e.key === '-') world.zoomV -= .6;
  else if (e.key === ' ' || e.key === 'Enter') { const L = world.c.filter(c => c.vis && !c.free && c.gen === world.level), c = L[Math.floor(Math.random() * L.length)]; if (c) { e.key === 'Enter' ? world.fracture(c, .7) : world.strike({ c, p: c.b, d: [0, 0, -1] }, .6); } } else return; e.preventDefault();
});

// ---- Schleife ----------------------------------------------------------------------------
function control(dt) {
  for (const f of F.values()) {
    if (f.mode === 'turn') { const k = 2.6 / Math.min(innerWidth, innerHeight) / Math.max(dt, .004), a = 1 - Math.exp(-dt * 26); world.w[1] += ((f.ax || 0) * k - world.w[1]) * a; world.w[0] += ((f.ay || 0) * k - world.w[0]) * a; f.ax = f.ay = 0; }
    else if (f.mode === 'still' && f.hit?.c.on) { // Halten: der Druck steigt, bis das Material nachgibt
      const c = f.hit.c, t = (performance.now() - f.t) / 1000; if (t > .3) { c.pressing = true; const r = .30 + .5 * Math.max(0, f.p - .5); c.press = Math.min(1.02, c.press + dt * r * (1 + .9 * Math.sin(world.time * 23 + c.i) * Math.sin(world.time * 7.3))); c.glow = Math.max(c.glow, c.press * .8); if (c.stress >= 1 || c.press >= 1) navigator.vibrate?.([12, 20, 30]); }
      if (c.cutHi != null && c.press === 0) f.mode = 'done';
    }
  }
}
export function frame(dt) { control(dt); world.step(dt); world.camIn = world.c.some(c => c.on && c.vis && c.h > .3 && insideOf(c)); sound.flush(); gfx.render(world, dt); }
function insideOf(c) { const p = q4.rot(q4.conj(c.Qw), v3.sub(O, c.Cw)); return p[2] > c.lo && p[2] < c.hi && Math.hypot(p[0], p[1]) < c.r; }
let run = true;
function loop(t) { if (run) requestAnimationFrame(loop); const ms = t - last; last = t; if (ms <= 0) return; gfx.adapt(ms); frame(Math.min(.05, ms / 1000)); }
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.ctx?.suspend(); else { sound.ctx?.resume(); last = performance.now(); } });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run = false; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
window.kristall = { world, gfx, sound, frame, stop() { run = false; } };
if (!location.hash.includes('test')) requestAnimationFrame(loop);
if ('serviceWorker' in navigator && isSecureContext && location.protocol !== 'file:' && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('./sw.js').catch(() => {});
