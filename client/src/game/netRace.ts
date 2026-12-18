// Multiplayer race glue: server countdown, snapshot send/receive, remote cars, HUD from room state.
import * as THREE from 'three';
import { MODES, NET, NITRO } from '../../../shared/config';
import { PlayerView, RoomView } from '../../../shared/lobby';
import { MSG, packSnap, SNAP_FLAGS, unpackSnap } from '../../../shared/sim/protocol';
import { inSlipstream, isNearMiss, CarKinematics } from '../../../shared/sim/slipstream';
import { toKmh } from '../../../shared/math';
import { Net, SnapsMsg } from '../net/net';
import { fmtTime } from '../ui/hud';
import { RaceSession } from './raceSession';
import { RemoteCars } from './remoteCars';
import { ModeRules } from './modeRules';
import { RoomSettings } from '../../../shared/lobby';
import { DriverTags } from './driverTags';
import { SpectatorView } from './spectator';

export class NetRace {
  readonly remotes: RemoteCars;
  readonly rules: ModeRules;
  readonly raceSeq: number;
  private sendAcc = 0;
  private lastResets = 0;
  private finishedLocal = false;
  private goShownAt = 0;
  private wrongTimer = 0;
  private nearMissCd = 0;
  private loadedSent = false;
  private framesRendered = 0;
  readonly tags: DriverTags;
  /** Set when we joined mid-race: watch instead of drive. */
  readonly spectator: SpectatorView | null;

  constructor(readonly net: Net, readonly session: RaceSession, state: RoomView) {
    this.raceSeq = state.raceSeq;
    this.remotes = new RemoteCars(session, state.settings.collisions);
    const st = state.settings;
    const settings: RoomSettings = { mode: st.mode, track: st.track, laps: st.laps, bots: st.bots, drag: st.drag, driftTime: st.driftTime, collisions: st.collisions };
    this.rules = new ModeRules(session, net, settings, this.remotes);
    this.lastResets = session.vehicle.resets;
    session.controlsEnabled = false;
    session.frozen = true;
    this.tags = new DriverTags(session.hud.root, net.id, state.raceSeq);
    net.onSnaps = (m, arrival) => this.onSnaps(m, arrival);
    net.onRaceEvent = (e) => this.onRaceEvent(e);
    net.onDriftEvent = (e) => this.onDriftEvent(e);
    session.onFixedStep.push((dt) => this.fixedStep(dt));
    session.onDriftEvent.push((e) => { if (e.type === 'bank' && e.points > 2000) net.send(MSG.driftEvent, { type: 'bank', points: e.points }); });
    this.syncPlayers(state);
    this.spectator = state.players.get(net.id)?.spectator ? new SpectatorView(session, this.remotes) : null;
  }

  private get state(): RoomView | null { return this.net.state; }

  /** Create remote entities for every other racer in the room. */
  syncPlayers(st: RoomView): void {
    const seen = new Set<string>();
    st.players.forEach((p, id) => {
      if (id === this.net.id || p.spectator) return;
      seen.add(id);
      this.remotes.ensure(p);
    });
    for (const id of [...this.remotes.cars.keys()]) if (!seen.has(id)) { this.remotes.remove(id); this.tags.remove(id); }
  }

  private onSnaps(m: SnapsMsg, arrival: number): void {
    for (const id in m.s) {
      if (id === this.net.id) continue;
      const list = m.s[id];
      for (const raw of list) {
        const s = unpackSnap(raw);
        if (s) this.remotes.push(id, s, arrival);
      }
    }
  }

  private name(id: string): string { return this.state?.players.get(id)?.name ?? 'Racer'; }

  private onRaceEvent(e: Record<string, unknown>): void {
    const mine = e.id === this.net.id;
    const hud = this.session.hud;
    const st = this.state;
    if (e.type === 'lap' && mine && st) {
      const laps = st.settings.laps;
      const lap = Number(e.lap);
      if (st.settings.mode === 'circuit' && lap < laps) hud.popup(lap === laps - 1 ? 'FINAL LAP' : `LAP ${lap + 1}/${laps}`, 'blue');
      if (e.best && lap > 1) hud.popup(`BEST LAP ${fmtTime(Number(e.lapTime))}`, 'green');
    } else if (e.type === 'finish') {
      if (mine) {
        this.finishedLocal = true;
        this.rules.onFinish();
        const pos = st?.players.get(this.net.id)?.pos ?? 0;
        hud.popup(`FINISHED  P${pos}`, 'green');
        if (st) this.tags.say(st, this.net.id, 'finish', this.net.clock.now());
        if (st?.settings.mode !== 'drag') this.session.enableAutopilot(true);
      } else {
        hud.popup(`${this.name(String(e.id))} finished`, '');
        if (st) this.tags.say(st, String(e.id), 'finish', this.net.clock.now());
      }
    }
  }

