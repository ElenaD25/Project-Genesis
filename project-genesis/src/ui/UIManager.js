import { HUD } from './HUD.js';
import { h } from './dom.js';
import { NovaFace } from './NovaFace.js';

/**
 * Owns every DOM overlay: main menu, pause, settings, credits, game over, ending, inspect panel, error.
 * Emits nothing; the Game passes handlers in and calls the show*() methods.
 */
export class UIManager {
  constructor(handlers) {
    this.handlers = handlers;
    this.hud = new HUD();
    const $ = (id) => document.getElementById(id);
    this.$ = $;
    this.el = {
      start: $('start'),
      pause: $('pause'),
      panel: $('panel'),
      error: $('error'),
      settings: $('settings'),
      credits: $('credits'),
      gameover: $('gameover'),
      ending: $('ending'),
      confirm: $('confirm'),
      puzzle: $('puzzle'),
      inventory: $('inventory'),
      journal: $('journal'),
      panelTag: $('panel-tag'),
      panelTitle: $('panel-title'),
      panelBody: $('panel-body'),
      panelAction: $('panel-action'),
    };
    this._settingsReturn = 'start';
    this.face = new NovaFace($('nova-face'));
    this.face.prepare();
    this.bigFace = new NovaFace($('nova-stare'));

    const on = (id, fn) => $(id).addEventListener('click', fn);
    on('menu-new', () => handlers.onNewGame());
    on('menu-continue', () => handlers.onContinue());
    on('menu-settings', () => this.showSettings(true, 'start'));
    on('menu-credits', () => this.showCredits(true));
    on('credits-back', () => this.showCredits(false));
    on('resume-btn', () => handlers.onResume());
    on('pause-settings', () => this.showSettings(true, 'pause'));
    on('pause-menu', () => handlers.onMainMenu());
    on('set-back', () => this.showSettings(false));
    on('retry-btn', () => handlers.onRetry());
    on('go-menu', () => handlers.onMainMenu());
    on('ending-menu', () => handlers.onMainMenu());
    on('confirm-yes', () => handlers.onConfirmNew());
    on('confirm-no', () => this.showConfirm(false));

    $('set-volume').addEventListener('input', () => handlers.onSettings(this.readSettings()));
    $('set-mute').addEventListener('change', () => handlers.onSettings(this.readSettings()));
    $('set-voice').addEventListener('change', () => handlers.onSettings(this.readSettings()));
    $('set-voice-name').addEventListener('change', () => handlers.onSettings(this.readSettings()));
    $('set-diff').addEventListener('change', () => handlers.onSettings(this.readSettings()));
    this._buildAsk();
  }

  /**
   * The free-question box under a NOVA panel. While the player types, the game's own keys (E, F, H, 1-4, WASD)
   * stay out of it; ESC still closes the panel. T or a click puts the cursor in the box.
   */
  _buildAsk() {
    this.askInput = h('input', { id: 'nova-ask-input', type: 'text', maxlength: '140', autocomplete: 'off', spellcheck: 'false', placeholder: 'Ask NOVA anything…  (press T to type, Enter to ask)' });
    this.askForm = h(
      'form',
      {
        id: 'nova-ask',
        class: 'hidden',
        onsubmit: (e) => {
          e.preventDefault();
          const text = this.askInput.value.trim();
          if (!text) return;
          this.askInput.value = '';
          this.askInput.blur(); // E closes the panel again; T types the next question
          this.handlers.onAsk?.(text);
        },
      },
      this.askInput,
      h('button', { type: 'submit', class: 'btn small-btn', id: 'nova-ask-btn' }, 'ASK'),
    );
    const keep = (e) => {
      if (e.code !== 'Escape') e.stopPropagation();
    };
    this.askInput.addEventListener('keydown', keep);
    this.askInput.addEventListener('keyup', keep);
    this.askedLine = h('div', { id: 'panel-asked', class: 'hidden' });
    this.el.panelBody.before(this.askedLine);
    this.el.panelAction.after(this.askForm);
  }

