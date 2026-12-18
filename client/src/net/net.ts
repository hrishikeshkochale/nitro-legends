// Connection to the Colyseus room server: create/join by code, messages, clock sync, ping.
import { Client, Room } from 'colyseus.js';
import { NET } from '../../../shared/config';
import { RoomView } from '../../../shared/lobby';
import { MSG } from '../../../shared/sim/protocol';
import { ClockSync } from './clock';

export interface Profile { name: string; carId: string; paint: string; finish: string; driver: string; level: number }
export type SnapsMsg = { t: number; s: Record<string, number[][]> };

export function serverUrl(): string {
  const env = import.meta.env.VITE_SERVER_URL;
  if (env) return env.replace(/\/$/, '');
  if (location.port === '5173' || location.port === '4173') return `${location.protocol}//${location.hostname}:${NET.serverPort}`;
  return location.origin;
}

export class Net {
  readonly client = new Client(serverUrl());
  readonly clock = new ClockSync();
  room: Room<RoomView> | null = null;
  onSnaps: ((m: SnapsMsg, arrival: number) => void) | null = null;
  onRaceEvent: ((e: Record<string, unknown>) => void) | null = null;
  onDriftEvent: ((e: Record<string, unknown>) => void) | null = null;
  onState: (() => void) | null = null;
  onLeave: ((code: number) => void) | null = null;
  private pingTimer = 0;

  get id(): string { return this.room?.sessionId ?? ''; }
  get state(): RoomView | null { return (this.room?.state as RoomView | undefined) ?? null; }

  async create(p: Profile): Promise<void> { this.attach(await this.client.create<RoomView>('race', p)); }
  async join(code: string, p: Profile): Promise<void> { this.attach(await this.client.joinById<RoomView>(code, p)); }

  private attach(room: Room<RoomView>): void {
    this.room = room;
    room.onMessage(MSG.pong, (m: { c: number; s: number }) => this.clock.onPong(m.c, m.s));
    room.onMessage(MSG.snaps, (m: SnapsMsg) => this.onSnaps?.(m, this.clock.now()));
    room.onMessage(MSG.raceEvent, (e: Record<string, unknown>) => this.onRaceEvent?.(e));
    room.onMessage(MSG.driftEvent, (e: Record<string, unknown>) => this.onDriftEvent?.(e));
    room.onMessage(MSG.toast, () => { /* reserved */ });
    room.onStateChange(() => this.onState?.());
    room.onLeave((code) => { this.stopPing(); this.onLeave?.(code); });
    room.onError(() => { /* surfaced via onLeave */ });
    this.ping();
    // fast initial sync, then the regular interval
    for (let i = 1; i <= 4; i++) setTimeout(() => this.ping(), i * 150);
    this.pingTimer = window.setInterval(() => this.ping(), NET.pingIntervalMs);
  }

  private ping(): void {
    if (!this.room) return;
    try { this.room.send(MSG.ping, { c: performance.now(), rtt: Math.round(this.clock.rtt) }); } catch { /* closed */ }
  }

  private stopPing(): void { clearInterval(this.pingTimer); this.pingTimer = 0; }

  send(type: string, msg?: unknown): void {
    if (!this.room) return;
    try { this.room.send(type, msg); } catch { /* connection closed */ }
  }

  async leave(): Promise<void> {
    this.stopPing();
    const r = this.room;
    this.room = null;
    if (r) await r.leave(true).catch(() => undefined);
  }
}

/** Quick existence check used before joining by code. */
export async function roomInfo(code: string): Promise<{ exists: boolean; clients: number; locked: boolean; max: number }> {
  try {
    const r = await fetch(`${serverUrl()}/api/room/${encodeURIComponent(code)}`);
    return await r.json();
  } catch {
    return { exists: false, clients: 0, locked: false, max: NET.maxPlayers };
  }
}
