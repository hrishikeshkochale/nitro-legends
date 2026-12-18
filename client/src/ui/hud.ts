// In-race HUD: speedometer, tach, nitro, position, lap, timer, minimap, popups, countdown.
import { MODES, UI } from '../../../shared/config';
import { Track } from '../../../shared/tracks/track';
import { el } from './dom';

export interface HudData {
  speedKmh: number;
  rpmNorm: number;
  gear: number; // -1 reverse
  nitro: number; // 0..1
  nitroActive: boolean;
  position: number;
  total: number;
  lap: number;
  laps: number;
  timeMs: number;
  bestLapMs: number;
  ping: number;
  wrongWay: boolean;
  mode: string;
  shiftLight?: boolean;
  driftScore?: number;
  driftCombo?: number;
  driftLive?: number;
  timeLeftMs?: number;
  launchRpm?: number; // drag: staged rev level 0..1 (shows the launch meter)
}

export interface MinimapDot { x: number; z: number; color: string; self: boolean }

export interface BoardRow { pos: number; name: string; color: string; ping: number; me: boolean; bot: boolean; away: boolean }

export function fmtTime(ms: number): string {
  if (!isFinite(ms) || ms <= 0) return '--:--.---';
  const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000), t = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}

export class Hud {
  readonly root: HTMLElement;
  private speed: HTMLElement;
  private unit: HTMLElement;
  private gear: HTMLElement;
  private tachArc: SVGPathElement;
  private nitroFill: HTMLElement;
  private pos: HTMLElement;
  private lap: HTMLElement;
  private timer: HTMLElement;
  private best: HTMLElement;
  private ping: HTMLElement;
  private countdown: HTMLElement;
  private wrong: HTMLElement;
  private popups: HTMLElement;
  private drift: HTMLElement;
  private launch: HTMLElement;
  private launchNeedle: HTMLElement;
  private shift: HTMLElement;
  private map: HTMLCanvasElement;
  private mapBg: HTMLCanvasElement | null = null;
  private mapXf = { s: 1, ox: 0, oz: 0 };
  mph = false;

