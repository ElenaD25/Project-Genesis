import { MAX_LIVES, START_COINS, defaultProgress } from './GameState.js';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'genesis.save';
export const CORRUPT_KEY = 'genesis.save.corrupt';
export const SETTINGS_KEY = 'genesis.settings';
export const DEFAULT_SETTINGS = { version: 1, volume: 0.7, muted: false, novaVoice: true, voiceName: '', difficulty: 'adaptive' };
export const DIFFICULTY_SETTINGS = ['adaptive', 'guided', 'standard', 'expert'];

/** Used when LocalStorage is unavailable (private mode, blocked, Node tests): the game still runs, just without persistence. */
export class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  getItem(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setItem(k, v) {
    this.map.set(k, String(v));
  }
  removeItem(k) {
    this.map.delete(k);
  }
}

function pickStorage() {
  try {
    const s = globalThis.localStorage;
    if (s) {
      s.setItem('genesis.probe', '1');
      s.removeItem('genesis.probe');
      return { storage: s, persistent: true };
    }
  } catch {
    /* fall through */
  }
  return { storage: new MemoryStorage(), persistent: false };
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const strArr = (v, allowed, max = 200) => {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    if (typeof x !== 'string' || x.length > 80 || out.includes(x)) continue;
    if (allowed && !allowed.has(x)) continue; // unknown ids (from an older/modified save) are dropped
    out.push(x);
    if (out.length >= max) break;
  }
  return out;
};

/**
 * Validates and cleans a progress object. Returns a safe progress object, or null if the data is unusable.
 * `known` = { rooms, items, journal, puzzles, effects } as Sets (omit a set to skip that check).
 */
