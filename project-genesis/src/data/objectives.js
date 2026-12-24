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
      {
        id: 'obj.chip',
        group: 'inspection',
        title: "Find the chip the desk note mentions",
        flag: 'chip.found',
        required: true,
        revealedBy: 'desk.log.read',
        hints: [
          'The note said people never look down. Where would you leave something small in a waiting area?',
          'Check the waiting bench across the room from the pod. A faint glow may show from underneath.',
          'Stand at the front edge of the bench and look at the floor beneath it, then press E.',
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
      { id: 'obj.s6.reception', group: 'authorization', title: "Pick up what Subject 04 left here (optional)", flag: 's6.reception.all', required: false, revealedBy: 'stay.reception' },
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
          "Press E at the round station between the table and Door 02, watch the six symbols and repeat them."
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
          "Look at the differences between neighbouring numbers on the purple screen, then continue their pattern."
        ],
      },
      { id: 'obj.s6.testing', group: 'authorization', title: "Pick up what Subject 04 left here (optional)", flag: 's6.testing.all', required: false, revealedBy: 'stay.testing' },
      {
        id: 'obj.leave.t',
        group: 'authorization',
        title: "Walk through the exit at the corridor\u2019s end",
        flag: 'room.testing.exited',
        required: false,
        followUp: true,
        revealedBy: 'room.testing.solved',
        hints: ['The exit at the end of the corridor is now active.', 'It is beyond the corridor behind the first door.', 'Walk to the end of the corridor.'],
      },
    ],
  },

  // ------------------------------------------------------------------ Area 3
  observation: {
    id: 'observation',
    groups: [insp('observation'), auth],
    objectives: [
      {
        id: 'obj.o.cells',
        group: 'inspection',
        title: "Look into the cells behind the glass on the right",
        flag: 'cells.seen',
        required: true,
        hints: [
          'This room is for watching. Something is being watched.',
          'Facing Door 03, a long glass wall runs along the right side of the room.',
          'Stand near the long glass wall on the right and press E.',
        ],
      },
      {
        id: 'obj.o.records',
        group: 'inspection',
        title: "Check the records console, left wall",
        flag: 'records.read',
        required: true,
        hints: [
          'Records usually live on a console.',
          'Facing Door 03, the console stands against the left wall.',
          'Walk up to the console by the left wall and press E.',
        ],
      },
      {
        id: 'obj.o.rec',
        group: 'inspection',
        title: "Play the tape on the lectern near Door 03",
        flag: 'rec.processing.heard',
        required: true,
        hints: [
          'Somebody left a message about how subjects are processed.',
          'A tape lectern stands at the far end of the room, near Door 03, left of the middle.',
          'Press E at the lectern by the door wall, left of the centre.',
        ],
      },
      { id: 'obj.o.intercom', group: 'inspection', title: "Talk to NOVA at the intercom (optional)", flag: 'dlg.observation-intercom.done', required: false },
      { id: 'obj.o.s04', group: 'inspection', title: "Read a file in the left-wall cabinets (optional)", flag: 's04.read', required: false, revealedBy: 'cells.seen' },
      { id: 'obj.o.archive', group: 'inspection', title: "Open the locked archive cabinet (optional)", flag: 'archive.opened', required: false, revealedBy: 'puzzle.pz.maintenance-dials.done' },
      {
        id: 'obj.proceed.o',
        group: 'inspection',
        title: "Go through Door 03 at the far end",
        flag: 'corridor.observation.entered',
        required: false,
        followUp: true,
        revealedBy: 'room.observation.inspected',
        hints: ['Something in this room has changed.', 'The door at the far end of the room has opened, on the left.', 'Walk through the open door in the far left corner, opposite the entrance.'],
      },
      {
        id: 'obj.pz.timeline',
        group: 'authorization',
        title: "Sort the arrivals at the records console",
        flag: 'puzzle.pz.timeline-order.done',
        required: true,
        revealedBy: ['records.read', 'desk.log.read'],
        hints: [
          'The console wants the arrival order of previous subjects.',
          'You have already seen their arrival times. They are in your journal.',
          'Sort Subjects 02, 04, 05 and 06 from the earliest arrival time to the latest.',
        ],
      },
      {
        id: 'obj.pz.dots',
        group: 'authorization',
        title: "Close the circuit on the central dot table",
        flag: 'puzzle.pz.dots.done',
        required: true,
        hints: [
          "The table in the middle of the room is a circuit with rules.",
          "One line through every dot, no diagonals, and never two pink dots in a row.",
          "Use the table in the middle of the room. Plan the corners and the pink dots first."
        ],
      },
      {
        id: 'obj.pz.cameras',
        group: 'authorization',
        title: "Set the feeds on the left-wall camera panel",
        flag: 'puzzle.pz.camera-feeds.done',
        required: true,
        hints: [
          "The camera panel on the left wall (facing Door 03) has a note on it.",
          "Keep a feed on for every cell with a nameplate. Which cells have one?",
          "Turn on the feed of each cell that has a nameplate, and leave the rest off."
        ],
      },
      {
        id: 'obj.pz.vent',
        group: 'authorization',
        title: "Find Subject 04\u2019s note behind a low vent",
        flag: 'vent.found',
        required: true,
        hints: [
          "Somebody hid a note where nobody looks: low down.",
          "Look along the entrance wall, left of where you came in, close to the floor.",
          "A loose vent grille sits low on the entrance wall, between the entrance and the intercom. Press E there."
        ],
      },
      {
        id: 'obj.pz.vitals',
        group: 'authorization',
        title: "Unlock the vitals monitor by the cells",
        flag: 'puzzle.pz.vitals-dials.done',
        required: true,
        hints: [
          "The monitor by the cells is locked with symbols. Subject 04 knew them.",
          "The note from the vent names three symbols.",
          "Set the three symbols from the vent note at the monitor at the entrance end of the glass."
        ],
      },
      {
        id: 'obj.pz.signal',
        group: 'authorization',
        title: "Repeat the signal at the console by Door 03",
        flag: 'puzzle.pz.heartbeat.done',
        required: true,
        hints: [
          "A console in this room still shows the last signal from the cells.",
          "It stands against the wall with Door 03, near the door.",
          "Press E at the console left of the lectern, watch the seven symbols and repeat them."
        ],
      },
      {
        id: 'obj.pz.audit',
        group: 'authorization',
        title: "Answer the audit on the orange panel by Door 03",
        flag: 'puzzle.pz.missing-subject.done',
        required: true,
        hints: [
          "The audit asks which subject never left. The files know.",
          "Read the files in the cabinets on the left wall.",
          "One of the files has no record of the subject leaving. Answer at the orange panel on the door wall."
        ],
      },
      {
        id: 'obj.pz.cells',
        group: 'authorization',
        title: "Enter the cell numbers at the cell control",
        flag: 'puzzle.pz.cell-release.done',
        required: true,
        hints: [
          "The cell control wants the numbers of the cells, from the door end to the entrance end.",
          "Look at the nameplates of the cells behind the glass.",
          "Enter the nameplate numbers, door end first, at the control on the entrance wall, right of the bench."
        ],
      },
      { id: 'obj.s6.observation', group: 'authorization', title: "Pick up what Subject 04 left here (optional)", flag: 's6.observation.all', required: false, revealedBy: 'stay.observation' },
      {
        id: 'obj.leave.o',
        group: 'authorization',
        title: "Walk through the exit at the corridor\u2019s end",
        flag: 'room.observation.exited',
        required: false,
        followUp: true,
        revealedBy: 'room.observation.solved',
        hints: ['The exit at the end of the corridor is now active.', 'It is beyond the corridor behind the first door.', 'Walk to the end of the corridor.'],
      },
    ],
  },

  // ------------------------------------------------------------------ Area 4
  exit: {
    id: 'exit',
    groups: [{ id: 'authorization', title: 'FINAL AUTHORIZATION', completeFlag: null, event: null }],
    objectives: [
      {
        id: 'obj.x.power',
        group: 'authorization',
        title: "Insert the access chip into the central lock",
        flag: 'exit.powered',
        required: true,
        hints: [
          'The lock in the middle of the room is dark. You are carrying something that fits it.',
          'The access chip you found in the Reception Room goes into the lock.',
          'Stand at the lock console in the middle of the room and press E while carrying the chip.',
        ],
      },
      {
        id: 'obj.x.code',
        group: 'authorization',
        title: "Enter the five-digit code at the central lock",
        flag: 'exit.unlocked',
        required: true,
        hints: [
          'The code uses the five digits you collected. Their order matters.',
          'The recording in the Observation Room describes the processing order.',
          'Admission, calibration, maintenance, verification, retrieval. Match each stage to where you earned its digit.',
        ],
      },
      {
        id: 'obj.x.grid',
        group: 'authorization',
        title: "Route power across the floor grid by the lock",
        flag: 'puzzle.pz.power-grid.done',
        required: true,
        hints: [
          "The lock needs a circuit. The floor has one.",
          "A grid of contacts glows in the floor, to the right of the lock. The numbers must be passed in order.",
          "Use the floor grid to the right of the lock. Pass 1, 2 and 3 in order, and plan the corners first."
        ],
      },
      {
        id: 'obj.x.question',
        group: 'authorization',
        title: "Answer the question on the pedestal",
        flag: 'puzzle.pz.last-question.done',
        required: true,
        hints: [
          "A pedestal asks about the people who came before you.",
          "The wall of names on the left wall lists them.",
          "Count the names on the wall of names, then answer at the pedestal in the far left corner, near the final door."
        ],
      },
      { id: 'obj.x.terminal', group: 'authorization', title: "Talk to NOVA at the chamber terminal (optional)", flag: 'dlg.exit-final.done', required: false },
      { id: 'obj.x.names', group: 'authorization', title: "Read the wall of names (optional)", flag: 'names.seen', required: false },
      {
        id: 'obj.x.leave',
        group: 'authorization',
        title: 'Walk out through the open exit door',
        flag: 'chapter1.left',
        required: true,
        revealedBy: 'exit.unlocked',
        hints: [
          'The lock accepted the code. The way out is open.',
          'The exit door is at the end of the corridor, beyond the final door.',
          'Go through the final door and walk to the end of the corridor.',
        ],
      },
    ],
  },
};
