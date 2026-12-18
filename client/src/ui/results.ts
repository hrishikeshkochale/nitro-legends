// Results screen: standings with mode stats beside the 3D podium; host can rematch or return to the lobby.
import { MODE_LABELS, parseStats, PlayerView, RoomView, RunStats } from '../../../shared/lobby';
import { getCar } from '../../../shared/cars';
import { getTrackDef } from '../../../shared/tracks/defs';
import { button, el } from './dom';
import { fmtTime } from './hud';
import type { XpAward } from '../../../shared/progression';

const sec = (ms?: number): string => (ms && ms > 0 ? `${(ms / 1000).toFixed(3)} s` : '—');
let useMph = false;
const kmh = (v?: number): string => (v && v > 0 ? (useMph ? `${Math.round(v * 0.621371)} mph` : `${Math.round(v)} km/h`) : '—');

interface Col { h: string; v: (p: PlayerView, s: RunStats, lead: PlayerView) => string; cls?: string }

function columns(mode: string): Col[] {
  const time: Col = { h: 'Time', v: (p) => (p.dnf ? 'DNF' : fmtTime(p.finishTime)), cls: 'num' };
  const gap: Col = { h: 'Gap', v: (p, _s, l) => (p.dnf || p.id === l.id || !p.finishTime ? '' : `+${((p.finishTime - l.finishTime) / 1000).toFixed(3)}`), cls: 'num muted' };
  const top: Col = { h: 'Top speed', v: (_p, s) => kmh(s.topKmh), cls: 'num muted' };
  if (mode === 'drag') {
    return [
      { h: 'ET', v: (p, s) => (p.dnf ? 'DNF' : sec(s.etMs)), cls: 'num' },
      { h: 'Reaction', v: (_p, s) => sec(s.reactionMs), cls: 'num muted' },
      { h: '0-100', v: (_p, s) => sec(s.zeroTo100Ms), cls: 'num muted' },
      { h: 'Trap', v: (_p, s) => kmh(s.trapKmh), cls: 'num' },
      { h: 'Launch', v: (_p, s) => (s.launch ?? '—').toUpperCase(), cls: 'muted' },
      { h: 'Shifts', v: (_p, s) => (s.shifts ? `${s.perfectShifts ?? 0}/${s.shifts} perfect` : '—'), cls: 'muted' },
    ];
  }
  if (mode === 'drift') {
    return [
      { h: 'Score', v: (p) => p.score.toLocaleString(), cls: 'num' },
      { h: 'Best chain', v: (_p, s) => (s.bestChain ? Math.round(s.bestChain).toLocaleString() : '—'), cls: 'num muted' },
      { h: 'Max combo', v: (_p, s) => (s.maxCombo ? `x${s.maxCombo.toFixed(1)}` : '—'), cls: 'num muted' },
    ];
  }
  if (mode === 'circuit') return [time, gap, { h: 'Best lap', v: (p) => fmtTime(p.bestLap), cls: 'num muted' }, top];
  return [time, gap, top];
}

/** One-line summary used on the podium labels. */
export function podiumLine(mode: string, p: PlayerView): string {
  const s = parseStats(p.stats);
  if (mode === 'drift') return `${p.score.toLocaleString()} pts`;
  if (mode === 'drag') return p.dnf ? 'DNF' : sec(s.etMs);
  return p.dnf ? 'DNF' : fmtTime(p.finishTime);
}

export function sortedRacers(st: RoomView): PlayerView[] {
  const rows: PlayerView[] = [];
  st.players.forEach((x) => { if (!x.spectator) rows.push(x); });
  return rows.sort((a, b) => a.pos - b.pos);
}

export interface XpSummary { award: XpAward; level: number; levelUp: boolean; unlocked: string[]; records: string[]; xpInLevel: number; levelXp: number }

export interface ResultsView { root: HTMLElement; refresh(st: RoomView): void; showXp(x: XpSummary): void }

export function buildResults(st: RoomView, myId: string, actions: { rematch(): void; lobby(): void; leave(): void }, mph = false): ResultsView {
  useMph = mph;
  const s = el('div', 'screen results-screen');
  const p = el('div', 'panel results-panel');
  p.id = 'results';
  const mode = st.settings.mode;
  const title = el('h2', 'results-title', 'RESULTS');
  const sub = el('div', 'results-sub', `${MODE_LABELS[mode]} · ${getTrackDef(st.settings.track).name}${mode === 'circuit' ? ` · ${st.settings.laps} laps` : ''}`);
  const banner = el('div', 'results-banner');
  const table = el('table', 'results-table');
  const xpBox = el('div', 'xp-box');
  xpBox.id = 'xp-box';
  xpBox.style.display = 'none';
  p.append(title, sub, banner, table, xpBox);
  const showXp = (x: XpSummary) => {
    xpBox.style.display = '';
    xpBox.innerHTML = '';
    const head = el('div', 'xp-head');
    head.append(el('b', 'xp-total', `+${x.award.total} XP`), el('span', 'xp-lines muted', x.award.lines.map((l) => `${l.label} +${l.xp}`).join(' · ')));
    const bar = el('div', 'xp-bar');
    const fill = el('div', 'xp-fill');
    fill.style.width = `${Math.round((x.xpInLevel / x.levelXp) * 100)}%`;
    bar.append(fill);
    const lvl = el('div', `xp-level${x.levelUp ? ' up' : ''}`, x.levelUp ? `LEVEL UP!  Level ${x.level}` : `Level ${x.level}`);
    xpBox.append(head, lvl, bar);
    if (x.unlocked.length) xpBox.append(el('div', 'xp-unlock', `Unlocked: ${x.unlocked.map((f) => f[0].toUpperCase() + f.slice(1)).join(', ')} paint finish`));
    if (x.records.length) xpBox.append(el('div', 'xp-record', `New record: ${x.records.join(' · ')}`));
  };
  const cols = columns(mode);
  const refresh = (st2: RoomView) => {
    const rows = sortedRacers(st2);
    const me = st2.players.get(myId);
    banner.textContent = me && !me.spectator ? (me.dnf ? 'DID NOT FINISH' : me.pos === 1 ? 'YOU WIN!' : `YOU FINISHED P${me.pos}`) : 'SPECTATED';
    banner.className = `results-banner ${me?.pos === 1 ? 'win' : ''}`;
    table.innerHTML = '';
    const hdr = el('tr');
    for (const h of ['#', 'Driver', 'Car', ...cols.map((c) => c.h)]) hdr.append(el('th', '', h));
    table.append(hdr);
    const lead = rows[0];
    for (const r of rows) {
      const stats = parseStats(r.stats);
      const tr = el('tr', r.id === myId ? 'me' : '');
      tr.append(el('td', `pos p${r.pos}`, String(r.pos)), el('td', 'name', r.name), el('td', 'muted', getCar(r.carId).name));
      for (const c of cols) tr.append(el('td', c.cls ?? '', c.v(r, stats, lead)));
      table.append(tr);
    }
  };
  refresh(st);
  const act = el('div', 'row results-actions');
  if (st.hostId === myId) {
    const re = button('Rematch', () => actions.rematch(), 'btn primary'); re.id = 'rematch-btn';
    const lb = button('Back to Lobby', () => actions.lobby(), 'btn'); lb.id = 'lobby-btn';
    act.append(re, lb);
  } else act.append(el('div', 'muted', 'Waiting for the host to start a rematch…'));
  const lv = button('Leave', () => actions.leave(), 'btn ghost');
  lv.style.flex = '0 0 auto';
  act.append(lv);
  p.append(act);
  s.append(p);
  return { root: s, refresh, showXp };
}
