import { describe, it, expect } from 'vitest';
import { DEFAULT_SETTINGS, sanitizeSettings, sanitizeStats, sanitizeName, sanitizeColor, parseStats } from '../shared/lobby';

describe('lobby validation', () => {
  it('keeps settings valid against hostile input', () => {
    const s = sanitizeSettings(DEFAULT_SETTINGS, { mode: 'drag', laps: 999, bots: -4, track: 'nope', driftTime: 7 });
    expect(s.mode).toBe('drag');
    expect(s.track).toBe('drag_strip'); // drag only runs on the strip
    expect(s.laps).toBe(10);
    expect(s.bots).toBe(0);
    expect(s.driftTime).toBe(DEFAULT_SETTINGS.driftTime);
    const c = sanitizeSettings(s, { mode: 'circuit' });
    expect(c.track).not.toBe('drag_strip');
    expect(sanitizeSettings(c, { mode: 'hack' as never }).mode).toBe('circuit');
  });
  it('sanitizes names, colors and run stats', () => {
    expect(sanitizeName('  <b>Al\u0000ice</b> extra long name here ')).toBe('bAlice/b extra l');
    expect(sanitizeName('')).toBe('Racer');
    expect(sanitizeColor('#FFAA00', '#000000')).toBe('#ffaa00');
    expect(sanitizeColor('red', '#000000')).toBe('#000000');
    const st = sanitizeStats({ etMs: 8123.456, trapKmh: -5, launch: 'perfect', evil: 'x', reactionMs: Infinity });
    expect(st).toEqual({ etMs: 8123.5, launch: 'perfect' });
    expect(parseStats('not json')).toEqual({});
  });
});
