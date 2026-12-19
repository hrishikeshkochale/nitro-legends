// Camera rig tuning.
export const CAMERA = {
  fov: 62,
  fovSpeedGain: 14, // extra degrees at top speed
  fovNitroKick: 9,
  fovLerp: 4,
  near: 0.1,
  far: 4000,
  chase: { distance: 6.2, height: 2.1, lookHeight: 1.0, lookAhead: 4 },
  farChase: { distance: 10.5, height: 3.4, lookHeight: 1.0, lookAhead: 6 },
  hood: { forward: 0.4, height: 1.05 },
  bumper: { forward: 2.35, height: 0.55 },
  followStiffness: 9, // 1/s position smoothing
  yawStiffness: 10, // 1/s heading smoothing (stiffer: normal turns do not look like slides)
  speedPullback: 1.6, // extra distance at top speed
  driftSwing: 0.15, // camera swings toward velocity in drifts (small: only real X drifts show it)
  shakeNitro: 0.05,
  shakeImpact: 0.25,
  shakeDecay: 6,
  garageOrbitRadius: 7,
  garageTurntableSpeed: 0.35,
} as const;
