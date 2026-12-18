import { describe, expect, it } from 'vitest';
import { detectQuality, stepDown } from '../shared/gpu';

const desk = (renderer: string) => ({ renderer, mobile: false, cores: 8, dpr: 1 });

describe('GPU auto-detect', () => {
  it('maps renderer strings to presets', () => {
    expect(detectQuality(desk('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'))).toBe('low');
    expect(detectQuality(desk('ANGLE (Intel, Intel(R) HD Graphics 620 Direct3D11 vs_5_0 ps_5_0)'))).toBe('low');
    expect(detectQuality(desk('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0)'))).toBe('medium');
    expect(detectQuality(desk('ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Direct3D11 vs_5_0 ps_5_0)'))).toBe('high');
    expect(detectQuality(desk('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0)'))).toBe('ultra');
    expect(detectQuality(desk('Apple M2'))).toBe('high');
    expect(detectQuality(desk(''))).toBe('medium');
  });

  it('is conservative on phones', () => {
    expect(detectQuality({ renderer: 'Adreno (TM) 740', mobile: true, cores: 8, dpr: 3 })).toBe('medium');
    expect(detectQuality({ renderer: 'Mali-G52', mobile: true, cores: 8, dpr: 2 })).toBe('low');
    expect(detectQuality({ renderer: 'Apple GPU', mobile: true, cores: 4, dpr: 3 })).toBe('low');
  });

  it('steps down one preset at a time', () => {
    expect(stepDown('ultra')).toBe('high');
    expect(stepDown('medium')).toBe('low');
    expect(stepDown('low')).toBeNull();
  });
});
