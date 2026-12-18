// Audio mix tuning.
export const AUDIO = {
  master: 0.8,
  music: 0.35,
  sfx: 0.8,
  engine: 0.55,
  tireSquealSlip: 0.18,
  tireSquealMax: 0.35,
  remoteEngineMaxDist: 80,
  bovMinRpmDrop: 0.25,
  impactMinSpeed: 3,
  synthBpm: 108,
} as const;

/** Engine sound character per engine layout. */
export interface EngineVoice {
  cylinders: number;
  harmonics: number[]; // relative gains of 1x,2x,3x... of firing frequency
  wave: 'sawtooth' | 'square' | 'triangle';
  lowpassBase: number; // Hz at idle
  lowpassLoad: number; // extra Hz at full load and rpm
  noise: number; // intake/exhaust noise gain
  sub: number; // sub-octave rumble gain
  turbo: number; // whistle gain (0 = NA)
  bov: boolean;
  scream: number; // high-passed harmonics gain (V12)
}
export const ENGINE_VOICES: Record<string, EngineVoice> = {
  V12: { cylinders: 12, harmonics: [1, 0.5, 0.35, 0.22], wave: 'sawtooth', lowpassBase: 900, lowpassLoad: 5200, noise: 0.05, sub: 0.15, turbo: 0, bov: false, scream: 0.32 },
  V12TT: { cylinders: 12, harmonics: [1, 0.45, 0.25], wave: 'sawtooth', lowpassBase: 700, lowpassLoad: 3600, noise: 0.07, sub: 0.25, turbo: 0.06, bov: true, scream: 0.15 },
  V12H: { cylinders: 12, harmonics: [1, 0.5, 0.3, 0.2], wave: 'sawtooth', lowpassBase: 850, lowpassLoad: 4800, noise: 0.05, sub: 0.18, turbo: 0, bov: false, scream: 0.28 },
  V8TT: { cylinders: 8, harmonics: [1, 0.6, 0.3], wave: 'square', lowpassBase: 600, lowpassLoad: 3000, noise: 0.08, sub: 0.35, turbo: 0.1, bov: true, scream: 0.05 },
  V8H: { cylinders: 8, harmonics: [1, 0.55, 0.3], wave: 'square', lowpassBase: 650, lowpassLoad: 3200, noise: 0.07, sub: 0.3, turbo: 0.07, bov: true, scream: 0.06 },
  W16: { cylinders: 16, harmonics: [1, 0.4, 0.2], wave: 'sawtooth', lowpassBase: 420, lowpassLoad: 1900, noise: 0.1, sub: 0.6, turbo: 0.08, bov: true, scream: 0 },
};
