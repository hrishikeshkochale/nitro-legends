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
/** Keyboard steering: a key is on/off, so the game ramps it (see shared/sim/keySteer.ts). Rates are in full locks per second. */
export const KEY_STEER = {
  startRate: 0.9, // steering speed the instant a key goes down (a tap = a small correction)
  startRateHigh: 0.6, // same at speedRef and above
  fullRate: 7, // steering speed once the key has been held for rampTime
  fullRateHigh: 4.5,
  rampTime: 0.22, // s for the steering speed to grow from startRate to fullRate
  rampTimeHigh: 0.34,
  speedRef: 70, // m/s: the 'High' values apply from here up
  releaseRate: 16, // back to centre when the key is let go
  reverseRate: 16, // through the centre when the opposite key is pressed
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
