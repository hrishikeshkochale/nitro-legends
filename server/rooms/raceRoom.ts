// The race room: lobby (settings, profiles, ready, chat, emotes), countdown, race relay and results.
import { Client, Room, matchMaker } from '@colyseus/core';
import { BOT, LOBBY, MODES, NET } from '../../shared/config';
import { CARS, getCar } from '../../shared/cars';
import { DRIVERS } from '../../shared/drivers';
import { RaceEvent } from '../../shared/race';
import {
  DEFAULT_SETTINGS, RoomSettings, sanitizeCar, sanitizeStats, sanitizeChat, sanitizeColor, sanitizeFinish, sanitizeName, sanitizeSettings,
} from '../../shared/lobby';
import { MSG, makeRoomCode, packSnap, unpackSnap } from '../../shared/sim/protocol';
import { serverNow } from '../clock';
import { normalizeDriverString } from '../../shared/drivers';
import { ChatState, PlayerState, RoomState } from './schema';
import { RaceRunner } from './raceRunner';
import { BotRace } from './botRace';

interface JoinOptions { name?: unknown; carId?: unknown; paint?: unknown; finish?: unknown; driver?: unknown; level?: unknown }

export class RaceRoom extends Room<RoomState> {
  maxClients = NET.maxPlayers;
  state = new RoomState();
  private runner: RaceRunner | null = null;
  private botRace: BotRace | null = null;
  private botCounter = 0;
  private joinCounter = 0;
  private lastChat = new Map<string, number>();
  private phaseTimer: { clear(): void } | null = null;
  private loading = new Set<string>();

  async onCreate(): Promise<void> {
    let code = makeRoomCode();
    for (let i = 0; i < 20; i++) {
      const existing = await matchMaker.query({ roomId: code });
      if (!existing.length) break;
      code = makeRoomCode();
    }
    this.roomId = code;
    this.state.code = code;
    this.applySettings(DEFAULT_SETTINGS);
    this.setMetadata({ code });
    this.setPatchRate(1000 / NET.serverTickHz);
    this.clock.setInterval(() => this.tick(), 1000 / NET.serverTickHz);

    this.onMessage(MSG.ping, (c, m: { c?: unknown; rtt?: unknown }) => {
      c.send(MSG.pong, { c: typeof m?.c === 'number' ? m.c : 0, s: serverNow() });
      const p = this.state.players.get(c.sessionId);
      if (p && typeof m?.rtt === 'number' && Number.isFinite(m.rtt)) p.ping = Math.round(Math.min(9999, Math.max(0, m.rtt)));
    });
    this.onMessage(MSG.profile, (c, m: JoinOptions) => {
      const p = this.state.players.get(c.sessionId);
      if (!p || (this.state.phase !== 'lobby' && this.state.phase !== 'results')) return;
      this.applyProfile(p, m ?? {});
    });
    this.onMessage(MSG.ready, (c, m: unknown) => {
      const p = this.state.players.get(c.sessionId);
      if (p && this.state.phase === 'lobby') p.ready = m === true;
    });
    this.onMessage(MSG.settings, (c, m: Partial<Record<keyof RoomSettings, unknown>>) => {
      if (c.sessionId !== this.state.hostId || this.state.phase !== 'lobby' || !m || typeof m !== 'object') return;
      this.applySettings(sanitizeSettings(this.settings(), m));
      this.syncBots();
    });
    this.onMessage(MSG.start, (c) => {
      if (c.sessionId !== this.state.hostId) return;
      if (this.state.phase === 'lobby' && this.allReady()) this.startCountdown();
    });
    this.onMessage(MSG.rematch, (c) => {
      if (c.sessionId === this.state.hostId && this.state.phase === 'results') { this.syncBots(); this.startCountdown(); }
    });
    this.onMessage(MSG.backToLobby, (c) => {
      if (c.sessionId === this.state.hostId && this.state.phase === 'results') this.toLobby();
    });
    this.onMessage(MSG.chat, (c, m: unknown) => {
      const p = this.state.players.get(c.sessionId);
      const text = sanitizeChat(m);
      if (!p || !text) return;
      const now = serverNow();
      if (now - (this.lastChat.get(c.sessionId) ?? -1e9) < LOBBY.chatRateMs) return;
      this.lastChat.set(c.sessionId, now);
      this.pushChat(p.id, p.name, text, false);
    });
    this.onMessage(MSG.emote, (c, m: unknown) => {
      const p = this.state.players.get(c.sessionId);
      if (!p || typeof m !== 'string' || !(LOBBY.emotes as readonly string[]).includes(m)) return;
      p.emote = m;
      p.emoteAt = serverNow();
    });
    this.onMessage(MSG.snap, (c, m: unknown) => this.onSnap(c, m));
    this.onMessage(MSG.loaded, (c, seq: unknown) => {
      if (this.state.phase !== 'countdown' || seq !== this.state.raceSeq) return;
      this.loading.delete(c.sessionId);
      if (!this.loading.size) this.beginCountdown();
    });
    this.onMessage(MSG.stats, (c, m: unknown) => {
      const p = this.state.players.get(c.sessionId);
      if (p && !p.spectator && (this.state.phase === 'racing' || this.state.phase === 'results')) p.stats = JSON.stringify(sanitizeStats(m));
    });
    this.onMessage(MSG.driftEvent, (c, m: unknown) => {
      if (this.state.phase === 'racing' && m && typeof m === 'object') this.broadcast(MSG.driftEvent, { ...(m as object), id: c.sessionId }, { except: c });
    });
  }

