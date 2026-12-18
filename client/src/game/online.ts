// Online play controller: connects menu -> lobby -> race -> results based on the room phase.
import { getCar } from '../../../shared/cars';
import { RoomSettings, RoomView } from '../../../shared/lobby';
import { MSG } from '../../../shared/sim/protocol';
import type { App } from '../app';
import { Net, roomInfo } from '../net/net';
import { PaintFinish } from '../render/paint';
import { LobbyScreen } from '../ui/lobby';
import { buildResults, podiumLine, sortedRacers } from '../ui/results';
import { loadProfile, saveProfile, StoredProfile } from './profile';
import { NetRace } from './netRace';

export class Online {
  readonly net = new Net();
  race: NetRace | null = null;
  private lobby: LobbyScreen | null = null;
  private resultsSeq = -1;
  private results: { root: HTMLElement; refresh(st: RoomView): void } | null = null;
  private profile: StoredProfile = loadProfile();
  private leaving = false;

  constructor(readonly app: App) {
    this.net.onState = () => this.onState();
    this.net.onLeave = (code) => this.onDisconnect(code);
  }

  async create(name: string): Promise<void> {
    this.setName(name);
    await this.net.create(this.profile);
    this.afterJoin();
  }

  async join(name: string, code: string): Promise<void> {
    this.setName(name);
    const info = await roomInfo(code);
    if (!info.exists) throw new Error(`Room ${code} not found`);
    if (info.clients >= info.max) throw new Error(`Room ${code} is full`);
    await this.net.join(code, this.profile);
    this.afterJoin();
  }

  private setName(n: string): void {
    this.profile.name = n;
    saveProfile(this.profile);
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
          if (p.carId) this.profile.carId = p.carId;
          if (p.paint) this.profile.paint = p.paint;
          saveProfile(this.profile);
          this.net.send(MSG.profile, p);
        },
        ready: (on) => this.net.send(MSG.ready, on),
        start: () => this.net.send(MSG.start),
        chat: (t) => this.net.send(MSG.chat, t),
        emote: (e) => this.net.send(MSG.emote, e),
        leave: () => void this.leave(),
      });
      this.app.setScreen('lobby', this.lobby.root);
    }
    this.lobby.render(st);
  }

  private onState(): void {
    const st = this.net.state;
    if (!st || this.leaving || !st.code || !st.settings || !st.players || !st.chat) return; // first full state not decoded yet
    const me = st.players.get(this.net.id);
    const spectating = !me || me.spectator;
    if (st.phase === 'lobby' || spectating) {
      if (this.race) this.endRace();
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
    });
    this.app.setScreen('results', this.results.root);
    const mode = st.settings.mode;
    this.race?.session.showPodium(sortedRacers(st).filter((p) => !p.dnf).slice(0, 3).map((p) => ({
      place: p.pos, name: p.name, carId: p.carId, paint: p.paint, finish: p.finish, line: podiumLine(mode, p),
    })));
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
    if (this.leaving) return;
    this.endRace();
    this.app.closeOnline(code === 4000 || code === 1000 ? '' : 'Disconnected from the server');
  }
}
