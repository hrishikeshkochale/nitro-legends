// One-shot and continuous sound effects synthesised in Web Audio.
import { AUDIO } from '../../../shared/config';
import { audio } from './audioCore';

function env(g: GainNode, t: number, a: number, peak: number, d: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function noiseBurst(freq: number, q: number, type: BiquadFilterType, peak: number, dur: number, sweepTo?: number): void {
  const ctx = audio.ctx;
  if (!ctx || !audio.ready) return;
  const t = ctx.currentTime;
  const s = audio.noiseSource();
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t, 0.01, peak, dur);
  s.connect(f).connect(g).connect(audio.sfx);
  s.start(t);
  s.stop(t + dur + 0.05);
}

function tone(freq: number, dur: number, peak = 0.2, type: OscillatorType = 'sine', glideTo?: number, delay = 0): void {
  const ctx = audio.ctx;
  if (!ctx || !audio.ready) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  const g = ctx.createGain();
  env(g, t, 0.005, peak, dur);
  o.connect(g).connect(audio.sfx);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  click(): void { tone(880, 0.06, 0.08, 'triangle', 1320); },
  hover(): void { tone(660, 0.03, 0.03, 'sine'); },
  beep(go = false): void { tone(go ? 1320 : 660, go ? 0.5 : 0.22, 0.22, 'square'); },
  impact(strength: number): void { noiseBurst(220, 0.7, 'lowpass', Math.min(0.9, 0.15 + strength * 0.5), 0.35, 60); tone(70, 0.25, Math.min(0.6, strength * 0.4), 'sine', 40); },
  scrape(): void { noiseBurst(2600, 3, 'bandpass', 0.08, 0.12); },
  bov(): void { noiseBurst(3200, 1.4, 'bandpass', 0.18, 0.28, 900); },
  nitroStart(): void { noiseBurst(400, 0.8, 'bandpass', 0.35, 0.7, 3500); },
  shift(): void { tone(140, 0.08, 0.12, 'square', 90); },
  airHorn(): void { [0, 0.18].forEach((d) => { tone(415, 0.16, 0.12, 'sawtooth', 405, d); tone(523, 0.16, 0.1, 'sawtooth', 510, d); }); },
  whistle(): void { tone(2800, 0.35, 0.09, 'sine', 2700); tone(2850, 0.35, 0.05, 'triangle'); },
  success(): void { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, 0.12, 'triangle', undefined, i * 0.08)); },
  fail(): void { [392, 330, 262].forEach((f, i) => tone(f, 0.25, 0.1, 'triangle', undefined, i * 0.12)); },
};

/** Continuous tyre squeal + nitro hiss for the local car. */
export class LoopSfx {
  private squealGain: GainNode | null = null;
  private squealFilter: BiquadFilterNode | null = null;
  private hissGain: GainNode | null = null;
  private lfo: OscillatorNode | null = null;
  private srcs: AudioBufferSourceNode[] = [];

  constructor() {
    const ctx = audio.ensure();
    if (!ctx) return;
    const s = audio.noiseSource();
    this.squealFilter = ctx.createBiquadFilter();
    this.squealFilter.type = 'bandpass';
    this.squealFilter.frequency.value = 1100;
    this.squealFilter.Q.value = 9;
    this.squealGain = ctx.createGain();
    this.squealGain.gain.value = 0;
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 7;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 140;
    this.lfo.connect(lfoGain).connect(this.squealFilter.frequency);
    s.connect(this.squealFilter).connect(this.squealGain).connect(audio.sfx);
    const h = audio.noiseSource();
    const hf = ctx.createBiquadFilter();
    hf.type = 'highpass';
    hf.frequency.value = 2500;
    this.hissGain = ctx.createGain();
    this.hissGain.gain.value = 0;
    h.connect(hf).connect(this.hissGain).connect(audio.sfx);
    s.start(); h.start(); this.lfo.start();
    this.srcs = [s, h];
  }

  update(slip: number, nitro: boolean): void {
    const ctx = audio.ctx;
    if (!ctx || !this.squealGain || !this.hissGain) return;
    const t = ctx.currentTime;
    const sq = Math.max(0, slip - AUDIO.tireSquealSlip) * AUDIO.tireSquealMax;
    this.squealGain.gain.setTargetAtTime(Math.min(AUDIO.tireSquealMax, sq), t, 0.05);
    this.squealFilter!.frequency.setTargetAtTime(900 + slip * 500, t, 0.1);
    this.hissGain.gain.setTargetAtTime(nitro ? 0.07 : 0, t, 0.08);
  }

  dispose(): void {
    try { this.srcs.forEach((s) => s.stop()); this.lfo?.stop(); } catch { /* ignore */ }
    this.squealGain?.disconnect();
    this.hissGain?.disconnect();
  }
}