  onJoin(client: Client, options: JoinOptions): void {
    const p = new PlayerState();
    p.id = client.sessionId;
    p.joinOrder = ++this.joinCounter;
    p.carId = getCar(sanitizeCar(options?.carId)).id;
    p.paint = getCar(p.carId).shape.defaultPaint;
    this.applyProfile(p, options ?? {});
    p.spectator = this.state.phase !== 'lobby';
    this.state.players.set(client.sessionId, p);
    if (!this.state.hostId) this.state.hostId = client.sessionId;
    this.pushChat('', '', `${p.name} joined${p.spectator ? ' (spectating)' : ''}`, true);
    this.syncBots();
  }

  async onLeave(client: Client, consented: boolean): Promise<void> {
    const p = this.state.players.get(client.sessionId);
    if (!p) return;
    if (!consented) {
      p.connected = false;
      try {
        await this.allowReconnection(client, NET.reconnectWindowSec);
        p.connected = true;
        return;
      } catch { /* window expired */ }
    }
    this.removePlayer(client.sessionId);
  }

  private removePlayer(id: string): void {
    const p = this.state.players.get(id);
    if (!p) return;
    this.state.players.delete(id);
    this.runner?.markDnf(id);
    if (this.loading.delete(id) && !this.loading.size && this.state.phase === 'countdown') this.beginCountdown();
    this.pushChat('', '', `${p.name} left`, true);
    this.syncBots();
    if (this.state.hostId === id) {
      const next = [...this.state.players.values()].filter((x) => !x.bot && x.connected).sort((a, b) => a.joinOrder - b.joinOrder)[0]
        ?? [...this.state.players.values()].filter((x) => !x.bot).sort((a, b) => a.joinOrder - b.joinOrder)[0];
      this.state.hostId = next ? next.id : '';
      if (next) this.pushChat('', '', `${next.name} is now the host`, true);
    }
  }

  /** Lobby only: keep `settings.bots` AI opponents in the player list, within the room's capacity. */
  private syncBots(): void {
    if (this.state.phase !== 'lobby' && this.state.phase !== 'results') return;
    const all = [...this.state.players.values()];
    const humans = all.filter((p) => !p.bot).length;
    const want = Math.max(0, Math.min(this.state.settings.bots, NET.maxPlayers - humans));
    const bots = all.filter((p) => p.bot).sort((a, b) => a.joinOrder - b.joinOrder);
    for (const b of bots.slice(want)) this.state.players.delete(b.id);
    const used = new Set(bots.slice(0, want).map((b) => b.name));
    for (let i = bots.length; i < want; i++) {
      const p = new PlayerState();
      p.id = `bot-${++this.botCounter}`;
      p.bot = true;
      p.ready = true;
      p.joinOrder = 1000 + this.botCounter;
      p.name = BOT.names.find((n) => !used.has(n)) ?? `Bot ${this.botCounter}`;
      used.add(p.name);
      const car = CARS[Math.floor(Math.random() * CARS.length)];
      p.carId = car.id;
      p.paint = sanitizeColor(LOBBY.paints[Math.floor(Math.random() * LOBBY.paints.length)], car.shape.defaultPaint);
      p.driver = `p:${DRIVERS[Math.floor(Math.random() * DRIVERS.length)].id}`;
      p.level = 1 + Math.floor(Math.random() * BOT.maxLevel);
      p.spectator = this.state.phase !== 'lobby';
      this.state.players.set(p.id, p);
    }
  }

