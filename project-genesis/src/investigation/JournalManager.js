/**
 * Investigation journal: documents, recordings and observations the player has discovered.
 * Optional and restricted entries are also recorded in the narrative state (used to pick the ending in Phase 3).
 * Events: journal:added { id, def }, journal:read { id }
 */
export class JournalManager {
  constructor({ bus, state, entries }) {
    this.bus = bus;
    this.state = state;
    this.entries = entries;
    bus.on('puzzle:completed', ({ def }) => {
      if (def.reward?.journal) this.add(def.reward.journal);
    });
  }

  has(id) {
    return this.state.journal.includes(id);
  }

  add(id) {
    const def = this.entries[id];
    if (!def || this.has(id)) return false;
    this.state.journal.push(id);
    this.state.unread.push(id);
    if (def.optional && !this.state.narrative.evidence.includes(id)) this.state.narrative.evidence.push(id);
    if (def.restricted && !this.state.narrative.restricted.includes(id)) this.state.narrative.restricted.push(id);
    this.bus.emit('journal:added', { id, def });
    return true;
  }

  markRead(id) {
    const i = this.state.unread.indexOf(id);
    if (i < 0) return false;
    this.state.unread.splice(i, 1);
    this.bus.emit('journal:read', { id });
    return true;
  }

  list() {
    return this.state.journal.map((id) => ({ ...this.entries[id], unread: this.state.unread.includes(id) }));
  }

  get unreadCount() {
    return this.state.unread.length;
  }
}
