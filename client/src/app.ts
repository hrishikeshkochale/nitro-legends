// Top-level app: owns renderer, input, screens and the active race session.
import { Gfx } from './render/gfx';
import { Input } from './input/input';
import { showToast } from './ui/toast';
import { RaceSession, SessionConfig } from './game/raceSession';
import { Online } from './game/online';
import { loadProfile, saveProfile, StoredProfile, levelFor } from './game/profile';
import { buildMenu } from './ui/menu';
import { GarageScreen } from './ui/garage';
import { Showroom, ShowroomView } from './render/showroom';
import { avatarThumb } from './render/avatarThumbs';
import { parseDriver } from '../../shared/drivers';
import { PaintFinish } from './render/paint';
import { AdaptiveQuality, autoQuality } from './render/gpuDetect';
import { loadSettings, saveSettings, Settings } from './game/settings';
import { buildSettings } from './ui/settingsScreen';
import { buildPause } from './ui/pauseMenu';
import { audio } from './audio/audioCore';
import { music } from './audio/music';
import { QualityName } from '../../shared/config';
import { DEFAULT_CAR_ID, getCar } from '../../shared/cars';
import { toKmh } from '../../shared/math';
import { RoomView } from '../../shared/lobby';
import { awardRace, recordLine } from './game/progress';
import type { XpSummary } from './ui/results';

export interface DebugInfo { screen: string; fps: number; frameMs: number; drawCalls: number; speedKmh: number; [k: string]: unknown }

export class App {
  readonly gfx: Gfx;
  readonly input = new Input();
  readonly ui: HTMLElement;
  readonly showroom: Showroom;
  profile: StoredProfile = loadProfile();
  session: RaceSession | null = null;
  online: Online | null = null;
  screen = 'boot';
  private screenEl: HTMLElement | null = null;
  private last = performance.now();
  private frameTimes: number[] = [];
  readonly params = new URLSearchParams(location.search);
  perfRecord = false;
  readonly adaptive: AdaptiveQuality;
  perfSamples: number[] = [];
  debug: DebugInfo = { screen: 'boot', fps: 0, frameMs: 0, drawCalls: 0, speedKmh: 0 };
  settings: Settings = loadSettings();
  private detected = 'medium';
  private overlay: HTMLElement | null = null;
  paused = false;

