// Lofted procedural hypercar body geometry driven by CarShape parameters.
import * as THREE from 'three';
import { CarShape } from '../../../shared/cars';
import { PHYSICS, VEHICLE } from '../../../shared/config';
import { clamp, smoothstep } from '../../../shared/math';

export const STATIC_COMP = PHYSICS.gravity / (2 * Math.PI * VEHICLE.springHz) ** 2;
export const WHEEL_REST_Y = VEHICLE.wheelAttachY - (VEHICLE.suspensionRest - STATIC_COMP);
export const GROUND_Y = WHEEL_REST_Y - VEHICLE.wheelRadius;

export interface BodyProfile {
  halfLen: number;
  halfWidth: (u: number) => number;
  bottom: (u: number) => number;
  top: (u: number) => number;
  cabin: { u0: number; u1: number; roof: number };
  wheelZ: [number, number];
  trackHalf: number;
}

/** Piecewise smooth interpolation through (u, value) keys. */
function keys(pts: [number, number][]): (u: number) => number {
  return (u: number) => {
    if (u <= pts[0][0]) return pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const [u0, v0] = pts[i], [u1, v1] = pts[i + 1];
      if (u <= u1) return v0 + (v1 - v0) * smoothstep(u0, u1, u);
    }
    return pts[pts.length - 1][1];
  };
}

export function bodyProfile(s: CarShape): BodyProfile {
  const halfLen = s.length / 2;
  const sz = s.length / 4.6, sx = s.width / 2.05;
  const wb = VEHICLE.wheelbaseHalf * sz;
  const W = s.width / 2;
  const base = GROUND_Y + 0.11;
  const uFrontAxle = 0.5 + wb / s.length;
  const uRearAxle = 0.5 - wb / s.length;
  const uc = 0.47 + s.cabinPos * 0.1;
  const u0 = uc - s.cabinLength / 2, u1 = uc + s.cabinLength / 2;
  const nd = s.noseDrop;
  const tailH = { kamm: 0.62, fastback: 0.54, flat: 0.6, fin: 0.58 }[s.tail];
  const top = keys([
    [0, base + tailH - 0.04], [0.04, base + tailH], [Math.max(0.12, u0 - 0.12), base + tailH + 0.02],
    [u0, base + 0.66], [u1, base + 0.6], [uFrontAxle - 0.02, base + 0.56 - 0.1 * nd],
    [0.93, base + 0.4 - 0.12 * nd], [1, base + 0.24 - 0.08 * nd],
  ]);
  const bottom = keys([[0, base + 0.16], [0.12, base], [0.9, base], [1, base + 0.05]]);
  const halfWidth = (u: number): number => {
    let w = W;
    if (u > 0.82) w *= 1 - 0.2 * Math.pow((u - 0.82) / 0.18, 2);
    if (u < 0.06) w *= 1 - 0.08 * Math.pow((0.06 - u) / 0.06, 2);
    const bulge = Math.exp(-Math.pow((u - uFrontAxle) * 9, 2)) + Math.exp(-Math.pow((u - uRearAxle) * 8, 2)) * 1.3;
    w += 0.035 * bulge;
    w -= 0.06 * Math.exp(-Math.pow((u - (u0 + u1) / 2) * 6, 2)); // waist
    return w;
  };
  return {
    halfLen, halfWidth, bottom, top,
    cabin: { u0, u1, roof: GROUND_Y + s.height },
    wheelZ: [wb, -wb],
    trackHalf: VEHICLE.trackHalf * sx,
  };
}

