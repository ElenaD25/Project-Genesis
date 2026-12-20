import { h, GLYPHS } from './dom.js';

/**
 * Puzzle overlay. One renderer per puzzle type (add a type: write a renderer here + a class in puzzles/puzzles/).
 * The UI never decides correctness: it calls `submit(answer)` (PuzzleManager) and shows the result.
 *   submit(answer) -> { status: 'correct'|'wrong'|'partial'|..., feedback? }
 * Callbacks: onHint(def), onClose(), onSolved(def)
 */
export class PuzzleUI {
  constructor({ root, submit, onHint, onClose, onSolved, getProfile, getSlots }) {
    this.root = root;
    this.submit = submit;
    this.onHint = onHint;
    this.onClose = onClose;
    this.onSolved = onSolved;
    this.getProfile = getProfile;
    this.getSlots = getSlots;
    this.current = null;
    this._timers = [];
    this.renderers = { sequence: this._sequence, order: this._order, dial: this._dial, keypad: this._keypad, switches: this._switches };
  }

  get isOpen() {
    return !!this.current;
  }

  open(def, instance) {
    this.close(true);
    this.current = { def, instance };
    this.feedback = h('div', { class: 'pz-feedback', id: 'pz-feedback' });
    this.body = h('div', { class: 'pz-body', id: 'pz-body' });
    const note = def.config?.note?.[this.getProfile()];
    this.root.replaceChildren(
      h(
        'div',
        { class: 'holo pz' },
        h('div', { class: 'holo-tag' }, def.type === 'keypad' ? 'LOCK // EXIT' : 'PUZZLE'),
        h('h2', {}, def.title),
        h('p', { class: 'pz-desc' }, def.description),
        note ? h('p', { class: 'pz-note' }, note) : null,
        this.body,
        this.feedback,
        h(
          'div',
          { class: 'pz-foot' },
          def.hints?.length ? h('button', { class: 'btn small-btn', id: 'pz-hint', onclick: () => this.onHint(def) }, 'HINT (H)') : null,
          h('button', { class: 'btn small-btn', id: 'pz-close', onclick: () => this.onClose() }, 'CLOSE (ESC)'),
        ),
      ),
    );
    this.root.classList.remove('hidden');
    (this.renderers[def.type] ?? this._unsupported).call(this, def, instance);
  }

  close() {
    this._timers.forEach(clearTimeout);
    this._timers = [];
    this.current = null;
    this.root.classList.add('hidden');
    this.root.replaceChildren();
  }

  setFeedback(text, kind = '') {
    this.feedback.textContent = text ?? '';
    this.feedback.className = `pz-feedback ${kind}`;
  }

  _later(fn, ms) {
    this._timers.push(setTimeout(fn, ms));
  }

  /** Common handling of a submit() result. Returns the result. */
  _send(answer) {
    const res = this.submit(answer);
    if (res.status === 'correct') {
      this.setFeedback(res.feedback ?? 'Solved.', 'good');
      this.locked = true;
      const def = this.current?.def;
      this._later(() => this.onSolved(def), 1300);
    } else if (res.status === 'wrong') {
      this.setFeedback(res.feedback ?? 'Incorrect.', 'bad');
    }
    return res;
  }

  _unsupported(def) {
    this.body.append(h('p', {}, `No interface for puzzle type "${def.type}".`));
  }

  // ---- sequence (memory) ----
  _sequence(def) {
    const { symbols, sequence, stepMs } = def.config;
    const display = h('div', { class: 'seq-display', id: 'seq-display' }, '\u2022');
    const dots = h('div', { class: 'seq-dots', id: 'seq-dots' });
    const pad = h('div', { class: 'seq-pad' });
    let entered = [];
    let playing = false;
    this.locked = false;
    const drawDots = () =>
      dots.replaceChildren(...sequence.map((_, i) => h('i', { class: i < entered.length ? 'on' : '' })));
    const buttons = symbols.map((name, i) =>
      h('button', { class: 'sym-btn', 'data-sym': i, onclick: () => press(i) }, GLYPHS[name] ?? name),
    );
    const playBtn = h('button', { class: 'btn small-btn', id: 'seq-replay', onclick: () => play() }, 'WATCH AGAIN');
    const setDisabled = (d) => buttons.forEach((b) => (b.disabled = d));
    const play = () => {
      if (playing || this.locked) return;
      playing = true;
      entered = [];
      drawDots();
      setDisabled(true);
      playBtn.disabled = true;
      this.setFeedback('Watch the pattern\u2026');
      const ms = stepMs[this.getProfile()] ?? stepMs.standard;
      sequence.forEach((sym, i) => {
        this._later(() => {
          display.textContent = GLYPHS[symbols[sym]];
          display.classList.add('lit');
        }, 500 + i * ms * 1.5);
        this._later(() => display.classList.remove('lit'), 500 + i * ms * 1.5 + ms);
      });
      this._later(() => {
        playing = false;
        display.textContent = '\u2022';
        setDisabled(false);
        playBtn.disabled = false;
        this.setFeedback('Repeat the pattern.');
      }, 500 + sequence.length * ms * 1.5 + 100);
    };
    const press = (i) => {
      if (playing || this.locked) return;
      entered.push(i);
      display.textContent = GLYPHS[symbols[i]];
      const res = this._send([...entered]);
      if (res.status === 'partial') {
        drawDots();
      } else if (res.status === 'wrong') {
        entered = [];
        drawDots();
      } else drawDots();
    };
    pad.append(...buttons);
    this.body.append(display, dots, pad, playBtn);
    drawDots();
    play();
  }