  constructor(canvas: HTMLCanvasElement, ui: HTMLElement) {
    this.input.onPadActive = (name) => showToast(`Controller in use: ${name.split('(')[0].trim() || 'gamepad'}`);
    this.ui = ui;
    const forced = this.params.get('quality') as QualityName | null;
    const setting = this.settings.quality;
    this.gfx = new Gfx(canvas, forced ?? (setting === 'auto' ? 'medium' : setting));
    const auto = !forced && setting === 'auto';
    if (auto) {
      const d = autoQuality(this.gfx.renderer);
      this.debug.gpu = d.gpu;
      this.detected = d.quality;
      if (d.quality !== this.gfx.qualityName) this.gfx.applyQuality(d.quality);
    }
    this.adaptive = new AdaptiveQuality((q) => { this.gfx.applyQuality(q); this.debug.quality = q; }, this.gfx.qualityName, auto);
    this.debug.quality = this.gfx.qualityName;
    this.showroom = new Showroom(this.gfx);
    this.refreshShowroom();
    this.applySettings(this.settings, false);
    audio.onReady(() => { if (this.settings.musicOn) music.start(); });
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

  showMenu(error = ''): void {
    this.endSession();
    this.showroom.setView('menu');
    const code = (this.params.get('join') ?? '').toUpperCase();
    const info = parseDriver(this.profile.driver);
    const s = buildMenu(this.profile.name, code, {
      create: async (name, bots) => { this.setName(name); const o = new Online(this); this.online = o; try { await o.create(bots); } catch (e) { this.online = null; throw e; } },
      join: async (name, c) => { this.setName(name); const o = new Online(this); this.online = o; try { await o.join(c); } catch (e) { this.online = null; throw e; } },
      testDrive: () => this.startTestDrive(),
      settings: () => this.openSettings(),
      garage: (name) => { if (name) this.setName(name); this.showGarage(() => this.showMenu(), 'Back to menu'); },
    }, { avatar: avatarThumb(info.look), driverName: info.name, level: levelFor(this.profile.xp), record: recordLine(this.profile) }, error);
    this.setScreen('menu', s);
  }

  private setName(name: string): void {
    this.profile.name = name;
    saveProfile(this.profile);
  }

  /** Persist profile edits and reflect them in the showroom (and the lobby when online). */
  setProfile(p: StoredProfile): void {
    this.profile = p;
    p.level = levelFor(p.xp);
    saveProfile(p);
    this.refreshShowroom();
    this.online?.profileChanged();
  }

  refreshShowroom(): void {
    const p = this.profile;
    this.showroom.setCar(p.carId, p.paint, p.finish as PaintFinish);
    this.showroom.setDriver(parseDriver(p.driver).look);
  }

  setShowroomView(v: ShowroomView): void { this.showroom.setView(v); }

  showGarage(back: () => void, doneLabel = 'Done'): void {
    this.endSession();
    this.showroom.setView('garage');
    const g = new GarageScreen(this.profile, (p) => this.setProfile(p), () => { this.showroom.focusAvatar = false; back(); }, doneLabel, (t) => { this.showroom.focusAvatar = t === 'driver'; });
    this.setScreen('garage', g.root);
  }

  /** Apply (and optionally persist) settings: audio mix, music, units, rumble, graphics preset. */
  applySettings(s: Settings, save = true): void {
    const prevQuality = this.settings.quality;
    this.settings = s;
    if (save) saveSettings(s);
    audio.volumes = { master: s.master, music: s.music, sfx: s.sfx };
    audio.applyVolumes();
    if (s.musicOn && audio.ctx) music.start(); else if (!s.musicOn) music.stop();
    this.input.rumbleOn = s.rumble;
    if (this.session) this.session.hud.mph = s.units === 'mph';
    if (save && s.quality !== prevQuality && !this.params.has('quality')) {
      const q = s.quality === 'auto' ? (autoQuality(this.gfx.renderer).quality) : s.quality;
      this.gfx.applyQuality(q);
      this.adaptive.set(q, s.quality === 'auto');
      this.debug.quality = q;
    }
  }

  /** Settings overlay on top of whatever screen is showing. */
  openSettings(onClose?: () => void): void {
    this.closeOverlay();
    this.input.enabled = false;
    this.overlay = buildSettings(this.settings, {
      change: (s) => this.applySettings(s),
      nextTrack: () => { music.next(); if (!this.settings.musicOn) music.stop(); return trackName(music.current); },
      currentTrack: () => trackName(music.current),
      gamepad: () => this.input.gamepadName,
      detected: () => this.detected,
    }, () => { this.closeOverlay(); if (onClose) onClose(); });
    document.body.append(this.overlay);
  }

  private closeOverlay(): void {
    this.overlay?.remove();
    this.overlay = null;
    this.input.enabled = true;
    this.paused = false;
  }

  togglePause(): void {
    if (this.overlay) { this.closeOverlay(); return; }
    if (!this.session || this.session.podium) return;
    this.paused = true;
    this.input.enabled = false;
    const online = !!this.online;
    this.overlay = buildPause(online, {
      resume: () => this.closeOverlay(),
      settings: () => this.openSettings(() => this.togglePause()),
      leave: () => { this.closeOverlay(); if (this.online) void this.online.leave(); else this.showMenu(); },
    });
    document.body.append(this.overlay);
  }

  /** Award XP / records for a finished online race (once per race). */
  awardRace(st: RoomView, myId: string): XpSummary | null {
    const key = `${st.code}:${st.raceSeq}`;
    if (key === this.lastAward) return null;
    this.lastAward = key;
    const r = awardRace(this.profile, st, myId);
    if (!r) return null;
    this.setProfile(r.profile);
    return r.summary;
  }
  private lastAward = '';

  /** Called by the online controller when the player leaves or is disconnected. */
  closeOnline(error = ''): void {
    this.online = null;
    this.params.delete('join');
    this.showMenu(error);
  }

  startTestDrive(): void {
    this.startSession({
      trackId: this.params.get('track') ?? 'proving_grounds', mode: 'circuit', laps: 3,
      carId: getCar(this.params.get('car') ?? this.profile.carId ?? DEFAULT_CAR_ID).id,
      paint: this.params.has('car') ? getCar(this.params.get('car')!).shape.defaultPaint : this.profile.paint,
      finish: this.profile.finish as PaintFinish,
      autopilot: this.params.has('autopilot'),
    });
  }

  startSession(cfg: SessionConfig): RaceSession {
    this.endSession();
    this.setScreen('race', null);
    this.showroom.hide();
    this.adaptive.reset();
    this.session = new RaceSession(this.gfx, this.input, this.ui, cfg);
    this.session.hud.mph = this.settings.units === 'mph';
    this.session.onPause = () => this.togglePause();
    return this.session;
  }

  endSession(): void {
    if (this.paused) this.closeOverlay();
    this.session?.dispose();
    this.session = null;
    this.showroom.show();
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
      if (!this.session.podium) this.adaptive.sample(dt);
      const v = this.session.vehicle;
      this.debug.speedKmh = toKmh(v.speed);
      if (this.online?.race) {
        this.online.update(dt);
        this.debug.net = this.online.race.debugInfo();
      } else {
        this.session.hud.update({ ...this.session.hudBase(), position: 1, total: 1, lap: 1, laps: 1, timeMs: this.session.time * 1000, bestLapMs: 0, ping: 0, wrongWay: false, mode: 'test drive' });
        this.session.hud.drawMap(this.session.minimapDots());
      }
    } else this.showroom.update(dt);
    this.gfx.render(dt);
    this.debug.drawCalls = this.gfx.drawCalls;
    requestAnimationFrame((tt) => this.frame(tt));
  }
}

function trackName(t: string): string { return t === 'synthwave' ? 'Nitro Synthwave (generated)' : t.replace(/\.mp3$/i, ''); }
