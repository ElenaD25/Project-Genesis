/**
 * Genesis coins (DOM-free). The player starts with START_COINS, earns ROOM_REWARD for every room cleared, and spends
 * them on extra hints (HINT_COST each). The balance lives in state.coins, so it is saved and restored with the checkpoint.
 * Events: coins:changed { coins, delta, reason }
 */
export const START_COINS = 5;
export const ROOM_REWARD = 1;
export const HINT_COST = 1;
export const MAX_COINS = 999;

export class CoinManager {
  constructor({ bus, state }) {
    this.bus = bus;
    this.state = state;
    bus.on('room:solved', () => this.earn(ROOM_REWARD, 'room'));
  }

  get coins() {
    return this.state.coins ?? START_COINS;
  }

  canAfford(n) {
    return this.coins >= n;
  }

  earn(n, reason = 'reward') {
    this.state.coins = Math.min(MAX_COINS, this.coins + n);
    this.bus.emit('coins:changed', { coins: this.state.coins, delta: n, reason });
  }

  /** Takes `n` coins if there are enough; returns whether it did. */
  spend(n, reason = 'hint') {
    if (!this.canAfford(n)) return false;
    this.state.coins = this.coins - n;
    this.bus.emit('coins:changed', { coins: this.state.coins, delta: -n, reason });
    return true;
  }
}
