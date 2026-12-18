// Car roster. ALL car names live in this one file so they can be renamed before a public release
// (manufacturer and model names are trademarks of their owners).
import { VEHICLE, NITRO } from './config';
import { fromKmh } from './math';

export type Drivetrain = 'RWD' | 'AWD';
export type EngineKind = 'V8TT' | 'V12' | 'V12TT' | 'W16' | 'V12H' | 'V8H';

export interface CarReal {
  hp: number;
  kg: number;
  topKmh: number;
  drivetrain: Drivetrain;
  engine: EngineKind;
}

/** Gameplay stats on a 1-10 scale. */
export interface CarStats {
  topSpeed: number;
  acceleration: number;
  handling: number;
  drift: number;
  nitro: number;
}

export interface CarShape {
  length: number; // m
  width: number;
  height: number;
  noseDrop: number; // 0..1 how low/pointy the nose is
  cabinPos: number; // -1 rear .. 1 front (cabin centre)
  cabinLength: number; // fraction of length
  tail: 'flat' | 'kamm' | 'fastback' | 'fin';
  spoiler: 'none' | 'lip' | 'wing' | 'swan' | 'active';
  intakes: 'side' | 'roof' | 'both';
  defaultPaint: string;
  accent: string;
}

export interface CarDef {
  id: string;
  name: string;
  maker: string;
  real: CarReal;
  stats: CarStats;
  /** The mode/track niche where this car is the strongest pick. */
  bestFor: string;
  shape: CarShape;
}