  private onDriftEvent(e: Record<string, unknown>): void {
    if (e.type === 'bank') this.session.hud.popup(`${this.name(String(e.id))} +${Number(e.points).toLocaleString()}`, 'pink');
  }

  private kin(): CarKinematics[] {
    const out: CarKinematics[] = [];
    for (const rc of this.remotes.cars.values()) {
      if (!rc.visible) continue;
      const q = rc.entity.quaternion;
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      out.push({ position: rc.track.pose.p, velocity: rc.track.pose.v, forward: { x: f.x, y: f.y, z: f.z } });
    }
    return out;
  }

  private fixedStep(dt: number): void {
    const v = this.session.vehicle;
    const me: CarKinematics = { position: v.position, velocity: v.velocity, forward: v.forward };
    const others = this.kin();
    v.slipstream = inSlipstream(me, others);
    this.nearMissCd = Math.max(0, this.nearMissCd - dt);
    if (this.nearMissCd <= 0 && others.some((o) => isNearMiss(me, o))) {
      v.addNitro(NITRO.fillNearMiss);
      this.nearMissCd = NITRO.nearMissCooldown;
      this.session.hud.popup('NEAR MISS', 'blue');
    }
  }

  /** Per frame, after the session update. */
  update(dt: number): void {
    const st = this.state;
    if (!st) return;
    const now = this.net.clock.now();
    const s = this.session;
    // countdown / start
    if (!this.loadedSent && ++this.framesRendered >= 3) { this.loadedSent = true; this.net.send(MSG.loaded, this.raceSeq); }
    const toGo = st.raceStart > 0 ? st.raceStart - now : Number.POSITIVE_INFINITY;
    this.rules.go = toGo <= 0;
    s.scene.signal(st.raceStart > 0 ? toGo : null);
    if (this.spectator) { this.updateSpectator(st, now, toGo, dt); return; }
    this.rules.update(now, st.raceDeadline);
    if (toGo > 0) {
      s.controlsEnabled = this.rules.stagedControls;
      s.frozen = true;
      if (!st.raceStart) s.hud.setCountdown('WAITING FOR RACERS…', 'small');
      else s.hud.setCountdown(toGo <= MODES.countdownSec * 1000 ? String(Math.ceil(toGo / 1000)) : '', 'big');
    } else if (!this.goShownAt) {
      this.goShownAt = now;
      s.controlsEnabled = true;
      s.frozen = false;
      s.hud.setCountdown('GO!', 'go');
    } else if (now - this.goShownAt > 900) s.hud.setCountdown('');
    // send our snapshot at 20 Hz
    this.sendAcc += dt;
    if (this.sendAcc >= 1 / NET.snapshotHz) {
      this.sendAcc = Math.min(this.sendAcc - 1 / NET.snapshotHz, 0.05);
      this.sendSnap(now);
    }
    this.remotes.update(now, dt);
    this.updateHud(st, now, dt);
    this.tags.watch(st, now, st.raceStart > 0 && now >= st.raceStart && st.phase !== 'results');
    this.tags.update(st, this.remotes, this.session.gfx.camera, now);
  }