  // ---- order (deduction) ----
  _order(def) {
    const { cards, solution } = def.config;
    let placed = [];
    this.locked = false;
    const slots = h('div', { class: 'ord-slots', id: 'ord-slots' });
    const pool = h('div', { class: 'ord-pool', id: 'ord-pool' });
    const submitBtn = h('button', { class: 'btn small-btn', id: 'ord-submit', onclick: () => submit() }, 'VERIFY');
    const resetBtn = h('button', { class: 'btn small-btn', id: 'ord-reset', onclick: () => ((placed = []), draw()) }, 'RESET');
    const draw = () => {
      slots.replaceChildren(
        ...solution.map((_, i) => {
          const id = placed[i];
          const c = cards.find((x) => x.id === id);
          return h(
            'button',
            { class: `ord-slot ${c ? 'filled' : ''}`, 'data-slot': i, onclick: () => c && ((placed = placed.slice(0, i)), draw()) },
            h('b', {}, i === 0 ? 'EARLIEST' : i === solution.length - 1 ? 'LATEST' : `#${i + 1}`),
            c ? c.label : '\u2014',
          );
        }),
      );
      pool.replaceChildren(
        ...cards
          .filter((c) => !placed.includes(c.id))
          .map((c) => h('button', { class: 'ord-card', 'data-card': c.id, onclick: () => (placed.push(c.id), draw()) }, c.label)),
      );
      submitBtn.disabled = placed.length !== solution.length || this.locked;
    };
    const submit = () => {
      if (this.locked) return;
      const res = this._send([...placed]);
      if (res.status === 'wrong') {
        placed = [];
        draw();
      } else submitBtn.disabled = true;
    };
    this.body.append(h('p', { class: 'pz-small' }, 'Place the subjects, earliest arrival first. Click a placed card to take it back.'), slots, pool, h('div', { class: 'pz-row' }, resetBtn, submitBtn));
    draw();
  }

  // ---- dial (environmental) ----
  _dial(def) {
    const { symbols, start } = def.config;
    const vals = [...start];
    this.locked = false;
    const ring = (i) => {
      const view = h('div', { class: 'dial-view', 'data-dial': i }, GLYPHS[symbols[vals[i]]]);
      const turn = (d) => {
        if (this.locked) return;
        vals[i] = (vals[i] + d + symbols.length) % symbols.length;
        view.textContent = GLYPHS[symbols[vals[i]]];
      };
      return h(
        'div',
        { class: 'dial' },
        h('button', { class: 'dial-btn', 'data-turn': `${i}:-1`, onclick: () => turn(-1) }, '\u25C0'),
        view,
        h('button', { class: 'dial-btn', 'data-turn': `${i}:1`, onclick: () => turn(1) }, '\u25B6'),
      );
    };
    this.body.append(
      h('div', { class: 'dials' }, vals.map((_, i) => ring(i))),
      h('div', { class: 'pz-row' }, h('button', { class: 'btn small-btn', id: 'dial-engage', onclick: () => !this.locked && this._send([...vals]) }, 'ENGAGE')),
    );
  }

  // ---- switches (calibration) ----
  _switches(def) {
    const { count } = def.config;
    const vals = Array.from({ length: count }, () => 0);
    this.locked = false;
    const row = h('div', { class: 'sw-row', id: 'sw-row' });
    const draw = () =>
      row.replaceChildren(
        ...vals.map((v, i) =>
          h(
            'button',
            { class: `sw ${v ? 'on' : ''}`, 'data-sw': i, 'aria-pressed': String(!!v), onclick: () => !this.locked && ((vals[i] = v ? 0 : 1), draw()) },
            h('i', {}),
            h('b', {}, v ? 'ON' : 'OFF'),
          ),
        ),
      );
    this.body.append(
      row,
      h('div', { class: 'pz-row' }, h('button', { class: 'btn small-btn', id: 'sw-confirm', onclick: () => !this.locked && this._send([...vals]) }, 'CONFIRM')),
    );
    draw();
  }

  // ---- keypad (final exit) ----
  _keypad(def) {
    const len = def.config.length ?? 4;
    let entry = '';
    this.locked = false;
    const screen = h('div', { class: 'kp-screen', id: 'kp-screen' });
    const draw = () => (screen.textContent = entry.padEnd(len, '_').split('').join(' '));
    const add = (d) => {
      if (this.locked || entry.length >= len) return;
      entry += d;
      draw();
    };
    const enter = () => {
      if (this.locked || entry.length !== len) return;
      const res = this._send(entry);
      if (res.status === 'wrong') {
        entry = '';
        draw();
      }
    };
    const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => h('button', { class: 'kp-key', 'data-key': n, onclick: () => add(String(n)) }, n));
    keys.push(
      h('button', { class: 'kp-key', id: 'kp-clear', onclick: () => ((entry = ''), draw()) }, 'CLR'),
      h('button', { class: 'kp-key', 'data-key': 0, onclick: () => add('0') }, 0),
      h('button', { class: 'kp-key', id: 'kp-enter', onclick: enter }, 'ENTER'),
    );
    const slots = this.getSlots();
    this.body.append(
      h(
        'div',
        { class: 'kp-slots', id: 'kp-slots' },
        slots.map((s) => h('div', { class: `kp-slot ${s.digit != null ? 'got' : ''}` }, h('b', {}, s.digit ?? '?'), h('span', {}, s.source))),
      ),
      h('p', { class: 'pz-small' }, 'The digits are not listed in code order. Work out the order yourself.'),
      screen,
      h('div', { class: 'kp-pad' }, keys),
    );
    draw();
  }
}
