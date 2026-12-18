// Small transient message in the corner of the screen.
import { INPUT } from '../../../shared/config';

export function showToast(text: string): void {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = text;
  document.body.append(t);
  setTimeout(() => t.remove(), INPUT.toastMs);
}
