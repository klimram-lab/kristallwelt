// Bruecke zum Klangkern. Startet mit der ersten Beruehrung (Browser-Regel).
export class Sound {
  constructor(load) { this.load = load; this.p = new Float32Array([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1]); this.e = []; this.on = false; }
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; if (navigator.audioSession) navigator.audioSession.type = 'playback';
    this.ctx = new AC({ latencyHint: 'interactive' }); this.ctx.resume(); this.start().catch(e => { this.error = String(e); console.warn('Klang', e); });
  }
  async start() {
    const { wasm, worklet } = await this.load(), ctx = this.ctx, blob = () => URL.createObjectURL(new Blob([worklet.code], { type: 'text/javascript' })); let ok = false;
    if (ctx.audioWorklet) for (const u of [worklet.url, blob()]) { if (!u || ok) continue; try { await ctx.audioWorklet.addModule(u); ok = true; } catch (e) { this.error = String(e); } }
    if (!ok) return this.fallback(wasm);
    let sab = null; if (self.crossOriginIsolated && self.SharedArrayBuffer) { sab = new SharedArrayBuffer(16 + 4 * (14 + 64 * 5)); this.h = new Int32Array(sab, 0, 4); this.f = new Float32Array(sab, 16); this.w = 0; }
    const n = this.node = new AudioWorkletNode(ctx, 'knister', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { wasm, sab } }); n.connect(ctx.destination);
    this.send = sab ? () => { this.f.set(this.p); for (const q of this.e) { this.f.set(q, 14 + (this.w & 63) * 5); this.w++; } Atomics.store(this.h, 0, this.w); this.e.length = 0; } : () => { n.port.postMessage({ p: this.p, e: this.e }); this.e = []; }; this.shared = !!sab; this.on = true;
  }
  async fallback(wasm) { // ohne AudioWorklet (Datei direkt geoeffnet): derselbe Kern im Hauptthread
    const x = (await WebAssembly.instantiate(wasm, {})).instance.exports; x.k_init(this.ctx.sampleRate); const P = new Float32Array(x.memory.buffer, x.k_params(), 14), O = new Float32Array(x.memory.buffer, x.k_out(), 256), n = this.node = this.ctx.createScriptProcessor(1024, 0, 2);
    n.onaudioprocess = e => { const L = e.outputBuffer.getChannelData(0), R = e.outputBuffer.getChannelData(1); for (let i = 0; i < 1024; i += 128) { x.k_process(128); L.set(O.subarray(0, 128), i); R.set(O.subarray(128), i); } }; n.connect(this.ctx.destination);
    this.send = () => { P.set(this.p); for (const [k, a, b, c, d] of this.e) k === 2 ? x.k_fracture(a, b, c, d) : x.k_crossing(k, a, b, c, d); this.e.length = 0; }; this.on = true;
  }
  crossing(closing, p, e) { if (this.on && this.e.length < 24) this.e.push([closing ? 1 : 0, p[0], p[1], p[2], e]); }
  fracture(p, e) { if (this.on) this.e.push([2, p[0], p[1], p[2], e]); }
  params(v, t, d, c, m, vx = 0, vy = 0, ev = 0, dep = 0, spin = 0, side = 1) { this.p.set([v, t, d, c, m[0], m[1], m[2], 1, vx, vy, ev, dep, spin, side]); }
  flush() { if (this.on) this.send(); }
}
