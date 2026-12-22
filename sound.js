// Bruecke zum Klangkern. Startet erst mit der ersten Beruehrung (Browser-Regel).
export class Sound {
  constructor(load) { this.load = load; this.q = []; this.state = new Map(); this.on = false; }
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    this.ctx = new AC({ latencyHint: 'interactive' }); this.ctx.resume(); this.start().catch(e => { this.error = String(e); console.warn('Klang', e); });
  }
  async start() {
    const { wasm, worklet } = await this.load(), ctx = this.ctx;
    const blob = () => URL.createObjectURL(new Blob([worklet.code], { type: 'text/javascript' }));
    let ok = false; if (ctx.audioWorklet) for (const u of [worklet.url, worklet.code && blob()]) { if (!u || ok) continue; try { await ctx.audioWorklet.addModule(u); ok = true; } catch (e) { this.error = String(e); } }
    if (!ok) return this.fallback(wasm);
    const n = new AudioWorkletNode(ctx, 'kristall', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { wasm } });
    n.onprocessorerror = () => { console.warn('Klangkern angehalten'); }; n.connect(ctx.destination); this.node = n; this.ready(m => n.port.postMessage(m));
  }
  async fallback(wasm) { // ohne AudioWorklet: derselbe Kern im Hauptthread
    const x = (await WebAssembly.instantiate(wasm, {})).instance.exports; if (x._initialize) x._initialize(); x.k_init(this.ctx.sampleRate);
    const a = new Float32Array(x.memory.buffer, x.k_args(), 16), o = new Float32Array(x.memory.buffer, x.k_out(), 256), n = this.ctx.createScriptProcessor(1024, 0, 2);
    n.onaudioprocess = e => { const L = e.outputBuffer.getChannelData(0), R = e.outputBuffer.getChannelData(1); for (let i = 0; i < 1024; i += 128) { x.k_process(128); L.set(o.subarray(0, 128), i); R.set(o.subarray(128), i); } };
    n.connect(this.ctx.destination); this.node = n; this.ready(m => { if (Array.isArray(m)) for (const v of m) { a.set(v.a); x.k_event(v.t, v.b, v.o, 0); } });
  }
  ready(send) { this.send = send; this.on = true; const s = [...this.state.values()]; if (s.length) send(s); this.q.length = 0; }
  emit(e) {
    const m = { t: e.type, b: e.body, o: e.other ?? -1, a: [e.material ?? 1, e.shape ?? 0, e.length ?? 0, e.radius ?? 0, e.mount ?? 1, e.damp ?? 0, e.x ?? 0, e.y ?? 0, e.z ?? 0, e.at ?? .8, e.impulse ?? 0, e.speed ?? 0, e.force ?? 0, e.value ?? 0, 0, 0] };
    if (e.type === 0) this.state.set(e.body, m); else if (e.type === 1) this.state.delete(e.body);
    if (this.on) this.q.push(m);
  }
  flush() { if (this.on && this.q.length) { this.send(this.q.splice(0)); } }
}
