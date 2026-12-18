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
  /** Unexpected drop: true while we retry within the server's reconnection window, false once back. */
  onReconnecting: ((on: boolean) => void) | null = null;
  private pingTimer = 0;
  private closing = false;

  get id(): string { return this.room?.sessionId ?? ''; }
  get state(): RoomView | null { return (this.room?.state as RoomView | undefined) ?? null; }

  async create(p: Profile): Promise<void> { this.attach(await this.client.create<RoomView>('race', p)); }
  async join(code: string, p: Profile): Promise<void> {
    // a reload inside the reconnection window takes the old slot back
    const saved = loadToken();
    if (saved && saved.code === code) {
      try { this.attach(await this.client.reconnect<RoomView>(saved.token)); return; } catch { clearToken(); }
    }
    this.attach(await this.client.joinById<RoomView>(code, p));
  }

  private attach(room: Room<RoomView>): void {
    this.stopPing();
    this.room = room;
    saveToken(room.roomId, room.reconnectionToken);
    room.onMessage(MSG.pong, (m: { c: number; s: number }) => this.clock.onPong(m.c, m.s));
    room.onMessage(MSG.snaps, (m: SnapsMsg) => this.onSnaps?.(m, this.clock.now()));
    room.onMessage(MSG.raceEvent, (e: Record<string, unknown>) => this.onRaceEvent?.(e));
    room.onMessage(MSG.driftEvent, (e: Record<string, unknown>) => this.onDriftEvent?.(e));
    room.onMessage(MSG.toast, () => { /* reserved */ });
    room.onStateChange(() => this.onState?.());
    room.onLeave((code) => {
      this.stopPing();
      if (this.closing || code === CLOSE_NORMAL || code === CLOSE_CONSENTED) { clearToken(); this.onLeave?.(code); return; }
      void this.reconnect(room.reconnectionToken, code);
    });
    room.onError(() => { /* surfaced via onLeave */ });
    this.ping();
    // fast initial sync, then the regular interval
    for (let i = 1; i <= 4; i++) setTimeout(() => this.ping(), i * 150);
    this.pingTimer = window.setInterval(() => this.ping(), NET.pingIntervalMs);
  }

  private get open(): boolean { return !!this.room?.connection.isOpen; }

  private ping(): void {
    if (!this.open) return;
    try { this.room!.send(MSG.ping, { c: performance.now(), rtt: Math.round(this.clock.rtt) }); } catch { /* closed */ }
  }

  private stopPing(): void { clearInterval(this.pingTimer); this.pingTimer = 0; }

  send(type: string, msg?: unknown): void {
    if (!this.room || !this.open) return;
    try { this.room.send(type, msg); } catch { /* connection closed */ }
  }

  private async reconnect(token: string, code: number): Promise<void> {
    this.onReconnecting?.(true);
    if (this.holdReconnect > 0) { await new Promise((res) => setTimeout(res, this.holdReconnect)); this.holdReconnect = 0; }
    const deadline = performance.now() + NET.reconnectWindowSec * 1000;
    while (!this.closing && performance.now() < deadline) {
      try {
        const r = await this.client.reconnect<RoomView>(token);
        if (this.closing) { void r.leave(true).catch(() => undefined); return; }
        this.attach(r);
        this.onReconnecting?.(false);
        this.onState?.();
        return;
      } catch { await new Promise((res) => setTimeout(res, NET.reconnectRetryMs)); }
    }
    this.onReconnecting?.(false);
    clearToken();
    if (!this.closing) this.onLeave?.(code);
  }

  private holdReconnect = 0;

  /** Debug/e2e: drop the socket without leaving, as a network failure would (optionally stay offline a while). */
  dropConnection(holdMs = 0): void {
    this.holdReconnect = holdMs;
    try { this.room?.connection.close(CLOSE_DROPPED, 'simulated drop'); } catch { /* already closed */ }
  }

  async leave(): Promise<void> {
    this.closing = true;
    clearToken();
    this.stopPing();
    const r = this.room;
    this.room = null;
    if (r) await r.leave(true).catch(() => undefined);
  }
}

const CLOSE_NORMAL = 1000;
const CLOSE_CONSENTED = 4000;
const CLOSE_DROPPED = 4999;
const TOKEN_KEY = 'nitro.reconnect';

function saveToken(code: string, token: string): void {
  try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ code, token })); } catch { /* storage unavailable */ }
}
function loadToken(): { code: string; token: string } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(TOKEN_KEY) ?? 'null') as { code?: unknown; token?: unknown } | null;
    return v && typeof v.code === 'string' && typeof v.token === 'string' ? { code: v.code, token: v.token } : null;
  } catch { return null; }
}
function clearToken(): void {
  try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* storage unavailable */ }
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
