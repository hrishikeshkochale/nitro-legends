// Garage: car picker with stats, paint + finish picker (with unlocks), driver roster and custom driver creator.
import { LOBBY, PROGRESSION } from '../../../shared/config';
import { CARS, getCar } from '../../../shared/cars';
import {
  CustomDriver, DRIVERS, EYEWEAR, HAIR_COLORS, HAIR_STYLES, HEADWEAR, OUTFIT_COLORS, PROPS, SKIN_TONES, encodeDriver, parseDriver,
} from '../../../shared/drivers';
import { FINISHES } from '../../../shared/lobby';
import { StoredProfile, finishUnlocked, levelFor } from '../game/profile';
import { avatarThumb } from '../render/avatarThumbs';
import { button, el, select } from './dom';

export type Tab = 'car' | 'paint' | 'driver';
const LABEL: Record<string, string> = { none: 'None' };
const cap = (s: string): string => LABEL[s] ?? s.charAt(0).toUpperCase() + s.slice(1);

export class GarageScreen {
  readonly root: HTMLElement;
  private body: HTMLElement;
  private tabs = new Map<Tab, HTMLButtonElement>();
  private tab: Tab = 'car';

  constructor(private p: StoredProfile, private readonly onChange: (p: StoredProfile) => void, onDone: () => void, doneLabel = 'Done', private readonly onTab?: (t: Tab) => void) {
    const s = el('div', 'screen garage-screen');
    const panel = el('div', 'panel garage-panel');
    panel.append(el('h2', 'garage-title', 'GARAGE'));
    const tabs = el('div', 'tabs');
    for (const t of ['car', 'paint', 'driver'] as Tab[]) {
      const b = button(t.toUpperCase(), () => this.show(t), 'btn small tab');
      b.id = `tab-${t}`;
      this.tabs.set(t, b);
      tabs.append(b);
    }
    this.body = el('div', 'garage-body');
    const done = button(doneLabel, onDone, 'btn primary');
    done.id = 'garage-done';
    panel.append(tabs, this.body, done);
    s.append(panel, el('div', 'garage-hint', 'Drag to orbit · scroll to zoom'));
    this.root = s;
    this.show('car');
  }

  private commit(): void { this.onChange(this.p); this.show(this.tab); }

  show(t: Tab): void {
    if (t !== this.tab || !this.body.childElementCount) this.onTab?.(t);
    this.tab = t;
    for (const [k, b] of this.tabs) b.classList.toggle('on', k === t);
    const keepScroll = this.body.scrollTop;
    this.body.innerHTML = '';
    if (t === 'car') this.carTab();
    else if (t === 'paint') this.paintTab();
    else this.driverTab();
    this.body.scrollTop = keepScroll;
  }

  private carTab(): void {
    const list = el('div', 'car-list');
    for (const c of CARS) {
      const b = button('', () => { this.p.carId = c.id; this.p.paint = c.shape.defaultPaint; this.commit(); }, `car-item${c.id === this.p.carId ? ' sel' : ''}`);
      b.dataset.car = c.id;
      const sw = el('span', 'swatch'); sw.style.background = c.shape.defaultPaint;
      b.append(sw, el('span', 'maker', c.maker), el('span', 'cname', c.name), el('span', `dt ${c.real.drivetrain}`, c.real.drivetrain));
      list.append(b);
    }
    const c = getCar(this.p.carId);
    const info = el('div', 'car-info');
    info.append(el('div', 'car-big', `${c.maker} ${c.name}`), el('div', 'specs muted', `${c.real.hp} hp · ${c.real.kg} kg · ${c.real.topKmh} km/h · ${c.real.drivetrain} · ${c.real.engine}`));
    const stats = el('div', 'car-stats wide');
    for (const [k, v] of Object.entries({ 'Top speed': c.stats.topSpeed, Acceleration: c.stats.acceleration, Handling: c.stats.handling, Drift: c.stats.drift, Nitro: c.stats.nitro })) {
      const r = el('div', 'stat');
      const bar = el('div', 'bar'); const fill = el('div', 'fill'); fill.style.width = `${v * 10}%`; bar.append(fill);
      r.append(el('span', '', k), bar, el('span', 'val', v.toFixed(1)));
      stats.append(r);
    }
    info.append(stats, el('div', 'best-for', `★ Best for: ${c.bestFor}`));
    this.body.append(info, list);
  }

  private paintTab(): void {
    const c = getCar(this.p.carId);
    const level = levelFor(this.p.xp);
    const sw = el('div', 'paint-swatches big');
    for (const col of [c.shape.defaultPaint, ...LOBBY.paints.filter((x) => x !== c.shape.defaultPaint)]) {
      const d = button('', () => { this.p.paint = col; this.commit(); }, `swatch-btn${col.toLowerCase() === this.p.paint ? ' sel' : ''}`);
      d.style.background = col;
      sw.append(d);
    }
    const custom = el('input', 'color-in');
    custom.type = 'color';
    custom.value = this.p.paint;
    custom.addEventListener('change', () => { this.p.paint = custom.value.toLowerCase(); this.commit(); });
    const row = el('div', 'row'); row.append(el('label', 'lbl', 'Custom colour'), custom);
    const fin = el('div', 'finishes');
    for (const f of FINISHES) {
      const unlocked = finishUnlocked(f, level);
      const b = button(unlocked ? cap(f) : `🔒 ${cap(f)} · Lv ${PROGRESSION.unlocks[f]}`, () => { if (unlocked) { this.p.finish = f; this.commit(); } }, `btn small finish${this.p.finish === f ? ' on' : ''}`);
      b.disabled = !unlocked;
      b.dataset.finish = f;
      fin.append(b);
    }
    this.body.append(el('label', 'lbl', 'Paint'), sw, row, el('label', 'lbl', `Finish (level ${level})`), fin,
      el('div', 'muted small', 'Earn XP in races to unlock matte, pearlescent, chrome and chameleon finishes.'));
  }

