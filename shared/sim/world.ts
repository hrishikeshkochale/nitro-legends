// Rapier world construction from a Track (road surface trimesh, walls, ground).
import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS } from '../config';
import { Track } from '../tracks/track';
import { add, norm, scale, sub } from '../math';

let initPromise: Promise<void> | null = null;
export function initPhysics(): Promise<void> {
  if (!initPromise) initPromise = RAPIER.init();
  return initPromise;
}
export { RAPIER };

export const GROUP_WORLD = 0x0001;
export const GROUP_CAR = 0x0002;
export const GROUP_RAY = 0x0004;
export const GROUP_PROXY = 0x0008; // kinematic stand-ins for remote cars (collide with the local car only)
export const groups = (membership: number, filter: number): number => ((membership & 0xffff) << 16) | (filter & 0xffff);
export const WORLD_GROUPS = groups(GROUP_WORLD, 0xffff);
export const CAR_GROUPS = groups(GROUP_CAR, GROUP_WORLD | GROUP_CAR | GROUP_PROXY);
export const PROXY_GROUPS = groups(GROUP_PROXY, GROUP_CAR);
export const RAY_GROUPS = groups(GROUP_RAY, GROUP_WORLD);

export interface ImpactEvent { carHandle: number; otherCarHandle: number | null; force: number; dir: { x: number; y: number; z: number } }

export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly track: Track;
  readonly events: RAPIER.EventQueue;
  readonly wallColliders = new Set<number>();
  /** collider handle -> owning body handle for cars */
  readonly carColliders = new Map<number, number>();
  impacts: ImpactEvent[] = [];

  constructor(track: Track) {
    this.track = track;
    this.world = new RAPIER.World({ x: 0, y: -PHYSICS.gravity, z: 0 });
    this.world.timestep = PHYSICS.fixedDt;
    this.events = new RAPIER.EventQueue(true);
    this.buildRoad();
    this.buildWalls();
    this.buildGround();
  }

  private buildRoad(): void {
    const { samples, closed } = this.track;
    const sh = this.track.def.shoulder;
    const verts: number[] = [];
    const idx: number[] = [];
    for (const s of samples) {
      const w = s.w + sh + 0.2;
      const l = add(s.p, scale(s.r, -w));
      const r = add(s.p, scale(s.r, w));
      verts.push(l.x, l.y, l.z, r.x, r.y, r.z);
    }
    const n = samples.length;
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = ((i + 1) % n) * 2;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx))
      .setFriction(PHYSICS.groundFriction)
      .setCollisionGroups(WORLD_GROUPS);
    this.world.createCollider(desc);
  }

  private buildWalls(): void {
    const { samples, closed } = this.track;
    const sh = this.track.def.shoulder;
    const th = PHYSICS.wallThickness;
    const H = PHYSICS.wallHeight;
    const n = samples.length;
    const stride = 3;
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i += stride) {
      const j = closed ? (i + stride) % n : Math.min(i + stride, n - 1);
      if (j === i) continue;
      const A = samples[i], B = samples[j];
      for (const side of [-1, 1]) {
        const a = add(A.p, scale(A.r, side * (A.w + sh + th / 2)));
        const b = add(B.p, scale(B.r, side * (B.w + sh + th / 2)));
        const d = sub(b, a);
        const L = Math.hypot(d.x, d.y, d.z);
        if (L < 0.1) continue;
        const dn = norm(d);
        const yaw = Math.atan2(dn.x, dn.z);
        const pitch = -Math.asin(Math.max(-1, Math.min(1, dn.y)));
        const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2);
        const mid = scale(add(a, b), 0.5);
        const desc = RAPIER.ColliderDesc.cuboid(th / 2, H / 2 + 0.6, L / 2 + 0.4)
          .setTranslation(mid.x, mid.y + H / 2 - 0.6, mid.z)
          .setRotation({ x: cy * sx, y: sy * cx, z: -sy * sx, w: cy * cx })
          .setFriction(PHYSICS.wallFriction)
          .setRestitution(PHYSICS.wallRestitution)
          .setCollisionGroups(WORLD_GROUPS);
        const c = this.world.createCollider(desc);
        this.wallColliders.add(c.handle);
      }
    }
  }

  private buildGround(): void {
    const t = this.track;
    if (t.maxY - t.minY > 1.5) return; // elevated tracks rely on walls + kill plane
    const b = t.bounds;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const hx = (b.maxX - b.minX) / 2 + 400, hz = (b.maxZ - b.minZ) / 2 + 400;
    const desc = RAPIER.ColliderDesc.cuboid(hx, 1, hz)
      .setTranslation(cx, t.minY - 1.08, cz)
      .setFriction(PHYSICS.groundFriction)
      .setCollisionGroups(WORLD_GROUPS);
    this.world.createCollider(desc);
  }

  step(): void {
    this.world.step(this.events);
    this.impacts.length = 0;
    this.events.drainContactForceEvents((e) => {
      const h1 = e.collider1(), h2 = e.collider2();
      const c1 = this.carColliders.get(h1), c2 = this.carColliders.get(h2);
      const dir = e.maxForceDirection();
      const force = e.totalForceMagnitude();
      if (c1 !== undefined) this.impacts.push({ carHandle: c1, otherCarHandle: c2 ?? null, force, dir });
      if (c2 !== undefined) this.impacts.push({ carHandle: c2, otherCarHandle: c1 ?? null, force, dir: { x: -dir.x, y: -dir.y, z: -dir.z } });
    });
    this.events.drainCollisionEvents(() => { /* unused */ });
  }

  dispose(): void {
    this.events.free();
    this.world.free();
  }
}
