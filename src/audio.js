// Todo o som é sintetizado. O zumbido de cada drone é espacializado (HRTF):
// com fones dá para ouvir de que lado ele vem.
const BUZZ = { kamikaze: 210, gunner: 150, heavy: 82, boss: 48 };

export class Sound {
  constructor() { this.buzz = new Map(); }

  /** Chamar dentro do toque do usuário. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.out = c.createDynamicsCompressor();
      this.master = c.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.out).connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    this.ctx.resume();
  }

  suspend() { this.ctx?.suspend(); }

  panner(p) {
    const n = this.ctx.createPanner();
    n.panningModel = 'HRTF';
    n.distanceModel = 'inverse';
    n.refDistance = 3;
    n.rolloffFactor = 1.3;
    this.place(n, p);
    n.connect(this.master);
    return n;
  }

  place(n, p) {
    if (n.positionX) {
      n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z;
    } else n.setPosition(p.x, p.y, p.z);
  }

  listener(f, u) {
    const l = this.ctx?.listener;
    if (!l) return;
    if (l.forwardX) {
      l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z;
      l.upX.value = u.x; l.upY.value = u.y; l.upZ.value = u.z;
    } else l.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
  }

  /** drones: [{id, type, pos, dist, diving}] */
  syncBuzz(drones) {
    if (!this.ctx) return;
    const live = new Set();
    for (const d of drones) {
      live.add(d.id);
      let b = this.buzz.get(d.id);
      if (!b) {
        const c = this.ctx, gain = c.createGain(), filter = c.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1500;
        gain.gain.setValueAtTime(0, c.currentTime);
        gain.gain.linearRampToValueAtTime(0.16, c.currentTime + 0.8);
        const pan = this.panner(d.pos);
        filter.connect(gain).connect(pan);
        const osc = [1, 1.013, 2.02].map((k) => {
          const o = c.createOscillator();
          o.type = 'sawtooth';
          o.connect(filter);
          o.start();
          return { o, k };
        });
        this.buzz.set(d.id, (b = { pan, osc, gain }));
      }
      this.place(b.pan, d.pos);
      const pitch = BUZZ[d.type] * (d.diving ? 1.6 : 1 + 1.5 / Math.max(d.dist, 3)) * (1 + Math.sin(d.age * 7) * 0.02);
      for (const { o, k } of b.osc) o.frequency.setTargetAtTime(pitch * k, this.ctx.currentTime, 0.05);
    }
    for (const [id, b] of this.buzz) {
      if (live.has(id)) continue;
      for (const { o } of b.osc) o.stop();
      b.pan.disconnect();
      this.buzz.delete(id);
    }
  }

  tone(from, to, time, { type = 'square', gain = 0.12, at = 0, pos } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + time);
    const pan = pos && this.panner(pos);
    o.connect(g).connect(pan || this.master);
    o.start(t);
    o.stop(t + time);
    o.onended = () => { g.disconnect(); pan?.disconnect(); };
  }

  burst(time, cutoff, gain, pos) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(60, t + time);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + time);
    const pan = pos && this.panner(pos);
    s.connect(f).connect(g).connect(pan || this.master);
    s.start(t);
    s.stop(t + time);
    s.onended = () => { g.disconnect(); pan?.disconnect(); };
  }

  shot() { this.tone(900, 140, 0.09, { type: 'sawtooth', gain: 0.1 }); this.burst(0.06, 5000, 0.12); }
  hit(pos) { this.tone(1500, 700, 0.06, { gain: 0.35, pos }); }
  boom(pos, big) { this.burst(big ? 1.3 : 0.7, big ? 1800 : 3000, big ? 3 : 2, pos); this.tone(130, 32, big ? 0.8 : 0.4, { type: 'sine', gain: 0.9, pos }); }
  hurt() { this.burst(0.35, 900, 0.8); this.tone(180, 45, 0.35, { type: 'sawtooth', gain: 0.25 }); }
  charge(pos) { this.tone(300, 1700, 0.85, { type: 'triangle', gain: 0.8, pos }); }
  bolt(pos) { this.tone(1100, 180, 0.25, { type: 'sawtooth', gain: 0.6, pos }); }
  dive(pos) { for (let i = 0; i < 3; i++) this.tone(1250, 1200, 0.07, { gain: 0.6, at: i * 0.11, pos }); }
  warn() { this.tone(980, 980, 0.07, { gain: 0.16 }); this.tone(1300, 1300, 0.09, { gain: 0.16, at: 0.08 }); }
  dodge(perfect) { this.burst(0.3, 2600, 0.5); if (perfect) this.tone(700, 1600, 0.25, { type: 'triangle', gain: 0.25 }); }
  armor(pos) { this.tone(2600, 2100, 0.05, { type: 'triangle', gain: 0.4, pos }); }
  shield() { this.tone(500, 1200, 0.2, { type: 'sine', gain: 0.3 }); }
  beam(pos) { this.tone(1500, 70, 0.6, { type: 'sawtooth', gain: 1, pos }); }
  boss() { [110, 104, 98, 82].forEach((f, i) => this.tone(f, f * 0.97, 0.35, { type: 'sawtooth', gain: 0.25, at: i * 0.32 })); }
  pick() { this.tone(520, 1040, 0.15, { type: 'triangle', gain: 0.25 }); }
  overheat() { this.tone(500, 90, 0.5, { gain: 0.12 }); }
  emp() { this.tone(60, 1800, 0.18, { type: 'sine', gain: 0.4 }); this.burst(1, 7000, 0.6); }
  ready() { [660, 880, 1320].forEach((f, i) => this.tone(f, f, 0.12, { type: 'triangle', gain: 0.2, at: i * 0.09 })); }
  wave() { [220, 220, 330].forEach((f, i) => this.tone(f, f, 0.16, { type: 'sawtooth', gain: 0.12, at: i * 0.2 })); }
  over() { this.tone(300, 40, 1.4, { type: 'sawtooth', gain: 0.25 }); }
}
