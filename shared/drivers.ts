// Driver roster (cosmetic only) and the custom driver creator's option lists. Shared, no rendering code.
export type HairStyle = 'none' | 'short' | 'long' | 'wild' | 'bun' | 'mohawk' | 'curly' | 'ponytail';
export type Eyewear = 'none' | 'goggles' | 'glasses' | 'monocle' | 'shades' | 'visor' | 'eyepatch';
export type Headwear = 'none' | 'aviator' | 'pirate' | 'headphones' | 'tophat' | 'cap' | 'mask' | 'antenna' | 'bandana';
export type Prop = 'none' | 'whistle' | 'airhorn' | 'scarf' | 'bowtie' | 'cape';

export interface DriverLook {
  skin: string;
  hair: HairStyle;
  hairColor: string;
  eyewear: Eyewear;
  headwear: Headwear;
  outfit: string;
  accent: string;
  prop: Prop;
  robot?: boolean;
  scale?: number;
}

export interface DriverDef {
  id: string;
  name: string;
  tagline: string;
  catchphrases: string[];
  look: DriverLook;
}

export const SKIN_TONES = ['#ffe0c7', '#f5c9a6', '#e8b48a', '#c98e62', '#a86b45', '#7c4a2d', '#5a3420', '#3e2416'];
export const HAIR_STYLES: HairStyle[] = ['none', 'short', 'long', 'wild', 'bun', 'mohawk', 'curly', 'ponytail'];
export const HAIR_COLORS = ['#1b1b1b', '#4a2d1a', '#8a5a2b', '#d9a441', '#e8e2d0', '#b8332e', '#2f6fff', '#ff4fc3'];
export const EYEWEAR: Eyewear[] = ['none', 'goggles', 'glasses', 'monocle', 'shades', 'visor', 'eyepatch'];
export const HEADWEAR: Headwear[] = ['none', 'aviator', 'pirate', 'headphones', 'tophat', 'cap', 'mask', 'antenna', 'bandana'];
export const OUTFIT_COLORS = ['#d81e2a', '#ff7a00', '#ffd400', '#2ecc40', '#00c2ff', '#1f4fff', '#8e2cff', '#ff3ea5', '#f5f5f5', '#222222', '#6b4f2a', '#0f6b5a'];
export const PROPS: Prop[] = ['none', 'whistle', 'airhorn', 'scarf', 'bowtie', 'cape'];

export const DRIVERS: DriverDef[] = [
  {
    id: 'nani', name: 'Turbo Nani', tagline: 'Grandmother in aviator goggles who never brakes',
    catchphrases: ['Brakes are for the weak, dearie!', 'Back in my day we raced uphill both ways!', 'Eat my dust, sweetie!', "I've got cookies at the finish line!"],
    look: { skin: '#f5c9a6', hair: 'bun', hairColor: '#e8e2d0', eyewear: 'goggles', headwear: 'aviator', outfit: '#ff3ea5', accent: '#7a4a24', prop: 'scarf' },
  },
  {
    id: 'pistons', name: 'Professor Pistons', tagline: 'Wild-haired scientist',
    catchphrases: ['Eureka! Maximum torque!', 'According to my calculations… I win.', 'Science is FAST!', 'Fascinating aerodynamics!'],
    look: { skin: '#ffe0c7', hair: 'wild', hairColor: '#f0f0f0', eyewear: 'glasses', headwear: 'none', outfit: '#f5f5f5', accent: '#2f6fff', prop: 'bowtie' },
  },
  {
    id: 'skid', name: 'Captain Skid', tagline: 'Pirate who treats corners like storms',
    catchphrases: ['Hard to starboard, ye scallywags!', 'This corner be a hurricane!', 'Arr, ride the drift!', 'Shiver me tyres!'],
    look: { skin: '#c98e62', hair: 'long', hairColor: '#1b1b1b', eyewear: 'eyepatch', headwear: 'pirate', outfit: '#b8332e', accent: '#ffd400', prop: 'none' },
  },
  {
    id: 'redline', name: 'DJ Redline', tagline: 'Headphones on, air horn on every overtake',
    catchphrases: ['Drop the BASS… and the clutch!', 'BWAAAMP! Overtake!', 'This track is a banger!', 'Turn it up to redline!'],
    look: { skin: '#7c4a2d', hair: 'mohawk', hairColor: '#ff4fc3', eyewear: 'shades', headwear: 'headphones', outfit: '#8e2cff', accent: '#22e6ff', prop: 'airhorn' },
  },
  {
    id: 'burnout', name: 'Sir Burnout', tagline: 'Monocled aristocrat',
    catchphrases: ['Frightfully quick, what?', 'Do mind the tyre smoke, old chap.', 'Tally-ho!', 'Splendid! Simply splendid!'],
    look: { skin: '#ffe0c7', hair: 'short', hairColor: '#8a5a2b', eyewear: 'monocle', headwear: 'tophat', outfit: '#222222', accent: '#c9a227', prop: 'bowtie' },
  },
  {
    id: 'glitch', name: 'Glitch', tagline: 'Tiny robot',
    catchphrases: ['BEEP BOOP. VICTORY.EXE', 'Recalculating… racing line!', '01001110 01001111 01010011', 'Overclocking engaged!'],
    look: { skin: '#9aa7b8', hair: 'none', hairColor: '#22e6ff', eyewear: 'visor', headwear: 'antenna', outfit: '#5c6878', accent: '#22e6ff', prop: 'none', robot: true, scale: 0.82 },
  },
  {
    id: 'thunder', name: 'Coach Thunder', tagline: 'Whistle-blowing gym coach',
    catchphrases: ['*TWEEET* Hustle, hustle!', 'Drop and give me twenty laps!', 'No pain, no gain!', 'That\'s how champions drive!'],
    look: { skin: '#a86b45', hair: 'short', hairColor: '#1b1b1b', eyewear: 'none', headwear: 'cap', outfit: '#1f4fff', accent: '#ffd400', prop: 'whistle' },
  },
  {
    id: 'elturbo', name: 'El Turbo', tagline: 'Masked luchador',
    catchphrases: ['¡Vámonos!', 'The turbo-slam is coming!', 'Nobody pins El Turbo!', '¡Arriba, arriba!'],
    look: { skin: '#c98e62', hair: 'none', hairColor: '#1b1b1b', eyewear: 'none', headwear: 'mask', outfit: '#2ecc40', accent: '#ffd400', prop: 'cape' },
  },
];

