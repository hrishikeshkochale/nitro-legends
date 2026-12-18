// Server-side AI opponents: one shared physics world per race, stepped at the fixed sim rate from the
// room tick, emitting snapshots exactly like a player client so the relay/validation path is the same.
import { BOT_SIM, MODES, NET, PHYSICS } from '../../shared/config';
import { RoomSettings, RunStats, sanitizeStats } from '../../shared/lobby';
import { BotRacer, botSkill } from '../../shared/sim/botRacer';
import { CarSnap } from '../../shared/sim/protocol';
import { getTrack } from '../../shared/tracks/track';
import { PhysicsWorld, PROXY_GROUPS, RAPIER } from '../../shared/sim/world';
import { chassisHalf } from '../../shared/sim/vehicle';
import { getCar } from '../../shared/cars';
import { toKmh } from '../../shared/math';

export interface BotEntry { id: string; carId: string; slot: number }

export class BotRace {
  private readonly pw: PhysicsWorld;
  readonly bots = new Map<string, BotRacer>();
  private readonly top = new Map<string, number>();
  private readonly combo = new Map<string, number>();
  /** Kinematic stand-ins for human players' cars so bots bump into them (collisions on). */
  private readonly proxies = new Map<string, { body: RAPIER.RigidBody; snap: CarSnap | null }>();
  private acc = 0;
  private snapAcc = 0;
  private lastNow = 0;

  constructor(readonly settings: RoomSettings, entries: BotEntry[], rand: () => number = Math.random) {
    this.pw = new PhysicsWorld(getTrack(settings.track));
    entries.forEach((e, i) => {
      const sk = botSkill(i, rand);
      this.bots.set(e.id, new BotRacer(this.pw, e.carId, e.slot, {
        mode: settings.mode, skill: sk.skill, laneOffset: sk.laneOffset, dragDistance: MODES.drag.distances[settings.drag],
      }));
      this.top.set(e.id, 0);
    });
  }

  get size(): number { return this.bots.size; }

  /** Update (or create) a player's proxy from their latest snapshot. */
  setPlayer(id: string, carId: string, snap: CarSnap): void {
    if (!this.settings.collisions) return;
    let p = this.proxies.get(id);
    if (!p) {
      const body = this.pw.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(snap.p.x, snap.p.y, snap.p.z));
      const h = chassisHalf(getCar(carId));
      const col = this.pw.world.createCollider(RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z).setCollisionGroups(PROXY_GROUPS).setFriction(0.3).setRestitution(0.1), body);
      this.pw.carColliders.set(col.handle, body.handle);
      p = { body, snap: null };
      this.proxies.set(id, p);
    }
    p.snap = snap;
  }

  /** Drop proxies of players no longer in the race. */
  prunePlayers(keep: Set<string>): void {
    for (const id of [...this.proxies.keys()]) if (!keep.has(id)) this.removePlayer(id);
  }

  removePlayer(id: string): void {
    const p = this.proxies.get(id);
    if (!p) return;
    for (let k = 0; k < p.body.numColliders(); k++) this.pw.carColliders.delete(p.body.collider(k).handle);
    this.pw.world.removeRigidBody(p.body);
    this.proxies.delete(id);
  }

  /** Place proxies at the snapshot extrapolated to the simulation time (capped). */
  private moveProxies(simT: number): void {
    for (const p of this.proxies.values()) {
      const s = p.snap;
      if (!s) continue;
      const dt = Math.min(BOT_SIM.proxyMaxExtrapolation, Math.max(0, (simT - s.t) / 1000));
      p.body.setNextKinematicTranslation({ x: s.p.x + s.v.x * dt, y: s.p.y + s.v.y * dt, z: s.p.z + s.v.z * dt });
      p.body.setNextKinematicRotation(s.q);
    }
  }

  remove(id: string): void {
    const b = this.bots.get(id);
    if (!b) return;
    b.vehicle.dispose();
    this.bots.delete(id);
  }

  /** Advance the simulation to `now` (server ms). Returns snapshots when a send is due. */
  update(now: number, startAt: number): Map<string, CarSnap> | null {
    if (!this.lastNow) this.lastNow = now;
    const dt = Math.min(0.5, (now - this.lastNow) / 1000);
    this.lastNow = now;
    const fdt = PHYSICS.fixedDt;
    this.acc += dt;
    let n = 0;
    let simT = now - this.acc * 1000;
    while (this.acc >= fdt && n < BOT_SIM.maxStepsPerTick) {
      simT += fdt * 1000;
      const go = simT >= startAt;
      for (const b of this.bots.values()) b.step(go, fdt);
      this.moveProxies(simT);
      this.pw.step();
      for (const [id, b] of this.bots) {
        b.post(fdt);
        const kmh = toKmh(Math.abs(b.vehicle.forwardSpeed));
        if (kmh > (this.top.get(id) ?? 0)) this.top.set(id, kmh);
        if (b.scorer.combo > (this.combo.get(id) ?? 1)) this.combo.set(id, b.scorer.combo);
      }
      this.acc -= fdt;
      n++;
    }
    if (n >= BOT_SIM.maxStepsPerTick) this.acc = 0;
    this.snapAcc += dt;
    if (this.snapAcc < 1 / NET.snapshotHz - 1e-3) return null;
    this.snapAcc = 0;
    const out = new Map<string, CarSnap>();
    for (const [id, b] of this.bots) out.set(id, b.snap(now));
    return out;
  }

  /** Results-screen stats for a bot, in the same shape players report. */
  stats(id: string): RunStats {
    const b = this.bots.get(id);
    if (!b) return {};
    const out: RunStats = { topKmh: Math.round(this.top.get(id) ?? 0) };
    if (b.dragStats) Object.assign(out, b.dragStats);
    if (this.settings.mode === 'drift') { out.bestChain = Math.round(b.scorer.bestChain); out.maxCombo = this.combo.get(id) ?? 1; }
    return sanitizeStats(out);
  }

  dispose(): void {
    for (const id of [...this.proxies.keys()]) this.removePlayer(id);
    for (const id of [...this.bots.keys()]) this.remove(id);
    this.pw.dispose();
  }
}