  private applyProfile(p: PlayerState, m: JoinOptions): void {
    if (m.name !== undefined) p.name = sanitizeName(m.name);
    if (!p.name) p.name = 'Racer';
    if (m.carId !== undefined) p.carId = sanitizeCar(m.carId);
    if (m.paint !== undefined) p.paint = sanitizeColor(m.paint, p.paint);
    if (m.finish !== undefined) p.finish = sanitizeFinish(m.finish);
    if (m.driver !== undefined) p.driver = normalizeDriverString(m.driver);
    if (typeof m.level === 'number' && Number.isFinite(m.level)) p.level = Math.max(1, Math.min(999, Math.round(m.level)));
  }

  private settings(): RoomSettings {
    const s = this.state.settings;
    return sanitizeSettings(DEFAULT_SETTINGS, { mode: s.mode, track: s.track, laps: s.laps, bots: s.bots, drag: s.drag, driftTime: s.driftTime, collisions: s.collisions });
  }

  private applySettings(v: RoomSettings): void {
    const s = this.state.settings;
    s.mode = v.mode; s.track = v.track; s.laps = v.laps; s.bots = v.bots; s.drag = v.drag; s.driftTime = v.driftTime; s.collisions = v.collisions;
  }

  private allReady(): boolean {
    for (const p of this.state.players.values()) if (!p.bot && !p.spectator && p.connected && p.id !== this.state.hostId && !p.ready) return false;
    return true;
  }

  private pushChat(from: string, name: string, text: string, system: boolean): void {
    const c = new ChatState();
    c.from = from; c.name = name; c.text = text; c.t = serverNow(); c.system = system;
    this.state.chat.push(c);
    while (this.state.chat.length > NET.chatHistory) this.state.chat.shift();
  }

  private startCountdown(): void {
    const settings = this.settings();
    this.runner = new RaceRunner(settings, Number.MAX_SAFE_INTEGER);
    const racers = [...this.state.players.values()].filter((p) => p.connected || p.bot).sort((a, b) => a.joinOrder - b.joinOrder);
    racers.forEach((p, i) => {
      p.spectator = false;
      p.slot = i;
      p.pos = i + 1; p.lap = 0; p.cp = 0; p.finished = false; p.finishTime = 0; p.bestLap = 0; p.lastLap = 0; p.dnf = false; p.score = 0; p.stats = '';
      this.runner!.addRacer(p.id, p.carId, i);
    });
    for (const p of this.state.players.values()) if (!racers.includes(p)) p.spectator = true;
    this.botRace?.dispose();
    const bots = racers.filter((p) => p.bot).map((p) => ({ id: p.id, carId: p.carId, slot: p.slot }));
    this.botRace = bots.length ? new BotRace(settings, bots) : null;
    this.state.raceSeq++;
    this.state.countdownEnd = 0;
    this.state.raceStart = 0;
    this.state.raceDeadline = 0;
    this.state.phase = 'countdown';
    this.loading = new Set(racers.filter((p) => !p.bot && p.connected).map((p) => p.id));
    this.phaseTimer?.clear();
    const seq = this.state.raceSeq;
    this.phaseTimer = this.clock.setTimeout(() => { if (this.state.raceSeq === seq && !this.state.raceStart) this.beginCountdown(); }, MODES.loadTimeoutMs);
  }

  /** Everyone has loaded (or the load timeout hit): start the synced 3-2-1. */
  private beginCountdown(): void {
    if (!this.runner || this.state.raceStart) return;
    const now = serverNow();
    const start = now + MODES.countdownLeadMs + MODES.countdownSec * 1000;
    this.runner.startAt = start;
    this.state.countdownEnd = start;
    this.state.raceStart = start;
    this.state.raceDeadline = this.state.settings.mode === 'drift' ? start + this.state.settings.driftTime * 1000 : 0;
    this.loading.clear();
    this.phaseTimer?.clear();
    this.phaseTimer = this.clock.setTimeout(() => { if (this.state.phase === 'countdown') this.state.phase = 'racing'; }, start - now);
  }

