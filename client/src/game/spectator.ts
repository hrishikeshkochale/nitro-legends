// Late joiners watch the race in progress: follow one racer, steer left/right to switch, see standings.
import { PlayerView, RoomView } from '../../../shared/lobby';
import { el } from '../ui/dom';
import { fmtTime } from '../ui/hud';
import { RaceSession } from './raceSession';
import { RemoteCars } from './remoteCars';

export class SpectatorView {
  private readonly banner: HTMLElement;
  private targetId = '';
  private order: string[] = [];

  constructor(private readonly session: RaceSession, private readonly remotes: RemoteCars) {
    session.spectating = true;
    session.controlsEnabled = false;
    session.frozen = true;
    session.hud.root.classList.add('spectator');
    this.banner = el('div', 'spectate-banner');
    this.banner.id = 'spectate-banner';
    session.hud.root.append(this.banner);
    session.onSpectateSwitch = (dir) => this.cycle(dir);
  }

  private cycle(dir: number): void {
    if (!this.order.length) return;
    const i = Math.max(0, this.order.indexOf(this.targetId));
    this.targetId = this.order[(i + dir + this.order.length) % this.order.length];
  }

  update(st: RoomView, now: number): void {
    const racers: PlayerView[] = [];
    st.players.forEach((p) => { if (!p.spectator && this.remotes.cars.has(p.id)) racers.push(p); });
    racers.sort((a, b) => a.pos - b.pos);
    this.order = racers.map((p) => p.id);
    if (!this.order.includes(this.targetId)) this.targetId = this.order[0] ?? '';
    const rc = this.remotes.cars.get(this.targetId);
    this.session.spectate = rc?.visible ? rc.entity : null;
    const p = st.players.get(this.targetId);
    const racing = st.raceStart > 0 && now >= st.raceStart;
    const time = p?.finished ? p.finishTime : racing ? now - st.raceStart : 0;
    this.banner.textContent = p
      ? `SPECTATING  ${p.name}  ·  P${p.pos}/${racers.length}  ·  ${fmtTime(time)}   —   ← → switch car · C camera`
      : 'SPECTATING — waiting for racers…';
  }

  dispose(): void { this.banner.remove(); }
}
