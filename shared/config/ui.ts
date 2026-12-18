// UI / HUD tuning and progression.
export const UI = {
  minimapSize: 180,
  nameTagMaxDist: 220,
  emoteDurationMs: 2500,
  popupDurationMs: 1400,
  catchphraseMs: 2600,
} as const;
export const PROGRESSION = {
  xpPerRace: 100,
  xpPerWin: 150,
  xpPerPositionGained: 15,
  xpPerDriftPoint: 0.01,
  levelXp: 600,
  unlocks: { matte: 1, pearlescent: 3, chrome: 5, chameleon: 8 } as Record<string, number>,
} as const;
