// Procedural WebAudio soundscape: a dusk drone, a room reverb, and one glass
// "chime" per finished exhibit. No audio files — everything is synthesised.

export class MuseumAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.dry = null;
    this.wet = null;
    this.ambient = [];
    this.muted = false;
    this.started = false;
  }

  get available() { return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext); }

  init() {
    if (this.ctx || !this.available) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.6;
    this.master.connect(ctx.destination);

    // reverb from a synthesised decaying-noise impulse
    const conv = ctx.createConvolver();
    conv.buffer = this._impulse(3.2, 2.6);
    this.wet = ctx.createGain(); this.wet.gain.value = 0.42;
    this.wet.connect(conv); conv.connect(this.master);

    this.dry = ctx.createGain(); this.dry.gain.value = 1.0;
    this.dry.connect(this.master);
    this.dry.connect(this.wet);

    this._startAmbient();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  _impulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const white = Math.random() * 2 - 1;
        lp += 0.35 * (white - lp);              // gently darken the tail
        d[i] = lp * Math.pow(1 - t, decay) * (1 - 0.35 * Math.exp(-i / (rate * 0.012)));
      }
    }
    return buf;
  }

  _startAmbient() {
    const ctx = this.ctx, t0 = ctx.currentTime;
    const bus = ctx.createGain(); bus.gain.value = 0.0;
    bus.gain.linearRampToValueAtTime(0.5, t0 + 5.0);  // slow fade in
    bus.connect(this.dry);

    // low dusk drone: root + fifth, slightly detuned, filtered
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 340; filter.Q.value = 0.4;
    filter.connect(bus);
    const notes = [[55.0, 0.11], [82.41, 0.075], [110.0, 0.03], [164.81, 0.022]];
    for (const [f, g] of notes) {
      for (const det of [-3.5, 3.5]) {
        const o = ctx.createOscillator();
        o.type = 'sine'; o.frequency.value = f; o.detune.value = det;
        const gn = ctx.createGain(); gn.gain.value = g * 0.5;
        o.connect(gn); gn.connect(filter);
        o.start();
        this.ambient.push(o);
      }
    }
    // breath of air — filtered noise
    const noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 4), ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = noiseBuf; noise.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 520; nf.Q.value = 0.5;
    const ng = ctx.createGain(); ng.gain.value = 0.016;
    noise.connect(nf); nf.connect(ng); ng.connect(bus);
    noise.start();

    // slow LFO on the drone filter so the room "breathes"
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 110;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency); lfo.start();
    this.ambient.push(lfo, noise);
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.6, t + 0.25);
    }
  }

  /** a glass-bell chime: the note + its fifth + an octave shimmer */
  chime(note = 523.25, kind = 'warm') {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const bright = kind === 'glass' ? 1.5 : kind === 'gold' ? 1.25 : 1.0;
    const partials = [[1, 0.42], [1.5, 0.2], [2.0, 0.2], [3.01, 0.09 * bright], [4.2, 0.05 * bright]];
    partials.forEach(([mult, gain], i) => {
      const o = ctx.createOscillator();
      o.type = i >= 3 ? 'sine' : 'triangle';
      o.frequency.value = note * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * 0.5, t + 0.02 + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4 - i * 0.25);
      o.connect(g); g.connect(this.dry);
      o.start(t + i * 0.045); o.stop(t + 3.6);
    });
  }

  /** soft low note when the visitor chooses to leave something almost */
  almost(note = 261.63) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = note * 0.5;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = note * 0.5 * 1.5;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 480;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(this.dry);
    o.start(t); o2.start(t); o.stop(t + 2.1); o2.stop(t + 2.1);
  }

  /** a pen-on-bronze tick when a visitor engraves a line */
  engrave() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1800 + i * 420;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.03, t + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.05 + 0.06);
      o.connect(g); g.connect(this.dry); o.start(t + i * 0.05); o.stop(t + i * 0.05 + 0.08);
    }
  }

  /** resolved major chord when every exhibit is finished */
  resolveChord() {
    if (!this.ctx) return;
    [261.63, 329.63, 392.0, 493.88, 523.25].forEach((f, i) => setTimeout(() => this.chime(f, 'glass'), i * 130));
  }

  /** a long, deep, unresolved tone for the "almost" ending */
  unresolved() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [73.42, 110.0, 146.83].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.2);
      g.gain.exponentialRampToValueAtTime(0.14, t + i * 0.2 + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 5.5);
      o.connect(g); g.connect(this.dry); o.start(t + i * 0.2); o.stop(t + 5.9);
    });
  }
}
