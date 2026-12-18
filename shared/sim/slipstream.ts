// Slipstream and near-miss detection between cars (pure math, used by client, server bots and tests).
import { NITRO } from '../config';
import { V3, dot, len, norm, sub } from '../math';

export interface CarKinematics { position: V3; forward: V3; velocity: V3 }

/** True when `me` is tucked in behind another car that is ahead and travelling the same way. */
export function inSlipstream(me: CarKinematics, others: CarKinematics[]): boolean {
  const speed = len(me.velocity);
  if (speed < NITRO.slipstreamMinSpeed) return false;
  const dirMe = norm(me.velocity);
  for (const o of others) {
    const rel = sub(o.position, me.position);
    const d = len(rel);
    if (d < 3 || d > NITRO.slipstreamRange) continue;
    const ang = Math.acos(Math.min(1, Math.max(-1, dot(norm(rel), dirMe))));
    if (ang > NITRO.slipstreamCone) continue;
    if (dot(norm(o.velocity), dirMe) < 0.8) continue;
    return true;
  }
  return false;
}

/** Returns true for a car passing very close at high relative speed (caller handles cooldown). */
export function isNearMiss(me: CarKinematics, other: CarKinematics): boolean {
  const rel = sub(other.position, me.position);
  const d = len(rel);
  if (d > NITRO.nearMissDist + 2.2 || d < 1.8) return false;
  const rv = len(sub(other.velocity, me.velocity));
  if (rv < NITRO.nearMissMinRelSpeed) return false;
  // passing side by side: mostly lateral separation
  return Math.abs(dot(norm(rel), me.forward)) < 0.6;
}