export function sanitizeProgress(raw, known = {}) {
  if (!isObj(raw)) return null;
  const d = defaultProgress();
  const out = { ...d };

  if (typeof raw.level === 'string') out.level = raw.level.slice(0, 40);
  if (typeof raw.room === 'string' && (!known.rooms || known.rooms.has(raw.room))) out.room = raw.room;
  else if (raw.room !== undefined) return null; // a room we do not know: cannot place the player

  if (isObj(raw.flags)) {
    for (const [k, v] of Object.entries(raw.flags)) if (v === true && k.length <= 80) out.flags[k] = true;
  }
  out.lives = isInt(raw.lives, 0, MAX_LIVES) ? raw.lives : MAX_LIVES;
  out.coins = isInt(raw.coins, 0, 999) ? raw.coins : START_COINS; // saves from before the coins: the starting purse
  out.coinLog = { rewarded: [], hints: {} };
  if (isObj(raw.coinLog)) {
    out.coinLog.rewarded = strArr(raw.coinLog.rewarded, known.rooms);
    if (isObj(raw.coinLog.hints)) {
      for (const [room, n] of Object.entries(raw.coinLog.hints)) if ((!known.rooms || known.rooms.has(room)) && isInt(n, 0, 999)) out.coinLog.hints[room] = n;
    }
  }
  out.inventory = strArr(raw.inventory, known.items);
  out.usedItems = strArr(raw.usedItems, known.items).filter((i) => out.inventory.includes(i));
  out.journal = strArr(raw.journal, known.journal);
  out.unread = strArr(raw.unread, known.journal).filter((i) => out.journal.includes(i));
  out.effects = strArr(raw.effects, known.effects);

  if (isObj(raw.puzzles)) {
    for (const [id, p] of Object.entries(raw.puzzles)) {
      if (known.puzzles && !known.puzzles.has(id)) continue;
      if (!isObj(p)) continue;
      out.puzzles[id] = {
        completed: p.completed === true,
        attempts: isInt(p.attempts, 0, 9999) ? p.attempts : 0,
        wrong: isInt(p.wrong, 0, 9999) ? p.wrong : 0,
        hints: isInt(p.hints, 0, 9999) ? p.hints : 0,
        ...(p.forgiven === true ? { forgiven: true } : {}),
      };
    }
  }
  if (isObj(raw.digits)) {
    for (const [id, v] of Object.entries(raw.digits)) {
      if (known.puzzles && !known.puzzles.has(id)) continue;
      if (isInt(v, 0, 9)) out.digits[id] = v;
    }
  }

  if (isObj(raw.narrative)) {
    out.narrative = {
      evidence: strArr(raw.narrative.evidence, known.journal),
      restricted: strArr(raw.narrative.restricted, known.journal),
      choices: {},
    };
    if (isObj(raw.narrative.choices)) {
      for (const [k, v] of Object.entries(raw.narrative.choices)) {
        if (k.length <= 60 && ['string', 'number', 'boolean'].includes(typeof v)) out.narrative.choices[k] = v;
      }
    }
  }

  if (isObj(raw.customization)) {
    const c = raw.customization;
    const colour = (v, fb) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb);
    out.customization = {
      presentation: ['masculine', 'feminine', 'neutral'].includes(c.presentation) ? c.presentation : 'neutral',
      hairstyle: isInt(c.hairstyle, 0, 20) ? c.hairstyle : 0,
      hairColor: colour(c.hairColor, d.customization.hairColor),
      outfit: isInt(c.outfit, 0, 20) ? c.outfit : 0,
      accent: colour(c.accent, d.customization.accent),
    };
  }

  if (isObj(raw.difficulty)) {
    out.difficulty = {
      profile: ['guided', 'standard', 'expert'].includes(raw.difficulty.profile) ? raw.difficulty.profile : 'standard',
      recent: Array.isArray(raw.difficulty.recent)
        ? raw.difficulty.recent.filter((n) => Number.isFinite(n) && n >= 0 && n < 1000).slice(-4)
        : [],
    };
  }
  if (isObj(raw.stats)) {
    out.stats = {
      playSeconds: Number.isFinite(raw.stats.playSeconds) && raw.stats.playSeconds >= 0 ? raw.stats.playSeconds : 0,
      retries: isInt(raw.stats.retries, 0, 9999) ? raw.stats.retries : 0,
    };
  }
  if (isObj(raw.position) && Number.isFinite(raw.position.x) && Number.isFinite(raw.position.z)) {
    if (Math.abs(raw.position.x) < 100 && Math.abs(raw.position.z) < 100) {
      out.position = { x: raw.position.x, z: raw.position.z };
      if (Number.isFinite(raw.position.yaw) && Math.abs(raw.position.yaw) < 20) out.position.yaw = raw.position.yaw;
    }
  }
  out.completed = raw.completed === true;
  out.ending = raw.ending === 'A' || raw.ending === 'B' ? raw.ending : null;
  return out;
}

/** Upgrade older save formats to the current one. Only version 1 exists so far. */
export function migrate(save) {
  if (!isObj(save) || !Number.isInteger(save.version) || save.version < 1) return null;
  if (save.version > SAVE_VERSION) return null; // written by a newer build: do not guess
  return save; // v1 -> v1
}

const EVENTS = [
  'state:flag',
  'lives:changed',
  'coins:changed',
  'inventory:added',
  'inventory:used',
  'journal:added',
  'journal:read',
  'puzzle:completed',
  'puzzle:wrong',
  'puzzle:forgiven',
  'puzzle:hint',
  'code:digit',
  'difficulty:changed',
  'effects:applied',
  'state:dirty',
  'dialogue:choice',
  'room:changed',
  'room:solved',
  'ending:set',
];

/**
 * LocalStorage persistence with versioning, validation and corruption recovery.
 *  - autosaves (debounced) after any gameplay event above
 *  - keeps a checkpoint snapshot used by "Retry level"
 *  - settings (volume, mute, difficulty preference) live in their own record so New Game never resets them
 */
export class SaveManager {
  constructor({ bus, state, known, storage, getPosition = null, debounceMs = 250 }) {
    this.bus = bus;
    this.state = state;
    this.known = known;
    const picked = storage ? { storage, persistent: true } : pickStorage();
    this.storage = picked.storage;
    this.persistent = picked.persistent;
    this.getPosition = getPosition;
    this.debounceMs = debounceMs;
    this.checkpoint = null;
    this.enabled = true;
    this._timer = null;
    this.lastError = null;
    for (const e of EVENTS) bus.on(e, () => this.scheduleSave());
  }