  /** Puts the cursor in NOVA's question box (key T). */
  focusAsk() {
    if (this.askForm.classList.contains('hidden')) return false;
    this.askInput.focus();
    return true;
  }

  readSettings() {
    return {
      volume: Number(this.$('set-volume').value) / 100,
      muted: this.$('set-mute').checked,
      novaVoice: this.$('set-voice').checked,
      voiceName: this.$('set-voice-name').value,
      difficulty: this.$('set-diff').value,
    };
  }

  setSettings(s) {
    this.$('set-volume').value = String(Math.round(s.volume * 100));
    this.$('set-mute').checked = s.muted;
    this.$('set-voice').checked = s.novaVoice;
    this.$('set-diff').value = s.difficulty;
  }

  /** Fills the voice list; a saved voice that this device does not have stays listed, so it is not lost. */
  setVoices(names, selected) {
    const all = [...new Set([...names, ...(selected ? [selected] : [])])];
    this.$('set-voice-name').replaceChildren(h('option', { value: '' }, 'Automatic'), ...all.map((n) => h('option', { value: n }, n)));
    this.$('set-voice-name').value = selected;
  }

  /** NOVA fills the view and looks straight at the player. */
  stare(on) {
    this.$('app').classList.toggle('watched', on);
    if (!on) return this.bigFace.hide();
    this.bigFace.show('watch');
    this.bigFace.mime(4);
  }

  /** The player's sight fails: the room blurs and loses its colour. */
  blur(on) {
    this.$('app').classList.toggle('blurred', on);
  }

  /** A short burst of static over the whole screen. */
  glitch() {
    const el = this.$('glitch');
    el.classList.remove('on');
    void el.offsetWidth; // restart the animation
    el.classList.add('on');
  }

  showStart(v) {
    this.el.start.classList.toggle('hidden', !v);
  }

  /** The opening: `shot` from data/intro.js, or null when it is over. */
  introShot(shot) {
    this.$('intro').classList.toggle('hidden', !shot);
    this.$('app').classList.toggle('memory', !!shot?.memory);
    this.$('intro-line').textContent = '';
    for (const c of ['form', 'letter', 'elapsed']) this.$(`intro-${c}`).classList.toggle('hidden', shot?.card !== c);
  }

  introLine(text) {
    const old = this.$('intro-line');
    const el = h('p', { id: 'intro-line' }, text); // a new element, so its fade-in plays again
    old.replaceWith(el);
  }

  /** `info` = null (no save) or a short summary line */
  setContinue(info) {
    const b = this.$('menu-continue');
    b.disabled = !info;
    this.$('menu-save-info').textContent = info ?? 'No saved game';
  }

  showPause(v) {
    this.el.pause.classList.toggle('hidden', !v);
  }

  showSettings(v, from) {
    if (v) {
      this._settingsReturn = from ?? this._settingsReturn;
      this.el.start.classList.add('hidden');
      this.el.pause.classList.add('hidden');
      this.el.settings.classList.remove('hidden');
    } else {
      this.el.settings.classList.add('hidden');
      (this._settingsReturn === 'pause' ? this.el.pause : this.el.start).classList.remove('hidden');
    }
  }

  showCredits(v) {
    this.el.credits.classList.toggle('hidden', !v);
    if (v) this.el.start.classList.add('hidden');
    else this.el.start.classList.remove('hidden');
  }

  showConfirm(v) {
    this.el.confirm.classList.toggle('hidden', !v);
  }

  showGameOver(v, info = {}) {
    if (v) this.$('go-detail').textContent = info.detail ?? '';
    this.el.gameover.classList.toggle('hidden', !v);
  }

