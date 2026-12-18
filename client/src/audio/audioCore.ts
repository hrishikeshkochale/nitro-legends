// Shared AudioContext with master / music / sfx buses, unlocked on first user gesture.
import { AUDIO } from '../../../shared/config';

class AudioCore {
  ctx: AudioContext | null = null;
  master!: GainNode;
  music!: GainNode;
  sfx!: GainNode;
  engine!: GainNode;
  private noise: AudioBuffer | null = null;
  private listeners: (() => void)[] = [];
  volumes = { master: AUDIO.master as number, music: AUDIO.music as number, sfx: AUDIO.sfx as number };

  constructor() {
    const unlock = (): void => { this.ensure(); };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
  }

  /** Create / resume the context. Safe to call often. */
  ensure(): AudioContext | null {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.music = this.ctx.createGain();
        this.sfx = this.ctx.createGain();
        this.engine = this.ctx.createGain();
        this.engine.gain.value = AUDIO.engine;
        this.music.connect(this.master);
        this.sfx.connect(this.master);
        this.engine.connect(this.sfx);
        this.applyVolumes();
        for (const l of this.listeners) l();
        this.listeners = [];
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch { return null; }
    return this.ctx;
  }

  get ready(): boolean { return !!this.ctx && this.ctx.state === 'running'; }

  onReady(fn: () => void): void { if (this.ctx) fn(); else this.listeners.push(fn); }

  applyVolumes(): void {
    if (!this.ctx) return;
    this.master.gain.value = this.volumes.master;
    this.music.gain.value = this.volumes.music;
    this.sfx.gain.value = this.volumes.sfx;
  }

  noiseBuffer(): AudioBuffer {
    if (!this.noise && this.ctx) {
      const len = this.ctx.sampleRate * 2;
      const b = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
    }
    return this.noise!;
  }

  noiseSource(): AudioBufferSourceNode {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noiseBuffer();
    s.loop = true;
    return s;
  }
}

export const audio = new AudioCore();
