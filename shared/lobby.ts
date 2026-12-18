// Lobby settings shared by client UI and server validation.
import { LOBBY, MODES, NET } from './config';
import { CARS, DEFAULT_CAR_ID } from './cars';
import { DEFAULT_TRACK_FOR_MODE, getTrackDef, ModeId, TRACK_DEFS } from './tracks/defs';

export type Phase = 'lobby' | 'countdown' | 'racing' | 'results';
export type DragDistance = 'quarter' | 'half';
export const MODE_IDS: ModeId[] = ['circuit', 'sprint', 'drag', 'drift'];
export const MODE_LABELS: Record<ModeId, string> = { circuit: 'Circuit', sprint: 'Sprint', drag: 'Drag', drift: 'Drift' };

export interface RoomSettings {
  mode: ModeId;
  track: string;
  laps: number;
  bots: number;
  drag: DragDistance;
  driftTime: number;
  collisions: boolean;
}

export const DEFAULT_SETTINGS: RoomSettings = {
  mode: 'circuit', track: DEFAULT_TRACK_FOR_MODE.circuit, laps: MODES.defaultLaps, bots: LOBBY.defaultBots,
  drag: MODES.drag.defaultDistance, driftTime: MODES.drift.timeLimitSec, collisions: true,
};

/** Merge a (possibly hostile) partial update into valid settings. */
export function sanitizeSettings(cur: RoomSettings, patch: Partial<Record<keyof RoomSettings, unknown>>): RoomSettings {
  const s = { ...cur };
  if (typeof patch.mode === 'string' && (MODE_IDS as string[]).includes(patch.mode)) s.mode = patch.mode as ModeId;
  if (typeof patch.track === 'string' && TRACK_DEFS.some((t) => t.id === patch.track)) s.track = patch.track;
  if (!getTrackDef(s.track).modes.includes(s.mode)) s.track = DEFAULT_TRACK_FOR_MODE[s.mode];
  if (typeof patch.laps === 'number' && Number.isFinite(patch.laps)) s.laps = Math.round(Math.min(MODES.lapsMax, Math.max(MODES.lapsMin, patch.laps)));
  if (typeof patch.bots === 'number' && Number.isFinite(patch.bots)) s.bots = Math.round(Math.min(LOBBY.maxBots, Math.max(0, patch.bots)));
  if (patch.drag === 'quarter' || patch.drag === 'half') s.drag = patch.drag;
  if (typeof patch.driftTime === 'number' && (LOBBY.driftTimes as readonly number[]).includes(patch.driftTime)) s.driftTime = patch.driftTime;
  if (typeof patch.collisions === 'boolean') s.collisions = patch.collisions;
  return s;
}

export function sanitizeName(n: unknown): string {
  const s = typeof n === 'string' ? n.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, NET.nameMaxLength) : '';
  return s || 'Racer';
}
export function sanitizeCar(id: unknown): string {
  return typeof id === 'string' && CARS.some((c) => c.id === id) ? id : DEFAULT_CAR_ID;
}
export function sanitizeColor(c: unknown, fallback: string): string {
  return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback;
}
export const FINISHES = ['gloss', 'matte', 'pearlescent', 'chrome', 'chameleon'] as const;
export function sanitizeFinish(f: unknown): string {
  return typeof f === 'string' && (FINISHES as readonly string[]).includes(f) ? f : 'gloss';
}
export function sanitizeChat(t: unknown): string {
  return typeof t === 'string' ? t.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, NET.chatMaxLength) : '';
}

/** Read-only view of a player as the client sees it in room state. */
export interface PlayerView {
  id: string; name: string; carId: string; paint: string; finish: string; driver: string;
  ready: boolean; bot: boolean; connected: boolean; ping: number; slot: number; joinOrder: number;
  pos: number; lap: number; cp: number; finished: boolean; finishTime: number; bestLap: number; lastLap: number;
  dnf: boolean; score: number; emote: string; emoteAt: number; level: number; spectator: boolean; stats: string;
}
export interface ChatView { from: string; name: string; text: string; t: number; system: boolean }
export interface RoomView {
  code: string; phase: Phase; hostId: string; raceSeq: number;
  countdownEnd: number; raceStart: number; raceDeadline: number;
  settings: RoomSettings;
  players: { forEach(cb: (p: PlayerView, id: string) => void): void; get(id: string): PlayerView | undefined; size: number };
  chat: { forEach(cb: (c: ChatView) => void): void; length: number };
}

/** Per-mode stats a client reports at the end of its run (shown on the results screen). */
export interface RunStats {
  topKmh?: number;
  reactionMs?: number; zeroTo100Ms?: number; trapKmh?: number; etMs?: number; launch?: string; perfectShifts?: number; shifts?: number;
  bestChain?: number; maxCombo?: number;
}
const STAT_NUM = ['topKmh', 'reactionMs', 'zeroTo100Ms', 'trapKmh', 'etMs', 'perfectShifts', 'shifts', 'bestChain', 'maxCombo'] as const;
const LAUNCHES = ['perfect', 'good', 'wheelspin', 'bogged'];

export function sanitizeStats(m: unknown): RunStats {
  const out: RunStats = {};
  if (!m || typeof m !== 'object') return out;
  const o = m as Record<string, unknown>;
  for (const k of STAT_NUM) {
    const v = o[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e9) out[k] = Math.round(v * 10) / 10;
  }
  if (typeof o.launch === 'string' && LAUNCHES.includes(o.launch)) out.launch = o.launch;
  return out;
}

export function parseStats(s: string): RunStats {
  try { return sanitizeStats(JSON.parse(s || '{}')); } catch { return {}; }
}
