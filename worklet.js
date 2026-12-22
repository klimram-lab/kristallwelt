// AudioWorklet: reicht Ereignisse an den C++-Kern weiter, sonst nichts.
class Kristall extends AudioWorkletProcessor {
  constructor(o) {
    super(); this.q = []; this.x = null;
    const x = new WebAssembly.Instance(new WebAssembly.Module(o.processorOptions.wasm), {}).exports;
    if (x._initialize) x._initialize();
    x.k_init(sampleRate); this.x = x; this.buf = x.memory.buffer; this.map();
    this.port.onmessage = e => { const m = e.data; if (m.pitch !== undefined) x.k_pitch(m.pitch); else if (m.gain !== undefined) x.k_gain(m.gain); else for (const v of m) { this.a.set(v.a); x.k_event(v.t, v.b, v.o, 0); } };
  }
  map() { const m = this.x.memory.buffer; this.a = new Float32Array(m, this.x.k_args(), 16); this.out = new Float32Array(m, this.x.k_out(), 256); }
  process(_, [o]) {
    const n = o[0].length; let done = 0;
    while (done < n) { const k = Math.min(128, n - done); this.x.k_process(k); o[0].set(this.out.subarray(0, k), done); if (o[1]) o[1].set(this.out.subarray(128, 128 + k), done); done += k; }
    return true;
  }
}
registerProcessor('kristall', Kristall);
