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
  chatMaxLength: 140,
  chatHistory: 40,
  nameMaxLength: 16,
  smoothCorrectionRate: 12, // 1/s visual error decay for remote cars
  remoteSnapDistance: 25, // m, larger errors snap instead of smoothing
  maxJumpPerFrame: 6, // m, interpolation smoothness threshold used in tests
} as const;
