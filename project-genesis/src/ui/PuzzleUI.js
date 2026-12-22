import { h, GLYPHS } from './dom.js';
import { DotsPuzzle } from '../puzzles/puzzles/DotsPuzzle.js';

/**
 * Puzzle overlay. One renderer per puzzle type (add a type: write a renderer here + a class in puzzles/puzzles/).
 * The UI never decides correctness: it calls `submit(answer)` (PuzzleManager) and shows the result.
 *   submit(answer) -> { status: 'correct'|'wrong'|'partial'|..., feedback? }
 * Callbacks: onHint(def), onClose(), onSolved(def)
 */
export class PuzzleUI {
  constructor({ root, submit, onHint, hintButton = () => ({ text: 'HINT (H)', cls: '' }), onClose, onSolved, getProfile, getSlots }) {
    this.hintButton = hintButton;
    this.root = root;
    this.submit = submit;
    this.onHint = onHint;
    this.onClose = onClose;
    this.onSolved = onSolved;
    this.getProfile = getProfile;
    this.getSlots = getSlots;
    this.current = null;
    this._timers = [];
    this.renderers = { sequence: this._sequence, order: this._order, dial: this._dial, keypad: this._keypad, switches: this._switches, combo: this._combo, choice: this._choice, cells: this._cells, dots: this._dots };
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
        def.rules ? h('ol', { class: 'pz-rules' }, def.rules.map((r) => h('li', {}, r))) : null,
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
    this.refreshHint();
    (this.renderers[def.type] ?? this._unsupported).call(this, def, instance);
  }

  /** Brings the hint button up to date (free hint / extra hint for a coin / confirm). */
  refreshHint() {
    const btn = this.root.querySelector?.('#pz-hint');
    if (!btn || !this.current) return;
    const { text, cls } = this.hintButton(this.current.def);
    btn.textContent = text;
    btn.className = `btn small-btn ${cls}`.trim();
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
    const { count, labels } = def.config;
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
            labels ? h('small', {}, labels[i]) : null,
          ),
        ),
      );
    this.body.append(
      row,
      h('div', { class: 'pz-row' }, h('button', { class: 'btn small-btn', id: 'sw-confirm', onclick: () => !this.locked && this._send([...vals]) }, 'CONFIRM')),
    );
    draw();
  }

  // ---- combo (a number lock with a fixed answer) ----
  _combo(def) {
    const len = def.config.solution.length;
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
      if (this._send(entry).status === 'wrong') {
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
    this.body.append(def.config.label ? h('p', { class: 'pz-small' }, def.config.label) : null, screen, h('div', { class: 'kp-pad' }, keys));
    draw();
  }

  // ---- choice (one question, one right answer) ----
  _choice(def) {
    const { question, options } = def.config;
    this.locked = false;
    this.body.append(
      h('p', { class: 'pz-question' }, question),
      h(
        'div',
        { class: 'choice-list' },
        options.map((text, i) =>
          h('button', { class: 'choice-btn', 'data-opt': i, onclick: (e) => !this.locked && this._send(i).status === 'wrong' && e.currentTarget.classList.add('wrong') }, h('span', { class: 'key' }, 'ABCD'[i]), text),
        ),
      ),
    );
  }

  // ---- cells (light tiles to match a pattern) ----
  _cells(def) {
    const rows = def.config.solution.length;
    const cols = def.config.solution[0].length;
    const vals = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    this.locked = false;
    const grid = h('div', { class: 'cells-grid', id: 'cells-grid' });
    grid.style.gridTemplateColumns = `repeat(${cols}, 54px)`;
    const draw = () =>
      grid.replaceChildren(
        ...vals.flatMap((row, r) =>
          row.map((v, c) => h('button', { class: `cell ${v ? 'on' : ''}`, 'data-cell': `${r}:${c}`, 'aria-pressed': String(!!v), onclick: () => !this.locked && ((vals[r][c] = v ? 0 : 1), draw()) })),
        ),
      );
    this.body.append(
      grid,
      h('div', { class: 'pz-row' }, h('button', { class: 'btn small-btn', id: 'cells-confirm', onclick: () => !this.locked && this._send(vals.map((r) => [...r])) }, 'CONFIRM')),
    );
    draw();
  }

  // ---- dots (one line through every dot, by the rules) ----
  _dots(def) {
    const cfg = def.config;
    const { cols, rows } = cfg;
    const STEP = 70;
    const key = (c, r) => `${c}:${r}`;
    let line = [];
    this.locked = false;
    const board = h('div', { class: 'dots-board', id: 'dots-board' });
    board.style.width = `${(cols - 1) * STEP + 40}px`;
    board.style.height = `${(rows - 1) * STEP + 40}px`;
    const canvas = h('canvas', { width: (cols - 1) * STEP + 40, height: (rows - 1) * STEP + 40 });
    const at = (k) => k.split(':').map((v) => 20 + Number(v) * STEP);
    const buttons = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const k = key(c, r);
        const n = (cfg.numbers ?? []).indexOf(k);
        const kind = k === key(...cfg.start) ? 'start' : k === key(...cfg.end) ? 'end' : (cfg.pink ?? []).includes(k) ? 'pink' : '';
        const b = h('button', { class: `dot ${kind}`, 'data-dot': k, 'aria-label': `dot ${c + 1}, ${r + 1}`, onclick: () => press(k) }, n >= 0 ? String(n + 1) : '');
        const [x, y] = at(k);
        b.style.left = `${x}px`;
        b.style.top = `${y}px`;
        buttons.push(b);
      }
    }
    board.append(canvas, ...buttons);
    const draw = () => {
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.strokeStyle = '#22d3ee';
      g.lineWidth = 6;
      g.lineCap = g.lineJoin = 'round';
      g.shadowColor = '#22d3ee';
      g.shadowBlur = 10;
      g.beginPath();
      line.forEach((k, i) => (i ? g.lineTo(...at(k)) : g.moveTo(...at(k))));
      g.stroke();
      for (const b of buttons) b.classList.toggle('on', line.includes(b.dataset.dot));
      count.textContent = `${line.length} / ${cols * rows} dots`;
      connect.disabled = this.locked || line.length !== cols * rows;
    };
    const press = (k) => {
      if (this.locked) return;
      const i = line.indexOf(k);
      if (i >= 0) line = line.slice(0, i === line.length - 1 ? i : i + 1); // the last dot again: undo it; an earlier one: go back to it
      else if (!line.length || DotsPuzzle.breaks({ ...cfg, start: line[0].split(':').map(Number) }, [...line, k]) !== 'step') line.push(k);
      else this.setFeedback('Only to a neighbouring dot: up, down, left or right.', 'bad');
      draw();
    };
    const count = h('div', { class: 'pz-small', id: 'dots-count' });
    const connect = h('button', { class: 'btn small-btn', id: 'dots-connect', onclick: () => !this.locked && this._send([...line]).status === 'wrong' && ((line = []), draw()) }, 'CONNECT');
    const reset = h('button', { class: 'btn small-btn', id: 'dots-reset', onclick: () => ((line = []), this.setFeedback(''), draw()) }, 'CLEAR');
    this.body.append(board, count, h('div', { class: 'pz-row' }, reset, connect));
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