  private driverTab(): void {
    const cur = parseDriver(this.p.driver);
    const grid = el('div', 'driver-grid');
    for (const d of DRIVERS) {
      const b = button('', () => { this.p.driver = encodeDriver({ presetId: d.id }); this.commit(); }, `driver-card${cur.presetId === d.id ? ' sel' : ''}`);
      b.dataset.driver = d.id;
      const img = el('img', 'thumb'); img.src = avatarThumb(d.look); img.alt = '';
      b.append(img, el('span', 'dname', d.name), el('span', 'dtag muted', d.tagline));
      grid.append(b);
    }
    const cb = button('', () => { this.p.driver = encodeDriver({ custom: this.p.custom }); this.commit(); }, `driver-card custom${cur.presetId === null ? ' sel' : ''}`);
    cb.id = 'driver-custom';
    const ci = el('img', 'thumb'); ci.src = avatarThumb(this.p.custom.look); ci.alt = '';
    cb.append(ci, el('span', 'dname', this.p.custom.name), el('span', 'dtag muted', 'Your own driver'));
    grid.append(cb);
    this.body.append(grid);
    if (cur.presetId === null) this.body.append(this.creator());
    else this.body.append(el('div', 'quote', `“${cur.catchphrases[0]}”`));
  }

  private creator(): HTMLElement {
    const c = this.p.custom;
    const box = el('div', 'creator');
    box.id = 'creator';
    const upd = (f: (c: CustomDriver) => void) => { f(c); this.p.driver = encodeDriver({ custom: c }); this.commit(); };
    const name = el('input', 'txt'); name.maxLength = 20; name.value = c.name; name.id = 'creator-name';
    name.addEventListener('change', () => upd((x) => { x.name = name.value.trim() || 'Rookie'; }));
    const phrase = el('input', 'txt'); phrase.maxLength = 60; phrase.value = c.catchphrase; phrase.id = 'creator-phrase';
    phrase.addEventListener('change', () => upd((x) => { x.catchphrase = phrase.value.trim() || "Let's go!"; }));
    for (const inp of [name, phrase]) inp.addEventListener('keydown', (e) => e.stopPropagation());
    const swatches = (cols: readonly string[], cur: string, set: (v: string) => void, id: string) => {
      const w = el('div', 'paint-swatches small'); w.id = id;
      for (const col of cols) { const d = button('', () => upd(() => set(col)), `swatch-btn${col === cur ? ' sel' : ''}`); d.style.background = col; w.append(d); }
      return w;
    };
    const sel = <T extends string>(opts: readonly T[], v: T, set: (x: T) => void, id: string) => {
      const s = select(opts.map((o) => ({ value: o, label: cap(o) })), v, (x) => upd(() => set(x)));
      s.id = id;
      return s;
    };
    const L = c.look;
    const random = button('🎲 Randomize', () => upd((x) => {
      const r = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];
      x.look = { skin: r(SKIN_TONES), hair: r(HAIR_STYLES), hairColor: r(HAIR_COLORS), eyewear: r(EYEWEAR), headwear: r(HEADWEAR), outfit: r(OUTFIT_COLORS), accent: r(OUTFIT_COLORS), prop: r(PROPS) };
    }), 'btn small');
    random.id = 'creator-random';
    const two = el('div', 'settings-grid');
    two.append(
      field('Hair', sel(HAIR_STYLES, L.hair, (v) => { L.hair = v; }, 'creator-hair')),
      field('Eyewear', sel(EYEWEAR, L.eyewear, (v) => { L.eyewear = v; }, 'creator-eyewear')),
      field('Headwear', sel(HEADWEAR, L.headwear, (v) => { L.headwear = v; }, 'creator-headwear')),
      field('Extra', sel(PROPS, L.prop, (v) => { L.prop = v; }, 'creator-prop')),
    );
    box.append(
      el('label', 'lbl', 'Custom driver'), field('Name', name), field('Catchphrase', phrase),
      field('Skin tone', swatches(SKIN_TONES, L.skin, (v) => { L.skin = v; }, 'creator-skin')),
      two,
      field('Hair colour', swatches(HAIR_COLORS, L.hairColor, (v) => { L.hairColor = v; }, 'creator-haircolor')),
      field('Outfit colour', swatches(OUTFIT_COLORS, L.outfit, (v) => { L.outfit = v; }, 'creator-outfit')),
      field('Accent colour', swatches(OUTFIT_COLORS, L.accent, (v) => { L.accent = v; }, 'creator-accent')),
      random,
    );
    return box;
  }
}

function field(label: string, node: HTMLElement): HTMLElement {
  const f = el('div', 'field');
  f.append(el('label', 'lbl', label), node);
  return f;
}
