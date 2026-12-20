import { evaluate } from './Conditions.js';

/**
 * Conversation runner (DOM-free). The UI asks for view() and calls choose(i).
 * Choices are recorded once each in state.narrative.choices (first answer wins), so a player cannot
 * farm the ending by re-asking. Reaching an ending node raises the conversation's doneFlag.
 * Events: dialogue:started { id }, dialogue:choice { id, key, value }, dialogue:ended { id }
 */
export class DialogueManager {
  constructor({ bus, state, dialogues, journal = null }) {
    this.bus = bus;
    this.state = state;
    this.dialogues = dialogues;
    this.journal = journal;
    this.active = null;
  }

  _ctx() {
    return { getFlag: (f) => this.state.getFlag(f), narrative: this.state.narrative };
  }

  begin(id) {
    const def = this.dialogues[id];
    if (!def) return null;
    const entry = def.entry.find((e) => evaluate(e.when, this._ctx()));
    if (!entry) return null;
    this.active = { id, node: entry.node };
    if (def.journal && this.journal) this.journal.add(def.journal);
    this.bus.emit('dialogue:started', { id });
    return this._arrive();
  }

  _node() {
    return this.dialogues[this.active.id].nodes[this.active.node];
  }

  /** Entering a node: a terminal node finishes the conversation. */
  _arrive() {
    const def = this.dialogues[this.active.id];
    const node = this._node();
    const visible = (node.choices ?? []).filter((c) => evaluate(c.when, this._ctx()));
    const ended = !!node.end || visible.length === 0;
    if (ended) {
      if (def.doneFlag) this.state.setFlag(def.doneFlag, true);
      this.bus.emit('dialogue:ended', { id: def.id });
    }
    return this.view();
  }

  view() {
    if (!this.active) return null;
    const def = this.dialogues[this.active.id];
    const node = this._node();
    const lines = node.lines
      .filter((l) => typeof l === 'string' || evaluate(l.when, this._ctx()))
      .map((l) => (typeof l === 'string' ? l : l.text));
    const visible = (node.choices ?? []).filter((c) => evaluate(c.when, this._ctx()));
    const ended = !!node.end || visible.length === 0;
    return {
      id: def.id,
      tag: def.tag,
      title: def.title,
      lines,
      choices: ended ? [] : visible.map((c, index) => ({ index, text: c.text })),
      ended,
    };
  }

  choose(index) {
    if (!this.active) return null;
    const node = this._node();
    const visible = (node.choices ?? []).filter((c) => evaluate(c.when, this._ctx()));
    const c = visible[index];
    if (!c) return null;
    if (c.choice && !(c.choice.key in this.state.narrative.choices)) {
      this.state.narrative.choices[c.choice.key] = c.choice.value;
      this.bus.emit('dialogue:choice', { id: this.active.id, ...c.choice });
    }
    if (c.sets) this.state.setFlag(c.sets, true);
    this.active.node = c.next;
    return this._arrive();
  }

  close() {
    this.active = null;
  }
}
