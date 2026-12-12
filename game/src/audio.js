// audio.js — every sound in Emberwick Labyrinth is synthesized with WebAudio:
// soft footsteps, a wall thud you can feel, key chimes, the portal unlocking,
// a small win fanfare and a low ambient drone under it all. No audio files.

export class MazeAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambientStarted = false;
  }

  /** Create/resume the context. Must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.startAmbient();
  }

  /** A slow, low drone with a breathing filter — the labyrinth humming. */
  startAmbient() {
    if (!this.ctx || this.ambientStarted) return;
    this.ambientStarted = true;
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.value = 0.028;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 220;
    for (const freq of [55, 82.5, 110.3]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();
    filter.connect(gain);
    gain.connect(this.master);
  }

  /** One short enveloped tone. */
  tone(freq, { type = 'sine', dur = 0.15, vol = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** Filtered noise burst — footsteps, thuds, chalk scratches. */
  noise({ dur = 0.08, vol = 0.12, freq = 600, q = 0.8, delay = 0 } = {}) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t0);
  }

  footstep(sprinting, inMud) {
    this.noise({
      dur: inMud ? 0.14 : 0.06,
      vol: sprinting ? 0.1 : 0.06,
      freq: inMud ? 240 : 520 + Math.random() * 160,
    });
  }

  wallThud() {
    this.noise({ dur: 0.11, vol: 0.16, freq: 130, q: 1.4 });
    this.tone(68, { type: 'sine', dur: 0.12, vol: 0.14, slideTo: 48 });
  }

  chalkMark() {
    this.noise({ dur: 0.09, vol: 0.08, freq: 2400, q: 2 });
  }

  pickupKey() {
    this.tone(1318, { type: 'triangle', dur: 0.16, vol: 0.18 });
    this.tone(1760, { type: 'triangle', dur: 0.24, vol: 0.16, delay: 0.09 });
    this.tone(2637, { type: 'sine', dur: 0.3, vol: 0.08, delay: 0.18 });
  }

  pickupOil() {
    this.tone(520, { type: 'sine', dur: 0.2, vol: 0.14, slideTo: 880 });
    this.noise({ dur: 0.16, vol: 0.05, freq: 900 });
  }

  portalUnlocked() {
    for (const [i, freq] of [392, 587, 784, 1175].entries()) {
      this.tone(freq, { type: 'triangle', dur: 0.42, vol: 0.15, delay: i * 0.11 });
    }
    this.noise({ dur: 0.7, vol: 0.04, freq: 1600, q: 0.5 });
  }

  portalLocked() {
    this.tone(196, { type: 'square', dur: 0.14, vol: 0.05 });
    this.tone(147, { type: 'square', dur: 0.2, vol: 0.05, delay: 0.13 });
  }

  levelComplete() {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((freq, i) => {
      this.tone(freq, { type: 'triangle', dur: 0.34, vol: 0.17, delay: i * 0.13 });
      this.tone(freq / 2, { type: 'sine', dur: 0.34, vol: 0.08, delay: i * 0.13 });
    });
  }

  uiClick() {
    this.tone(740, { type: 'triangle', dur: 0.07, vol: 0.1 });
  }
}