  private sendSnap(now: number): void {
    const v = this.session.vehicle;
    const inp = this.session.lastInput;
    let flags = 0;
    if (v.nitroActive) flags |= SNAP_FLAGS.nitro;
    if (v.drift.active) flags |= SNAP_FLAGS.drift;
    if (inp.brake > 0.1 && !v.gearbox.reverse) flags |= SNAP_FLAGS.brake;
    if (v.gearbox.reverse) flags |= SNAP_FLAGS.reverse;
    if (inp.handbrake) flags |= SNAP_FLAGS.handbrake;
    if (!v.wheels.some((w) => w.contact)) flags |= SNAP_FLAGS.air;
    if (v.resets !== this.lastResets) { flags |= SNAP_FLAGS.reset; this.lastResets = v.resets; }
    this.net.send(MSG.snap, packSnap({
      t: now, p: v.position, q: v.rotation, v: v.velocity, steer: v.steerAngle, rpm: v.gearbox.rpmNorm, gear: v.gearbox.gear,
      flags, drift: v.drift.angle, score: this.session.drift.total, nitro: v.nitro,
    }));
  }

  private racers(st: RoomView): PlayerView[] {
    const out: PlayerView[] = [];
    st.players.forEach((p) => { if (!p.spectator) out.push(p); });
    return out;
  }

  private updateHud(st: RoomView, now: number, dt: number): void {
    const s = this.session, v = s.vehicle;
    const me = st.players.get(this.net.id);
    const tr = s.scene.track;
    const tan = tr.frameAt(v.lastProjS).t;
    const wrong = Math.abs(v.headingError(tan)) > MODES.wrongWayAngle && v.speed > 4 && !this.finishedLocal;
    this.wrongTimer = wrong ? this.wrongTimer + dt : 0;
    const racing = st.raceStart > 0 && now >= st.raceStart;
    const laps = st.settings.mode === 'circuit' ? st.settings.laps : 1;
    const drift = st.settings.mode === 'drift';
    s.hud.update({
      ...s.hudBase(),
      position: me?.pos ?? 1, total: this.racers(st).length,
      lap: Math.min(laps, (me?.lap ?? 0) + 1), laps,
      timeMs: me?.finished ? me.finishTime : racing ? now - st.raceStart : 0,
      bestLapMs: me?.bestLap ?? 0, ping: Math.round(this.net.clock.rtt), wrongWay: this.wrongTimer > MODES.wrongWayTime,
      mode: st.settings.mode,
      ...this.rules.hudExtras(),
      ...(drift ? { driftScore: s.drift.total, driftCombo: s.drift.combo, driftLive: s.drift.live, timeLeftMs: Math.max(0, st.raceDeadline - now) } : {}),
    });
    s.hud.drawMap(s.minimapDots());
    this.updateBoard(st);
  }

  private updateBoard(st: RoomView): void {
    const rows = this.racers(st).sort((a, b) => a.pos - b.pos).map((p) => ({
      pos: p.pos, name: p.name, color: p.paint, ping: p.ping, me: p.id === this.net.id, bot: p.bot, away: !p.connected,
    }));
    this.session.hud.setBoard(rows);
  }

  private updateSpectator(st: RoomView, now: number, toGo: number, dt: number): void {
    const s = this.session;
    this.spectator!.update(st, now);
    if (toGo > 0) s.hud.setCountdown(st.raceStart && toGo <= MODES.countdownSec * 1000 ? String(Math.ceil(toGo / 1000)) : '', 'big');
    else s.hud.setCountdown('');
    this.remotes.update(now, dt);
    this.tags.watch(st, now, st.raceStart > 0 && now >= st.raceStart && st.phase !== 'results');
    this.tags.update(st, this.remotes, s.gfx.camera, now);
    s.hud.drawMap(s.minimapDots());
    this.updateBoard(st);
  }

  debugInfo(): Record<string, unknown> {
    const st = this.state;
    const remotes = [...this.remotes.cars.values()].map((rc) => ({ id: rc.id, visible: rc.visible, x: rc.entity.position.x, z: rc.entity.position.z, speedKmh: toKmh(rc.entity.vis.speed), buffered: rc.track.buf.snaps.length, delay: Math.round(rc.track.buf.delay) }));
    const positions: Record<string, number> = {};
    st?.players.forEach((p, id) => { positions[id] = p.pos; });
    return { id: this.net.id, phase: st?.phase, remotes, positions, ping: Math.round(this.net.clock.rtt), spectating: !!this.spectator };
  }

  dispose(): void {
    this.net.onSnaps = null;
    this.net.onRaceEvent = null;
    this.net.onDriftEvent = null;
    this.remotes.dispose();
    this.tags.dispose();
    this.spectator?.dispose();
  }
}
