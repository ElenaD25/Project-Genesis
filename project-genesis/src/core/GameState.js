export const MAX_LIVES = 5;
export const START_COINS = 3; // Genesis coins at the start of a new game (see progression/CoinManager.js)

/** Everything that is persisted. Transient things (animations, open screens) never live here. */
export function defaultProgress() {
  return {
    level: 'arrival',
    room: 'reception',
    flags: {},
    lives: MAX_LIVES,
    coins: START_COINS, // Genesis coins, spent on hints once the free ones in a room are used
    coinLog: { rewarded: [], hints: {} }, // rooms already rewarded with a coin; new hints asked for, per room
    inventory: [], // collected item ids
    usedItems: [],
    journal: [], // entry ids, in discovery order
    unread: [], // journal ids not opened yet
    puzzles: {}, // id -> { completed, attempts, wrong, hints }
    digits: {}, // puzzle id -> digit
    effects: [], // one-time world effects already applied (see Game._runEffects)
    narrative: { evidence: [], restricted: [], choices: {} },
    customization: { presentation: 'neutral', hairstyle: 0, hairColor: '#2b1b3d', outfit: 0, accent: '#22d3ee' },
    difficulty: { profile: 'standard', recent: [] },
    stats: { playSeconds: 0, retries: 0 },
    position: null,
    completed: false,
    ending: null, // 'A' | 'B' once the final scene has played
  };
}

const clone = (o) => JSON.parse(JSON.stringify(o));

/**
 * Single serializable hub for game progress. Managers hold a reference to this object and always read
 * through it (never cache the arrays), so hydrate()/reset() can replace everything in place.
 */
export class GameState {
  constructor(bus) {
    this.bus = bus;
    Object.assign(this, defaultProgress());
  }

  get currentRoom() {
    return this.room;
  }

  setFlag(key, value = true) {
    if (this.flags[key] === value) return;
    this.flags[key] = value;
    this.bus.emit('state:flag', { key, value });
  }

  getFlag(key) {
    return !!this.flags[key];
  }

  serialize() {
    const out = {};
    for (const k of Object.keys(defaultProgress())) out[k] = clone(this[k] ?? null);
    return out;
  }

  /** Replace progress with `data` (already sanitized). Keys missing from `data` fall back to defaults. */
  hydrate(data) {
    const next = { ...defaultProgress(), ...clone(data) };
    for (const k of Object.keys(next)) this[k] = next[k];
  }

  /** New game: progress resets; the player's look (customization) stays. */
  reset() {
    const keep = this.customization;
    this.hydrate({ customization: keep });
  }
}
