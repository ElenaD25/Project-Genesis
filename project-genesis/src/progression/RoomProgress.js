/**
 * Room-level progress (DOM-free). A room is "solved" when every mandatory puzzle assigned to it
 * (puzzle.room) is complete. That sets flag room.<id>.solved and emits room:solved { id }.
 * The exit chamber is not solved this way: its keypad opens the final scene.
 */
export class RoomProgress {
  constructor({ bus, state, puzzles, rooms }) {
    this.bus = bus;
    this.state = state;
    this.puzzles = puzzles;
    this.rooms = rooms;
    bus.on('puzzle:completed', ({ def }) => def.room && this.check(def.room));
  }

  mandatoryFor(roomId) {
    return Object.values(this.puzzles).filter((p) => p.room === roomId && p.mandatory !== false);
  }

  isSolved(roomId) {
    return this.state.getFlag(`room.${roomId}.solved`);
  }

  /** Called after puzzle completion and when a save is loaded (so a missing flag is repaired). */
  check(roomId) {
    if (this.isSolved(roomId)) return false;
    const req = this.mandatoryFor(roomId);
    if (!req.length || roomId === 'exit') return false;
    if (!req.every((p) => this.state.puzzles[p.id]?.completed)) return false;
    this.state.setFlag(`room.${roomId}.solved`, true);
    this.bus.emit('room:solved', { id: roomId });
    return true;
  }

  progress(roomId) {
    const req = this.mandatoryFor(roomId);
    return { done: req.filter((p) => this.state.puzzles[p.id]?.completed).length, total: req.length };
  }
}