  private toLobby(): void {
    this.runner = null;
    this.botRace?.dispose();
    this.botRace = null;
    this.state.phase = 'lobby';
    for (const p of this.state.players.values()) { p.ready = p.bot; p.spectator = false; }
    this.phaseTimer?.clear();
    this.syncBots();
  }

  private onSnap(c: Client, m: unknown): void {
    const ph = this.state.phase;
    if (!this.runner || (ph !== 'countdown' && ph !== 'racing') || !Array.isArray(m)) return;
    const s = unpackSnap(m);
    if (!s) return;
    this.handleEvents(this.runner.onSnap(c.sessionId, s, m as number[], serverNow()), c);
  }

  private handleEvents(ev: RaceEvent[] | null, c: Client | null): void {
    if (!ev || !this.runner) return;
    for (const e of ev) {
      if (e.type === 'checkpoint') c?.send(MSG.raceEvent, e);
      else this.broadcast(MSG.raceEvent, e);
      if (e.type === 'finish' && !this.runner.firstFinishAt) {
        this.runner.firstFinishAt = serverNow();
        if (this.state.settings.mode !== 'drift') this.state.raceDeadline = serverNow() + MODES.finishGraceSec * 1000;
      }
    }
  }

  private stepBots(now: number): void {
    const br = this.botRace, r = this.runner;
    if (!br || !r) return;
    br.prunePlayers(new Set(this.state.players.keys()));
    for (const p of this.state.players.values()) {
      if (p.bot) continue;
      const last = !p.spectator && p.connected ? r.lastSnap(p.id) : null;
      if (last) br.setPlayer(p.id, p.carId, last); else br.removePlayer(p.id);
    }
    const snaps = br.update(now, this.state.raceStart || Number.MAX_SAFE_INTEGER);
    if (!snaps) return;
    for (const [id, s] of snaps) {
      if (!this.state.players.has(id)) { br.remove(id); continue; }
      const raw = packSnap(s);
      const u = unpackSnap(raw);
      if (u) this.handleEvents(r.onSnap(id, u, raw, now), null);
    }
  }

  private botStats(): void {
    const br = this.botRace;
    if (!br) return;
    for (const id of br.bots.keys()) {
      const p = this.state.players.get(id);
      if (p && (p.finished || this.state.phase === 'results')) p.stats = JSON.stringify(br.stats(id));
    }
  }

  private tick(): void {
    const r = this.runner;
    if (!r || (this.state.phase !== 'countdown' && this.state.phase !== 'racing')) return;
    const now = serverNow();
    this.stepBots(now);
    const pend = r.takePending();
    if (pend) this.broadcast(MSG.snaps, { t: now, s: pend });
    for (const row of r.standings()) {
      const p = this.state.players.get(row.id);
      if (!p) continue;
      p.pos = row.pos; p.lap = row.lap; p.cp = row.cp; p.finished = row.finished; p.finishTime = row.finishTime;
      p.bestLap = row.bestLap; p.lastLap = row.lastLap; p.dnf = row.dnf; p.score = row.score;
    }
    if (this.state.phase !== 'racing') return;
    const deadline = this.state.raceDeadline;
    const grace = this.state.settings.mode === 'drift' ? MODES.drift.endGraceMs : 0;
    if (r.allDone() || (deadline && now >= deadline + grace)) {
      if (this.state.settings.mode === 'drift') r.finishAllAt(deadline - r.startAt);
      for (const p of this.state.players.values()) if (!p.spectator) r.markDnf(p.id);
      for (const row of r.standings()) {
        const p = this.state.players.get(row.id);
        if (p) { p.pos = row.pos; p.finished = row.finished; p.finishTime = row.finishTime; p.dnf = row.dnf; p.score = row.score; }
      }
      this.state.phase = 'results';
      this.botStats();
    } else this.botStats();
  }

  onDispose(): void {
    this.botRace?.dispose();
    this.botRace = null;
  }
}
