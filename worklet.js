// AudioWorklet: reicht Parameterstrom und Ereignisse an den C++-Kern weiter.
// Mit SharedArrayBuffer ohne Umweg und ohne Speicheranforderung, sonst ueber Nachrichten.
class Knister extends AudioWorkletProcessor {
  constructor(o) {
    super(); const p = o.processorOptions, N = this.N = p.np, x = this.x = new WebAssembly.Instance(new WebAssembly.Module(p.wasm), {}).exports; x.k_init(sampleRate);
    this.P = new Float32Array(x.memory.buffer, x.k_params(), N); this.O = new Float32Array(x.memory.buffer, x.k_out(), 256); this.L = this.O.subarray(0, 128); this.R = this.O.subarray(128);
    if (p.sab) { this.f = new Float32Array(p.sab, 16); this.h = new Int32Array(p.sab, 0, 4); this.r = 0; }
    this.port.onmessage = e => { const m = e.data; this.P.set(m.p); for (const q of m.e) this.ev(q[0], q[1], q[2], q[3], q[4]); };
  }
  ev(k, a, b, c, e) { if (k === 3) this.x.k_probe(a); else if (k === 2) this.x.k_fracture(a, b, c, e); else this.x.k_crossing(k, a, b, c, e); }
  process(_, [o]) {
    if (this.h) { for (let i = 0; i < this.N; i++) this.P[i] = this.f[i]; const w = Atomics.load(this.h, 0); if (w - this.r > 60) this.r = w - 60; while (this.r < w) { const i = this.N + (this.r++ & 63) * 5, f = this.f; this.ev(f[i], f[i + 1], f[i + 2], f[i + 3], f[i + 4]); } }
    if (o[0].length !== 128) return true;
    this.x.k_process(128); o[0].set(this.L); if (o[1]) o[1].set(this.R); return true;
  }
}
registerProcessor('knister', Knister);
