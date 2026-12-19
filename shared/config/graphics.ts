// Rendering quality presets and effect tuning.
export type QualityName = 'low' | 'medium' | 'high' | 'ultra';
export interface QualityPreset {
  pixelRatioMax: number;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  ssao: boolean;
  smaa: boolean;
  motionBlur: boolean;
  smokeMax: number;
  skidMax: number;
  sceneryDensity: number;
  drawDistance: number;
  envMapSize: number;
}
export const QUALITY: Record<QualityName, QualityPreset> = {
  low: { pixelRatioMax: 1, shadows: false, shadowMapSize: 512, bloom: false, ssao: false, smaa: false, motionBlur: false, smokeMax: 120, skidMax: 600, sceneryDensity: 0.4, drawDistance: 900, envMapSize: 64 },
  medium: { pixelRatioMax: 1.25, shadows: true, shadowMapSize: 1024, bloom: true, ssao: false, smaa: true, motionBlur: true, smokeMax: 260, skidMax: 1200, sceneryDensity: 0.7, drawDistance: 1600, envMapSize: 128 },
  high: { pixelRatioMax: 1.5, shadows: true, shadowMapSize: 2048, bloom: true, ssao: true, smaa: true, motionBlur: true, smokeMax: 420, skidMax: 2000, sceneryDensity: 1, drawDistance: 2600, envMapSize: 256 },
  ultra: { pixelRatioMax: 2, shadows: true, shadowMapSize: 4096, bloom: true, ssao: true, smaa: true, motionBlur: true, smokeMax: 700, skidMax: 3200, sceneryDensity: 1.3, drawDistance: 4000, envMapSize: 256 },
};
export const FX = {
  toneMappingExposure: 1.0,
  bloomIntensity: 1.1,
  bloomThreshold: 0.82,
  bloomSmoothing: 0.25,
  ssaoIntensity: 1.6,
  motionBlurMax: 0.055, // radial blur strength at top speed + nitro
  motionBlurStartSpeed: 0.45, // fraction of top speed where blur starts
  speedLinesStart: 0.6,
  smokeLife: 1.5,
  smokeOpacity: 0.2,
  smokeSize: 0.9,
  smokeGrowth: 3.2,
  smokeEmitPerSec: 18,
  skidWidth: 0.28,
  skidFadeSec: 14,
  skidMinSlip: 0.35, // ordinary hard cornering peaks ~0.2; drifts and burnouts reach 0.8+
  sparkCount: 160,
  sparkLife: 0.45,
  flameLength: 0.9,
} as const;

/** Scenery layout per theme (metres unless noted). Spacings are divided by the preset's sceneryDensity. */
export const SCENERY = {
  terrainStep: 4, // samples skipped per terrain ribbon row (×2 m)
  city: { blockSpacing: 26, minOff: 5, maxOff: 14, rows: 3, rowGap: 30, minH: 18, maxH: 95, lampSpacing: 34, lampHeight: 8.5, neonChance: 0.55, signSpacing: 70 },
  coast: { cliffDrop: 34, cliffWidth: 26, seaBelow: 22, inlandRise: 10, inlandWidth: 60, palmSpacing: 22, rockSpacing: 16, waveSpeed: 0.02 },
  mountain: { wallRise: 26, wallWidth: 28, dropWidth: 40, drop: 30, pineSpacing: 12, peakCount: 26, peakRadius: [1200, 2400] as [number, number], peakHeight: [260, 620] as [number, number] },
  drag: { towerSpacing: 140, towerHeight: 22, towerOff: 9, standLength: 160, standRows: 10, crowd: 900, treeOff: 0 },
} as const;

/** GPU auto-detect: renderer-string patterns and adaptive downgrade. */
export const GPU_DETECT = {
  lowPatterns: ['swiftshader', 'llvmpipe', 'software', 'mali-4', 'mali-t', 'adreno (tm) 3', 'adreno (tm) 4', 'powervr', 'intel(r) hd graphics', 'gma'],
  highPatterns: ['rtx', 'radeon rx', 'rx 6', 'rx 7', 'apple m1 pro', 'apple m1 max', 'apple m2', 'apple m3', 'apple m4', 'geforce gtx 10', 'geforce gtx 16', 'arc a'],
  ultraPatterns: ['rtx 30', 'rtx 40', 'rtx 50', 'rx 79', 'apple m3 max', 'apple m4 max', 'apple m4 pro'],
  adaptiveWindowSec: 6,
  adaptiveMinFps: 40,
  adaptiveGraceSec: 4,
} as const;
