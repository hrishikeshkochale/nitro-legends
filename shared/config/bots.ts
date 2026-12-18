// AI driver tuning.
export const BOT = {
  lookAheadBase: 9,
  lookAheadPerSpeed: 0.42,
  insideBias: 2.5,
  steerGain: 1.6,
  curvatureSpan: 6, // samples either side used for curvature
  lateralAccel: 17, // m/s^2 cornering budget at full skill
  brakeDecel: 13,
  stuckTime: 2.0,
  reverseTime: 1.2,
  nitroCurvature: 0.002,
  skillMin: 0.55,
  skillMax: 0.95,
  laneSpread: 2.5,
  maxLevel: 30, // lobby level shown for bots is random up to this
  names: ['Blaze', 'Vortex', 'Nova', 'Rook', 'Zephyr', 'Kit', 'Echo', 'Jinx'],
} as const;

/** Server bots: drift-mode behaviour and per-room simulation limits. */
export const BOT_DRIFT = {
  entryNear: 12, // m ahead: start of the window checked for a corner
  entryFar: 45, // m ahead: end of that window
  entryTurn: 0.55, // rad of heading change in the window that starts a drift
  flickMinSpeed: 14, // m/s
  entrySpeed: 23, // m/s: drift bots brake to this before a corner
  entryBrake: 0.8,
  entrySlack: 1.15, // no flick above entrySpeed x this: keep braking
  brakeDecel: 9, // m/s^2 assumed when planning the entry brake
  flickTime: 0.25, // s of handbrake flick
  targetAngle: 0.5, // rad held during the slide
  angleGain: 6,
  holdThrottle: 0.75,
  exitFar: 25, // m ahead checked for the corner ending
  exitTurn: 0.2, // rad: less heading change than this ahead ends the slide
  minHold: 0.5, // s
  maxHold: 4, // s
  spinAngle: 0.9, // rad: give up the slide and recover
  recoverAngle: 0.15, // rad: slide considered over
  recoverGain: 3,
  recoverThrottle: 0.35,
  maxRecover: 1.5, // s
  cooldown: 0.6, // s of grip driving between drifts
} as const;

export const BOT_SIM = {
  maxStepsPerTick: 24, // fixed sim steps per server tick (cap catch-up after a stall)
  proxyMaxExtrapolation: 0.25, // s: player proxies in the bot world are extrapolated at most this far
  holdHandbrake: true, // handbrake held on the grid before GO (brake at standstill would select reverse)
} as const;
