/**
 * NOVA's spoken voice, using the browser's built-in speech synthesis (no audio files).
 * If the browser has no speech support, every call is a no-op and the on-screen text still carries the game.
 *
 *  say(text)            a short announcement; waits its turn, and is dropped if it has become stale
 *  converse(lines, ..)  a panel conversation; goes ahead of waiting announcements, cuts off a running one
 *  stop() / stopConversation()
 */
const NOTICE_TTL = 20000; // ms an announcement may wait before it is no longer worth saying
const MAX_NOTICES = 3;

const TONES = {
  // Quick, level and exact: a mind that finished the sentence long before you did
  calm: { rate: 1.2, pitch: 0.95 },
  cold: { rate: 1.08, pitch: 0.75 },
};

// Clear female English voices on Windows, macOS, Android and Chrome, best first
const PREFERRED = [/(aria|ava|emma|jenny|sonia|libby).*natural/i, /aria/i, /jenny/i, /sonia/i, /libby/i, /zira/i, /hazel/i, /samantha/i, /karen/i, /google uk english female/i, /google us english/i, /female/i];

const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/** Screen text -> something that sounds right when read aloud. */
export function toSpeech(text) {
  return text
    .replace(/^NOVA:\s*/, '')
    .replace(/\b0(\d)\b/g, (m, d) => `zero ${DIGITS[d]}`)
    .replace(/\s*\u2014\s*/g, ', ')
    .replace(/^\.\.\./, '')
    .trim();
}

/** The player's chosen voice if it exists here, else the clearest one available. */
export function pickVoice(voices, name = '') {
  const chosen = name && voices.find((v) => v.name === name);
  if (chosen) return chosen;
  const english = voices.filter((v) => /^en/i.test(v.lang));
  for (const re of PREFERRED) {
    const v = english.find((x) => re.test(x.name));
    if (v) return v;
  }
  return english[0] ?? null;
}

export class NovaVoice {
  constructor({ synth = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance } = {}) {
    this.synth = synth && Utterance ? synth : null;
    this.Utterance = Utterance;
    this.enabled = true;
    this.muted = false;
    this.volume = 0.7;
    this.voiceName = '';
    this.queue = [];
    this.current = null;
    this._timer = null;
    // Chrome loads its voices asynchronously; asking early makes them ready in time
    try {
      this.synth?.getVoices();
    } catch {
      this.synth = null;
    }
  }

  get active() {
    return !!this.synth && this.enabled && !this.muted && this.volume > 0;
  }

  /** Names of the English voices on this device. */
  voiceNames() {
    try {
      return (this.synth?.getVoices() ?? []).filter((v) => /^en/i.test(v.lang)).map((v) => v.name);
    } catch {
      return [];
    }
  }

  configure({ volume, muted, novaVoice, voiceName = '' }) {
    this.volume = Math.min(1, Math.max(0, volume * 1.4)); // speech must stay clear above the effects
    this.voiceName = voiceName;
    this.muted = !!muted;
    this.enabled = novaVoice !== false;
    if (!this.active) this.stop();
  }

  say(text) {
    if (!this.active) return;
    const waiting = this.queue.filter((q) => q.channel === 'notice');
    if (waiting.length >= MAX_NOTICES) this.queue.splice(this.queue.indexOf(waiting[0]), 1);
    this.queue.push({ channel: 'notice', text, tone: 'calm', expires: Date.now() + NOTICE_TTL });
    this._next();
  }

  /** `onLine(i)` is called as line i starts, and with -1 when the last one is finished. */
  converse(lines, { tone = 'calm', onLine = null } = {}) {
    if (!this.active) return;
    this.queue = this.queue.filter((q) => q.channel !== 'talk');
    const interrupted = this.current;
    this._cancelCurrent();
    if (interrupted?.channel === 'notice' && !interrupted.utterance) this.queue.unshift(interrupted); // not begun yet: say it afterwards
    this.queue.unshift(...lines.map((text, i) => ({ channel: 'talk', text, tone, index: i, last: i === lines.length - 1, onLine })));
    this._next();
  }

  stopConversation() {
    this.queue = this.queue.filter((q) => q.channel !== 'talk');
    if (this.current?.channel === 'talk') {
      this._cancelCurrent();
      this._next();
    }
  }

  stop() {
    this.queue = [];
    this._cancelCurrent();
  }

  _cancelCurrent() {
    clearTimeout(this._timer);
    const item = this.current;
    this.current = null; // events of the cancelled utterance no longer match and are ignored
    if (item?.channel === 'talk') item.onLine?.(-1);
    try {
      this.synth?.cancel();
    } catch {
      /* ignore */
    }
  }

  _next() {
    if (this.current || !this.active) return;
    let item = this.queue.shift();
    while (item?.expires && item.expires < Date.now()) item = this.queue.shift();
    if (!item) return;
    this.current = item;
    // A short pause: Chrome drops an utterance that is queued in the same moment as a cancel()
    this._timer = setTimeout(() => this._speak(item), 80);
  }

  _speak(item) {
    if (this.current !== item) return;
    const done = () => {
      if (this.current !== item) return;
      clearTimeout(this._timer);
      this.current = null;
      if (item.last) item.onLine?.(-1);
      this._next();
    };
    try {
      const text = toSpeech(item.text);
      const u = new this.Utterance(text);
      const voice = pickVoice(this.synth.getVoices(), this.voiceName);
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? 'en-US';
      Object.assign(u, TONES[item.tone] ?? TONES.calm, { volume: this.volume });
      u.onend = done;
      u.onerror = done;
      item.utterance = u; // keep a reference: Chrome can garbage-collect it and never fire onend
      item.onLine?.(item.index);
      this.synth.speak(u);
      // Some browsers never report the end; do not let one line block the rest
      this._timer = setTimeout(() => {
        if (this.current !== item) return;
        this.synth.cancel();
        done();
      }, 5000 + text.length * 130);
    } catch {
      done();
    }
  }
}
