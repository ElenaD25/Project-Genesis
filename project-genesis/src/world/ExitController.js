/**
 * Exit lock logic (DOM/WebGL-free; talks to the room through setPropColor / exitDoor).
 * States: offline (no chip inserted) -> powered (waiting for digits) -> ready (all puzzles solved, keypad usable) -> open.
 * The lock's pips show how many digits were collected, the status light and pips change colour as puzzles complete,
 * and a correct code (puzzle:completed for the exit puzzle) opens the exit door.
 * Events: exit:ready, exit:unlocking
 */
export const EXIT_COLORS = {
  offline: 0xff3b6b,
  powered: 0xffc24b,
  ready: 0x34f5a1,
  open: 0xbff4ff,
  pipOff: 0x3a2a55,
  pipOn: 0x34f5a1,
};

export class ExitController {
  constructor({ bus, state, codes, level, lock }) {
    this.bus = bus;
    this.state = state;
    this.codes = codes;
    this.level = level;
    this.pipIds = lock.pips;
    this.statusId = lock.status;
    this.room = null;

    const refresh = () => this.refresh();
    bus.on('code:digit', refresh);
    bus.on('state:flag', refresh);
    bus.on('puzzles:solved', () => this.bus.emit('exit:ready', {}));
    bus.on('puzzle:completed', ({ id }) => {
      if (id === this.level.exitPuzzle) this.unlock();
    });
  }

  /** Attach to a (re)built room. */
  setRoom(room) {
    this.room = room;
    this.refresh();
  }

  status() {
    if (this.state.getFlag(this.level.exitFlag)) return 'open';
    const powered = this.state.getFlag('exit.powered');
    if (powered && this.state.getFlag(this.level.solvedFlag)) return 'ready';
    return powered ? 'powered' : 'offline';
  }

  refresh() {
    if (!this.room || this.room.data?.id !== this.level.finalRoom) return; // the lock only exists in the exit chamber
    const count = this.codes.count;
    this.pipIds.forEach((id, i) => this.room.setPropColor(id, i < count ? EXIT_COLORS.pipOn : EXIT_COLORS.pipOff));
    this.room.setPropColor(this.statusId, EXIT_COLORS[this.status()]);
  }

  /** Slide the door open (called by the exit cutscene, or instantly when restoring a save). */
  openDoor(instant = false) {
    const d = this.room?.exitDoor;
    if (!d) return;
    if (instant) d.openInstant();
    else d.unlock();
  }

  /** Authorization accepted: records the flag. The door itself opens in the cutscene. */
  unlock() {
    if (this.state.getFlag(this.level.exitFlag)) return false;
    this.state.setFlag(this.level.exitFlag, true);
    this.bus.emit('exit:unlocking', {});
    this.refresh();
    return true;
  }
}