export const DEFAULT_DRIVER_ID = 'nani';

export interface CustomDriver { name: string; catchphrase: string; look: DriverLook }

/** What a player drives as, after parsing. */
export interface DriverInfo { presetId: string | null; name: string; catchphrases: string[]; look: DriverLook }

export function getDriver(id: string): DriverDef { return DRIVERS.find((d) => d.id === id) ?? DRIVERS[0]; }

const pick = <T>(v: unknown, list: readonly T[], fb: T): T => (list.includes(v as T) ? (v as T) : fb);
const color = (v: unknown, fb: string): string => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fb);
const text = (v: unknown, max: number, fb: string): string => {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : '';
  return s || fb;
};

export function sanitizeLook(l: unknown): DriverLook {
  const o = (l && typeof l === 'object' ? l : {}) as Record<string, unknown>;
  return {
    skin: color(o.skin, SKIN_TONES[1]), hair: pick(o.hair, HAIR_STYLES, 'short'), hairColor: color(o.hairColor, HAIR_COLORS[1]),
    eyewear: pick(o.eyewear, EYEWEAR, 'none'), headwear: pick(o.headwear, HEADWEAR, 'none'),
    outfit: color(o.outfit, OUTFIT_COLORS[4]), accent: color(o.accent, '#ffffff'), prop: pick(o.prop, PROPS, 'none'),
  };
}

export function sanitizeCustom(c: unknown): CustomDriver {
  const o = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
  return { name: text(o.name, 20, 'Rookie'), catchphrase: text(o.catchphrase, 60, 'Let\'s go!'), look: sanitizeLook(o.look) };
}

/** Wire format: "p:<presetId>" or "c:<json CustomDriver>". */
export function encodeDriver(sel: { presetId: string } | { custom: CustomDriver }): string {
  return 'presetId' in sel ? `p:${getDriver(sel.presetId).id}` : `c:${JSON.stringify(sanitizeCustom(sel.custom))}`;
}

export function parseDriver(s: unknown): DriverInfo {
  if (typeof s === 'string' && s.startsWith('c:')) {
    try {
      const c = sanitizeCustom(JSON.parse(s.slice(2)));
      return { presetId: null, name: c.name, catchphrases: [c.catchphrase], look: c.look };
    } catch { /* fall through */ }
  }
  const d = getDriver(typeof s === 'string' && s.startsWith('p:') ? s.slice(2) : DEFAULT_DRIVER_ID);
  return { presetId: d.id, name: d.name, catchphrases: d.catchphrases, look: d.look };
}

/** Deterministic catchphrase pick so every client shows the same line for the same moment. */
export function catchphraseFor(info: DriverInfo, seed: number): string {
  const n = info.catchphrases.length;
  return info.catchphrases[((seed % n) + n) % n];
}

/** Re-encode an untrusted driver string from the wire into a clean one. */
export function normalizeDriverString(s: unknown): string {
  if (typeof s === 'string' && s.startsWith('c:')) {
    try { return encodeDriver({ custom: sanitizeCustom(JSON.parse(s.slice(2))) }); } catch { /* invalid */ }
  }
  const info = parseDriver(s);
  return `p:${info.presetId ?? DEFAULT_DRIVER_ID}`;
}
