// UI / HUD tuning and progression.
export const UI = {
  minimapSize: 180,
  nameTagMaxDist: 220,
  emoteDurationMs: 2500,
  popupDurationMs: 1400,
  catchphraseMs: 2600,
  catchphraseCooldownMs: 5000,
  tagHeight: 1.6,
} as const;
export const INPUT = {
  driftKeys: ['KeyX'] as readonly string[], // the only keys that drift (handbrake)
  padDeadzone: 0.2, // stick travel ignored around centre
  padWakeAxis: 0.5, // a controller is only used after its stick moves this far from rest...
  padWakeButton: 0.5, // ...or a button is pressed this far
  toastMs: 3500,
} as const;
export const PROGRESSION = {
  xpPerRace: 100,
  xpPerWin: 150,
  xpPerPodium: 60,
  dnfFactor: 0.3, // share of the race XP for a DNF
  maxDriftXp: 300,
  xpPerPositionGained: 15,
  xpPerDriftPoint: 0.01,
  levelXp: 600,
  unlocks: { matte: 1, pearlescent: 3, chrome: 5, chameleon: 8 } as Record<string, number>,
} as const;
export const LOBBY = {
  emotes: ['👍', '😂', '🔥', '😱', '🏁', '👋', '😎', '💨'],
  paints: ['#d81e2a', '#ff7a00', '#ffd400', '#2ecc40', '#00c2ff', '#1f4fff', '#8e2cff', '#ff3ea5', '#f5f5f5', '#1a1a1a', '#7d8590', '#c9a227'],
  chatRateMs: 600, // min ms between chat messages per player
  maxBots: 7,
  quickBots: 3, // bots added by the menu's 'Race the bots' button
  defaultBots: 0,
  driftTimes: [60, 120, 180],
} as const;
