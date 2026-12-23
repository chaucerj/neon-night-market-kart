// audio.js — every sound is synthesized with WebAudio: engine hum, pickup
// chime, chili boost whoosh, soap slip, crash thud, countdown and fanfare.
// Nothing starts until the first user gesture (browser autoplay rules).

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    // Looping two-oscillator engine, pitch follows the player's speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.engineSub = sub;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  engine(speedRatio, racing) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 62 + Math.abs(speedRatio) * 190;
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineSub.frequency.setTargetAtTime(freq * 0.5 + 2, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.045 : 0.012, t, 0.12);
  }

  tone(freq, dur, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { gain = 0.14, from = 400, to = 2400, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(g); g.connect(this.master);
    src.start(t0);
  }

  pickup() { this.tone(880, 0.09, { type: 'triangle' }); this.tone(1318, 0.14, { type: 'triangle', delay: 0.07 }); }
  boost() { this.noise(0.55, { gain: 0.16, from: 500, to: 3200 }); this.tone(220, 0.5, { type: 'sawtooth', gain: 0.05, slideTo: 660 }); }
  shield() { this.tone(520, 0.3, { type: 'sine', gain: 0.12, slideTo: 1040 }); }
  dropSoap() { this.tone(700, 0.18, { type: 'sine', gain: 0.1, slideTo: 240 }); }
  slip() { this.tone(1200, 0.45, { type: 'sine', gain: 0.14, slideTo: 300 }); }
  crash() { this.noise(0.16, { gain: 0.2, from: 900, to: 140 }); this.tone(90, 0.18, { type: 'sine', gain: 0.2, slideTo: 45 }); }
  driftBoost() { this.noise(0.4, { gain: 0.12, from: 800, to: 2600 }); }
  countBeep(final) { this.tone(final ? 1046 : 587, final ? 0.5 : 0.22, { type: 'square', gain: 0.1 }); }
  lap() { this.tone(784, 0.12, { type: 'triangle' }); this.tone(1046, 0.2, { type: 'triangle', delay: 0.1 }); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.34, { type: 'triangle', gain: 0.16, delay: i * 0.14 }));
  }
}
