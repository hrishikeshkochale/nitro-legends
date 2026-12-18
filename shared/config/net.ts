// Networking tuning.
export const NET = {
  serverPort: 2567,
  hostPort: 8080,
  snapshotHz: 20,
  serverTickHz: 20,
  interpDelayMs: 100,
  maxExtrapolateMs: 250,
  snapBufferSize: 32,
  pingIntervalMs: 1000,
  clockSamples: 8,
  maxSpeedSlack: 1.6, // reject snapshots faster than topSpeed * this
  teleportSlack: 12, // m allowed beyond max-speed travel between snapshots
  roomCodeLength: 5,
  roomCodeAlphabet: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
  maxPlayers: 8,
  reconnectWindowSec: 30,
  reconnectRetryMs: 1500, // client retry interval while the connection is down
  chatMaxLength: 140,
  chatHistory: 40,
  nameMaxLength: 16,
  smoothCorrectionRate: 12, // 1/s visual error decay for remote cars
  remoteSnapDistance: 25, // m, larger errors snap instead of smoothing
  maxJumpPerFrame: 6, // m, interpolation smoothness threshold used in tests
  maxFrameJerk: 0.35, // m: max change of per-frame displacement between consecutive frames (smoothness test)
  transitSmoothing: 0.06, // EMA factor for snapshot transit-time estimate when transit grows
  transitDropSmoothing: 0.35, // faster EMA when transit shrinks (recovers from load hitches)
  maxJitterDelayMs: 150, // cap on the jitter allowance added to the interpolation delay
  jitterSmoothing: 0.08, // EMA factor for transit jitter
  jitterDelayMul: 2.5, // extra interpolation delay = jitter * this
  playbackRateLimit: 0.06, // playback clock may run at most +-6% off real time while converging
  playbackGain: 0.002, // 1/ms: how fast the playback clock converges to its target
  playbackSnapMs: 600, // re-sync the playback clock when this far off
  hermiteMaxGapMs: 400, // fall back to linear interpolation across larger gaps
  clockOffsetSmoothing: 0.25,
} as const;
