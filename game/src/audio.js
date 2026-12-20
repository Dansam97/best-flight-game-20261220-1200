// audio.js — every sound synthesized with WebAudio: a puttering radial engine,
// slipstream wind, postal-ring chimes, scrapes and a small landing fanfare.
// No audio files, nothing loaded; the context starts on the first user gesture.

export class MailAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    this.master = master;

    // Radial engine: two detuned saws through a lowpass, putter from an LFO.
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420; filter.Q.value = 2.2;
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.0;
    filter.connect(this.engineGain); this.engineGain.connect(master);
    this.engineOsc = [];
    for (const detune of [0, 7, -5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth'; osc.frequency.value = 58; osc.detune.value = detune;
      osc.connect(filter); osc.start();
      this.engineOsc.push(osc);
    }
    const putter = ctx.createOscillator();
    putter.type = 'square'; putter.frequency.value = 13;
    const putterGain = ctx.createGain(); putterGain.gain.value = 90;
    putter.connect(putterGain); putterGain.connect(filter.frequency); putter.start();

    // Slipstream: looped filtered noise, gain follows airspeed.
    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 780; windFilter.Q.value = 0.55;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0.0;
    noise.connect(windFilter); windFilter.connect(this.windGain);
    this.windGain.connect(master);
    noise.start();
  }

  // Called every frame while flying: engine note tracks throttle, wind tracks speed.
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted ? 1 : 0;
    const rpm = 52 + throttle * 86;
    for (const osc of this.engineOsc) osc.frequency.setTargetAtTime(rpm, t, 0.09);
    this.engineGain.gain.setTargetAtTime(on * (0.028 + throttle * 0.075), t, 0.12);
    this.windGain.gain.setTargetAtTime(on * Math.min(0.11, speed / 900), t, 0.18);
  }

  tone(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(at); osc.stop(at + dur + 0.05);
  }

  play(event) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (event === 'ring') { this.tone(880, now, 0.5); this.tone(1318, now + 0.09, 0.65); }
    else if (event === 'bullseye') {
      [880, 1108, 1318, 1760].forEach((f, i) => this.tone(f, now + i * 0.08, 0.7, 'triangle', 0.18));
    } else if (event === 'miss') { this.tone(233, now, 0.4, 'triangle', 0.1); }
    else if (event === 'dry') { this.tone(392, now, 0.3, 'square', 0.06); this.tone(392, now + 0.35, 0.3, 'square', 0.06); }
    else if (event === 'scrape' || event === 'crashed') {
      this.tone(74, now, 0.8, 'sawtooth', 0.22); this.tone(49, now + 0.05, 1.0, 'triangle', 0.2);
    } else if (event === 'landed') {
      [523, 659, 784, 1046].forEach((f, i) => this.tone(f, now + i * 0.14, 0.85, 'triangle', 0.17));
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.9;
    return this.muted;
  }
}
