// Procedural Web Audio Synthesizer (Zero external audio files)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = false;
    this.musicTimer = null;
    this.noteStep = 0;
  }

  configure({ soundEnabled, musicEnabled }) {
    this.soundEnabled = Boolean(soundEnabled);
    const prevMusic = this.musicEnabled;
    this.musicEnabled = Boolean(musicEnabled);
    if (this.musicEnabled && !prevMusic) {
      this.startMusic();
    } else if (!this.musicEnabled && prevMusic) {
      this.stopMusic();
    }
  }

  ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration = 0.12, type = 'triangle', gainVal = 0.12, slideTo = null) {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playNoise(duration = 0.08, cutoff = 1200, gainVal = 0.14) {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;

    const gain = ctx.createGain();
    gain.gain.value = gainVal;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  playBreak(blockType = 'stone') {
    const pitch = blockType === 'wood' || blockType === 'leaves' ? 220 : blockType === 'glass' ? 620 : 150;
    this.playNoise(0.09, blockType === 'glass' ? 3200 : 1100, 0.18);
    this.playTone(pitch, 0.08, 'square', 0.08, pitch * 0.5);
  }

  playPlace(blockType = 'stone') {
    const pitch = blockType === 'wood' ? 190 : blockType === 'glass' ? 420 : 140;
    this.playTone(pitch, 0.08, 'triangle', 0.15, pitch * 1.25);
  }

  playStep(inWater = false) {
    if (inWater) {
      this.playNoise(0.1, 700, 0.08);
    } else {
      this.playNoise(0.04, 650, 0.05);
    }
  }

  playJump() {
    this.playTone(180, 0.14, 'sine', 0.1, 340);
  }

  playCoin() {
    this.playTone(784, 0.09, 'sine', 0.12);
    setTimeout(() => this.playTone(1046, 0.16, 'sine', 0.12), 75);
  }

  playCraft() {
    this.playTone(440, 0.09, 'triangle', 0.11);
    setTimeout(() => this.playTone(554, 0.09, 'triangle', 0.11), 75);
    setTimeout(() => this.playTone(659, 0.18, 'triangle', 0.12), 150);
  }

  playAnimal(kind = 'sheep') {
    if (kind === 'cow') {
      this.playTone(115, 0.28, 'sawtooth', 0.06, 92);
    } else if (kind === 'chick') {
      this.playTone(920, 0.08, 'sine', 0.07, 1180);
    } else {
      this.playTone(290, 0.18, 'triangle', 0.07, 240);
    }
  }

  startMusic() {
    if (this.musicTimer) return;
    const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 392.0, 329.63];
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const freq = scale[this.noteStep % scale.length];
      this.noteStep++;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.55);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.56);
    }, 620);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
