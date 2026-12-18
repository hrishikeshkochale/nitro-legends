// Online play controller: connects menu -> lobby -> race -> results based on the room phase.
import { getCar } from '../../../shared/cars';
import { RoomSettings, RoomView } from '../../../shared/lobby';
import { MSG } from '../../../shared/sim/protocol';
import type { App } from '../app';
import { Net, roomInfo } from '../net/net';
import { PaintFinish } from '../render/paint';
import { LobbyScreen } from '../ui/lobby';
import { buildResults, podiumLine, ResultsView, sortedRacers } from '../ui/results';
import { NetRace } from './netRace';

export class Online {
  readonly net = new Net();
  race: NetRace | null = null;
  private lobby: LobbyScreen | null = null;
  private resultsSeq = -1;
  private results: ResultsView | null = null;
  private leaving = false;

  constructor(readonly app: App) {
    this.net.onState = () => this.onState();
    this.net.onLeave = (code) => this.onDisconnect(code);
    this.net.onReconnecting = (on) => this.showReconnecting(on);
  }

  private reconnectEl: HTMLElement | null = null;

  private showReconnecting(on: boolean): void {
    if (on && !this.reconnectEl) {
      const d = document.createElement('div');
      d.id = 'reconnect-overlay';
      d.className = 'reconnect-overlay';
      d.innerHTML = '<div class="spinner"></div><div>Connection lost — reconnecting…</div><small>Your slot is kept for 30 seconds</small>';
      document.body.append(d);
      this.reconnectEl = d;
    } else if (!on && this.reconnectEl) { this.reconnectEl.remove(); this.reconnectEl = null; }
  }

  async create(bots?: number): Promise<void> {
    await this.net.create(this.app.profile);
    if (bots) this.net.send(MSG.settings, { bots });
    this.afterJoin();
  }

  async join(code: string): Promise<void> {
    const info = await roomInfo(code);
    if (!info.exists) throw new Error(`Room ${code} not found`);
    if (info.clients >= info.max) throw new Error(`Room ${code} is full`);
    await this.net.join(code, this.app.profile);
    this.afterJoin();
  }

  /** The local profile changed (garage): push it to the room. */
  profileChanged(): void {
    const p = this.app.profile;
    this.net.send(MSG.profile, { carId: p.carId, paint: p.paint, finish: p.finish, driver: p.driver, level: p.level });
  }

  private openGarage(): void {
    this.lobby = null;
    this.app.showGarage(() => { const st = this.net.state; if (st) this.showLobby(st); }, 'Back to lobby');
  }

  private afterJoin(): void {
    const code = this.net.state?.code ?? this.net.room?.roomId ?? '';
    history.replaceState(null, '', `${location.pathname}?join=${code}`);
    this.onState();
  }

  private showLobby(st: RoomView): void {
    if (!this.lobby || this.app.screen !== 'lobby') {
      this.lobby = new LobbyScreen(() => this.net.id, {
        settings: (p: Partial<RoomSettings>) => this.net.send(MSG.settings, p),
        profile: (p) => {
          const prof = this.app.profile;
          if (p.carId) prof.carId = p.carId;
          if (p.paint) prof.paint = p.paint;
          this.app.setProfile(prof);
        },
        garage: () => this.openGarage(),
        ready: (on) => this.net.send(MSG.ready, on),
        start: () => this.net.send(MSG.start),
        chat: (t) => this.net.send(MSG.chat, t),
        emote: (e) => this.net.send(MSG.emote, e),
        leave: () => void this.leave(),
      });
      this.app.setScreen('lobby', this.lobby.root);
      this.app.setShowroomView('lobby');
    }
    this.lobby.render(st);
  }

  private onState(): void {
    const st = this.net.state;
    if (!st || this.leaving || !st.code || !st.settings || !st.players || !st.chat) return; // first full state not decoded yet
    const me = st.players.get(this.net.id);
    if (st.phase === 'lobby' || !me) {
      if (this.race) this.endRace();
      if (this.app.screen === 'garage') return; // stay in the garage; the lobby re-renders on return
      this.showLobby(st);
      return;
    }
    if (!this.race || this.race.raceSeq !== st.raceSeq) this.beginRace(st);
    this.race?.syncPlayers(st);
    if (st.phase === 'results' && this.resultsSeq !== st.raceSeq) {
      this.resultsSeq = st.raceSeq;
      this.showResults(st);
    } else if (st.phase === 'results') this.results?.refresh(st);
  }

  private beginRace(st: RoomView): void {
    this.endRace();
    const me = st.players.get(this.net.id)!;
    this.lobby = null;
    // spectators get a parked placeholder car on the last grid slot; the camera follows the racers instead
    const session = this.app.startSession({
      trackId: st.settings.track, mode: st.settings.mode, laps: st.settings.laps,
      carId: getCar(me.carId).id, paint: me.paint, finish: me.finish as PaintFinish, gridSlot: me.slot,
    });
    if (this.app.params.has('autopilot')) session.enableAutopilot(true);
    this.race = new NetRace(this.net, session, st);
  }

  private showResults(st: RoomView): void {
    this.results = buildResults(st, this.net.id, {
      rematch: () => this.net.send(MSG.rematch),
      lobby: () => this.net.send(MSG.backToLobby),
      leave: () => void this.leave(),
    }, this.app.settings.units === 'mph');
    this.app.setScreen('results', this.results.root);
    const xp = this.app.awardRace(st, this.net.id);
    if (xp) this.results.showXp(xp);
    const mode = st.settings.mode;
    const top = sortedRacers(st).filter((p) => !p.dnf).slice(0, 3);
    const me = st.players.get(this.net.id);
    const loser = me && !me.spectator && !top.some((p) => p.id === me.id) ? me.driver : null;
    this.race?.session.showPodium(top.map((p) => ({
      place: p.pos, name: p.name, carId: p.carId, paint: p.paint, finish: p.finish, line: podiumLine(mode, p), driver: p.driver,
    })), loser);
  }

  private endRace(): void {
    this.results = null;
    this.race?.dispose();
    this.race = null;
    this.app.endSession();
  }

  update(dt: number): void { this.race?.update(dt); }

  async leave(): Promise<void> {
    this.leaving = true;
    this.endRace();
    await this.net.leave();
    history.replaceState(null, '', location.pathname);
    this.app.closeOnline();
  }

  private onDisconnect(code: number): void {
    this.showReconnecting(false);
    if (this.leaving) return;
    this.endRace();
    this.app.closeOnline(code === 4000 || code === 1000 ? '' : 'Disconnected from the server');
  }
}
