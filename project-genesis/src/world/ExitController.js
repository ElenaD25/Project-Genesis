/**
 * The exit door at the end of each room's corridor. It opens once the room is solved (Game listens for that and
 * plays the opening), or instantly when a save is restored with the room already solved.
 */
export class ExitController {
  constructor() {
    this.room = null;
  }

  /** Attach to a (re)built room. */
  setRoom(room) {
    this.room = room;
  }

  /** Slide the door open (instantly when restoring a save). */
  openDoor(instant = false) {
    const d = this.room?.exitDoor;
    if (!d) return;
    if (instant) d.openInstant();
    else d.unlock();
  }
}
