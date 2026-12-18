// Quality preset from the GPU renderer string and device hints (pure, unit-tested).
import { GPU_DETECT, QualityName } from './config';

export interface DeviceHints { renderer: string; mobile: boolean; cores: number; dpr: number }

export function detectQuality(h: DeviceHints): QualityName {
  const g = h.renderer.toLowerCase();
  const has = (list: readonly string[]) => list.some((p) => g.includes(p));
  if (has(GPU_DETECT.lowPatterns)) return 'low';
  if (h.mobile) return h.cores >= 8 && !g.includes('mali-g5') ? 'medium' : 'low';
  if (has(GPU_DETECT.ultraPatterns)) return 'ultra';
  if (has(GPU_DETECT.highPatterns)) return 'high';
  // unknown desktop GPU: integrated Intel/AMD "graphics" or unknown strings get medium
  return 'medium';
}

const ORDER: QualityName[] = ['low', 'medium', 'high', 'ultra'];

/** One preset lower, or null at the bottom. */
export function stepDown(q: QualityName): QualityName | null {
  const i = ORDER.indexOf(q);
  return i > 0 ? ORDER[i - 1] : null;
}
