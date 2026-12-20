import { MAX_LIVES } from '../core/GameState.js';

/**
 * The only place lives are changed. Puzzles never touch lives themselves: they report a wrong answer
 * (`puzzle:wrong`, including the final keypad) and this manager decides what it costs.
 * Exploring, reading, hints and optional interactions never cost a life.
 * Events: lives:changed { lives, delta, reason }, lives:depleted { reason }
 */
export class LivesManager {
  constructor({ bus, state, max = MAX_LIVES }) {
    this.bus = bus;
    this.state = state;
    this.max = max;
    bus.on('puzzle:wrong', ({ id, mandatory }) => {
      if (mandatory) this.lose(`puzzle:${id}`);
    });
  }

  get lives() {
    return this.state.lives;
  }

  lose(reason = 'unknown') {
    if (this.state.lives <= 0) return false;
    this.state.lives -= 1;
    this.bus.emit('lives:changed', { lives: this.state.lives, delta: -1, reason });
    if (this.state.lives <= 0) this.bus.emit('lives:depleted', { reason });
    return true;
  }

  reset() {
    this.state.lives = this.max;
    this.bus.emit('lives:changed', { lives: this.state.lives, delta: 0, reason: 'reset' });
  }
}
