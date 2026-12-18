// Lobby screen: room code + invite link, players, host settings, car/paint, ready/start, chat and emotes.
import { LOBBY, MODES } from '../../../shared/config';
import { CARS, carDisplayName, getCar } from '../../../shared/cars';
import { MODE_IDS, MODE_LABELS, PlayerView, RoomSettings, RoomView } from '../../../shared/lobby';
import { tracksForMode } from '../../../shared/tracks/defs';
import { parseDriver } from '../../../shared/drivers';
import { avatarThumb } from '../render/avatarThumbs';
import { button, el, select } from './dom';

export interface LobbyActions {
  settings(patch: Partial<RoomSettings>): void;
  profile(patch: { carId?: string; paint?: string }): void;
  garage(): void;
  ready(on: boolean): void;
  start(): void;
  chat(text: string): void;
  emote(e: string): void;
  leave(): void;
}

export class LobbyScreen {
  readonly root: HTMLElement;
  private code: HTMLElement;
  private players: HTMLElement;
  private settingsBox: HTMLElement;
  private carBox: HTMLElement;
  private chatLog: HTMLElement;
  private chatIn: HTMLInputElement;
  private readyBtn: HTMLButtonElement;
  private startBtn: HTMLButtonElement;
  private status: HTMLElement;
  private banner: HTMLElement;
  private lastSettingsKey = '';
  private lastCarKey = '';
  private lastChatLen = -1;
  private lastChatT = 0;

