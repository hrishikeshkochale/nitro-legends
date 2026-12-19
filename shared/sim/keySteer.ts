// Keyboard steering shaper: turns a digital left/right key into a progressive steering value.
// A key is all-or-nothing, so feeding it straight to the car makes every tap a full-lock jab and the car weaves.
// Here a short tap gives a small correction, a held key ramps up to full lock, and letting go re-centres fast.
import { KEY_STEER } from '../config';
import { clamp } from '../math';

export class KeySteer {
  /** Shaped steering, -1 (left) .. 1 (right). */
  value = 0;
  private held = 0; // seconds the current direction has been held

  reset(value = 0): void { this.value = clamp(value, -1, 1); this.held = 0; }

  /** key: -1 / 0 / 1 from the arrow keys; speed in m/s; returns the steering to feed the car. */
  update(key: number, speed: number, dt: number): number {
    const k = KEY_STEER;
    const dir = Math.sign(key);
    if (dir === 0) {
      this.held = 0;
      this.value -= Math.sign(this.value) * Math.min(Math.abs(this.value), k.releaseRate * dt);
      return this.value;
    }
    let left = dt;
    if (this.value !== 0 && Math.sign(this.value) !== dir) {
      // steering the other way: cross the centre quickly, then build up as usual
      const t = Math.min(left, Math.abs(this.value) / k.reverseRate);
      this.value += dir * k.reverseRate * t;
      left -= t;
      this.held = 0;
      if (left <= 0) return this.value;
    }
    const fast = clamp(speed / k.speedRef, 0, 1);
    const ramp = k.rampTime + (k.rampTimeHigh - k.rampTime) * fast;
    const full = k.fullRate + (k.fullRateHigh - k.fullRate) * fast;
    const start = k.startRate + (k.startRateHigh - k.startRate) * fast;
    this.held += left;
    const f = clamp(this.held / ramp, 0, 1);
    this.value = clamp(this.value + dir * (start + (full - start) * f) * left, -1, 1);
    return this.value;
  }
}