  /** @returns {{ok:boolean, progress?:object, checkpoint?:object|null, reason?:string, recovered?:boolean}} */
  load() {
    let raw;
    try {
      raw = this.storage.getItem(SAVE_KEY);
    } catch (e) {
      return { ok: false, reason: 'storage-unavailable' };
    }
    if (raw == null) return { ok: false, reason: 'none' };

    const fail = (reason) => {
      try {
        this.storage.setItem(CORRUPT_KEY, raw); // keep the bad data for debugging, then start clean
        this.storage.removeItem(SAVE_KEY);
      } catch {
        /* ignore */
      }
      this.lastError = reason;
      return { ok: false, reason, recovered: true };
    };

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return fail('corrupt-json');
    }
    const save = migrate(parsed);
    if (!save) return fail('unsupported-version');
    const progress = sanitizeProgress(save.progress, this.known);
    if (!progress) return fail('invalid-progress');
    const checkpoint = save.checkpoint ? sanitizeProgress(save.checkpoint, this.known) : null;
    this.checkpoint = checkpoint;
    return { ok: true, progress, checkpoint };
  }

  /** Read-only look at the stored save (nothing is moved or deleted). */
  peek() {
    let raw;
    try {
      raw = this.storage.getItem(SAVE_KEY);
    } catch {
      return { ok: false, reason: 'storage-unavailable' };
    }
    if (raw == null) return { ok: false, reason: 'none' };
    try {
      const save = migrate(JSON.parse(raw));
      const progress = save ? sanitizeProgress(save.progress, this.known) : null;
      return progress ? { ok: true, progress } : { ok: false, reason: 'invalid', recovered: true };
    } catch {
      return { ok: false, reason: 'corrupt-json', recovered: true };
    }
  }

  hasSave() {
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      if (raw == null) return false;
      const save = migrate(JSON.parse(raw));
      return !!save && !!sanitizeProgress(save.progress, this.known);
    } catch {
      return false;
    }
  }

  scheduleSave() {
    if (!this.enabled) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => this.save(), this.debounceMs);
  }

  flush() {
    clearTimeout(this._timer);
    this._timer = null;
    return this.save();
  }

  save() {
    clearTimeout(this._timer);
    this._timer = null;
    if (!this.enabled) return false;
    try {
      const pos = this.getPosition ? this.getPosition() : null;
      if (pos) this.state.position = pos;
      const record = {
        version: SAVE_VERSION,
        savedAt: new Date().toISOString(),
        progress: this.state.serialize(),
        checkpoint: this.checkpoint,
      };
      this.storage.setItem(SAVE_KEY, JSON.stringify(record));
      return true;
    } catch (e) {
      this.lastError = String(e && e.message ? e.message : e); // quota exceeded etc.: never crash the game
      return false;
    }
  }

  clear() {
    clearTimeout(this._timer);
    this.checkpoint = null;
    try {
      this.storage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  }

  /** Snapshot the current progress as the point "Retry" returns to. */
  captureCheckpoint() {
    const snap = this.state.serialize();
    snap.position = null;
    this.checkpoint = snap;
    return snap;
  }

  // ---- settings ----
  loadSettings() {
    const s = { ...DEFAULT_SETTINGS };
    try {
      const raw = this.storage.getItem(SETTINGS_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (isObj(p)) {
          if (Number.isFinite(p.volume)) s.volume = Math.min(1, Math.max(0, p.volume));
          if (typeof p.muted === 'boolean') s.muted = p.muted;
          if (typeof p.novaVoice === 'boolean') s.novaVoice = p.novaVoice;
          if (typeof p.voiceName === 'string' && p.voiceName.length <= 120) s.voiceName = p.voiceName;
          if (DIFFICULTY_SETTINGS.includes(p.difficulty)) s.difficulty = p.difficulty;
        }
      }
    } catch {
      /* defaults */
    }
    return s;
  }

  saveSettings(settings) {
    try {
      this.storage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, version: 1 }));
      return true;
    } catch {
      return false;
    }
  }
}
