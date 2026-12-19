// Rapier world construction from a Track (road surface trimesh, walls, ground).
import RAPIER from '@dimforge/rapier3d-compat';
import { PHYSICS } from '../config';
import { Track } from '../tracks/track';
import { dist } from '../math';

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
/** Stand-ins on the player's machine: never solid, the overlap is handled by softBump.ts. */
export const GHOST_PROXY_GROUPS = groups(GROUP_PROXY, 0);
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
    const verts: number[] = [];
    const idx: number[] = [];
    // edges follow the wall line (a little beyond it), which never doubles back inside a tight hairpin
    const left = this.track.wallLine(-1, PHYSICS.roadBeyondWall), right = this.track.wallLine(1, PHYSICS.roadBeyondWall);
    for (let i = 0; i < samples.length; i++) verts.push(left[i].x, left[i].y, left[i].z, right[i].x, right[i].y, right[i].z);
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

  /**
   * Walls are one continuous surface per side (a triangle strip with internal-edge fixing), not a row of boxes:
   * a car sliding along a row of boxes catches on the hidden end face of the next box and stops dead.
   */
  private buildWalls(): void {
    const n = this.track.samples.length;
    const segs = this.track.closed ? n : n - 1;
    for (const side of [-1, 1]) {
      const verts: number[] = [];
      const idx: number[] = [];
      const line = this.track.wallLine(side);
      for (const b of line) verts.push(b.x, b.y - PHYSICS.wallDepth, b.z, b.x, b.y + PHYSICS.wallHeight, b.z);
      for (let i = 0; i < segs; i++) {
        const a = i * 2, b = ((i + 1) % n) * 2;
        if (dist(line[i], line[(i + 1) % n]) < 1e-6) continue; // points held at a hairpin tip: no surface between them
        // wound so the face normal points at the road on both sides
        if (side < 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
      const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
        .setFriction(PHYSICS.wallFriction)
        .setRestitution(PHYSICS.wallRestitution)
        .setCollisionGroups(WORLD_GROUPS);
      this.wallColliders.add(this.world.createCollider(desc).handle);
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
