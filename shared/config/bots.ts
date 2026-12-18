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
  names: ['Blaze', 'Vortex', 'Nova', 'Rook', 'Zephyr', 'Kit', 'Echo', 'Jinx'],
} as const;
