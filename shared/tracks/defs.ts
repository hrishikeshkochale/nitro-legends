// Track definitions: control points for the spline road plus metadata.
export type ModeId = 'sprint' | 'circuit' | 'drag' | 'drift';
export type ThemeId = 'proving' | 'night' | 'sunset' | 'mountain' | 'drag';

export interface TrackDef {
  id: string;
  name: string;
  theme: ThemeId;
  modes: ModeId[];
  closed: boolean;
  halfWidth: number;
  shoulder: number; // drivable run-off beyond the painted edge before the wall
  points: [number, number, number][];
  widths?: number[];
  banks?: number[];
  /** arc length of the start/finish line */
  startS: number;
  /** grid layout: 'staggered' two columns, 'lanes' side by side (drag) */
  grid: 'staggered' | 'lanes';
  description: string;
}

export const TRACK_DEFS: TrackDef[] = [
  {
    id: 'proving_grounds', name: 'Proving Grounds', theme: 'proving', modes: ['circuit', 'sprint', 'drift'],
    closed: true, halfWidth: 8, shoulder: 3, startS: 60, grid: 'staggered',
    description: 'Short test loop with a chicane. Great for learning the handling.',
    points: [
      [0, 0, 0], [0, 0, 250], [40, 0, 330], [130, 0, 350], [220, 0, 300], [240, 0, 200],
      [200, 0, 120], [250, 0, 40], [240, 0, -80], [160, 0, -130], [60, 0, -110],
    ],
  },
  {
    id: 'night_city', name: 'Night City', theme: 'night', modes: ['circuit', 'sprint', 'drift'],
    closed: true, halfWidth: 8, shoulder: 2.5, startS: 80, grid: 'staggered',
    description: 'Neon downtown blocks on rain-soaked asphalt. Tight 90° corners and a fast boulevard.',
    points: [
      [0, 0, 0], [0, 0, 400], [30, 0, 470], [100, 0, 500], [380, 0, 500], [450, 0, 470], [480, 0, 400],
      [480, 0, 250], [450, 0, 200], [380, 0, 180], [300, 0, 160], [270, 0, 100], [300, 0, 40],
      [380, 0, 0], [420, 0, -80], [400, 0, -160], [320, 0, -200], [80, 0, -200], [20, 0, -170], [0, 0, -100],
    ],
  },
  {
    id: 'coastal_highway', name: 'Coastal Highway', theme: 'sunset', modes: ['sprint', 'circuit', 'drift'],
    closed: true, halfWidth: 8.5, shoulder: 3, startS: 80, grid: 'staggered',
    description: 'Sweeping clifftop highway at sunset. Long straights reward top speed.',
    points: [
      [0, 10, 0], [-60, 12, 300], [-40, 16, 600], [60, 22, 850], [250, 28, 950], [450, 24, 900],
      [560, 18, 700], [540, 12, 450], [620, 8, 250], [600, 6, 0], [480, 8, -180], [300, 10, -250],
      [120, 9, -200], [40, 9, -110],
    ],
    banks: [0, 0, 0.04, 0.05, 0, 0, 0.04, 0, 0, 0.05, 0.04, 0, 0, 0],
  },
  {
    id: 'mountain_pass', name: 'Mountain Pass', theme: 'mountain', modes: ['drift', 'sprint', 'circuit'],
    closed: true, halfWidth: 7, shoulder: 2.5, startS: 40, grid: 'staggered',
    description: 'Hairpins and switchbacks clinging to the mountainside. The drift spot.',
    points: [
      [0, 0, 0], [0, 6, 120], [0, 10, 200], [30, 12, 238], [60, 14, 200], [62, 18, 120], [60, 22, 40],
      [95, 24, 0], [130, 26, 40], [135, 30, 140], [150, 34, 230], [220, 38, 290], [320, 40, 280],
      [380, 38, 200], [390, 32, 100], [360, 26, 20], [400, 20, -60], [380, 14, -140], [300, 10, -180],
      [200, 6, -160], [130, 4, -200], [60, 2, -170], [10, 0, -100],
    ],
    widths: [7, 7, 8, 9, 8, 7, 8, 9, 8, 7, 7, 7, 7, 7, 7, 7, 7.5, 7, 7, 7, 7, 7, 7],
  },
  {
    id: 'drag_strip', name: 'Drag Strip', theme: 'drag', modes: ['drag'],
    closed: false, halfWidth: 17, shoulder: 3, startS: 60, grid: 'lanes',
    description: 'Floodlit straight with a staging tree. Quarter or half mile.',
    points: [[0, 0, 0], [0, 0, 1000], [0, 0, 2000], [0, 0, 3000], [0, 0, 4200]],
  },
];

export const DEFAULT_TRACK_FOR_MODE: Record<ModeId, string> = {
  sprint: 'coastal_highway',
  circuit: 'night_city',
  drag: 'drag_strip',
  drift: 'mountain_pass',
};

export function getTrackDef(id: string): TrackDef {
  return TRACK_DEFS.find((t) => t.id === id) ?? TRACK_DEFS[0];
}

export function tracksForMode(mode: ModeId): TrackDef[] {
  return TRACK_DEFS.filter((t) => t.modes.includes(mode));
}
