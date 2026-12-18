// Results overlay (basic standings table; Milestone 4 adds the podium and mode stats).
import { PlayerView, RoomView } from '../../../shared/lobby';
import { getCar } from '../../../shared/cars';
import { button, el } from './dom';
import { fmtTime } from './hud';

export function buildResults(st: RoomView, myId: string, actions: { rematch(): void; lobby(): void; leave(): void }): HTMLElement {
  const s = el('div', 'screen results-screen');
  const p = el('div', 'panel results-panel');
  p.id = 'results';
  const drift = st.settings.mode === 'drift';
  p.append(el('h2', 'results-title', 'RESULTS'));
  const rows: PlayerView[] = [];
  st.players.forEach((x) => { if (!x.spectator) rows.push(x); });
  rows.sort((a, b) => a.pos - b.pos);
  const table = el('table', 'results-table');
  const hdr = el('tr');
  for (const h of ['#', 'Driver', 'Car', drift ? 'Score' : 'Time', drift ? '' : 'Best lap']) hdr.append(el('th', '', h));
  table.append(hdr);
  for (const r of rows) {
    const tr = el('tr', r.id === myId ? 'me' : '');
    tr.append(el('td', 'pos', String(r.pos)), el('td', '', r.name), el('td', 'muted', getCar(r.carId).name),
      el('td', 'num', drift ? r.score.toLocaleString() : r.dnf ? 'DNF' : fmtTime(r.finishTime)), el('td', 'num muted', drift ? '' : fmtTime(r.bestLap)));
    table.append(tr);
  }
  p.append(table);
  const act = el('div', 'row results-actions');
  if (st.hostId === myId) {
    const re = button('Rematch', () => actions.rematch(), 'btn primary'); re.id = 'rematch-btn';
    const lb = button('Back to Lobby', () => actions.lobby(), 'btn'); lb.id = 'lobby-btn';
    act.append(re, lb);
  } else act.append(el('div', 'muted', 'Waiting for the host…'));
  act.append(button('Leave', () => actions.leave(), 'btn ghost'));
  p.append(act);
  s.append(p);
  return s;
}
