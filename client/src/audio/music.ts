// Generated synthwave loop (Web Audio) plus any mp3 in /client/public/music, played as a playlist.
import { AUDIO } from '../../../shared/config';
import { music as musicFiles } from 'virtual:nitro-assets';
import { audio } from './audioCore';

const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G (MIDI)
const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

export class Music {
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private bus: GainNode | null = null;
  private el: HTMLAudioElement | null = null;
  private trackIdx = 0;
  private synthStarted = 0;
  playing = false;
  readonly playlist: string[] = ['synthwave', ...musicFiles];

  start(): void {
    if (this.playing) return;
    const ctx = audio.ensure();
    if (!ctx) return;
    this.playing = true;
    this.playCurrent();
  }

  stop(): void {
    this.playing = false;
    this.stopSynth();
    if (this.el) { this.el.pause(); this.el = null; }
  }

  next(): void {
    this.stop();
    this.trackIdx = (this.trackIdx + 1) % this.playlist.length;
    this.start();
  }

  get current(): string { return this.playlist[this.trackIdx]; }

  private playCurrent(): void {
    const name = this.playlist[this.trackIdx];
    if (name === 'synthwave') { this.startSynth(); return; }
    const ctx = audio.ctx!;
    const el = new Audio(`${import.meta.env.BASE_URL}music/${encodeURIComponent(name)}`);
    el.crossOrigin = 'anonymous';
    const src = ctx.createMediaElementSource(el);
    src.connect(audio.music);
    el.addEventListener('ended', () => { if (this.playing) this.next(); });
    void el.play().catch(() => undefined);
    this.el = el;
  }

  private startSynth(): void {
    const ctx = audio.ctx!;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0.6;
    const comp = ctx.createDynamicsCompressor();
    this.bus.connect(comp).connect(audio.music);
    this.nextTime = ctx.currentTime + 0.1;
    this.step = 0;
    this.synthStarted = ctx.currentTime;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  private stopSynth(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    if (this.bus) { const b = this.bus; setTimeout(() => b.disconnect(), 400); }
    this.bus = null;
  }

  private schedule(): void {
    const ctx = audio.ctx;
    if (!ctx || !this.bus) return;
    const sixteenth = 60 / AUDIO.synthBpm / 4;
    while (this.nextTime < ctx.currentTime + 0.25) {
      this.playStep(this.step, this.nextTime, sixteenth);
      this.nextTime += sixteenth;
      this.step = (this.step + 1) % 256;
    }
    if (this.playlist.length > 1 && ctx.currentTime - this.synthStarted > 180) this.next();
  }

  private voice(freq: number, t: number, dur: number, type: OscillatorType, gain: number, cutoff: number, detune = 0): void {
    const ctx = audio.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.3), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.bus!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private drum(kind: 'kick' | 'snare' | 'hat', t: number): void {
    const ctx = audio.ctx!;
    const g = ctx.createGain();
    g.connect(this.bus!);
    if (kind === 'kick') {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g);
      o.start(t); o.stop(t + 0.32);
      return;
    }
    const s = audio.noiseSource();
    const f = ctx.createBiquadFilter();
    f.type = kind === 'hat' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'hat' ? 7000 : 1800;
    const peak = kind === 'hat' ? 0.12 : 0.45, dur = kind === 'hat' ? 0.05 : 0.2;
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g);
    s.start(t); s.stop(t + dur + 0.02);
  }

  private playStep(step: number, t: number, sx: number): void {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const chord = CHORDS[bar];
    const section = Math.floor(step / 64) % 4; // intro / full / full / breakdown
    if (s % 4 === 0 && section !== 3) this.drum('kick', t);
    if ((s === 4 || s === 12) && section !== 0) this.drum('snare', t);
    if (s % 2 === 0 && section !== 3) this.drum('hat', t);
    if (s % 2 === 0) this.voice(midi(chord[0] - 24), t, sx * 1.8, 'sawtooth', 0.16, 900);
    if (section !== 0) this.voice(midi(chord[s % 3] + 12 + (s % 8 >= 4 ? 12 : 0)), t, sx * 0.9, 'square', 0.035, 3200);
    if (s === 0) chord.forEach((n, i) => this.voice(midi(n), t, sx * 16, 'sawtooth', 0.04, 1600, (i - 1) * 9));
  }
}

export const music = new Music();
