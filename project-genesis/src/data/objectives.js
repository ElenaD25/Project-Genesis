/**
 * Objective sets per room (data-driven).
 *  - group:      tasks are listed in groups; a group with `completeFlag` raises its `event` once all its
 *                required tasks are done (inspection -> unlocks the door)
 *  - required:   counts towards its group
 *  - revealedBy: flag (or list of flags, all needed) that must be set before the task is shown
 *  - followUp:   shown only as a last resort for hints
 *  - hints:      3 progressive hints (general direction -> specific -> strong guidance)
 * Each extra puzzle has its task in the CLEARANCE group, so the room is cleared once all of them are solved.
 */
const insp = (room) => ({ id: 'inspection', title: 'INSPECTION', completeFlag: `room.${room}.inspected`, event: 'room:inspected' });
const auth = { id: 'authorization', title: 'CLEARANCE', completeFlag: null, event: null };

import { CH2_OBJECTIVE_SETS } from './chapter2/objectives.js';
import { CH3_OBJECTIVE_SETS } from './chapter3/objectives.js';

export const OBJECTIVE_SETS = {
  // ------------------------------------------------------------------ Area 1
  reception: {
    id: 'reception',
    groups: [insp('reception'), auth],
    objectives: [
      {
        id: 'obj.terminal',
        group: 'inspection',
        title: "Use the glowing terminal right of the desk",
        flag: 'terminal.read',
        required: true,
        hints: [
          'Facilities like this are managed by something. Look for a screen that is awake.',
          'A terminal glows to the right of the long desk, next to a column.',
          'Walk up to the glowing terminal right of the long desk, face it and press E.',
        ],
      },
      {
        id: 'obj.pod',
        group: 'inspection',
        title: "Inspect Admission Pod 07, the capsule you woke in",
        flag: 'pod.inspected',
        required: true,
        hints: [
          'You woke up somewhere. Whatever brought you here may have left a trace.',
          'Look for the glass capsule you stepped out of at the start.',
          'Walk up to Admission Pod 07, the glass capsule you woke up in, and press E.',
        ],
      },
      {
        id: 'obj.log',
        group: 'inspection',
        title: "Search the drawer of the reception desk",
        flag: 'desk.log.read',
        required: true,
        hints: [
          'Receptions keep records. Somewhere in this room there is a place where visitors were logged.',
          'The long desk in front of Door 01 has a drawer on the side facing you.',
          'Stand in front of the desk, left of its middle, near the drawer front, and press E.',
        ],
      },
      { id: 'obj.glass', group: 'inspection', title: "Examine the glass partition (optional)", flag: 'glass.examined', required: false },
      {
        id: 'obj.proceed',
        group: 'inspection',
        title: "Go through Door 01, left of the long desk",
        flag: 'corridor.reception.entered',
        required: false,
        followUp: true,
        revealedBy: 'room.reception.inspected',
        hints: [
          'Something in this room has changed.',
          'Door 01 has opened, at the far end of the room, left of the long desk.',
          'Walk through Door 01, the open door left of the reception desk.',
        ],
      },
      {
        id: 'obj.pz.pod',
        group: 'authorization',
        title: "Calibrate the counter on Admission Pod 07",
        flag: 'puzzle.pz.pod-sequence.done',
        required: true,
        revealedBy: 'pod.inspected',
        hints: [
          'The pod you inspected has a counter that is no longer blank.',
          'Go back to Admission Pod 07 and look for the option to begin calibration.',
          'Stand next to Pod 07, the capsule you woke up in, press E, then press F or the calibration button.',
        ],
      },
      {
        id: 'obj.pz.clock',
        group: 'authorization',
        title: "Enter your arrival time at the entry panel",
        flag: 'puzzle.pz.arrival-clock.done',
        required: true,
        hints: [
          "The panel beside the entrance wants a time. Something in this room stopped.",
          "A clock on the wall right of the desk stopped. Read it, then use the panel right of the entrance.",
          "Read where the hands of the clock on the wall right of the desk stopped, then enter that time at the panel right of the entrance."
        ],
      },
      {
        id: 'obj.leave',
        group: 'authorization',
        title: "Walk through the exit at the corridor\u2019s end",
        flag: 'room.reception.exited',
        required: false,
        followUp: true,
        revealedBy: 'room.reception.solved',
        hints: [
          'The exit at the end of the corridor is now active.',
          'It is the door beyond the corridor behind the first door.',
          'Walk to the end of the corridor and through the lit exit.',
        ],
      },
    ],
  },

  // ------------------------------------------------------------------ Area 2
  testing: {
    id: 'testing',
    groups: [insp('testing'), auth],
    objectives: [
      {
        id: 'obj.t.brief',
        group: 'inspection',
        title: "Read the briefing on the terminal by the entrance",
        flag: 'dlg.testing-brief.done',
        required: true,
        hints: [
          'NOVA usually explains what is expected of you.',
          'A terminal stands against the entrance wall, left of where you came in.',
          'Use the terminal on the entrance wall (left of where you arrived) and answer NOVA with 1 or 2.',
        ],
      },
      {
        id: 'obj.t.lamps',
        group: 'inspection',
        title: "Study the lamp column on the left wall",
        flag: 'lamps.seen',
        required: true,
        hints: [
          'Something on the walls here is showing a state. Look for lights.',
          'Facing Door 02, a column of five lamps is mounted on the left wall, towards the door end.',
          'Stand at the left wall by the lamp column, nearer Door 02, and press E.',
        ],
      },
      {
        id: 'obj.t.switch',
        group: 'inspection',
        title: "Inspect the calibration panel, left wall",
        flag: 'switch.inspected',
        required: true,
        hints: [
          'Walls are a good place for panels with switches.',
          'The calibration panel is on the left wall, between the lamps and the entrance.',
          'Stand at the magenta panel on the left wall, near the entrance end, and press E.',
        ],
      },
      {
        id: 'obj.t.maint',
        group: 'inspection',
        title: "Inspect the maintenance panel, right wall",
        flag: 'maint.inspected',
        required: true,
        hints: [
          'The note in the visitor log mentioned a maintenance panel.',
          'Facing Door 02, look along the right-hand wall.',
          'Stand at the magenta panel on the right wall, a little towards Door 02, and press E.',
        ],
      },
      { id: 'obj.t.hatch', group: 'inspection', title: "Find the hidden hatch in the floor (optional)", flag: 'hatch.found', required: false, revealedBy: 'switch.inspected' },
      { id: 'obj.t.tally', group: 'inspection', title: "Examine the scratched entrance wall (optional)", flag: 'tally.seen', required: false, revealedBy: 'lamps.seen' },
      {
        id: 'obj.proceed.t',
        group: 'inspection',
        title: "Go through Door 02 at the far end",
        flag: 'corridor.testing.entered',
        required: false,
        followUp: true,
        revealedBy: 'room.testing.inspected',
        hints: ['Something in this room has changed.', 'The door at the far end of the room has opened, on the left.', 'Walk through the open door in the far left corner, opposite the entrance.'],
      },
      {
        id: 'obj.pz.switch',
        group: 'authorization',
        title: "Set the switches on the calibration panel",
        flag: 'puzzle.pz.switch-grid.done',
        required: true,
        revealedBy: ['switch.inspected', 'lamps.seen'],
        hints: [
          'The panel wants to match a reference. You have seen one.',
          'The reference is the lamp rack on the same wall. Lit means on.',
          'Press E at the calibration panel, begin calibration, and copy the lamp rack from top to bottom.',
        ],
      },
      {
        id: 'obj.pz.dials',
        group: 'authorization',
        title: "Unlock the dials of the maintenance panel",
        flag: 'puzzle.pz.maintenance-dials.done',
        required: true,
        revealedBy: ['maint.inspected', 'desk.log.read'],
        hints: [
          'The lock uses a combination somebody wrote down earlier.',
          'It is in your journal, in the note clipped to the visitor log.',
          'Set the rings to the three symbols named in the note, in order.',
        ],
      },
      {
        id: 'obj.pz.days',
        group: 'authorization',
        title: "Open the DAYS lock on the supply locker",
        flag: 'puzzle.pz.days-lock.done',
        required: true,
        hints: [
          "The locker counts days. Someone in this room counted theirs.",
          "The tally marks on the entrance wall, right of the locker, are a count of days.",
          "Count the tally groups on the entrance wall, then enter the total at the locker beside them."
        ],
      },
      {
        id: 'obj.pz.pattern',
        group: 'authorization',
        title: "Light the pattern on the central test table",
        flag: 'puzzle.pz.station-pattern.done',
        required: true,
        hints: [
          "The table needs a reference pattern from somewhere in this room.",
          "The monitor on the station in the far right corner (facing Door 02) shows it, mirrored left to right. It is in your journal too.",
          "Flip each row of the monitor pattern left to right and light those tiles on the table in the middle of the room."
        ],
      },
      {
        id: 'obj.pz.memory',
        group: 'authorization',
        title: "Repeat the pattern at the round memory station",
        flag: 'puzzle.pz.memory-station.done',
        required: true,
        hints: [
          "A station in this room tests your memory.",
          "It is the round station on the left, between the table and Door 02, with an orange ring.",
          "Press E at the round station between the table and Door 02, watch the three symbols and repeat them."
        ],
      },
      {
        id: 'obj.pz.series',
        group: 'authorization',
        title: "Answer the purple aptitude screen",
        flag: 'puzzle.pz.number-series.done',
        required: true,
        hints: [
          "A screen on the wall with Door 02 is waiting for an answer.",
          "It is the purple screen on the door wall, left of the middle. Look at how the numbers grow.",
          "Compare each number on the purple screen with the one before it, then continue the same step."
        ],
      },
      {
        id: 'obj.leave.t',
        group: 'authorization',
        title: "Walk out of the Arrival Wing through the corridor\u2019s end",
        flag: 'room.testing.exited',
        required: false,
        followUp: true,
        revealedBy: 'room.testing.solved',
        hints: ['The exit at the end of the corridor is now active. It leads out of the Arrival Wing.', 'It is beyond the corridor behind Door 02.', 'Walk to the end of the corridor behind Door 02 and through the lit exit.'],
      },
    ],
  },

  // ---------------- Chapter 2 (data/chapter2/)
  ...CH2_OBJECTIVE_SETS,
  ...CH3_OBJECTIVE_SETS,
};
