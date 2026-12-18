// Wire protocol shared by client and server: message names, snapshot packing, room codes.
import { NET } from '../config';
import { Q4, V3 } from '../math';

export const MSG = {
  snap: 'snap', // client -> server: number[] (packed CarSnap)
  snaps: 's', // server -> client: { t, s: Record<sessionId, number[]> }
  ping: 'ping', // client -> server: { c: clientTime, rtt }
  pong: 'pong', // server -> client: { c, s: serverTime }
  chat: 'chat',
  emote: 'emote',
  settings: 'settings', // host -> server: Partial<RoomSettings>
  profile: 'profile', // client -> server: name / car / paint / driver
  ready: 'ready',
  start: 'start', // host -> server
  raceEvent: 'rev', // server -> client: RaceEvent + extra
  driftEvent: 'dev', // client -> server -> clients: drift banked etc.
  backToLobby: 'lobby',
  rematch: 'rematch',
  kick: 'kick',
  toast: 'toast',
  loaded: 'loaded', // client -> server: race scene built, ready for the countdown
  stats: 'stats', // client -> server: mode stats for the results screen
} as const;

export const SNAP_FLAGS = { nitro: 1, drift: 2, brake: 4, reverse: 8, handbrake: 16, reset: 32, air: 64 } as const;

export interface CarSnap {
  t: number; // sender time in the server clock (ms)
  p: V3;
  q: Q4;
  v: V3;
  steer: number;
  rpm: number; // 0..1
  gear: number;
  flags: number;
  drift: number; // drift angle (rad)
  score: number; // drift score so far
  nitro: number; // nitro tank 0..1
}

const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r4 = (x: number) => Math.round(x * 10000) / 10000;

export const SNAP_LEN = 18;

export function packSnap(s: CarSnap): number[] {
  return [
    Math.round(s.t), r3(s.p.x), r3(s.p.y), r3(s.p.z), r4(s.q.x), r4(s.q.y), r4(s.q.z), r4(s.q.w),
    r3(s.v.x), r3(s.v.y), r3(s.v.z), r3(s.steer), r3(s.rpm), s.gear, s.flags, r3(s.drift), Math.round(s.score), r3(s.nitro),
  ];
}

export function unpackSnap(a: unknown): CarSnap | null {
  if (!Array.isArray(a) || a.length < SNAP_LEN) return null;
  for (let i = 0; i < a.length; i++) if (typeof a[i] !== 'number' || !Number.isFinite(a[i])) return null;
  const n = a as number[];
  const ql = Math.hypot(n[4], n[5], n[6], n[7]) || 1;
  return {
    t: n[0], p: { x: n[1], y: n[2], z: n[3] }, q: { x: n[4] / ql, y: n[5] / ql, z: n[6] / ql, w: n[7] / ql },
    v: { x: n[8], y: n[9], z: n[10] }, steer: n[11], rpm: n[12], gear: n[13], flags: n[14], drift: n[15], score: n[16],
    nitro: n[17],
  };
}

export function makeRoomCode(rand: () => number = Math.random): string {
  const a = NET.roomCodeAlphabet;
  let s = '';
  for (let i = 0; i < NET.roomCodeLength; i++) s += a[Math.floor(rand() * a.length)];
  return s;
}

export function normalizeRoomCode(input: string): string {
  const allowed = new Set(NET.roomCodeAlphabet);
  return input.toUpperCase().split('').filter((c) => allowed.has(c)).join('').slice(0, NET.roomCodeLength);
}

export function isRoomCode(s: string): boolean {
  return s.length === NET.roomCodeLength && [...s].every((c) => NET.roomCodeAlphabet.includes(c));
}