export const CARS: CarDef[] = [
  {
    id: 'agera_r', name: 'Agera R', maker: 'Koenigsegg',
    real: { hp: 1140, kg: 1435, topKmh: 440, drivetrain: 'RWD', engine: 'V8TT' },
    stats: { topSpeed: 8.6, acceleration: 7.4, handling: 6.2, drift: 7.6, nitro: 6.0 },
    bestFor: 'Drift — Coastal Highway (high-speed sweepers)',
    shape: { length: 4.29, width: 2.05, height: 1.12, noseDrop: 0.7, cabinPos: 0.05, cabinLength: 0.38, tail: 'kamm', spoiler: 'wing', intakes: 'side', defaultPaint: '#f2f2f2', accent: '#111111' },
  },
  {
    id: 'jesko_absolut', name: 'Jesko Absolut', maker: 'Koenigsegg',
    real: { hp: 1600, kg: 1390, topKmh: 500, drivetrain: 'RWD', engine: 'V8TT' },
    stats: { topSpeed: 10, acceleration: 9.0, handling: 6.0, drift: 6.4, nitro: 4.6 },
    bestFor: 'Sprint — Coastal Highway',
    shape: { length: 4.87, width: 2.03, height: 1.21, noseDrop: 0.75, cabinPos: 0.1, cabinLength: 0.36, tail: 'fin', spoiler: 'none', intakes: 'both', defaultPaint: '#1e5bd8', accent: '#0a0a0a' },
  },
  {
    id: 'chiron', name: 'Chiron', maker: 'Bugatti',
    real: { hp: 1500, kg: 1995, topKmh: 420, drivetrain: 'AWD', engine: 'W16' },
    stats: { topSpeed: 8.0, acceleration: 8.5, handling: 5.4, drift: 3.4, nitro: 8.0 },
    bestFor: 'Drag — quarter mile (AWD launch)',
    shape: { length: 4.54, width: 2.04, height: 1.21, noseDrop: 0.45, cabinPos: 0.0, cabinLength: 0.42, tail: 'kamm', spoiler: 'active', intakes: 'side', defaultPaint: '#123a7a', accent: '#0b0b10' },
  },
  {
    id: 'veyron_ss', name: 'Veyron Super Sport', maker: 'Bugatti',
    real: { hp: 1200, kg: 1838, topKmh: 431, drivetrain: 'AWD', engine: 'W16' },
    stats: { topSpeed: 8.3, acceleration: 7.4, handling: 4.6, drift: 3.0, nitro: 9.6 },
    bestFor: 'Circuit — long races (largest nitro tank)',
    shape: { length: 4.46, width: 2.0, height: 1.19, noseDrop: 0.4, cabinPos: 0.0, cabinLength: 0.44, tail: 'kamm', spoiler: 'active', intakes: 'roof', defaultPaint: '#ff6a00', accent: '#101010' },
  },
  {
    id: 'huayra', name: 'Huayra', maker: 'Pagani',
    real: { hp: 730, kg: 1350, topKmh: 383, drivetrain: 'RWD', engine: 'V12TT' },
    stats: { topSpeed: 5.4, acceleration: 5.0, handling: 7.0, drift: 9.4, nitro: 7.0 },
    bestFor: 'Drift — Mountain Pass',
    shape: { length: 4.6, width: 2.04, height: 1.17, noseDrop: 0.5, cabinPos: 0.0, cabinLength: 0.42, tail: 'fastback', spoiler: 'active', intakes: 'roof', defaultPaint: '#c9a227', accent: '#1a1a1a' },
  },
  {
    id: 'aventador_svj', name: 'Aventador SVJ', maker: 'Lamborghini',
    real: { hp: 770, kg: 1525, topKmh: 350, drivetrain: 'AWD', engine: 'V12' },
    stats: { topSpeed: 4.0, acceleration: 5.4, handling: 8.4, drift: 4.6, nitro: 6.2 },
    bestFor: 'Circuit — Mountain Pass (AWD grip with slide control)',
    shape: { length: 4.94, width: 2.1, height: 1.14, noseDrop: 0.85, cabinPos: 0.1, cabinLength: 0.38, tail: 'flat', spoiler: 'wing', intakes: 'both', defaultPaint: '#7ed321', accent: '#0d0d0d' },
  },
  {
    id: 'revuelto', name: 'Revuelto', maker: 'Lamborghini',
    real: { hp: 1015, kg: 1772, topKmh: 350, drivetrain: 'AWD', engine: 'V12H' },
    stats: { topSpeed: 4.0, acceleration: 7.0, handling: 7.6, drift: 4.2, nitro: 8.8 },
    bestFor: 'Sprint — Night City (hybrid boost out of corners)',
    shape: { length: 4.95, width: 2.03, height: 1.16, noseDrop: 0.85, cabinPos: 0.12, cabinLength: 0.37, tail: 'flat', spoiler: 'lip', intakes: 'side', defaultPaint: '#ffd400', accent: '#111111' },
  },
  {
    id: 'laferrari', name: 'LaFerrari', maker: 'Ferrari',
    real: { hp: 963, kg: 1255, topKmh: 350, drivetrain: 'RWD', engine: 'V12H' },
    stats: { topSpeed: 4.6, acceleration: 7.8, handling: 8.0, drift: 7.0, nitro: 5.8 },
    bestFor: 'Sprint — Mountain Pass (balanced all-rounder)',
    shape: { length: 4.7, width: 1.99, height: 1.12, noseDrop: 0.65, cabinPos: 0.05, cabinLength: 0.38, tail: 'fastback', spoiler: 'active', intakes: 'side', defaultPaint: '#d0021b', accent: '#141414' },
  },
  {
    id: 'sf90', name: 'SF90 Stradale', maker: 'Ferrari',
    real: { hp: 986, kg: 1570, topKmh: 340, drivetrain: 'AWD', engine: 'V8H' },
    stats: { topSpeed: 3.4, acceleration: 7.6, handling: 8.8, drift: 4.0, nitro: 7.4 },
    bestFor: 'Circuit — Night City',
    shape: { length: 4.71, width: 1.97, height: 1.19, noseDrop: 0.55, cabinPos: 0.05, cabinLength: 0.4, tail: 'kamm', spoiler: 'lip', intakes: 'side', defaultPaint: '#c40018', accent: '#1b1b1b' },
  },
  {
    id: 'valkyrie', name: 'Valkyrie', maker: 'Aston Martin',
    real: { hp: 1160, kg: 1030, topKmh: 350, drivetrain: 'RWD', engine: 'V12' },
    stats: { topSpeed: 4.6, acceleration: 9.4, handling: 10, drift: 5.0, nitro: 4.0 },
    bestFor: 'Circuit — Coastal Highway (cornering king)',
    shape: { length: 4.5, width: 1.92, height: 1.06, noseDrop: 0.9, cabinPos: 0.25, cabinLength: 0.3, tail: 'fin', spoiler: 'swan', intakes: 'side', defaultPaint: '#00665e', accent: '#c4ff00' },
  },
  {
    id: 'dbs_superleggera', name: 'DBS Superleggera', maker: 'Aston Martin',
    real: { hp: 715, kg: 1693, topKmh: 340, drivetrain: 'RWD', engine: 'V12TT' },
    stats: { topSpeed: 3.4, acceleration: 4.4, handling: 5.4, drift: 10, nitro: 8.4 },
    bestFor: 'Drift — Night City (longest slides)',
    shape: { length: 4.71, width: 1.97, height: 1.28, noseDrop: 0.3, cabinPos: -0.15, cabinLength: 0.4, tail: 'fastback', spoiler: 'lip', intakes: 'side', defaultPaint: '#3b4048', accent: '#8a6b3a' },
  },
];

export const DEFAULT_CAR_ID = 'huayra';

