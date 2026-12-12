// Everything you hear is synthesised at runtime. No audio files, no network.

export class Audio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.master = null;
    this.amb = null;
    this.humOscs = [];
    this.airSrc = null;
    this.over = false;
    this.finished = false;
  }

  start() {
    if (this.ctx) {
      this.ctx.resume?.();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);
    this.amb = ctx.createGain();
    this.amb.connect(this.master);
    this.noise = this.makeNoise(2.2);
    this.ambientHum();
    this.ambientAir();
    this.ready = true;
    ctx.resume?.().catch?.(() => {});
  }

  makeNoise(seconds) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  ambientHum() {
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = 0.055;
    bus.connect(this.amb);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    lp.connect(bus);
    const oscs = [];
    for (const [f, g, type] of [[54, 0.55, 'sawtooth'], [81, 0.3, 'sawtooth'], [109, 0.16, 'triangle']]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(lp);
      o.start();
      oscs.push(o);
    }
    // slow breathing of the hull
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain).connect(bus.gain);
    lfo.start();
    oscs.push(lfo);
    this.humBus = bus;
    this.humOscs = oscs;
  }

  ambientAir() {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620;
    bp.Q.value = 0.5;
    const g = ctx.createGain();
    g.gain.value = 0.016;
    src.connect(bp).connect(g).connect(this.amb);
    src.start();
    this.airFilter = bp;
    this.airSrc = src;
    this.airGain = g;
  }

  // ---------- primitives ----------
  tone(freq, dur, { type = 'sine', gain = 0.1, to = null, delay = 0 } = {}) {
    if (!this.ready || this.over) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  burst(dur, { freq = 1200, q = 1, gain = 0.12, type = 'bandpass', to = null, delay = 0 } = {}) {
    if (!this.ready || this.over) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(60, to), t0 + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  // ---------- cues ----------
  step(run = false) {
    this.burst(run ? 0.09 : 0.07, { freq: 340 + Math.random() * 160, q: 0.9, gain: run ? 0.09 : 0.05, type: 'lowpass' });
    this.tone(78 + Math.random() * 14, 0.07, { gain: 0.035, to: 50 });
  }

  jump() {
    this.burst(0.14, { freq: 700, to: 300, gain: 0.05 });
  }

  land(hard) {
    this.burst(hard ? 0.22 : 0.13, { freq: hard ? 260 : 380, q: 0.7, gain: hard ? 0.14 : 0.07, type: 'lowpass' });
    this.tone(hard ? 62 : 80, 0.16, { gain: hard ? 0.12 : 0.05, to: 40 });
  }

  blip() {
    this.tone(1180, 0.06, { type: 'square', gain: 0.028 });
    this.tone(1560, 0.05, { type: 'square', gain: 0.016, delay: 0.045 });
  }

  servo(scale = 1) {
    this.burst(0.55, { freq: 420 * scale, to: 240 * scale, q: 1.2, gain: 0.05, type: 'bandpass' });
    this.tone(96 * scale, 0.45, { type: 'sawtooth', gain: 0.03, to: 150 * scale });
    this.burst(0.15, { freq: 1800, to: 900, q: 1.4, gain: 0.03, delay: 0.4 });
  }

  pickup() {
    this.tone(520, 0.09, { type: 'triangle', gain: 0.07, to: 780 });
    this.tone(1040, 0.12, { type: 'sine', gain: 0.045, delay: 0.07 });
  }

  // ---------- suit and hazards ----------
  suit() {
    this.tone(1480, 0.055, { type: 'square', gain: 0.03 });
    this.tone(1180, 0.07, { type: 'square', gain: 0.026, delay: 0.07 });
    this.tone(1560, 0.09, { type: 'square', gain: 0.018, delay: 0.15 });
  }

  hiss() {
    this.burst(0.5, { freq: 2400, to: 900, q: 0.8, gain: 0.045, type: 'highpass' });
  }

  zap() {
    this.burst(0.16, { freq: 3200, q: 0.6, gain: 0.08, type: 'highpass' });
    this.tone(120, 0.1, { type: 'sawtooth', gain: 0.045, to: 58 });
    this.tone(2400, 0.05, { type: 'square', gain: 0.018, delay: 0.04 });
  }

  hurt() {
    this.burst(0.22, { freq: 300, q: 0.6, gain: 0.09, type: 'lowpass' });
    this.tone(70, 0.24, { gain: 0.08, to: 42 });
  }

  steamBurst() {
    this.burst(1.7, { freq: 1800, to: 280, q: 0.5, gain: 0.13, type: 'bandpass' });
    this.tone(46, 1.3, { type: 'sawtooth', gain: 0.07, to: 30 });
  }

  chargeTick(health = true) {
    this.tone(health ? 660 : 880, 0.08, { type: 'triangle', gain: 0.028, to: health ? 820 : 1040 });
  }

  directive() {
    this.tone(360, 0.15, { type: 'square', gain: 0.032, to: 250 });
    this.tone(190, 0.24, { type: 'square', gain: 0.026, to: 120, delay: 0.16 });
  }

  failure() {
    this.tone(420, 1.6, { type: 'sawtooth', gain: 0.065, to: 44 });
    this.burst(1.2, { freq: 900, to: 120, q: 0.7, gain: 0.07, type: 'lowpass' });
    for (let i = 0; i < 3; i++) this.tone(760, 0.2, { type: 'square', gain: 0.035, delay: 0.2 + i * 0.5 });
  }

  power() {
    this.tone(60, 1.5, { type: 'sawtooth', gain: 0.06, to: 120 });
    this.burst(0.6, { freq: 300, to: 1800, gain: 0.05, q: 0.7, delay: 0.1 });
    this.tone(440, 0.16, { gain: 0.05, delay: 0.55 });
    this.tone(660, 0.22, { gain: 0.05, delay: 0.7 });
  }

  breaker() {
    this.burst(0.05, { freq: 2400, q: 1.6, gain: 0.12 });
    this.tone(88, 0.18, { gain: 0.1, to: 46 });
    this.tone(880, 0.09, { type: 'square', gain: 0.03, delay: 0.05 });
  }

  seal() {
    this.burst(0.9, { freq: 2600, to: 900, q: 1.2, gain: 0.09 });
    this.tone(150, 0.3, { gain: 0.05, delay: 0.6, to: 90 });
  }

  comms() {
    this.tone(1180, 0.07, { type: 'square', gain: 0.03 });
    this.tone(880, 0.07, { type: 'square', gain: 0.025, delay: 0.09 });
    this.tone(1480, 0.12, { type: 'sine', gain: 0.04, delay: 0.2 });
    this.burst(0.12, { freq: 2400, q: 1.4, gain: 0.03, delay: 0.2 });
  }

  // Crew dialogue is a short spoken bark rather than a beep: a few syllables of
  // formant-filtered noise over a pitched hum. The seed fixes the pitch per
  // crew member, so VOSS and BOLT do not sound like the same person.
  voice(seed = 0) {
    if (!this.ready || this.over) return;
    let s = (seed | 0) || 1;
    const rnd = () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      return s / 0x7fffffff;
    };
    const base = 92 + rnd() * 68;
    this.burst(0.035, { freq: 1900, q: 2.0, gain: 0.022 });
    const syllables = 2 + Math.floor(rnd() * 3);
    let t = 0.02;
    for (let i = 0; i < syllables; i++) {
      const dur = 0.085 + rnd() * 0.07;
      const f = base * (0.92 + rnd() * 0.2);
      this.tone(f, dur, { type: 'sawtooth', gain: 0.03, to: f * (0.88 + rnd() * 0.16), delay: t });
      this.burst(dur * 0.9, { freq: 620 + rnd() * 820, q: 2.4, gain: 0.026, type: 'bandpass', delay: t });
      t += dur + 0.025 + rnd() * 0.05;
    }
  }

  clamp() {
    this.burst(0.45, { freq: 190, q: 0.7, gain: 0.14, type: 'lowpass' });
    this.tone(52, 0.55, { gain: 0.12, to: 34 });
    this.burst(0.3, { freq: 900, to: 300, q: 1.1, gain: 0.06, delay: 0.5 });
    this.tone(660, 0.1, { type: 'square', gain: 0.02, delay: 0.8 });
  }

  airlock() {
    this.tone(48, 2.4, { type: 'sawtooth', gain: 0.09, to: 34 });
    this.burst(2.2, { freq: 160, q: 0.6, gain: 0.1, type: 'lowpass' });
    for (let i = 0; i < 4; i++) this.tone(320, 0.3, { type: 'square', gain: 0.02, delay: 0.4 + i * 0.5 });
  }

  alarm() {
    for (let i = 0; i < 4; i++) {
      this.tone(760, 0.24, { type: 'square', gain: 0.045, delay: i * 0.42 });
      this.tone(560, 0.24, { type: 'square', gain: 0.04, delay: i * 0.42 + 0.21 });
    }
  }

  complete() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.tone(n, 0.5, { type: 'triangle', gain: 0.055, delay: i * 0.13 }));
  }

  bump(impact) {
    const g = Math.min(0.18, 0.04 + impact * 0.014);
    this.burst(0.24, { freq: 190, q: 0.6, gain: g, type: 'lowpass' });
    this.tone(48, 0.3, { gain: g * 0.7, to: 32 });
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.05);
  }

  setPaused(paused) {
    if (!this.ctx) return;
    if (paused) this.ctx.suspend?.();
    else this.ctx.resume?.().catch?.(() => {});
  }

  // Mission over: fade the deck ambience out and stop gameplay cues.
  finish() {
    if (this.finished) return;
    this.finished = true;
    this.over = true;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.amb?.gain.cancelScheduledValues(t);
    this.amb?.gain.setTargetAtTime(0.0001, t, 0.35);
    clearTimeout(this.stopTimer);
    this.stopTimer = setTimeout(() => {
      for (const o of this.humOscs) { try { o.stop(); } catch {} }
      try { this.airSrc?.stop(); } catch {}
    }, 1600);
  }
}
