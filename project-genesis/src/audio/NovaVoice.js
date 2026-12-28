/**
 * NOVA's spoken voice, using the browser's built-in speech synthesis (no audio files).
 * If the browser has no speech support, every call is a no-op and the on-screen text still carries the game.
 *
 *  say(text, tone)      a short announcement (tone 'cold' when NOVA is irritated); waits its turn, and is dropped if it has become stale
 *  converse(lines, ..)  a panel conversation; goes ahead of waiting announcements, cuts off a running one
 *  whisper(text)       Subject 04; only when NOVA is silent, and cut off the moment she speaks
 *  stop() / stopConversation() / stopWhisper()
 */
const NOTICE_TTL = 20000; // ms an announcement may wait before it is no longer worth saying
const MAX_NOTICES = 3;

export const TONES = {
  // A natural, warm pace: a little quicker than a person, at a natural pitch (a lowered pitch is what sounds robotic)
  calm: { rate: 1.3, pitch: 1.04 },
  cold: { rate: 1.22, pitch: 0.94 },
  // The intro: NOVA telling a story, at the even pace of a person reading aloud (TTS sounds most mechanical when hurried)
  narrate: { rate: 1.15, pitch: 1.0 },
  // The voice of the television advertisement: brighter, like an announcer
  advert: { rate: 1.12, pitch: 1.12 },
  // Subject 04, from the glass: slow, low and quiet, in another voice
  whisper: { rate: 0.82, pitch: 0.55 },
};

// Female English voices, the most natural first: neural "Natural"/"Online" voices (Edge), Google's voices (Chrome),
// the enhanced macOS voices; the older desktop voices (Zira, Hazel) sound robotic and come last
const PREFERRED = [/(aria|ava|emma|jenny|sonia|libby|michelle|natasha).*(natural|online)/i, /natural|neural/i, /google uk english female/i, /google us english/i, /samantha|karen|moira|tessa|serena/i, /aria|jenny|sonia|libby/i, /female/i, /hazel/i, /zira/i];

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
    this.onWhisperCut = null; // called when NOVA cuts a whisper short (the game stops the breath sound with it)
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

  /** NOVA is talking, or has something waiting to be said (a whisper does not count). */
  get speaking() {
    return (!!this.current && this.current.channel !== 'whisper') || this.queue.some((q) => q.channel !== 'whisper');
  }

  say(text, tone = 'calm') {
    if (!this.active) return;
    this.stopWhisper(); // NOVA and Subject 04 are never heard at the same time
    const waiting = this.queue.filter((q) => q.channel === 'notice');
    if (waiting.length >= MAX_NOTICES) this.queue.splice(this.queue.indexOf(waiting[0]), 1);
    this.queue.push({ channel: 'notice', text, tone, expires: Date.now() + NOTICE_TTL });
    this._next();
  }

  /** `onLine(i)` is called as line i starts, and with -1 when the last one is finished. */
  converse(lines, { tone = 'calm', onLine = null } = {}) {
    if (!this.active) return;
    this.stopWhisper();
    this.queue = this.queue.filter((q) => q.channel !== 'talk');
    const interrupted = this.current;
    this._cancelCurrent();
    if (interrupted?.channel === 'notice' && !interrupted.utterance) this.queue.unshift(interrupted); // not begun yet: say it afterwards
    this.queue.unshift(...lines.map((text, i) => ({ channel: 'talk', text, tone, index: i, last: i === lines.length - 1, onLine })));
    this._next();
  }

  /**
   * Subject 04 whispering: another voice, quiet and slow. Never interrupts NOVA: if she is speaking, or something is
   * waiting to be said, the whisper is only shown, not heard.
   */
  whisper(text) {
    if (!this.active || this.current || this.queue.length) return false;
    this.queue.push({ channel: 'whisper', text, tone: 'whisper', other: true, quiet: 0.45 });
    this._next();
    return true;
  }

  /** Silence Subject 04: a whisper being spoken is cut, one waiting is dropped. */
  stopWhisper() {
    const had = this.current?.channel === 'whisper' || this.queue.some((q) => q.channel === 'whisper');
    this.queue = this.queue.filter((q) => q.channel !== 'whisper');
    if (this.current?.channel === 'whisper') this._cancelCurrent();
    if (had) this.onWhisperCut?.();
    return had;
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
      const voices = this.synth.getVoices();
      const nova = pickVoice(voices, this.voiceName);
      // The whisper uses any other English voice, so it never sounds like NOVA
      const voice = item.other ? (voices.find((v) => /^en/i.test(v.lang) && v !== nova && /male|david|guy|mark|george|daniel/i.test(v.name)) ?? voices.find((v) => /^en/i.test(v.lang) && v !== nova) ?? nova) : nova;
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? 'en-US';
      Object.assign(u, TONES[item.tone] ?? TONES.calm, { volume: this.volume * (item.quiet ?? 1) });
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
