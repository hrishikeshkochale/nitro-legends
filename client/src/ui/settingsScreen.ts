// Settings panel (menu and pause menu): graphics preset, audio volumes and music, controls, units.
import { QUALITIES, QualitySetting, Settings, Units } from '../game/settings';
import { button, el, select } from './dom';

export interface SettingsHooks {
  change(s: Settings): void;
  nextTrack(): string; // returns the new track name
  currentTrack(): string;
  gamepad(): string;
  detected(): string; // auto-detected preset description
}

const KEYS: [string, string][] = [
  ['Drive', 'W A S D / Arrow keys'], ['Drift (hold)', 'X'], ['Brake', 'S / Space'], ['Nitro', 'Shift'], ['Shift up / down (drag)', 'E / Q'],
  ['Camera', 'C'], ['Look back', 'B'], ['Reset car', 'R'], ['Pause', 'Esc'],
];
const PAD: [string, string][] = [
  ['Steer', 'Left stick'], ['Throttle / brake', 'RT / LT'], ['Drift', 'A / RB'], ['Nitro', 'B / X'], ['Shift up / down (drag)', 'D-pad up / LB'],
  ['Camera', 'Y'], ['Look back', 'Right stick click'], ['Reset', 'Back'], ['Pause', 'Start'],
];

export function buildSettings(initial: Settings, hooks: SettingsHooks, onClose: () => void): HTMLElement {
  const s: Settings = { ...initial };
  const commit = () => hooks.change({ ...s });
  const root = el('div', 'settings-overlay');
  root.id = 'settings';
  const p = el('div', 'panel settings-panel');
  const tabs = el('div', 'tabs');
  const body = el('div', 'settings-body');
  const sections: Record<string, () => HTMLElement[]> = {
    Graphics: () => {
      const q = select(QUALITIES.map((v) => ({ value: v, label: v === 'auto' ? `Auto (${hooks.detected()})` : v[0].toUpperCase() + v.slice(1) })), s.quality, (v: QualitySetting) => { s.quality = v; commit(); });
      q.id = 'quality-select';
      return [row('Quality preset', q), el('div', 'muted small', 'Auto picks a preset from your GPU and steps down if the frame rate drops below 40 fps.')];
    },
    Audio: () => {
      const track = el('span', 'muted', hooks.currentTrack());
      const next = button('Next track', () => { track.textContent = hooks.nextTrack(); }, 'btn small');
      const on = toggle(s.musicOn, (v) => { s.musicOn = v; commit(); });
      on.id = 'music-toggle';
      return [
        row('Master volume', slider('vol-master', s.master, (v) => { s.master = v; commit(); })),
        row('Music volume', slider('vol-music', s.music, (v) => { s.music = v; commit(); })),
        row('Effects volume', slider('vol-sfx', s.sfx, (v) => { s.sfx = v; commit(); })),
        row('Music', on), row('Now playing', track, next),
        el('div', 'muted small', 'Drop mp3 files into client/public/music to add them to the playlist.'),
      ];
    },
    Controls: () => {
      const pad = hooks.gamepad();
      const rum = toggle(s.rumble, (v) => { s.rumble = v; commit(); });
      rum.id = 'rumble-toggle';
      const cols = el('div', 'keys-cols');
      cols.append(table('Keyboard', KEYS), table(pad ? `Gamepad — ${pad.slice(0, 28)}` : 'Gamepad', PAD));
      return [cols, row('Gamepad rumble', rum), el('div', 'muted small', pad ? 'Gamepad connected.' : 'Connect a gamepad and press any button to use it.')];
    },
    Units: () => {
      const u = select<Units>([{ value: 'kmh', label: 'km/h' }, { value: 'mph', label: 'mph' }], s.units, (v) => { s.units = v; commit(); });
      u.id = 'units-select';
      return [row('Speed units', u)];
    },
  };
  const show = (name: string) => {
    for (const b of tabs.children) b.classList.toggle('on', (b as HTMLElement).dataset.tab === name);
    body.innerHTML = '';
    body.append(...sections[name]());
  };
  for (const name of Object.keys(sections)) {
    const b = button(name, () => show(name), 'btn small tab');
    b.dataset.tab = name;
    b.id = `settings-tab-${name.toLowerCase()}`;
    tabs.append(b);
  }
  const close = button('Done', onClose, 'btn primary');
  close.id = 'settings-done';
  p.append(el('h2', 'settings-title', 'SETTINGS'), tabs, body, close);
  root.append(p);
  root.addEventListener('keydown', (e) => e.stopPropagation());
  show('Graphics');
  return root;
}

function row(label: string, ...nodes: HTMLElement[]): HTMLElement {
  const r = el('div', 'set-row');
  const right = el('div', 'set-ctl');
  right.append(...nodes);
  r.append(el('label', 'lbl', label), right);
  return r;
}

function slider(id: string, v: number, on: (v: number) => void): HTMLElement {
  const wrap = el('div', 'slider');
  const i = el('input');
  i.type = 'range'; i.min = '0'; i.max = '100'; i.value = String(Math.round(v * 100)); i.id = id;
  const n = el('span', 'muted', `${Math.round(v * 100)}`);
  i.addEventListener('input', () => { n.textContent = i.value; on(Number(i.value) / 100); });
  wrap.append(i, n);
  return wrap;
}

function toggle(v: boolean, on: (v: boolean) => void): HTMLButtonElement {
  const b = button(v ? 'On' : 'Off', () => { v = !v; b.textContent = v ? 'On' : 'Off'; b.classList.toggle('on', v); on(v); }, `btn small toggle${v ? ' on' : ''}`);
  return b;
}

function table(title: string, rows: [string, string][]): HTMLElement {
  const t = el('div', 'keys');
  t.append(el('label', 'lbl', title));
  for (const [a, b] of rows) { const r = el('div', 'key-row'); r.append(el('span', '', a), el('kbd', '', b)); t.append(r); }
  return t;
}
