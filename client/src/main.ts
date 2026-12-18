import './ui/styles.css';
import { initPhysics } from '../../shared/sim/world';
import { App } from './app';

async function boot(): Promise<void> {
  const ui = document.getElementById('ui')!;
  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.textContent = 'LOADING…';
  ui.append(loading);
  await initPhysics();
  const app = new App(document.getElementById('game') as HTMLCanvasElement, ui);
  loading.remove();
  app.showMenu();
}
void boot();