export function getCar(id: string): CarDef {
  return CARS.find((c) => c.id === id) ?? CARS.find((c) => c.id === DEFAULT_CAR_ID)!;
}

export const carDisplayName = (c: CarDef): string => `${c.maker} ${c.name}`;

/** Physics parameters derived from real data + gameplay stats. */
export interface CarPhysics {
  mass: number;
  power: number; // W
  topSpeed: number; // m/s
  launchAccel: number; // m/s^2
  muLat: number;
  muLong: number;
  drivetrain: Drivetrain;
  frontDrive: number; // fraction of drive torque to front axle
  driftStat: number;
  nitroCapacity: number; // seconds
  gearTop: number[]; // m/s at redline per gear
  redline: number;
}

export function gameTopKmh(stat: number): number {
  return 336 + (stat - 3.4) * 14; // 3.4 -> 336 km/h, 10 -> 428 km/h
}

export function carPhysics(car: CarDef): CarPhysics {
  const s = car.stats;
  const awd = car.real.drivetrain === 'AWD';
  const topSpeed = fromKmh(gameTopKmh(s.topSpeed));
  // Acceleration stat sets effective power-to-weight; mass stays real for collisions.
  const mass = car.real.kg;
  const wPerKg = 230 + s.acceleration * 62; // W/kg (game scale)
  const power = wPerKg * mass * (VEHICLE.powerScale / 0.62);
  const launchAccel = (awd ? VEHICLE.launchAccelAWD : VEHICLE.launchAccelRWD) + (s.acceleration - 5) * VEHICLE.launchAccelPerAccelStat;
  const muLat = VEHICLE.muLateral + (s.handling - 5) * VEHICLE.handlingMuPerStat + (awd ? VEHICLE.awdGripBonus : 0);
  const muLong = VEHICLE.muLongitudinal + (awd ? VEHICLE.awdGripBonus : 0);
  const gears = 7;
  const gTop = topSpeed * VEHICLE.topGearOverspeed;
  const gearTop: number[] = [];
  for (let i = 0; i < gears; i++) {
    // progressive ratios: first gear ~ 30% of top-gear speed
    const f = 0.3 + 0.7 * Math.pow(i / (gears - 1), 1.15);
    gearTop.push(gTop * f);
  }
  return {
    mass, power, topSpeed, launchAccel, muLat, muLong,
    drivetrain: car.real.drivetrain,
    frontDrive: awd ? 0.42 : 0,
    driftStat: s.drift,
    nitroCapacity: NITRO.capacityBase + (s.nitro - 5) * NITRO.capacityPerStat,
    gearTop,
    redline: car.real.engine.startsWith('V12') ? 9000 : car.real.engine === 'W16' ? 7000 : 8500,
  };
}

/** Composite niche scores used for balance verification (see tests/cars.test.ts). */
export const NICHES: Record<string, (s: CarStats, c: CarDef) => number> = {
  'Drift — Coastal Highway (high-speed sweepers)': (s) => s.topSpeed * 0.4 + s.drift * 0.6,
  'Sprint — Coastal Highway': (s) => s.topSpeed * 0.7 + s.acceleration * 0.3 + s.handling * 0.1,
  'Drag — quarter mile (AWD launch)': (s, c) => s.acceleration * 0.6 + s.topSpeed * 0.2 + s.nitro * 0.2 + (c.real.drivetrain === 'AWD' ? 1.5 : 0),
  'Circuit — long races (largest nitro tank)': (s) => s.nitro * 1 + s.topSpeed * 0.2,
  'Drift — Mountain Pass': (s) => s.drift * 0.7 + s.handling * 0.3,
  'Circuit — Mountain Pass (AWD grip with slide control)': (s, c) => s.handling * 0.5 + s.drift * 0.3 + s.topSpeed * 0.2 + (c.real.drivetrain === 'AWD' ? 1.5 : 0),
  'Sprint — Night City (hybrid boost out of corners)': (s, c) => s.nitro * 0.5 + s.handling * 0.3 + s.acceleration * 0.2 + (c.real.drivetrain === 'AWD' ? 0.8 : 0),
  'Sprint — Mountain Pass (balanced all-rounder)': (s) => Math.min(s.acceleration, s.handling, s.drift) + s.nitro * 0.1,
  'Circuit — Night City': (s, c) => s.handling * 0.5 + s.acceleration * 0.3 + s.nitro * 0.2 + (c.real.drivetrain === 'AWD' ? 0.5 : 0),
  'Circuit — Coastal Highway (cornering king)': (s) => s.handling * 0.6 + s.acceleration * 0.4,
  'Drift — Night City (longest slides)': (s) => s.drift * 0.8 + s.nitro * 0.2,
};
