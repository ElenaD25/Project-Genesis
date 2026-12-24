import { evaluate } from './Conditions.js';

/**
 * Conversation runner (DOM-free). The UI asks for view() and calls choose(i).
 * After a reply, the answers of the `hub` node are offered again (view().followUps) so the player can hear
 * how NOVA reacts to the others. Only the first answer per key is recorded in state.narrative.choices, so a
 * player cannot farm the ending by re-asking. Reaching an ending node raises the conversation's doneFlag.
 * Every answer can be used ONCE per game: afterwards it stays listed (asked: true) but cannot be picked again,
 * also when the conversation is opened again later. Remembered as the flag asked.<dialogue>.<node>.<n> (n = its
 * place in the node's own list), so it is saved and loaded with the other flags.
 * Events: dialogue:started { id }, dialogue:choice { id, key, value }, dialogue:ended { id } (once per opening)
 */
export class DialogueManager {
  /** `stern`: an unwanted answer gets a cold face. Off while NOVA is kind (Chapter 1, LEVEL.novaPunishes). */
  constructor({ bus, state, dialogues, journal = null, stern = true }) {
    this.stern = stern;
    this.bus = bus;
    this.state = state;
    this.dialogues = dialogues;
    this.journal = journal;
    this.active = null;
  }

  /** The flag that remembers that this answer was used. */
  _askedFlag(c) {
    const def = this._def();
    for (const [nodeId, node] of Object.entries(def.nodes)) {
      const n = (node.choices ?? []).indexOf(c);
      if (n >= 0) return `asked.${def.id}.${nodeId}.${n}`;
    }
    return null;
  }

  _used(c) {
    return this.state.getFlag(this._askedFlag(c));
  }

  /** Forget how often questions were asked (new game or retry). */
  reset() {
    this.active = null;
  }

  _ctx() {
    return { getFlag: (f) => this.state.getFlag(f), narrative: this.state.narrative };
  }

  /** `intro`: opening lines supplied by the object itself, for nodes marked `intro: true`. */
  begin(id, { intro = [] } = {}) {
    const def = this.dialogues[id];
    if (!def) return null;
    const entry = def.entry.find((e) => evaluate(e.when, this._ctx()));
    if (!entry) return null;
    this.active = { id, node: entry.node, reaction: null, changed: null, finished: false, intro };
    if (def.journal && this.journal) this.journal.add(def.journal);
    this.bus.emit('dialogue:started', { id });
    return this._arrive();
  }

  _def() {
    return this.dialogues[this.active.id];
  }

  _node() {
    return this._def().nodes[this.active.node];
  }

  _visible(node) {
    return (node?.choices ?? []).filter((c) => evaluate(c.when, this._ctx()));
  }

  /** A node with nothing left to answer is a reply: the conversation counts as held from there. */
  _ended() {
    const node = this._node();
    const options = this._visible(node);
    return !!node.end || options.length === 0 || options.every((c) => this._used(c));
  }

  /** The answers listed now: the node's own, or the hub's once a reply has been given. Used ones stay listed. */
  _options() {
    if (!this._ended()) return this._visible(this._node());
    const options = this._visible(this._def().nodes[this._def().hub]);
    return options.some((c) => !this._used(c)) ? options : [];
  }

  /** Entering a node: a terminal node finishes the conversation. */
  _arrive() {
    if (this._ended() && !this.active.finished) {
      this.active.finished = true;
      const def = this._def();
      if (def.doneFlag) this.state.setFlag(def.doneFlag, true);
      this.bus.emit('dialogue:ended', { id: def.id });
    }
    return this.view();
  }

  /** `mood`: NOVA's expression (ui/NovaFace.js). `reaction`: 'expected' | 'unexpected' | null - whether the last answer was the one NOVA wanted. */
  view() {
    if (!this.active) return null;
    const def = this._def();
    const node = this._node();
    const lines = (node.intro ? this.active.intro : node.lines)
      .filter((l) => typeof l === 'string' || evaluate(l.when, this._ctx()))
      .map((l) => (typeof l === 'string' ? l : l.text));
    if (this.active.changed) lines.unshift(this.active.changed);
    const ended = this._ended();
    const options = this._options().map((c, index) => ({ index, text: c.text, asked: this._used(c) }));
    return {
      id: def.id,
      tag: def.tag,
      title: def.title,
      lines,
      choices: ended ? [] : options,
      followUps: ended ? options : [],
      reaction: this.active.reaction,
      topic: this.active.topic ?? null,
      mood: node.mood ?? { expected: 'pleased', unexpected: this.stern ? 'cold' : 'calm' }[this.active.reaction] ?? 'calm',
      ended,
    };
  }

  choose(index) {
    if (!this.active) return null;
    const c = this._options()[index];
    if (!c || this._used(c)) return null; // an answer already used is unavailable
    const next = Array.isArray(c.next) ? c.next[0] : c.next;
    this.state.setFlag(this._askedFlag(c), true);
    this.active.changed = null;
    this.active.reaction = null;
    this.active.topic = c.topic ?? null;
    if (c.choice) {
      const { key, value } = c.choice;
      const recorded = this.state.narrative.choices[key];
      this.active.reaction = value === 'challenge' ? 'unexpected' : 'expected';
      if (recorded === undefined) {
        this.state.narrative.choices[key] = value;
        this.bus.emit('dialogue:choice', { id: this.active.id, key, value });
      } else if (recorded !== value) {
        this.active.changed = this._def().changed?.[value] ?? null;
      }
    }
    if (c.sets) this.state.setFlag(c.sets, true);
    this.active.node = next;
    return this._arrive();
  }

  close() {
    this.active = null;
  }
}
