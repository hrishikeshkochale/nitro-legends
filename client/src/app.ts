// Top-level app: owns renderer, input, screens and the active race session.
import { Gfx } from './render/gfx';
import { Input } from './input/input';
import { RaceSession, SessionConfig } from './game/raceSession';
import { button, el } from './ui/dom';
import { QualityName } from '../../shared/config';
import { DEFAULT_CAR_ID, getCar } from '../../shared/cars';
import { toKmh } from '../../shared/math';

export interface DebugInfo { screen: string; fps: number; frameMs: number; drawCalls: number; speedKmh: number; [k: string]: unknown }

export class App {
  readonly gfx: Gfx;
  readonly input = new Input();
  readonly ui: HTMLElement;
  session: RaceSession | null = null;
  screen = 'boot';
  private screenEl: HTMLElement | null = null;
  private last = performance.now();
  private frameTimes: number[] = [];
  readonly params = new URLSearchParams(location.search);
  perfRecord = false;
  perfSamples: number[] = [];
  debug: DebugInfo = { screen: 'boot', fps: 0, frameMs: 0, drawCalls: 0, speedKmh: 0 };

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.ui = ui;
    const q = (this.params.get('quality') as QualityName) || 'medium';
    this.gfx = new Gfx(canvas, q);
    (window as unknown as { __nitro: App }).__nitro = this;
    requestAnimationFrame((t) => this.frame(t));
  }

  setScreen(name: string, node: HTMLElement | null): void {
    this.screenEl?.remove();
    this.screenEl = node;
    if (node) this.ui.append(node);
    this.screen = name;
    this.debug.screen = name;
  }

  showMenu(): void {
    const s = el('div', 'screen');
    s.append(el('h1', 'title', 'NITRO LEGENDS'), el('div', 'subtitle', 'ONLINE HYPERCAR RACING'));
    const col = el('div', 'menu-col panel');
    col.append(button('Test Drive', () => this.startTestDrive(), 'btn primary'));
    s.append(col);
    s.append(el('div', 'hint', 'W/A/S/D or arrows to drive · Space handbrake · Shift nitro · C camera · R reset'));
    this.setScreen('menu', s);
  }

  startTestDrive(): void {
    this.startSession({
      trackId: this.params.get('track') ?? 'proving_grounds', mode: 'circuit', laps: 3,
      carId: this.params.get('car') ?? DEFAULT_CAR_ID, paint: getCar(DEFAULT_CAR_ID).shape.defaultPaint, finish: 'gloss',
      autopilot: this.params.has('autopilot'),
    });
  }

  startSession(cfg: SessionConfig): RaceSession {
    this.endSession();
    this.setScreen('race', null);
    this.session = new RaceSession(this.gfx, this.input, this.ui, cfg);
    return this.session;
  }

  endSession(): void {
    this.session?.dispose();
    this.session = null;
  }

  private frame(t: number): void {
    const dt = Math.min(0.1, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    this.frameTimes.push(dt * 1000);
    if (this.perfRecord) this.perfSamples.push(dt * 1000);
    if (this.frameTimes.length > 120) this.frameTimes.shift();
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.debug.frameMs = avg;
    this.debug.fps = avg > 0 ? 1000 / avg : 0;
    if (this.session) {
      this.session.update(dt);
      const v = this.session.vehicle;
      this.debug.speedKmh = toKmh(v.speed);
      this.session.hud.update({ ...this.session.hudBase(), position: 1, total: 1, lap: 1, laps: 1, timeMs: this.session.time * 1000, bestLapMs: 0, ping: 0, wrongWay: false, mode: 'test drive' });
      this.session.hud.drawMap(this.session.minimapDots());
    } else this.menuBackdrop(dt);
    this.gfx.render(dt);
    this.debug.drawCalls = this.gfx.drawCalls;
    requestAnimationFrame((tt) => this.frame(tt));
  }

  private menuBackdrop(_dt: number): void {
    this.gfx.camera.position.set(0, 2, 8);
    this.gfx.camera.lookAt(0, 0, 0);
  }
}