  private board: HTMLElement;
  private boardKey = '';

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud');
    const tl = el('div', 'hud-tl');
    this.pos = el('div', 'hud-pos', '1/1');
    this.lap = el('div', 'hud-lap', 'LAP 1/1');
    this.timer = el('div', 'hud-timer', '0:00.000');
    this.best = el('div', 'hud-best', '');
    tl.append(this.pos, this.lap, this.timer, this.best);
    const br = el('div', 'hud-br');
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 200 200');
    svg.classList.add('tach');
    const bg = document.createElementNS(svgNS, 'path');
    bg.setAttribute('d', arcPath(1));
    bg.setAttribute('class', 'tach-bg');
    const red = document.createElementNS(svgNS, 'path');
    red.setAttribute('d', arcPath(1, 0.85));
    red.setAttribute('class', 'tach-red');
    this.tachArc = document.createElementNS(svgNS, 'path');
    this.tachArc.setAttribute('class', 'tach-fg');
    svg.append(bg, red, this.tachArc);
    const center = el('div', 'speedo');
    this.speed = el('div', 'speed', '0');
    this.unit = el('div', 'unit', 'KM/H');
    this.gear = el('div', 'gear', 'N');
    this.shift = el('div', 'shift-light');
    center.append(this.speed, this.unit, this.gear);
    const nitro = el('div', 'nitro');
    this.nitroFill = el('div', 'nitro-fill');
    nitro.append(el('span', 'nitro-label', 'NITRO'), this.nitroFill);
    br.append(svg, center, this.shift, nitro);
    this.map = document.createElement('canvas');
    this.map.className = 'minimap';
    this.map.width = this.map.height = UI.minimapSize * 2;
    this.ping = el('div', 'hud-ping', '');
    this.countdown = el('div', 'countdown');
    this.wrong = el('div', 'wrong-way', 'WRONG WAY');
    this.popups = el('div', 'popups');
    this.drift = el('div', 'drift-panel');
    this.launch = el('div', 'launch-meter');
    const zone = el('div', 'launch-zone');
    zone.style.left = `${MODES.drag.launchGreenLow * 100}%`;
    zone.style.width = `${(MODES.drag.launchGreenHigh - MODES.drag.launchGreenLow) * 100}%`;
    this.launchNeedle = el('div', 'launch-needle');
    const track = el('div', 'launch-track');
    track.append(zone, this.launchNeedle);
    this.launch.append(el('div', 'launch-label', 'LAUNCH CONTROL — hold the revs in the green'), track);
    this.board = el('div', 'hud-board');
    this.board.id = 'hud-board';
    this.root.append(tl, br, this.map, this.ping, this.board, this.countdown, this.wrong, this.popups, this.drift, this.launch);
    parent.append(this.root);
  }

  setTrack(track: Track): void {
    const S = this.map.width;
    const b = track.bounds;
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) || 1;
    const s = (S * 0.84) / span;
    this.mapXf = { s, ox: S / 2 - ((b.minX + b.maxX) / 2) * s, oz: S / 2 - ((b.minZ + b.maxZ) / 2) * s };
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    g.lineJoin = g.lineCap = 'round';
    for (const [w, col] of [[14, 'rgba(0,0,0,0.55)'], [7, 'rgba(255,255,255,0.85)']] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      track.samples.forEach((p, i) => { const [x, y] = this.mp(p.p.x, p.p.z); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
      if (track.closed) g.closePath();
      g.stroke();
    }
    const st = track.frameAt(track.def.startS);
    const [sx, sy] = this.mp(st.p.x, st.p.z);
    g.fillStyle = '#ffcc00';
    g.fillRect(sx - 6, sy - 6, 12, 12);
    this.mapBg = c;
  }

  private mp(x: number, z: number): [number, number] {
    // world +X (left) maps to screen left when looking down with +Z up
    return [this.map.width - (x * this.mapXf.s + this.mapXf.ox), this.map.height - (z * this.mapXf.s + this.mapXf.oz)];
  }

  drawMap(dots: MinimapDot[]): void {
    const g = this.map.getContext('2d')!;
    g.clearRect(0, 0, this.map.width, this.map.height);
    if (this.mapBg) g.drawImage(this.mapBg, 0, 0);
    const sorted = [...dots].sort((a, b) => Number(a.self) - Number(b.self));
    for (const d of sorted) {
      const [x, y] = this.mp(d.x, d.z);
      g.beginPath();
      g.arc(x, y, d.self ? 11 : 8, 0, Math.PI * 2);
      g.fillStyle = d.color;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = d.self ? '#fff' : '#000';
      g.stroke();
    }
  }

  update(d: HudData): void {
    const sp = this.mph ? d.speedKmh * 0.621371 : d.speedKmh;
    this.speed.textContent = String(Math.round(sp));
    this.unit.textContent = this.mph ? 'MPH' : 'KM/H';
    this.gear.textContent = d.gear < 0 ? 'R' : String(d.gear + 1);
    this.tachArc.setAttribute('d', arcPath(Math.max(0.001, Math.min(1, d.rpmNorm))));
    this.tachArc.classList.toggle('hot', d.rpmNorm > 0.88);
    this.nitroFill.style.width = `${Math.round(d.nitro * 100)}%`;
    this.nitroFill.classList.toggle('active', d.nitroActive);
    this.pos.innerHTML = `${d.position}<small>/${d.total}</small>`;
    this.lap.textContent = d.mode === 'circuit' ? `LAP ${Math.min(d.lap, d.laps)}/${d.laps}` : d.mode.toUpperCase();
    this.timer.textContent = d.timeLeftMs !== undefined ? `${fmtTime(d.timeLeftMs)} LEFT` : fmtTime(d.timeMs);
    this.best.textContent = d.bestLapMs > 0 ? `BEST ${fmtTime(d.bestLapMs)}` : '';
    this.ping.textContent = d.ping > 0 ? `${Math.round(d.ping)} ms` : '';
    this.wrong.classList.toggle('show', d.wrongWay);
    this.shift.classList.toggle('on', !!d.shiftLight);
    if (d.driftScore !== undefined) {
      this.drift.style.display = 'block';
      this.drift.innerHTML = `<div class="ds">${Math.round(d.driftScore).toLocaleString()}</div>` +
        (d.driftLive ? `<div class="dl">+${Math.round(d.driftLive).toLocaleString()} <b>x${(d.driftCombo ?? 1).toFixed(1)}</b></div>` : '');
    } else this.drift.style.display = 'none';
    if (d.launchRpm !== undefined) {
      this.launch.style.display = 'block';
      this.launchNeedle.style.left = `${Math.min(1, d.launchRpm) * 100}%`;
      const g = d.launchRpm >= MODES.drag.launchGreenLow && d.launchRpm <= MODES.drag.launchGreenHigh;
      this.launchNeedle.classList.toggle('good', g);
    } else this.launch.style.display = 'none';
  }

  /** Live standings with per-player ping (multiplayer). */
  setBoard(rows: BoardRow[]): void {
    const key = JSON.stringify(rows);
    if (key === this.boardKey) return;
    this.boardKey = key;
    this.board.innerHTML = '';
    for (const r of rows) {
      const row = el('div', `brow${r.me ? ' me' : ''}${r.away ? ' away' : ''}`);
      const sw = el('i', 'bsw');
      sw.style.background = r.color;
      row.append(el('b', '', String(r.pos)), sw, el('span', 'bname', r.name), el('span', 'bping', r.bot ? 'AI' : r.away ? '…' : `${r.ping}`));
      this.board.append(row);
    }
  }

  setCountdown(text: string, cls = ''): void {
    this.countdown.textContent = text;
    this.countdown.className = `countdown ${cls} ${text ? 'show' : ''}`;
  }

  popup(text: string, cls = ''): void {
    const p = el('div', `popup ${cls}`, text);
    this.popups.append(p);
    setTimeout(() => p.remove(), UI.popupDurationMs);
  }

  show(v: boolean): void { this.root.style.display = v ? '' : 'none'; }
  dispose(): void { this.root.remove(); }
}

function arcPath(frac: number, from = 0): string {
  const a0 = Math.PI * 0.75, sweep = Math.PI * 1.5;
  const s = a0 + sweep * from, e = a0 + sweep * frac;
  const r = 86, cx = 100, cy = 100;
  const x0 = cx + r * Math.cos(s), y0 = cy + r * Math.sin(s);
  const x1 = cx + r * Math.cos(e), y1 = cy + r * Math.sin(e);
  const large = e - s > Math.PI ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}