/** Body shell (paint) with wheel-arch cut-ins. */
export function bodyGeometry(s: CarShape, P: BodyProfile): THREE.BufferGeometry {
  const NZ = 90, NR = 28;
  const R = VEHICLE.wheelRadius;
  const inner = P.trackHalf - VEHICLE.wheelWidth / 2 - 0.05;
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (let i = 0; i <= NZ; i++) {
    const u = i / NZ;
    const z = -P.halfLen + u * P.halfLen * 2;
    const hw = P.halfWidth(u), b = P.bottom(u), t = P.top(u);
    const cy = (t + b) / 2, hh = (t - b) / 2;
    let dz = Infinity;
    for (const wz of P.wheelZ) dz = Math.min(dz, Math.abs(z - wz));
    const arch = WHEEL_REST_Y + Math.sqrt(Math.max(0, (R + 0.08) ** 2 - dz * dz)) + (dz < R + 0.08 ? 0.02 : -1);
    for (let k = 0; k < NR; k++) {
      const phi = (k / NR) * Math.PI * 2;
      const c = Math.cos(phi), sn = Math.sin(phi);
      const e = 2 / 4.6; // superellipse: flat flanks, crisp shoulders
      let x = hw * Math.sign(c) * Math.pow(Math.abs(c), e);
      const y = cy + hh * Math.sign(sn) * Math.pow(Math.abs(sn), e);
      if (y > cy) x *= 1 - 0.2 * Math.pow((y - cy) / hh, 2); // tumblehome
      if (y < arch && Math.abs(x) > inner) x = Math.sign(x) * inner;
      pos.push(x, y, z);
      uvs.push(k / NR, u);
    }
  }
  for (let i = 0; i < NZ; i++) for (let k = 0; k < NR; k++) {
    const a = i * NR + k, b = i * NR + ((k + 1) % NR), c = (i + 1) * NR + k, d = (i + 1) * NR + ((k + 1) % NR);
    idx.push(a, b, c, b, d, c);
  }
  // end caps
  for (const [ring, flip] of [[0, true], [NZ, false]] as const) {
    const ci = pos.length / 3;
    let cx = 0, cyy = 0;
    for (let k = 0; k < NR; k++) { cyy += pos[(ring * NR + k) * 3 + 1]; }
    pos.push(cx, cyy / NR, pos[ring * NR * 3 + 2]);
    uvs.push(0.5, ring === 0 ? 0 : 1);
    cx = 0;
    for (let k = 0; k < NR; k++) {
      const a = ring * NR + k, b = ring * NR + ((k + 1) % NR);
      if (flip) idx.push(ci, b, a); else idx.push(ci, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Glasshouse canopy sitting on the body between cabin u0..u1. */
export function cabinGeometry(s: CarShape, P: BodyProfile): THREE.BufferGeometry {
  const NZ = 40, NR = 14;
  const { u0, u1, roof } = P.cabin;
  const span = u1 - u0;
  const rakeF = s.tail === 'fastback' ? 0.42 : 0.38;
  const rakeR = s.tail === 'fastback' ? 0.45 : 0.3;
  const pos: number[] = [], idx: number[] = [];
  const zs: number[] = [];
  for (let i = 0; i <= NZ; i++) {
    const u = u0 + (i / NZ) * span;
    const z = -P.halfLen + u * P.halfLen * 2;
    zs.push(z);
    const base = P.top(u) - 0.03;
    const f = (u - u0) / span;
    const rise = Math.min(smoothstep(0, rakeR, f), 1 - smoothstep(1 - rakeF, 1, f));
    const top = base + Math.max(0.0, (roof - base)) * Math.pow(rise, 0.7);
    const hwB = P.halfWidth(u) * 0.8;
    const hwT = hwB * 0.62;
    for (let k = 0; k <= NR; k++) {
      const a = (k / NR) * Math.PI; // 0 = right side bottom, PI = left side bottom
      const c = Math.cos(a), sn = Math.sin(a);
      const hgt = sn;
      const w = hwT + (hwB - hwT) * (1 - Math.pow(hgt, 1.4));
      pos.push(-c * w, base + (top - base) * Math.pow(hgt, 0.5), z);
    }
  }
  for (let i = 0; i < NZ; i++) for (let k = 0; k < NR; k++) {
    const a = i * (NR + 1) + k, b = a + 1, c = a + NR + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function roofHeightAt(P: BodyProfile, u: number): number {
  const { u0, u1, roof } = P.cabin;
  const f = clamp((u - u0) / (u1 - u0), 0, 1);
  return P.top(u) + (roof - P.top(u)) * Math.min(smoothstep(0, 0.3, f), 1 - smoothstep(0.62, 1, f));
}
