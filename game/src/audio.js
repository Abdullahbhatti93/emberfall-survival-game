// All sound is synthesized with WebAudio — no audio files, no network.
// The context starts on the first user gesture, as browsers require.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.35;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.35;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol = 0.4, low = 400) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
  }

  // One named effect per game event.
  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'chop': this.noise(0.09, 0.5, 900); this.tone(140, 0.08, 'triangle', 0.4, 70); break;
      case 'swing': this.noise(0.12, 0.2, 1800); break;
      case 'gather': this.tone(660, 0.09, 'sine', 0.4); this.tone(880, 0.12, 'sine', 0.35); break;
      case 'pickup': this.tone(520, 0.08, 'sine', 0.4, 780); break;
      case 'craft': this.tone(392, 0.1, 'triangle', 0.45); this.tone(523, 0.14, 'triangle', 0.45); this.tone(659, 0.18, 'triangle', 0.4); break;
      case 'deny': this.tone(180, 0.16, 'square', 0.25, 120); break;
      case 'eat': this.tone(300, 0.1, 'sine', 0.4, 420); this.tone(340, 0.1, 'sine', 0.35, 460); break;
      case 'hit': this.noise(0.1, 0.5, 700); this.tone(220, 0.1, 'sawtooth', 0.3, 110); break;
      case 'hurt': this.tone(200, 0.25, 'sawtooth', 0.5, 70); this.noise(0.2, 0.35, 500); break;
      case 'slay': this.tone(523, 0.12, 'triangle', 0.45); this.tone(392, 0.16, 'triangle', 0.45); this.tone(311, 0.22, 'triangle', 0.4); break;
      case 'growl': this.tone(70, 0.7, 'sawtooth', 0.28, 48); break;
      case 'night': this.tone(330, 0.3, 'sine', 0.3, 220); this.tone(220, 0.4, 'sine', 0.28, 165); break;
      case 'day': this.tone(392, 0.2, 'sine', 0.3); this.tone(523, 0.25, 'sine', 0.3); this.tone(659, 0.3, 'sine', 0.28); break;
      case 'over': this.tone(392, 0.3, 'triangle', 0.4, 370); this.tone(311, 0.35, 'triangle', 0.4, 294); this.tone(233, 0.6, 'triangle', 0.4, 220); break;
      default: break;
    }
  }
}
