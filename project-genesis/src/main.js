import './styles/main.css';
import { Game } from './core/Game.js';

const container = document.getElementById('app');

try {
  const game = new Game(container);
  window.__GENESIS__ = game; // handy for debugging and automated tests
  game.start();
} catch (err) {
  console.error('[GENESIS] failed to start', err);
  document.getElementById('start').classList.add('hidden');
  document.getElementById('error-msg').textContent = String(err && err.message ? err.message : err);
  document.getElementById('error').classList.remove('hidden');
}
