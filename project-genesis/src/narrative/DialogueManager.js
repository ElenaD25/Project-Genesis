import { evaluate } from './Conditions.js';

/**
 * Conversation runner (DOM-free). The UI asks for view() and calls choose(i).
 * After a reply, the answers of the `hub` node are offered again (view().followUps) so the player can hear
 * how NOVA reacts to each of them. Only the first answer per key is recorded in state.narrative.choices, so a
 * player cannot farm the ending by re-asking. Reaching an ending node raises the conversation's doneFlag.
 * A choice whose `next` is a list can be asked again and again: each time gives the next reply in the list.
 * Events: dialogue:started { id }, dialogue:choice { id, key, value }, dialogue:ended { id } (once per opening)
 */
export class DialogueManager {
  constructor({ bus, state, dialogues, journal = null }) {
    this.bus = bus;
    this.state = state;
    this.dialogues = dialogues;
    this.journal = journal;
    this.active = null;
    this.timesAsked = new Map(); // repeatable choice -> how often it was asked in this game session
  }

  /** Forget how often questions were asked (new game or retry). */
  reset() {
    this.active = null;
    this.timesAsked.clear();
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
    this.active = { id, node: entry.node, asked: new Set(), reaction: null, changed: null, finished: false, intro };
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

  _ended() {
    const node = this._node();
    return !!node.end || this._visible(node).length === 0;
  }

  /** The answers on offer now: the node's own, or the hub's once a reply has been given. */
  _options() {
    if (!this._ended()) return this._visible(this._node());
    const options = this._visible(this._def().nodes[this._def().hub]);
    return options.some((c) => !this.active.asked.has(c)) ? options : [];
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
    const options = this._options().map((c, index) => ({ index, text: c.text, asked: this.active.asked.has(c) }));
    return {
      id: def.id,
      tag: def.tag,
      title: def.title,
      lines,
      choices: ended ? [] : options,
      followUps: ended ? options : [],
      reaction: this.active.reaction,
      topic: this.active.topic ?? null,
      mood: node.mood ?? { expected: 'pleased', unexpected: 'cold' }[this.active.reaction] ?? 'calm',
      ended,
    };
  }

  choose(index) {
    if (!this.active) return null;
    const c = this._options()[index];
    if (!c || this.active.asked.has(c)) return null;
    let next = c.next;
    if (Array.isArray(next)) {
      const n = this.timesAsked.get(c) ?? 0;
      this.timesAsked.set(c, n + 1);
      next = c.next[Math.min(n, c.next.length - 1)];
      if (n + 1 >= c.next.length) this.active.asked.add(c);
    } else this.active.asked.add(c);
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
