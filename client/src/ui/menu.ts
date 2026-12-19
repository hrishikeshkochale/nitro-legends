// Main menu: name entry, create lobby, join by code / invite link, test drive.
import { isRoomCode, normalizeRoomCode } from '../../../shared/sim/protocol';
import { LOBBY } from '../../../shared/config';
import { button, el } from './dom';

export interface MenuActions {
  create(name: string, bots?: number): Promise<void>;
  join(name: string, code: string): Promise<void>;
  testDrive(): void;
  settings(): void;
  garage(name: string): void;
}

export interface MenuProfile { avatar: string; driverName: string; level: number; record: string }

export function buildMenu(initialName: string, initialCode: string, actions: MenuActions, prof: MenuProfile, error = ''): HTMLElement {
  const s = el('div', 'screen menu-screen');
  s.append(el('h1', 'title', 'NITRO LEGENDS'), el('div', 'subtitle', 'ONLINE HYPERCAR RACING'));
  const col = el('div', 'menu-col panel');
  const card = el('div', 'profile-card');
  const img = el('img', 'pav big');
  img.src = prof.avatar;
  img.alt = prof.driverName;
  const who = el('div', 'profile-who');
  const lv = el('div', 'muted', `Level ${prof.level}`);
  lv.id = 'profile-level';
  who.append(el('div', 'profile-driver', prof.driverName), lv, el('div', 'muted small profile-record', prof.record));
  const garage = button('Garage', () => actions.garage(name.value.trim()), 'btn small');
  garage.id = 'garage-btn';
  card.append(img, who, garage);
  const nameLbl = el('label', 'lbl', 'Driver name');
  const name = el('input', 'txt');
  name.id = 'name-input';
  name.maxLength = 16;
  name.placeholder = 'Your name';
  name.value = initialName;
  const err = el('div', 'err', error);
  const busy = (on: boolean) => { for (const b of col.querySelectorAll('button')) (b as HTMLButtonElement).disabled = on; };
  const needName = (): string | null => {
    const n = name.value.trim();
    if (!n) { err.textContent = 'Enter a name first'; name.focus(); return null; }
    return n;
  };
  const doCreate = async (bots?: number) => {
    const n = needName(); if (!n) return;
    busy(true); err.textContent = '';
    try { await actions.create(n, bots); } catch (e) { err.textContent = `Could not create lobby: ${(e as Error).message || 'server unreachable'}`; busy(false); }
  };
  const create = button('Create Lobby', () => void doCreate(), 'btn primary');
  create.id = 'create-btn';
  const vsBots = button('Race the Bots', () => void doCreate(LOBBY.quickBots), 'btn');
  vsBots.id = 'bots-btn';
  const code = el('input', 'txt code-input');
  code.id = 'code-input';
  code.placeholder = 'CODE';
  code.maxLength = 5;
  code.value = initialCode;
  code.addEventListener('input', () => { code.value = normalizeRoomCode(code.value); });
  const doJoin = async () => {
    const n = needName(); if (!n) return;
    const c = normalizeRoomCode(code.value);
    if (!isRoomCode(c)) { err.textContent = 'Room codes have 5 characters'; code.focus(); return; }
    busy(true); err.textContent = '';
    try { await actions.join(n, c); } catch (e) { err.textContent = (e as Error).message || 'Could not join'; busy(false); }
  };
  const join = button('Join', () => void doJoin(), initialCode ? 'btn primary' : 'btn');
  join.id = 'join-btn';
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') void doJoin(); });
  const joinRow = el('div', 'row');
  joinRow.append(code, join);
  const test = button('Test Drive', () => actions.testDrive(), 'btn ghost');
  test.id = 'test-drive-btn';
  const quick = el('div', 'row');
  quick.append(vsBots, test);
  const set = button('Settings', () => actions.settings(), 'btn small');
  set.id = 'settings-btn';
  const btns = el('div', 'profile-btns');
  garage.remove();
  btns.append(garage, set);
  card.append(btns);
  col.append(card, nameLbl, name, create, el('label', 'lbl', 'Join with a code'), joinRow, quick, err);
  s.append(col);
  s.append(el('div', 'build-tag', `build ${__BUILD_ID__}`));
  s.append(el('div', 'hint', 'W/A/S/D or arrows to drive · hold X to drift · Space brake · Shift nitro · C camera · R reset · B look back · Esc pause'));
  setTimeout(() => (initialName ? (initialCode ? join : create) : name).focus(), 0);
  return s;
}
