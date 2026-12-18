// In-race pause overlay (Esc / Start): resume, settings, leave. Online races keep running underneath.
import { button, el } from './dom';

export function buildPause(online: boolean, a: { resume(): void; settings(): void; leave(): void }): HTMLElement {
  const root = el('div', 'pause-overlay');
  root.id = 'pause-menu';
  const p = el('div', 'panel pause-panel');
  const resume = button('Resume', () => a.resume(), 'btn primary');
  resume.id = 'pause-resume';
  const set = button('Settings', () => a.settings(), 'btn');
  set.id = 'pause-settings';
  const leave = button(online ? 'Leave race' : 'Back to menu', () => a.leave(), 'btn ghost');
  leave.id = 'pause-leave';
  p.append(el('h2', 'settings-title', 'PAUSED'), online ? el('div', 'muted small', 'The race keeps going while this menu is open.') : el('div'), resume, set, leave);
  root.append(p);
  return root;
}
