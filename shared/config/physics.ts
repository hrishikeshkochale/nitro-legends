// Physics world + vehicle controller tuning. Every number that affects driving lives here.
export const PHYSICS = {
  gravity: 14.5, // m/s^2, heavier than real for planted arcade feel
  fixedDt: 1 / 120, // simulation step (s)
  maxSubSteps: 8, // per rendered frame
  groundFriction: 0.4,
  wallFriction: 0.05, // walls are slippery so cars scrape along instead of sticking
  wallRestitution: 0.15,
  wallHeight: 1.6,
  wallDepth: 1.2, // m the wall surface reaches below the road edge
  roadBeyondWall: 0.2, // m the road collision surface continues past the wall line
  wallMinStep: 0.2, // m of forward progress a wall point must make over the previous one (inside of hairpins)
  wallTipBlend: 8, // wall points either side of a hairpin tip over which its height step is blended
  carRestitution: 0.25,
  carFriction: 0.3,
  killPlaneBelowTrack: 40, // reset if this far under lowest road point
} as const;

export const VEHICLE = {
  // Chassis geometry (defaults; per-car models may scale it)
  chassisHalf: { x: 0.98, y: 0.32, z: 2.25 },
  comOffsetY: -0.28, // centre of mass below chassis centre (stability)
  inertiaScale: { x: 1.3, y: 1.15, z: 1.1 }, // multipliers on box inertia
  wheelRadius: 0.36,
  wheelWidth: 0.3,
  wheelbaseHalf: 1.42,
  trackHalf: 0.86,
  wheelAttachY: -0.05, // suspension top relative to chassis centre

  // Suspension
  suspensionRest: 0.38,
  suspensionTravel: 0.3,
  springHz: 1.9,
  dampingRatioBump: 0.32,
  dampingRatioRebound: 0.55,
  antiRoll: 0.75, // fraction of spring rate used by anti-roll bars
  maxSuspensionForceMul: 5, // cap per-wheel force as multiple of static corner load
  tireForceHeight: 0.35, // 0 = apply at contact point, 1 = at COM height (reduces roll)

  // Tyres
  muLateral: 1.65,
  muLongitudinal: 1.5,
  handlingMuPerStat: 0.035, // added lateral mu per handling stat point above 5
  awdGripBonus: 0.06,
  slipPeak: 0.13, // rad, slip angle of peak lateral force
  slipFalloff: 0.82, // force fraction retained far past the peak
  lowSpeedSlipRef: 3.0, // m/s, floor for slip-angle denominator
  rollingResistance: 0.012,
  idleBrakeSpeed: 0.8, // m/s, below this with no input the car parks
  parkingDamping: 6,

  // Aero
  downforcePerV2: 0.0011, // N per (m/s)^2 per kg
  aeroBalanceFront: 0.45,

  // Steering
  maxSteerLow: 0.58, // rad at standstill
  maxSteerHigh: 0.085, // rad at steerSpeedRef
  steerSpeedRef: 75, // m/s
  steerSpeedCurve: 1.25,
  steerRate: 4.8, // rad/s of input change at standstill
  steerRateHigh: 2.4, // rad/s of input change at steerSpeedRef (keyboard taps turn in smoothly at speed)
  steerReturnRate: 18, // wheels re-centre in well under 0.1 s so the car stops turning when the key is let go
  driftSteerBonus: 0.22, // extra steer range during drift for countersteer (rad)

  // Engine & drivetrain
  powerScale: 0.62, // real hp -> game watts multiplier
  launchAccelRWD: 9.6, // m/s^2 traction-limited launch
  launchAccelAWD: 10.0,
  launchAccelPerAccelStat: 0.45,
  idleRpm: 1000,
  powerCurvePeak: 0.86, // fraction of redline where power peaks
  powerCurveLow: 0.42, // power fraction at idle
  topGearOverspeed: 1.07, // top gear redline speed vs configured top speed
  shiftUpRpm: 0.93,
  shiftDownRpm: 0.5,
  shiftTime: 0.1, // s without drive during a shift
  brakeDecel: 15, // m/s^2 at full brake (before mu clamp)
  brakeFront: 0.62,
  reverseMaxSpeed: 14,
  reverseAccel: 6,
  engineBrake: 0.9, // m/s^2 decel off-throttle
  nitroPowerMul: 1.6,
  nitroTopSpeedMul: 1.1,
  nitroLaunchMul: 1.45,

  // Arcade assists
  yawDamping: 0.55, // extra yaw damping when gripping (fraction of inertia)
  angularDamping: 0.3,
  linearDamping: 0.0,
  airUprightTorque: 7.0,
  airDampingAng: 2.2,
  groundUprightTorque: 2.5,
  steerAssistYaw: 0.45, // blends yaw rate toward steering target at low/mid speed
  yawSettleRate: 30, // 1/s: how fast rotation beyond what the steering asks for is shed (car stops turning when the key is let go)
  // Grip-mode assists (outside drifts)
  steerSlipMargin: 1.4, // max steer = angle for a grip-limited turn + this x slipPeak (no front scrub at speed)
  yawGripMargin: 1.05, // the steering assist never asks for more yaw than the tyres can hold (x grip limit)
  lowSpeedYawBoost: 0.8, // rad/s extra yaw allowed at a crawl (hairpins pivot), fading to 0 at lowSpeedYawRef
  lowSpeedYawRef: 25, // m/s
  frictionCircleGrip: 0.35, // how much drive/brake force eats lateral grip in normal driving
  frictionCircleDrift: 0.85, // same, while drifting or on the handbrake (throttle steers the slide)
  gripAssistSpeed: [5, 12] as readonly [number, number], // m/s: rearGripBias and frictionCircleGrip fade in between these (at a crawl cars pivot free of walls)
  frontSkidVisual: 0.5,
  wheelspinSkidVisual: 0.35, // wheelspin smoke while rolling (traction control look); full smoke on launches
  launchSmokeSpeed: 6, // m/s, below this wheelspin smokes fully // front-tyre scrub shows less smoke/skid than a rear slide
  rearGripBias: 1.2, // rear lateral mu multiplier outside drifts, at speed (slight understeer = stable)
  stabilityAngle: 0.05, // rad of slide allowed before stability control catches it (outside drifts)
  stabilityGain: 8, // 1/s, how fast the slide beyond stabilityAngle is pulled back
  stabilityMaxYawAccel: 14, // rad/s^2
} as const;