  /** The final screen. Lines fade in one after another (CSS delay); `stats` is a list of [label, value]. */
  showEnding(v, ending = null, stats = []) {
    if (v && ending) {
      this.$('ending-tag').textContent = `ENDING ${ending.id}`;
      this.$('ending-title').textContent = ending.title;
      this.$('ending-lines').replaceChildren(
        ...ending.lines.map((text, i) => {
          const p = h('p', { class: text.startsWith('NOVA:') ? 'nova' : '' }, text);
          p.style.animationDelay = `${0.6 + i * 1.6}s`;
          return p;
        }),
      );
      const t = this.$('ending-teaser');
      t.textContent = ending.teaser;
      t.style.setProperty('--teaser-delay', `${0.6 + ending.lines.length * 1.6}s`);
      this.$('ending-stats').replaceChildren(...stats.map(([k, val]) => h('div', {}, h('span', {}, k), h('b', {}, String(val)))));
    }
    this.el.ending.classList.toggle('hidden', !v);
  }

  /**
   * `action` = { label } shows "Press F - label" under the panel. A choice with `asked` is shown as already used.
   * `reaction` = 'expected' | 'unexpected' shows how NOVA took the last answer.
   */
  /** `ask`: offer the free-question box (NOVA panels). `asked`: the question the player typed, shown above NOVA's reply. */
  showPanel({ tag, title, lines, action, choices = null, choicesLabel = null, reaction = null, mood = 'calm', novaLines = false, ask = false, asked = null }) {
    this.askForm.classList.toggle('hidden', !ask);
    if (!ask) this.askInput.blur();
    this.askedLine.classList.toggle('hidden', !asked);
    this.askedLine.textContent = asked ? `You: \u201C${asked}\u201D` : '';
    if (novaLines) this.face.show(mood);
    else this.face.hide();
    this.el.panel.classList.toggle('with-face', novaLines);
    this.el.panel.dataset.reaction = reaction ?? '';
    this.$('panel-reaction').textContent = { expected: 'ANSWER ACCEPTED', unexpected: 'UNEXPECTED ANSWER' }[reaction] ?? '';
    this.el.panelTag.textContent = tag ?? '';
    this.el.panelTitle.textContent = title ?? '';
    this.el.panelBody.replaceChildren(
      ...lines.map((text) => {
        const p = document.createElement('p');
        p.textContent = text;
        if (novaLines) p.className = 'nova-line';
        return p;
      }),
    );
    const box = this.$('panel-choices');
    box.classList.toggle('hidden', !choices?.length);
    box.replaceChildren(
      ...(choicesLabel ? [h('div', { class: 'choices-label' }, choicesLabel)] : []),
      ...(choices ?? []).map((c, i) =>
        // An answer already used stays in the list, ticked, and cannot be picked again
        h(
          'button',
          { 'data-choice': i, class: c.asked ? 'asked' : '', disabled: !!c.asked, title: c.asked ? 'Already asked' : null, onclick: () => !c.asked && this.handlers.onChoice?.(c.index) },
          h('span', { class: 'key' }, c.asked ? '\u2713' : String(i + 1)),
          c.text,
          c.asked ? h('span', { class: 'asked-tag' }, 'ASKED') : null,
        ),
      ),
    );
    this.el.panelAction.classList.toggle('hidden', !action);
    this.el.panelAction.replaceChildren();
    if (action) {
      this.el.panelAction.append(
        h('span', { class: 'key' }, 'F'),
        h('button', { class: 'btn small-btn', id: 'panel-action-btn', onclick: () => this.handlers.onPanelAction?.() }, action.label),
      );
    }
    this.el.panel.classList.remove('hidden');
  }

  /** Highlights the panel line NOVA is speaking (-1 = none). */
  setSpeaking(index) {
    this.face.speaking = index >= 0;
    [...this.el.panelBody.children].forEach((p, i) => p.classList.toggle('speaking', i === index));
  }

  hidePanel() {
    this.face.hide();
    this.askInput.blur();
    this.askInput.value = '';
    this.el.panel.classList.add('hidden');
  }

  showError(message) {
    document.getElementById('error-msg').textContent = message;
    this.el.error.classList.remove('hidden');
  }
}
