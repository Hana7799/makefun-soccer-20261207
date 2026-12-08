// All sound is synthesised with WebAudio — no audio files, no network.
// Whistle, kicks, post clang, crowd bed that swells on attacks, goal roar,
// the metro train rumble that warns of a train-wind gust, rain hiss, UI blips.
export class SoundEngine {
  constructor() { this.ctx = null; this.muted = false; this.crowdGain = null; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startCrowdBed();
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.5; }
  noiseBuffer(seconds = 2) {
    const n = this.ctx.sampleRate * seconds, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    return buf;
  }
  startCrowdBed() {
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer(3); src.loop = true;
    const filt = this.ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 520; filt.Q.value = 0.4;
    this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = 0.05;
    src.connect(filt).connect(this.crowdGain).connect(this.master); src.start();
  }
  crowdExcitement(level) { // 0 calm .. 1 roaring, smoothed by the gain ramp
    if (!this.crowdGain) return;
    this.crowdGain.gain.setTargetAtTime(0.04 + level * 0.16, this.ctx.currentTime, 0.4);
  }
  tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noiseBurst(dur, freq, gain = 0.25, type = 'lowpass', delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay, src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(Math.max(0.3, dur));
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t + dur + 0.02);
  }
  whistle(times = 1) { for (let i = 0; i < times; i++) {
    this.tone(2350, 0.16, 'square', 0.05, 2250, i * 0.22);
    this.noiseBurst(0.16, 3200, 0.05, 'bandpass', i * 0.22); } }
  kick(power = 0.5) { this.tone(95, 0.12, 'sine', 0.12 + power * 0.25, 45);
    this.noiseBurst(0.06, 900, 0.06 + power * 0.1); }
  tackle() { this.noiseBurst(0.14, 500, 0.16); this.tone(70, 0.14, 'sine', 0.14, 40); }
  post() { this.tone(1244, 0.5, 'triangle', 0.16); this.tone(1866, 0.35, 'sine', 0.08); }
  save() { this.noiseBurst(0.1, 700, 0.14); this.crowdExcitement(0.8); }
  goal() { this.crowdExcitement(1); this.noiseBurst(1.6, 900, 0.3, 'bandpass');
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.12, null, i * 0.09)); }
  trainWarning() { this.tone(392, 0.22, 'sine', 0.09); this.tone(392, 0.22, 'sine', 0.09, null, 0.3); }
  trainPass() { this.noiseBurst(2.6, 240, 0.34); this.tone(58, 2.4, 'sine', 0.2, 44);
    for (let i = 0; i < 8; i++) this.noiseBurst(0.05, 1400, 0.05, 'bandpass', 0.2 + i * 0.28); }
  card() { this.whistle(2); }
  uiMove() { this.tone(660, 0.05, 'triangle', 0.06); }
  uiPick() { this.tone(880, 0.09, 'triangle', 0.09, 1180); }
  rainLoop(on) { if (!this.ctx) return;
    if (on && !this.rainSrc) { const s = this.ctx.createBufferSource();
      s.buffer = this.noiseBuffer(2); s.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800;
      const g = this.ctx.createGain(); g.gain.value = 0.025;
      s.connect(f).connect(g).connect(this.master); s.start(); this.rainSrc = s; }
    if (!on && this.rainSrc) { try { this.rainSrc.stop(); } catch {} this.rainSrc = null; } }
}
