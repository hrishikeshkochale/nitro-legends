// Keyboard + Gamepad input with rumble.
import { VehicleInput } from '../../../shared/sim/vehicle';
import { INPUT } from '../../../shared/config';

export interface Controls extends VehicleInput {
  camera: boolean; // edge-triggered
  reset: boolean; // edge-triggered
  lookBack: boolean;
  pause: boolean; // edge-triggered
  /** true when `steer` is the raw arrow-key state (-1 / 0 / 1) and still needs KeySteer shaping; false for a stick */
  keySteer: boolean;
}

const STEER_KEYS_L = ['KeyA', 'ArrowLeft'];
const STEER_KEYS_R = ['KeyD', 'ArrowRight'];
const THROTTLE_KEYS = ['KeyW', 'ArrowUp'];
const BRAKE_KEYS = ['KeyS', 'ArrowDown', 'Space']; // Space is a plain brake: only X drifts

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  enabled = true;
  /** externally driven input (autopilot / e2e) */
  override: VehicleInput | null = null;
  private padIndex = -1;
  private padEdges = new Set<string>();
  private padPrev = new Set<string>();
  /** A connected controller is ignored until it is really used (stick moved / button pressed), so an idle
   *  or off-centre device can never steer the car or hold the drift button by itself. */
  private padActive = false;
  private padRest: number[] = [];
  /** Called once when a controller starts being used. */
  onPadActive: ((name: string) => void) | null = null;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'KeyX', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('gamepadconnected', (e) => { this.padIndex = (e as GamepadEvent).gamepad.index; this.padActive = false; this.padRest = []; });
    window.addEventListener('gamepaddisconnected', () => { this.padIndex = -1; this.padActive = false; });
  }

  private any(codes: string[]): boolean { return codes.some((c) => this.keys.has(c)); }
  private edge(code: string): boolean { return this.pressed.has(code); }

  private pad(): Gamepad | null {
    if (this.padIndex < 0 || !navigator.getGamepads) return null;
    return navigator.getGamepads()[this.padIndex] ?? null;
  }

  /** True once the controller has been used: a button pressed or the stick moved well away from its resting value. */
  private wake(p: Gamepad): boolean {
    if (this.padActive) return true;
    if (this.padRest.length === 0) this.padRest = p.axes.slice(0, 2).map((a) => a ?? 0);
    const moved = this.padRest.some((r, i) => Math.abs((p.axes[i] ?? 0) - r) > INPUT.padWakeAxis);
    const pressed = p.buttons.some((b) => b.value > INPUT.padWakeButton);
    if (moved || pressed) { this.padActive = true; this.onPadActive?.(p.id); }
    return this.padActive;
  }

  poll(): Controls {
    const raw = this.pad();
    const p = raw && raw.mapping === 'standard' && this.wake(raw) ? raw : null;
    this.padEdges.clear();
    const now = new Set<string>();
    let steer = (this.any(STEER_KEYS_R) ? 1 : 0) - (this.any(STEER_KEYS_L) ? 1 : 0);
    let keySteer = true;
    let throttle = this.any(THROTTLE_KEYS) ? 1 : 0;
    let brake = this.any(BRAKE_KEYS) ? 1 : 0;
    let handbrake = this.any(INPUT.driftKeys as string[]);
    let nitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    if (p) {
      const ax = (p.axes[0] ?? 0) - (this.padRest[0] ?? 0); // measured from the stick's own resting point
      const dz = INPUT.padDeadzone;
      // keyboard steering always wins over the stick
      if (steer === 0 && Math.abs(ax) > dz) { steer = Math.sign(ax) * ((Math.abs(ax) - dz) / (1 - dz)); keySteer = false; }
      throttle = Math.max(throttle, p.buttons[7]?.value ?? 0);
      brake = Math.max(brake, p.buttons[6]?.value ?? 0);
      handbrake = handbrake || !!p.buttons[0]?.pressed || !!p.buttons[5]?.pressed;
      nitro = nitro || !!p.buttons[2]?.pressed || !!p.buttons[1]?.pressed;
      const map: [number, string][] = [[3, 'camera'], [9, 'pause'], [8, 'reset'], [4, 'shiftDown'], [5, 'shiftUpRB'], [12, 'shiftUp'], [13, 'shiftDown2']];
      for (const [b, name] of map) if (p.buttons[b]?.pressed) now.add(name);
      for (const n of now) if (!this.padPrev.has(n)) this.padEdges.add(n);
      if ((p.buttons[11]?.pressed)) now.add('lookBack');
    }
    this.padPrev = now;
    const c: Controls = {
      steer, throttle, brake, handbrake, nitro, keySteer,
      shiftUp: this.edge('KeyE') || this.padEdges.has('shiftUp'),
      shiftDown: this.edge('KeyQ') || this.padEdges.has('shiftDown') || this.padEdges.has('shiftDown2'),
      camera: this.edge('KeyC') || this.padEdges.has('camera'),
      reset: this.edge('KeyR') || this.padEdges.has('reset'),
      lookBack: this.keys.has('KeyB') || now.has('lookBack'),
      pause: this.edge('Escape') || this.padEdges.has('pause'),
    };
    this.pressed.clear();
    if (!this.enabled) { c.steer = c.throttle = c.brake = 0; c.handbrake = c.nitro = false; }
    if (this.override) { Object.assign(c, this.override); c.keySteer = false; }
    return c;
  }

  /** Settings toggle for gamepad vibration. */
  rumbleOn = true;

  /** Name of the connected gamepad, or '' when none. */
  get gamepadName(): string { return this.padActive ? this.pad()?.id ?? '' : ''; }

  rumble(strong: number, weak: number, ms: number): void {
    if (!this.rumbleOn) return;
    const p = this.pad() as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null;
    const act = p?.vibrationActuator;
    if (act?.playEffect) act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => undefined);
  }
}