export const DRIFT = {
  minSpeed: 11, // m/s to enter/maintain a drift
  handbrakeRearGrip: 0.3, // rear lateral mu multiplier while handbrake held
  handbrakeLongMu: 0.8,
  rearGripRWD: 0.62, // rear lateral mu multiplier while drifting
  rearGripAWD: 0.82,
  driftStatGripPerPoint: 0.018, // reduces rear grip with drift stat
  slipEntry: false, // true = a big enough slide with throttle starts a drift by itself (off: only handbrake / brake-tap)
  dirSwitchAngle: 0.06, // rad of slip the other way before a drift changes sides
  enterAngle: 0.17, // rad slip (body vs velocity) to register drift state when slipEntry is on
  exitAngle: 0.14, // rad, drift ends below this for exitHold seconds
  exitHold: 0.2,
  brakeTapEntry: false, // brake-tap drift entry (off: players brake while turning all the time; handbrake drifts)
  brakeTapMax: 0.2, // s, brake press shorter than this + steer starts a drift
  tapWindow: 0.25, // s after the tap in which steer + throttle must follow
  tapSteerDuring: 0.5, // steering needed while the brake is tapped
  tapMaxSpeed: 42, // m/s (~150 km/h): above this a brake tap is just braking (handbrake still drifts)
  tapMinSteer: 0.6,
  tapMinThrottle: 0.5,
  entryYawKick: 0.6, // rad/s yaw impulse on handbrake/brake-tap entry
  targetAngle: 0.6, // rad (~34 deg) neutral-steer drift angle
  steerAngleRange: 0.32, // rad added by full steer into the drift
  counterAngleRange: 0.55, // rad removed by full countersteer (enough to straighten and end the drift)
  throttleAngle: 0.1, // rad added at full throttle
  minTargetAngle: 0, // the controller may straighten the car completely
  maxTargetAngle: 0.92,
  assistGainRWD: 3.6, // yaw-rate controller gain (1/s)
  assistGainAWD: 1.9,
  assistGainPerStat: 0.12,
  maxAssistYawAccel: 14, // rad/s^2
  spinGuardAngle: 0.95, // rad (~55 deg): past this the drift assist pulls back hard so a drift never becomes a spin
  spinGuardGain: 3, // gain multiplier beyond spinGuardAngle (also lifts the AWD yaw limit)
  holdToDrift: true, // the drift lasts only while the drift key is held; letting go straightens the car
  handbrakeLockTime: 0.25, // s the rear wheels stay locked at the start of a held drift (the flick); after that the key just holds the slide
  releaseGain: 2.2, // drift controller gain multiplier while straightening after the key is released
  liftThrottle: 0.15, // below this throttle (no handbrake) the drift is released (holdToDrift off)
  recoverRate: 2.5, // 1/s, rear grip returns to normal while recovering
  momentumKeep: 0.75, // fraction of lateral tyre drag returned along velocity
  driveAlongVelocity: 0.6, // fraction of drive force applied along velocity in drift
} as const;

export const NITRO = {
  capacityBase: 3.2, // seconds of boost at capacity stat 5
  capacityPerStat: 0.25,
  startFill: 0.35, // fraction at race start
  fillDriftPerSec: 0.12, // fraction/s while drifting (scaled by angle factor)
  fillSlipstreamPerSec: 0.07,
  fillNearMiss: 0.06,
  fillAirPerSec: 0.15,
  slipstreamRange: 22, // m behind another car
  slipstreamCone: 0.25, // rad half-angle
  slipstreamMinSpeed: 25,
  slipstreamDragReduction: 0.25,
  nearMissDist: 2.4,
  nearMissMinRelSpeed: 12,
  nearMissCooldown: 1.5,
  minAirTime: 0.25,
} as const;

/** Car-to-car contact on the player's own car (see shared/sim/softBump.ts). */
export const BUMP = {
  stiffness: 60, // m/s^2 of push per metre the two cars overlap
  damping: 9, // m/s^2 of push per m/s the other car is closing in
  maxAccel: 32, // m/s^2: hardest push another car can give (a shove, never a launch)
  range: 9, // m between centres: beyond this the overlap test is skipped
} as const;

export const RESET = {
  flippedUpDot: 0.15, // body up · world up below this counts as flipped
  flippedTime: 1.8,
  stuckSpeed: 1.0,
  stuckTime: 4.0, // when throttle held and not moving
  offRoadDistance: 4, // m beyond road edge
  offRoadTime: 3.0,
  resetLift: 1.2,
  invulnTime: 1.0,
} as const;
