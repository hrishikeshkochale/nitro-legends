import { describe, expect, it } from 'vitest';
import {
  DRIVERS, catchphraseFor, encodeDriver, normalizeDriverString, parseDriver, sanitizeCustom, sanitizeLook,
} from '../shared/drivers';

describe('driver roster', () => {
  it('has the 8 original drivers with unique ids, looks and catchphrases', () => {
    expect(DRIVERS).toHaveLength(8);
    expect(new Set(DRIVERS.map((d) => d.id)).size).toBe(8);
    const names = DRIVERS.map((d) => d.name).join('|');
    for (const n of ['Turbo Nani', 'Professor Pistons', 'Captain Skid', 'DJ Redline', 'Sir Burnout', 'Glitch', 'Coach Thunder', 'El Turbo']) expect(names).toContain(n);
    for (const d of DRIVERS) {
      expect(d.catchphrases.length).toBeGreaterThan(1);
      expect(sanitizeLook(d.look)).toMatchObject({ skin: d.look.skin, hair: d.look.hair });
    }
    expect(DRIVERS.find((d) => d.id === 'redline')!.look.prop).toBe('airhorn');
  });

  it('round-trips preset and custom drivers through the wire format', () => {
    expect(parseDriver(encodeDriver({ presetId: 'skid' })).name).toBe('Captain Skid');
    const custom = sanitizeCustom({ name: 'Speedy', catchphrase: 'Catch me!', look: { hair: 'mohawk', skin: '#a86b45' } });
    const info = parseDriver(encodeDriver({ custom }));
    expect(info.presetId).toBeNull();
    expect(info.name).toBe('Speedy');
    expect(info.catchphrases).toEqual(['Catch me!']);
    expect(info.look.hair).toBe('mohawk');
  });

  it('sanitizes hostile input from the network', () => {
    const evil = 'c:' + JSON.stringify({ name: '<img src=x onerror=alert(1)>'.repeat(5), catchphrase: 42, look: { skin: 'red; background:url(x)', hair: 'rocket', eyewear: {}, scale: 99 } });
    const norm = normalizeDriverString(evil);
    const info = parseDriver(norm);
    expect(info.name.length).toBeLessThanOrEqual(20);
    expect(info.look.skin).toMatch(/^#[0-9a-f]{6}$/);
    expect(info.look.hair).not.toBe('rocket');
    expect(normalizeDriverString('c:{not json')).toMatch(/^p:/);
    expect(normalizeDriverString(12345)).toMatch(/^p:/);
    expect(normalizeDriverString('p:nobody')).toBe('p:nani');
  });

  it('picks catchphrases deterministically', () => {
    const info = parseDriver('p:thunder');
    for (const seed of [0, 1, 7, 123456789]) expect(catchphraseFor(info, seed)).toBe(catchphraseFor(info, seed));
    const seen = new Set(Array.from({ length: 40 }, (_, i) => catchphraseFor(info, i)));
    expect(seen.size).toBe(info.catchphrases.length);
  });
});
