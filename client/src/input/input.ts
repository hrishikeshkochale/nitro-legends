// Keyboard + Gamepad input with rumble.
import { VehicleInput } from '../../../shared/sim/vehicle';

export interface Controls extends VehicleInput {
  camera: boolean; // edge-triggered
  reset: boolean; // edge-triggered
  lookBack: boolean;
  pause: boolean; // edge-triggered
}

const STEER_KEYS_L = ['KeyA', 'ArrowLeft'];
const STEER_KEYS_R = ['KeyD', 'ArrowRight'];
const THROTTLE_KEYS = ['KeyW', 'ArrowUp'];
const BRAKE_KEYS = ['KeyS', 'ArrowDown'];

export class Input {
  private keys = new Set<string>();
  private pressed = new Set<string>();
  enabled = true;
  /** externally driven input (autopilot / e2e) */
  override: VehicleInput | null = null;
  private padIndex = -1;
  private padEdges = new Set<string>();
  private padPrev = new Set<string>();

  constructor() {
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('gamepadconnected', (e) => { this.padIndex = (e as GamepadEvent).gamepad.index; });
    window.addEventListener('gamepaddisconnected', () => { this.padIndex = -1; });
  }

  private any(codes: string[]): boolean { return codes.some((c) => this.keys.has(c)); }
  private edge(code: string): boolean { return this.pressed.has(code); }

  private pad(): Gamepad | null {
    if (this.padIndex < 0 || !navigator.getGamepads) return null;
    return navigator.getGamepads()[this.padIndex] ?? null;
  }

  poll(): Controls {
    const p = this.pad();
    this.padEdges.clear();
    const now = new Set<string>();
    let steer = (this.any(STEER_KEYS_R) ? 1 : 0) - (this.any(STEER_KEYS_L) ? 1 : 0);
    let throttle = this.any(THROTTLE_KEYS) ? 1 : 0;
    let brake = this.any(BRAKE_KEYS) ? 1 : 0;
    let handbrake = this.keys.has('Space');
    let nitro = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    if (p) {
      const ax = p.axes[0] ?? 0;
      if (Math.abs(ax) > 0.12) steer = Math.sign(ax) * ((Math.abs(ax) - 0.12) / 0.88);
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
      steer, throttle, brake, handbrake, nitro,
      shiftUp: this.edge('KeyE') || this.padEdges.has('shiftUp'),
      shiftDown: this.edge('KeyQ') || this.padEdges.has('shiftDown') || this.padEdges.has('shiftDown2'),
      camera: this.edge('KeyC') || this.padEdges.has('camera'),
      reset: this.edge('KeyR') || this.padEdges.has('reset'),
      lookBack: this.keys.has('KeyB') || now.has('lookBack'),
      pause: this.edge('Escape') || this.padEdges.has('pause'),
    };
    this.pressed.clear();
    if (!this.enabled) { c.steer = c.throttle = c.brake = 0; c.handbrake = c.nitro = false; }
    if (this.override) Object.assign(c, this.override);
    return c;
  }

  /** Settings toggle for gamepad vibration. */
  rumbleOn = true;

  /** Name of the connected gamepad, or '' when none. */
  get gamepadName(): string { return this.pad()?.id ?? ''; }

  rumble(strong: number, weak: number, ms: number): void {
    if (!this.rumbleOn) return;
    const p = this.pad() as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null;
    const act = p?.vibrationActuator;
    if (act?.playEffect) act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => undefined);
  }
}
