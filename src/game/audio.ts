import { SoundGroup } from './types';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windNode: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private volume = 0.75;
  private birdTimer = 4;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.volume;
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 1.5s white noise buffer for footsteps, wind, breaking, water
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 1.5);
    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.startAmbience();
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  private startAmbience(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 0.8;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.025;

    src.connect(filter);
    filter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    src.start();
    this.windNode = src;
  }

  public updateAmbience(dt: number, isDay: boolean, isUnderground: boolean, isUnderwater: boolean): void {
    if (!this.ctx || !this.windGain) return;
    const targetWind = isUnderwater ? 0.07 : isUnderground ? 0.018 : 0.026;
    this.windGain.gain.setTargetAtTime(targetWind, this.ctx.currentTime, 0.35);

    if (isDay && !isUnderground && !isUnderwater) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 6 + Math.random() * 9;
        this.playBirdChirp();
      }
    }
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const base = 2100 + Math.random() * 900;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.35, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.022, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playNoiseBurst(freq: number, q: number, duration: number, gain: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.8, duration + 0.02);
  }

  public playFootstep(group: SoundGroup): void {
    if (!this.ctx || this.volume <= 0.001) return;
    switch (group) {
      case 'grass':
      case 'leaves':
        this.playNoiseBurst(900 + Math.random() * 250, 1.2, 0.09, 0.08);
        break;
      case 'stone':
        this.playNoiseBurst(520 + Math.random() * 140, 2.5, 0.07, 0.09);
        break;
      case 'wood':
        this.playNoiseBurst(340 + Math.random() * 80, 3.2, 0.08, 0.11);
        break;
      case 'sand':
      case 'snow':
        this.playNoiseBurst(1200 + Math.random() * 350, 0.9, 0.1, 0.06);
        break;
      default:
        this.playNoiseBurst(700, 1.5, 0.08, 0.07);
    }
  }

  public playBreak(group: SoundGroup): void {
    if (!this.ctx || this.volume <= 0.001) return;
    const freq =
      group === 'stone' ? 420 :
      group === 'wood' ? 280 :
      group === 'glass' ? 2200 :
      group === 'sand' || group === 'snow' ? 1100 : 680;
    this.playNoiseBurst(freq, group === 'glass' ? 4.0 : 1.4, 0.18, 0.22);
    this.playNoiseBurst(freq * 0.55, 1.0, 0.14, 0.12);
  }

  public playPlace(group: SoundGroup): void {
    if (!this.ctx || this.volume <= 0.001) return;
    const freq = group === 'stone' ? 360 : group === 'wood' ? 240 : 560;
    this.playNoiseBurst(freq, 2.2, 0.1, 0.18);
  }

  public playSplash(): void {
    if (!this.ctx || this.volume <= 0.001) return;
    this.playNoiseBurst(650, 0.7, 0.28, 0.16);
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playCraft(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [523, 659, 784].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      g.gain.setValueAtTime(0.08, now + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.16);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.18);
    });
  }

  public playHurt(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.16);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playEat(): void {
    this.playNoiseBurst(780, 1.5, 0.12, 0.12);
    setTimeout(() => this.playNoiseBurst(680, 1.6, 0.12, 0.1), 130);
  }

  public dispose(): void {
    try {
      this.windNode?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
