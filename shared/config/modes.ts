// Game mode and race rule tuning.
export const MODES = {
  countdownSec: 3,
  countdownLeadMs: 600, // delay before "3" so all clients get the start time
  loadTimeoutMs: 12000, // max wait for every client to load the track before the countdown starts anyway
  lapsMin: 1,
  lapsMax: 10,
  defaultLaps: 3,
  finishGraceSec: 30, // after the winner finishes, others have this long
  checkpointSpacing: 120, // m between checkpoints along the spline
  checkpointRadiusExtra: 6, // m beyond road half-width still counted
  checkpointMaxGap: 45, // m: a checkpoint only counts if the previous sample was this close to it (anti-shortcut)
  wrongWayAngle: 2.2, // rad between heading and track direction
  wrongWayTime: 1.0,
  resultsHoldSec: 4,
  drift: {
    timeLimitSec: 120,
    minAngleDeg: 12,
    pointsPerUnit: 0.12, // points = angleDeg * speedKmh * dt * this
    comboStep: 0.5, // multiplier gained per chained drift
    comboMax: 5,
    chainWindowSec: 1.6, // straight time allowed between drifts to keep combo
    bankMinScore: 50,
    tandemDistance: 14,
    tandemMul: 1.5,
    wallPenaltyLoseCombo: true,
    endGraceMs: 1500, // server waits this long after the time limit for final scores
  },
  drag: {
    distances: { quarter: 402.336, half: 804.672 },
    defaultDistance: 'quarter' as 'quarter' | 'half',
    launchGreenLow: 0.62, // rev fraction window for perfect launch
    launchGreenHigh: 0.78,
    launchBoost: 1.18, // traction multiplier for perfect launch, first 1.5 s
    launchBoostTime: 1.5,
    badLaunchMul: 0.82,
    perfectShiftLow: 0.9,
    perfectShiftHigh: 0.98,
    goodShiftLow: 0.82,
    perfectShiftBonus: 0.12, // power bonus fraction after a perfect shift (instant shift too)
    goodShiftBonus: 0.05, // power bonus fraction after a good shift
    shiftBonusTime: 1.2, // s the shift power bonus lasts
    lateShiftPenalty: 0.12, // s extra shift time
    limiterLateTime: 0.12, // s on the rev limiter before a shift counts as late
    limiterRpm: 0.985, // rpm fraction treated as 'on the limiter'
    shiftLightRpm: 0.88,
    nitroDurationSec: 2.6,
    nitroPowerMul: 1.15, // extra power on top of normal nitro while the timed shot burns
    trapLengthM: 20,
    falseStartPenaltySec: 0.5,
    revRiseRate: 0.85, // rpm fraction/s while holding throttle at the line
    revFallRate: 1.1, // rpm fraction/s when releasing at the line
    revLimit: 1.0,
    botTargetRpm: 0.7,
    botShiftRpm: 0.93,
    botNitroGear: 3, // 0-based gear index where bots fire the nitro shot
    leaveSpeed: 1.0, // m/s: the car has left the line (reaction time)
    zeroToKmh: 100,
  },
} as const;