  constructor(private readonly myId: () => string, private readonly a: LobbyActions) {
    const s = el('div', 'screen lobby-screen');
    const wrap = el('div', 'lobby-wrap');
    // left column
    const left = el('div', 'panel lobby-left');
    const head = el('div', 'lobby-head');
    this.code = el('div', 'room-code');
    this.code.id = 'room-code';
    const copy = button('Copy invite link', () => this.copyLink(copy), 'btn small');
    copy.id = 'copy-link';
    const leave = button('Leave', () => a.leave(), 'btn small ghost');
    head.append(el('div', 'lbl', 'Room code'), this.code, el('div', 'row'), copy);
    this.banner = el('div', 'lobby-banner');
    this.players = el('div', 'player-list');
    this.players.id = 'player-list';
    left.append(head, this.banner, el('label', 'lbl', 'Players'), this.players);
    const chat = el('div', 'chat');
    this.chatLog = el('div', 'chat-log');
    this.chatIn = el('input', 'txt chat-in');
    this.chatIn.placeholder = 'Say something…';
    this.chatIn.maxLength = 140;
    this.chatIn.id = 'chat-input';
    this.chatIn.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && this.chatIn.value.trim()) { a.chat(this.chatIn.value.trim()); this.chatIn.value = ''; }
    });
    const emotes = el('div', 'emotes');
    for (const em of LOBBY.emotes) emotes.append(button(em, () => a.emote(em), 'btn small emote'));
    chat.append(this.chatLog, this.chatIn, emotes);
    left.append(chat);
    // right column
    const right = el('div', 'panel lobby-right');
    this.settingsBox = el('div', 'settings-box');
    this.carBox = el('div', 'car-box');
    this.status = el('div', 'lobby-status muted');
    this.readyBtn = button('Ready', () => a.ready(!this.isReady), 'btn');
    this.readyBtn.id = 'ready-btn';
    this.startBtn = button('Start Race', () => a.start(), 'btn primary');
    this.startBtn.id = 'start-btn';
    const act = el('div', 'row');
    leave.id = 'leave-btn';
    leave.style.flex = '0 0 auto';
    act.append(leave, this.readyBtn, this.startBtn);
    right.append(el('label', 'lbl', 'Race settings'), this.settingsBox, el('label', 'lbl', 'Your car'), this.carBox, this.status, act);
    wrap.append(left, right);
    s.append(wrap);
    this.root = s;
  }

  private isReady = false;

  private copyLink(btn: HTMLButtonElement): void {
    const url = `${location.origin}${location.pathname}?join=${this.code.textContent}`;
    const done = () => { btn.textContent = 'Link copied!'; setTimeout(() => (btn.textContent = 'Copy invite link'), 1500); };
    try {
      void navigator.clipboard.writeText(url).then(done, () => { prompt('Invite link', url); });
    } catch { prompt('Invite link', url); }
  }

  render(st: RoomView): void {
    const me = this.myId();
    const host = st.hostId === me;
    this.code.textContent = st.code;
    const mine = st.players.get(me);
    this.isReady = !!mine?.ready;
    const racing = st.phase !== 'lobby';
    this.banner.textContent = racing ? 'Race in progress — you will join the next one.' : '';
    this.banner.style.display = racing ? '' : 'none';
    // players
    const list: PlayerView[] = [];
    st.players.forEach((p) => list.push(p));
    list.sort((x, y) => x.joinOrder - y.joinOrder);
    this.players.innerHTML = '';
    for (const p of list) {
      const row = el('div', `player-row${p.id === me ? ' me' : ''}${p.connected ? '' : ' away'}`);
      const drv = parseDriver(p.driver);
      const av = el('img', 'pav');
      av.src = avatarThumb(drv.look);
      av.alt = drv.name;
      av.style.boxShadow = `0 0 0 2px ${p.paint}`;
      const nm = el('span', 'pname', p.name);
      if (p.id === st.hostId) nm.append(el('span', 'crown', ' ♛'));
      nm.append(el('small', '', `${drv.name} · Lv ${p.level}`));
      const car = el('span', 'pcar muted', getCar(p.carId).name);
      const ping = el('span', 'pping muted', p.bot ? 'AI' : p.connected ? `${p.ping} ms` : 'reconnecting…');
      const rd = el('span', `pready ${p.ready || p.id === st.hostId ? 'on' : ''}${p.bot ? ' bot' : ''}`, p.id === st.hostId ? 'HOST' : p.bot ? 'BOT' : p.ready ? 'READY' : '—');
      row.append(av, nm, car, ping, rd);
      this.players.append(row);
    }
    this.renderSettings(st, host);
    this.renderCar(mine);
    // chat
    let last = 0;
    st.chat.forEach((c) => { last = c.t; });
    if (st.chat.length !== this.lastChatLen || last !== this.lastChatT) {
      this.lastChatLen = st.chat.length; this.lastChatT = last;
      this.chatLog.innerHTML = '';
      st.chat.forEach((c) => {
        const line = el('div', c.system ? 'chat-line sys' : 'chat-line');
        if (!c.system) line.append(el('b', '', `${c.name}: `));
        line.append(document.createTextNode(c.text));
        this.chatLog.append(line);
      });
      this.chatLog.scrollTop = this.chatLog.scrollHeight;
    }
    // buttons
    const others = list.filter((p) => p.id !== st.hostId && !p.bot && p.connected);
    const humans = list.filter((p) => !p.bot).length;
    const allReady = others.every((p) => p.ready);
    this.readyBtn.style.display = host ? 'none' : '';
    this.readyBtn.textContent = this.isReady ? 'Ready ✓' : 'Ready';
    this.readyBtn.classList.toggle('on', this.isReady);
    this.readyBtn.disabled = racing;
    this.startBtn.style.display = host ? '' : 'none';
    this.startBtn.disabled = !allReady || racing;
    this.status.textContent = racing ? '' : host
      ? (allReady ? (others.length ? 'Everyone is ready!' : humans < list.length ? 'Ready to race the bots!' : 'Invite a friend with the code, add bots, or start solo.') : 'Waiting for players to ready up…')
      : (this.isReady ? 'Waiting for the host to start…' : 'Pick your car, then press Ready.');
  }

  private renderSettings(st: RoomView, host: boolean): void {
    const s = st.settings;
    const key = JSON.stringify([s.mode, s.track, s.laps, s.bots, s.drag, s.driftTime, s.collisions, host, st.phase]);
    if (key === this.lastSettingsKey) return;
    this.lastSettingsKey = key;
    const b = this.settingsBox;
    b.innerHTML = '';
    const dis = !host || st.phase !== 'lobby';
    const mode = select(MODE_IDS.map((m) => ({ value: m, label: MODE_LABELS[m] })), s.mode, (v) => this.a.settings({ mode: v }));
    mode.id = 'mode-select';
    const track = select(tracksForMode(s.mode).map((t) => ({ value: t.id, label: t.name })), s.track, (v) => this.a.settings({ track: v }));
    track.id = 'track-select';
    const grid = el('div', 'settings-grid');
    grid.append(field('Mode', mode), field('Track', track));
    if (s.mode === 'circuit') {
      const laps = select(range(MODES.lapsMin, MODES.lapsMax).map((n) => ({ value: String(n), label: `${n} laps` })), String(s.laps), (v) => this.a.settings({ laps: Number(v) }));
      laps.id = 'laps-select';
      grid.append(field('Laps', laps));
    } else if (s.mode === 'drag') {
      const dist = select([{ value: 'quarter', label: '1/4 mile' }, { value: 'half', label: '1/2 mile' }], s.drag, (v) => this.a.settings({ drag: v }));
      dist.id = 'drag-select';
      grid.append(field('Distance', dist));
    } else if (s.mode === 'drift') {
      const time = select(LOBBY.driftTimes.map((t) => ({ value: String(t), label: `${t / 60} min` })), String(s.driftTime), (v) => this.a.settings({ driftTime: Number(v) }));
      time.id = 'drift-time-select';
      grid.append(field('Time', time));
    }
    const bots = select(range(0, LOBBY.maxBots).map((n) => ({ value: String(n), label: n ? `${n} bot${n > 1 ? 's' : ''}` : 'No bots' })), String(s.bots), (v) => this.a.settings({ bots: Number(v) }));
    bots.id = 'bots-select';
    grid.append(field('AI opponents', bots));
    grid.append(field('Collisions', select([{ value: 'on', label: 'On' }, { value: 'off', label: 'Ghost' }], s.collisions ? 'on' : 'off', (v) => this.a.settings({ collisions: v === 'on' }))));
    for (const sel of grid.querySelectorAll('select')) (sel as HTMLSelectElement).disabled = dis;
    b.append(grid);
  }

  private renderCar(me: PlayerView | undefined): void {
    if (!me) return;
    const key = `${me.carId}|${me.paint}`;
    if (key === this.lastCarKey) return;
    this.lastCarKey = key;
    const b = this.carBox;
    b.innerHTML = '';
    const car = select(CARS.map((c) => ({ value: c.id, label: carDisplayName(c) })), me.carId, (v) => this.a.profile({ carId: v, paint: getCar(v).shape.defaultPaint }));
    car.id = 'car-select';
    const c = getCar(me.carId);
    const stats = el('div', 'car-stats');
    for (const [k, v] of Object.entries({ Speed: c.stats.topSpeed, Accel: c.stats.acceleration, Handling: c.stats.handling, Drift: c.stats.drift, Nitro: c.stats.nitro })) {
      const r = el('div', 'stat');
      const bar = el('div', 'bar'); const fill = el('div', 'fill'); fill.style.width = `${(v / 10) * 100}%`; bar.append(fill);
      r.append(el('span', '', k), bar);
      stats.append(r);
    }
    const sw = el('div', 'paint-swatches');
    for (const col of [c.shape.defaultPaint, ...LOBBY.paints.filter((p) => p !== c.shape.defaultPaint)]) {
      const d = button('', () => this.a.profile({ paint: col }), `swatch-btn${col.toLowerCase() === me.paint ? ' sel' : ''}`);
      d.style.background = col;
      d.title = col;
      sw.append(d);
    }
    const garage = button('Open garage — paint, finish & driver', () => this.a.garage(), 'btn small');
    garage.id = 'lobby-garage-btn';
    b.append(car, stats, sw, garage);
  }
}

function field(label: string, node: HTMLElement): HTMLElement {
  const f = el('div', 'field');
  f.append(el('label', 'lbl', label), node);
  return f;
}
const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
