import { Fold } from './fold.js';
import { Renderer } from './render.js';
import { Sound } from './sound.js';
import { loadCore } from './core.js';
import { Pult } from './regler.js';

const canvas = document.getElementById('k'), fold = new Fold(), sound = new Sound(loadCore), gfx = new Renderer(canvas), pult = new Pult(fold, sound);
const F = new Map(); let pinch = null, hover = null, last = performance.now(); const S = () => Math.min(innerWidth, innerHeight), pos = e => [(e.clientX - innerWidth / 2) / S() * 2, -(e.clientY - innerHeight / 2) / S() * 2];
let look = [0, 0], wheelT = -1e9; const shaping = () => performance.now() - wheelT < 420; // solange gerollt wird, formt der Zeiger statt zu falten

canvas.addEventListener('pointerdown', e => { if (F.size === 2 && e.pointerType === 'touch') { F.clear(); pinch = null; pult.schalten(); return; } /* drei Finger: Reglerpult */ sound.unlock(); canvas.setPointerCapture?.(e.pointerId); F.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, still: 0, p: pos(e), f: e.pressure || .5 }); pinch = null; });
canvas.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') look = pos(e);
  const f = F.get(e.pointerId);
  if (!f) { if (hover && e.pointerType === 'mouse') { const x = (e.clientX - hover[0]) / S(), y = (e.clientY - hover[1]) / S(); if (shaping()) fold.shape(x, y); else fold.drag(x, y, .55); } hover = [e.clientX, e.clientY]; return; } // schon das Schweben des Zeigers faltet
  const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.moved += Math.hypot(dx, dy); f.still = 0; f.p = pos(e); f.f = e.pressure || f.f; hover = [e.clientX, e.clientY]; if (e.pointerType !== 'mouse') look = f.p;
  if (F.size >= 2) two(); else if (shaping()) fold.shape(dx / S(), dy / S()); else fold.push(dx / S(), dy / S()); // greifen: der Koerper hat Masse
});
function two() { const [a, b] = [...F.values()], s = Math.hypot(a.x - b.x, a.y - b.y), r = Math.atan2(b.y - a.y, b.x - a.x), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; if (pinch) { fold.zv = Math.max(-3, Math.min(3, fold.zv + Math.log(s / pinch.s) * 3.4)); fold.shape((x - pinch.x) / S(), (y - pinch.y) / S()); let d = r - pinch.r; d = Math.atan2(Math.sin(d), Math.cos(d)); fold.push(0, 0, -d); fold.at[2] += d * 2.2; } pinch = { s, r, x, y }; }
let tap = [-1e9, 0, 0]; // letztes Antippen: das zweite in kurzer Zeit versetzt den ganzen Kristall in Drehung
const up = e => { const f = F.get(e.pointerId); if (!f) return; F.delete(e.pointerId); pinch = null; if (e.type !== 'pointerup') return;
  if (fold.press > .30) { fold.strike(f.p[0], f.p[1], Math.min(1, .3 + .8 * fold.press)); navigator.vibrate?.([8, 30, 12, 40, 6]); } else if (performance.now() - f.t < 260 && f.moved < 9) {
    const now = performance.now(), dbl = now - tap[0] < 380 && Math.hypot(e.clientX - tap[1], e.clientY - tap[2]) < 45; tap = dbl ? [-1e9, 0, 0] : [now, e.clientX, e.clientY];
    if (dbl) { fold.whirl(f.p[0], f.p[1]); navigator.vibrate?.([10, 20, 25]); } else fold.strike(f.p[0], f.p[1], .16 + .35 * f.f); } };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { hover = null; });
canvas.addEventListener('wheel', e => { e.preventDefault(); sound.unlock(); wheelT = performance.now(); if (!e.ctrlKey && Math.abs(e.deltaX) > 1) fold.shape(e.deltaX * .0012, 0); fold.zv = Math.max(-3, Math.min(3, fold.zv - e.deltaY * (e.deltaMode === 1 ? 18 : 1) * (e.ctrlKey ? .02 : .0032))); }, { passive: false });
let gs = 1; for (const n of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(n, e => { e.preventDefault(); if (F.size) return; if (n === 'gesturestart') gs = e.scale; else if (n === 'gesturechange') { fold.zv += Math.log(e.scale / gs) * 3; gs = e.scale; } }, { passive: false });
addEventListener('contextmenu', e => e.preventDefault());
const keys = new Set(); addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (!e.repeat && (e.key === 'f' || e.key === 'F' || e.key === 'F11')) { e.preventDefault(); pult.vollbild(); return; }
  if (!e.repeat && (e.key === 'r' || e.key === 'R')) { e.preventDefault(); pult.schalten(); return; }
  if (e.key === 'Escape' && pult.offen) { pult.schalten(false); return; }
  if (pult.offen && pult.el.contains(document.activeElement)) return; // Pfeiltasten gehoeren dann dem Regler
  if (e.key === 'Enter' && !e.repeat) { sound.unlock(); fold.whirl(look[0], look[1]); } if (/^(Arrow|Shift|[+\-= ])/.test(e.key)) { sound.unlock(); if (e.key === ' ' && !e.repeat && fold.press < .05) keys.add(' '); else keys.add(e.key); e.preventDefault(); } }); addEventListener('keyup', e => { if (e.key === ' ' && fold.press > .05) fold.strike(0, 0, Math.min(1, .2 + .9 * fold.press)); keys.delete(e.key); }); addEventListener('blur', () => keys.clear());

export function frame(dt) {
  let hold = keys.has(' '); for (const f of F.values()) { f.still += dt; if (F.size === 1 && f.still > (fold.spin > .5 ? .30 : .13)) hold = true; } fold.brake = hold ? 1 : 0; fold.pressT = hold && fold.spin < 1.2 ? 1 : 0; // festhalten bremst erst den Schwung; // ruhiges Halten sinkt ein wie ein Schritt in Schnee
  const k = dt * .55; const mv = (x, y) => keys.has('Shift') ? fold.shape(x, y) : fold.drag(x, y); if (keys.has('ArrowLeft')) mv(-k, 0); if (keys.has('ArrowRight')) mv(k, 0); if (keys.has('ArrowUp')) mv(0, -k); if (keys.has('ArrowDown')) mv(0, k); if (keys.has('+') || keys.has('=')) fold.zv += dt * 3; if (keys.has('-')) fold.zv -= dt * 3;
  const a = 1 - Math.exp(-dt * 1.8), cl = x => Math.max(-1, Math.min(1, x)); fold.tilt[0] += (.13 * cl(-look[1]) + .035 * Math.sin(fold.time * .11) + .02 - fold.tilt[0]) * a; fold.tilt[1] += (.13 * cl(look[0]) + .035 * Math.cos(fold.time * .09) - fold.tilt[1]) * a; fold.roll += dt * fold.form.leben * (.004 + .010 * Math.exp(-fold.calm * .6));
  fold.step(dt, sound); sound.flush(); pult.folgen(dt); gfx.render(fold, dt);
}
let run = true; function loop(t) { if (run) requestAnimationFrame(loop); const ms = t - last; last = t; if (ms <= 0) return; gfx.adapt(ms); frame(Math.min(.05, ms / 1000)); }
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.ctx?.suspend(); else { sound.ctx?.resume(); last = performance.now(); } });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); run = false; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
window.kristall = { fold, gfx, sound, pult, frame, stop() { run = false; } };
if (!location.hash.includes('test')) requestAnimationFrame(loop);
if ('serviceWorker' in navigator && isSecureContext && location.protocol !== 'file:' && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('./sw.js').catch(() => {});
