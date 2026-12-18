// Procedural engine: layered oscillators at the firing frequency + filtered noise, driven by rpm and load.
import { AUDIO, ENGINE_VOICES, EngineVoice } from '../../../shared/config';
import { audio } from './audioCore';

export class EngineSound {
  private oscs: OscillatorNode[] = [];
  private gains: GainNode[] = [];
  private filter!: BiquadFilterNode;
  private out!: GainNode;
  private noiseGain!: GainNode;
  private noiseFilter!: BiquadFilterNode;
  private turbo!: OscillatorNode;
  private turboGain!: GainNode;
  private scream!: GainNode;
  private sub!: OscillatorNode;
  private subGain!: GainNode;
  readonly panner: PannerNode | null = null;
  private voice: EngineVoice;
  private lastLoad = 0;
  private lastRpm = 0;
  private started = false;
  private srcNoise: AudioBufferSourceNode | null = null;
  onBlowOff: (() => void) | null = null;

  constructor(engineKind: string, readonly redline: number, spatial = false) {
    this.voice = ENGINE_VOICES[engineKind] ?? ENGINE_VOICES.V12;
    const ctx = audio.ensure();
    if (!ctx) return;
    const v = this.voice;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    if (spatial) {
      this.panner = ctx.createPanner();
      this.panner.panningModel = 'equalpower';
      this.panner.distanceModel = 'inverse';
      this.panner.refDistance = 6;
      this.panner.maxDistance = AUDIO.remoteEngineMaxDist;
      this.panner.rolloffFactor = 1.4;
      this.out.connect(this.panner);
      this.panner.connect(audio.engine);
    } else this.out.connect(audio.engine);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = 1.2;
    this.filter.connect(this.out);
    v.harmonics.forEach((h) => {
      const o = ctx.createOscillator();
      o.type = v.wave;
      const g = ctx.createGain();
      g.gain.value = h * 0.12;
      o.connect(g).connect(this.filter);
      this.oscs.push(o);
      this.gains.push(g);
    });
    // high scream layer (V12): high-passed saw at 2x
    const sOsc = ctx.createOscillator();
    sOsc.type = 'sawtooth';
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1400;
    this.scream = ctx.createGain();
    this.scream.gain.value = 0;
    sOsc.connect(hp).connect(this.scream).connect(this.out);
    this.oscs.push(sOsc);
    this.sub = ctx.createOscillator();
    this.sub.type = 'sine';
    this.subGain = ctx.createGain();
    this.subGain.gain.value = 0;
    this.sub.connect(this.subGain).connect(this.out);
    this.srcNoise = audio.noiseSource();
    this.noiseFilter = ctx.createBiquadFilter();
    this.noiseFilter.type = 'bandpass';
    this.noiseFilter.Q.value = 0.8;
    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0;
    this.srcNoise.connect(this.noiseFilter).connect(this.noiseGain).connect(this.out);
    this.turbo = ctx.createOscillator();
    this.turbo.type = 'sine';
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turbo.connect(this.turboGain).connect(this.out);
  }

  start(): void {
    if (this.started || !this.out) return;
    this.started = true;
    for (const o of this.oscs) o.start();
    this.sub.start();
    this.turbo.start();
    this.srcNoise?.start();
  }

  /** rpmNorm 0..1, load 0..1 (throttle), volume 0..1 */
  update(rpmNorm: number, load: number, volume: number): void {
    if (!this.out || !audio.ctx) return;
    if (!this.started) this.start();
    const ctx = audio.ctx;
    const t = ctx.currentTime;
    const v = this.voice;
    const rpm = 900 + rpmNorm * (this.redline - 900);
    const fire = (rpm / 60) * (v.cylinders / 2) / (v.cylinders >= 12 ? 2 : 1);
    const k = 0.05;
    this.oscs.forEach((o, i) => {
      if (i < v.harmonics.length) o.frequency.setTargetAtTime(fire * (i + 1), t, k);
      else o.frequency.setTargetAtTime(fire * 2, t, k);
    });
    this.sub.frequency.setTargetAtTime(fire / 2, t, k);
    this.filter.frequency.setTargetAtTime(v.lowpassBase + v.lowpassLoad * (0.35 + 0.65 * load) * (0.3 + 0.7 * rpmNorm), t, k);
    this.noiseFilter.frequency.setTargetAtTime(300 + rpmNorm * 2200, t, k);
    this.noiseGain.gain.setTargetAtTime(v.noise * (0.3 + load) * (0.4 + rpmNorm), t, k);
    this.subGain.gain.setTargetAtTime(v.sub * 0.2 * (0.5 + 0.5 * load), t, k);
    this.scream.gain.setTargetAtTime(v.scream * 0.08 * load * Math.max(0, rpmNorm - 0.45) * 2, t, k);
    const boost = v.turbo * load * Math.max(0, rpmNorm - 0.3);
    this.turbo.frequency.setTargetAtTime(2200 + rpmNorm * 3800, t, 0.12);
    this.turboGain.gain.setTargetAtTime(boost * 0.18, t, 0.15);
    this.out.gain.setTargetAtTime(volume * (0.45 + 0.55 * load) * (0.6 + 0.4 * rpmNorm), t, k);
    if (v.bov && this.lastLoad > 0.7 && load < 0.2 && this.lastRpm > 0.55) this.onBlowOff?.();
    this.lastLoad = load;
    this.lastRpm = rpmNorm;
  }

  setPosition(x: number, y: number, z: number): void {
    if (!this.panner || !audio.ctx) return;
    const t = audio.ctx.currentTime;
    this.panner.positionX.setTargetAtTime(x, t, 0.03);
    this.panner.positionY.setTargetAtTime(y, t, 0.03);
    this.panner.positionZ.setTargetAtTime(z, t, 0.03);
  }

  get hasBov(): boolean { return this.voice.bov; }

  dispose(): void {
    if (!this.out) return;
    try {
      for (const o of this.oscs) o.stop();
      this.sub.stop();
      this.turbo.stop();
      this.srcNoise?.stop();
    } catch { /* not started */ }
    this.out.disconnect();
    this.panner?.disconnect();
  }
}
