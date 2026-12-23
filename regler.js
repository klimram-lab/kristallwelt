// Reglerpult: Taste R oder drei Finger. Die Welt selbst bleibt wortlos, nur das Pult traegt Namen.
// Jeder Regler zeigt die Formel, auf die er wirkt. Mitte = Grundeinstellung.
import { FORM } from './fold.js';
const FORMEN = [
  ['nadel', 'Nadel und Blättchen', 'x′ = H · x', 'Blättchen', 'Nadel'], ['facet', 'Facetten', 'p′ = p − 2 (p · a) a', 'wenige', 'viele'],
  ['stufen', 'Stufen', '0,62 x + 0,78 z = c', 'glatt', 'gestuft'], ['drehung', 'Verdrehung in 4D', 'q = F · (q − g) · s', 'geordnet', 'verdreht'],
  ['dichte', 'Dichte der Materie', 'd(x) < 0', 'luftig', 'dicht'], ['brechung', 'Lichtbrechung', 'n₁ sin α = n₂ sin β', 'Eis', 'Diamant'],
  ['feuer', 'Farbfeuer', 'n(λ) = n ± Δn', 'klar', 'bunt'], ['schiller', 'Schillern', 'I = ½ − ½ cos(4π n d / λ)', 'dünn', 'dick'],
  ['licht', 'Helligkeit', 'L′ = k · L', 'dunkel', 'hell'], ['masse', 'Masse', 'ω′ = −r · ω / m', 'leicht', 'schwer'], ['leben', 'Eigenbewegung', 'φ = k · t', 'still', 'lebhaft'],
];
// Reihenfolge wie enum Klang in dsp/mathe.h. Letzter Eintrag: laesst sich die Haeufigkeit einstellen?
const KLAENGE = [
  ['Schnee', 'P = 1 − e^(−λt)', 1], ['Folie, Kreide, Rieseln', 'a = e^(−t/τ)', 1], ['Klirren', 'Σ e^(−t/τₖ) · sin 2πfₖt', 1], ['Wischen', 'a ~ v^0,8', 0],
  ['Wirbelschleppe', 'f = St · v / d', 0], ['Schaukel', 'θ″ = −ω²θ + r (1 − θ²) θ′', 1], ['Peitsche im Wald', 'p = −x · e^(−x²/2)', 1],
  ['Orgel', 's = j³ − j', 0], ['Bass, 32-Fuß-Pedal', 'f = c / 4L', 0], ['Posaunen', 'q = h · √Δp', 1], ['Hörner', 'x″ = ω² (k·Δp − x) − ω x′ / Q', 1], ['Oboen', 'r = 0,6 + 0,3 · Δp', 1],
  ['Schwirrholz', 'f = 2 (F − c · θ)', 0], ['Heulender Wind', 'f = St · U / d', 0], ['Wasser', 'f = 3 / r', 1],
];
const GRUPPEN = [['Ganz nah', 0, 4], ['Weite', 4, 7], ['Orgel und Bläser', 7, 12], ['Wenn er sich dreht', 12, 15]], KEY = 'kristall-regler-1', N = KLAENGE.length;
const laut = v => (v / 50) ** 1.7, oft = v => v < 1 ? 0 : v <= 50 ? v / 50 : 1 + (v - 50) / 50 * 2, fak = (k, v) => ({ brechung: [.45, 1.75], feuer: [0, 3], schiller: [.2, 2.6], licht: [.4, 2], dichte: [.5, 1.6], masse: [.3, 4], leben: [0, 5], stufen: [0, 2], drehung: [0, 2] })[k].reduce((a, b) => v <= 50 ? a + (1 - a) * v / 50 : 1 + (b - 1) * (v - 50) / 50);
const CSS = `.pult{position:fixed;inset:0 0 0 auto;width:min(420px,100vw);box-sizing:border-box;padding:18px 20px calc(28px + env(safe-area-inset-bottom));overflow:auto;overscroll-behavior:contain;background:rgba(7,10,16,.80);-webkit-backdrop-filter:blur(22px) saturate(1.3);backdrop-filter:blur(22px) saturate(1.3);border-left:1px solid rgba(190,215,255,.14);color:#e6edf7;font:14px/1.35 system-ui,-apple-system,sans-serif;transform:translateX(102%);visibility:hidden;transition:transform .32s cubic-bezier(.2,.8,.2,1),visibility 0s .32s;-webkit-user-select:none;user-select:none;touch-action:pan-y}
.pult.auf{transform:none;visibility:visible;transition:transform .32s cubic-bezier(.2,.8,.2,1)}
.pult header{display:flex;gap:8px;align-items:center;margin-bottom:6px}.pult h1{font-size:17px;font-weight:600;margin:0 auto 0 0}.pult h2{font-size:14px;font-weight:600;margin:24px 0 4px;color:#a9c4e8}
.pult button{font:inherit;font-size:13px;color:inherit;background:rgba(180,210,255,.10);border:1px solid rgba(190,215,255,.18);border-radius:8px;padding:0 11px;min-height:34px;cursor:pointer}.pult button:hover{background:rgba(180,210,255,.20)}
.pult .z{padding:9px 0 7px;border-top:1px solid rgba(190,215,255,.09)}.pult .k{display:flex;align-items:center;gap:10px;min-height:34px}.pult .k div{flex:1;min-width:0}.pult .k b{font-weight:500;display:block}.pult .k i{font:italic 13px/1.3 Georgia,"Times New Roman",serif;color:#93a4bb}
.pult label{display:grid;grid-template-columns:78px 1fr 38px;align-items:center;gap:10px;font-size:13px;color:#b4c1d3}.pult label.f{grid-template-columns:70px 1fr 70px}.pult label.f span:last-child{text-align:right}.pult output{text-align:right;font-variant-numeric:tabular-nums;color:#e6edf7}
.pult input{-webkit-appearance:none;appearance:none;width:100%;height:28px;margin:0;background:none;cursor:pointer}.pult input::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(90deg,#9cc6ff var(--v),rgba(190,215,255,.20) var(--v))}.pult input::-moz-range-track{height:4px;border-radius:2px;background:rgba(190,215,255,.20)}.pult input::-moz-range-progress{height:4px;border-radius:2px;background:#9cc6ff}
.pult input::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-7px;border-radius:50%;background:#f3f8ff;border:0;box-shadow:0 1px 5px rgba(0,0,0,.6)}.pult input::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#f3f8ff;border:0}
.pult :focus-visible{outline:2px solid #9cc6ff;outline-offset:2px;border-radius:6px}@media (prefers-reduced-motion:reduce){.pult,.pult.auf{transition:none}}`;
export class Pult {
  constructor(fold, sound) {
    this.fold = fold; this.sound = sound; this.offen = false; this.w = {}; this.i = {}; try { this.w = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* ohne Speicher gilt die Grundeinstellung */ }
    if (this.w === null || typeof this.w !== 'object') this.w = {}; for (const k in this.w) if (!(this.w[k] >= 0 && this.w[k] <= 100)) delete this.w[k];
    this.anwenden();
  }
  wert(k) { return this.w[k] ?? 50; }
  anwenden() {
    const f = this.fold.form; for (const k in FORM) f[k] = fak(k, this.wert(k)); const a = KLAENGE.map((_, i) => laut(this.wert('l' + i))), b = KLAENGE.map((_, i) => oft(this.wert('o' + i)));
    this.sound.regler(a, b, .4 + this.wert('laenge') / 50 * .6 * (this.wert('laenge') > 50 ? 1.6 : 1), laut(this.wert('hall'))); this.sound.gesamt = laut(this.wert('gesamt'));
  }
  bauen() {
    const E = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }, st = E('style', '', CSS); document.head.append(st);
    const el = this.el = E('section', 'pult'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Regler');
    const kopf = E('header'), knopf = (x, f) => { const b = E('button', '', x); b.type = 'button'; b.addEventListener('click', f); return b; }; const vb = knopf('Vollbild', () => this.vollbild());
    kopf.append(E('h1', '', 'Regler'), vb, knopf('Zurücksetzen', () => this.zurueck()), knopf('Schließen', () => this.schalten(false))); el.append(kopf);
    const schieber = (k, name, li, re) => { const l = E('label', re ? 'f' : ''), i = E('input'), o = re ? E('span', '', re) : E('output'); i.type = 'range'; i.min = 0; i.max = 100; i.step = 1; i.setAttribute('aria-label', name); l.append(E('span', '', li), i, o); this.i[k] = [i, re ? null : o];
      i.addEventListener('input', () => this.setzen(k, +i.value)); i.addEventListener('dblclick', () => this.setzen(k, k === 'facet' ? 42 : 50)); return l; };
    const zeile = (name, formel, probe) => { const z = E('div', 'z'), k = E('div', 'k'), d = E('div'); d.append(E('b', '', name)); if (formel) d.append(E('i', '', formel)); k.append(d); if (probe != null) { const b = knopf('Anhören', () => this.sound.probe(probe)); b.setAttribute('aria-label', name + ' anhören'); k.append(b); } z.append(k); return z; };
    const ges = zeile('Gesamt'); ges.append(schieber('gesamt', 'Gesamtlautstärke', 'Lautstärke'), schieber('hall', 'Hall der Weite', 'Hall')); el.append(ges);
    for (const [t, a, b] of GRUPPEN) { el.append(E('h2', '', t)); for (let i = a; i < b; i++) { const [name, formel, h] = KLAENGE[i], z = zeile(name, formel, i); z.append(schieber('l' + i, name + ' Lautstärke', 'Lautstärke')); if (h) z.append(schieber('o' + i, name + ' Häufigkeit', 'Häufigkeit')); if (!i) z.append(schieber('laenge', 'Schnee Länge', 'Länge')); el.append(z); } }
    el.append(E('h2', '', 'Gestalt und Licht')); for (const [k, name, formel, li, re] of FORMEN) { const z = zeile(name, formel); z.append(schieber(k, name, li, re)); el.append(z); }
    document.body.append(el); this.zeigen(); void el.offsetWidth;
  }
  setzen(k, v) {
    if (k === 'nadel') this.fold.nt = v / 50 - 1; else if (k === 'facet') this.fold.ft = v / 100; else { this.w[k] = v; this.anwenden(); clearTimeout(this.t); this.t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(this.w)); } catch { /* ohne Speicher */ } }, 250); } this.zeigen(k);
  }
  zeigen(nur) { for (const k in this.i) { if (nur && k !== nur) continue; const [i, o] = this.i[k], v = k === 'nadel' ? (this.fold.nt + 1) * 50 : k === 'facet' ? this.fold.ft * 100 : this.wert(k); i.value = v; i.style.setProperty('--v', v + '%'); if (o) o.textContent = Math.round(v); } }
  zurueck() { this.w = {}; try { localStorage.removeItem(KEY); } catch { /* ohne Speicher */ } clearTimeout(this.t); this.fold.nt = 0; this.fold.ft = .42; this.anwenden(); this.zeigen(); }
  schalten(auf = !this.offen) { if (!this.el) { if (!auf) return; this.bauen(); } this.offen = auf; this.el.classList.toggle('auf', auf); if (auf) { this.sound.unlock(); this.zeigen(); } else document.activeElement?.blur?.(); }
  // Nadel und Facetten formt auch der Zeiger beim Rollen: das offene Pult zeigt es mit
  folgen(dt) { if (!this.offen || (this.n = (this.n || 0) + dt) < .2) return; this.n = 0; for (const k of ['nadel', 'facet']) if (document.activeElement !== this.i[k][0]) this.zeigen(k); }
  vollbild() { const d = document, r = d.documentElement; const p = d.fullscreenElement || d.webkitFullscreenElement ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : (r.requestFullscreen || r.webkitRequestFullscreen)?.call(r, { navigationUI: 'hide' }); p?.catch?.(() => {}); }
}
