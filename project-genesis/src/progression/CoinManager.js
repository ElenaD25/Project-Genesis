/**
 * Genesis coins (DOM-free).
 *  - A new game starts with START_COINS. The balance belongs to the playthrough: it carries over between rooms, is
 *    saved, and is kept by a Retry (like the stats); only a genuinely new game resets it.
 *  - Clearing a room and moving on to the next one earns ROOM_REWARD, once per room (state.coinLog.rewarded).
 *  - Extra hints cost HINT_COST each (see HintManager). The balance can never go below zero.
 * Events: coins:changed { coins, delta, reason, room }
 */
import { START_COINS } from '../core/GameState.js';

export { START_COINS };
export const ROOM_REWARD = 1;
export const HINT_COST = 1;
export const MAX_COINS = 999;

export class CoinManager {
  constructor({ bus, state }) {
    this.bus = bus;
    this.state = state;
  }

  get coins() {
    return Number.isInteger(this.state.coins) ? this.state.coins : START_COINS;
  }

  get log() {
    return (this.state.coinLog ??= { rewarded: [], hints: {} });
  }

  canAfford(n) {
    return this.coins >= n;
  }

  earn(n, reason = 'reward', room = null) {
    this.state.coins = Math.min(MAX_COINS, this.coins + n);
    this.bus.emit('coins:changed', { coins: this.state.coins, delta: n, reason, room });
  }

  /** The player leaves a cleared room for the next one: 1 coin, only the first time for that room. */
  rewardRoom(roomId) {
    if (!roomId || this.log.rewarded.includes(roomId)) return false;
    this.log.rewarded.push(roomId);
    this.earn(ROOM_REWARD, 'room', roomId);
    return true;
  }

  /** Takes `n` coins if there are enough; returns whether it did. Never goes below zero. */
  spend(n, reason = 'hint') {
    if (!this.canAfford(n)) return false;
    this.state.coins = this.coins - n;
    this.bus.emit('coins:changed', { coins: this.state.coins, delta: -n, reason });
    return true;
  }
}
