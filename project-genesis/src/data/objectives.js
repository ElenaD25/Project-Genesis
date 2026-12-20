/**
 * Objective sets per room (data-driven).
 *  - group:      tasks are listed in groups; a group with `completeFlag` raises its `event` once all its
 *                required tasks are done (inspection -> unlocks the door)
 *  - required:   counts towards its group
 *  - revealedBy: flag (or list of flags, all needed) that must be set before the task is shown
 *  - followUp:   shown only as a last resort for hints
 *  - hints:      3 progressive hints (general direction -> specific -> strong guidance)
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
        title: 'Access the reception terminal',
        flag: 'terminal.read',
        required: true,
        hints: [
          'Facilities like this are managed by something. Look for a screen that is awake.',
          'A terminal glows on the east side of the room, in front of the far column.',
          'Walk up to the glowing terminal in the north-east corner, face it and press E.',
        ],
      },
      {
        id: 'obj.pod',
        group: 'inspection',
        title: 'Inspect Admission Pod 07',
        flag: 'pod.inspected',
        required: true,
        hints: [
          'You woke up somewhere. Whatever brought you here may have left a trace.',
          'Look for a glass capsule in the south-west corner of the room.',
          'Walk up to Admission Pod 07, the glass capsule in the south-west corner, and press E.',
        ],
      },
      {
        id: 'obj.log',
        group: 'inspection',
        title: 'Search the reception desk',
        flag: 'desk.log.read',
        required: true,
        hints: [
          'Receptions keep records. Somewhere in this room there is a place where visitors were logged.',
          'The large desk at the north end of the room has a drawer on the side facing you.',
          'Stand in front of the desk, left of its middle, near the drawer front, and press E.',
        ],
      },
      {
        id: 'obj.chip',
        group: 'inspection',
        title: 'Find the item the note mentions',
        flag: 'chip.found',
        required: true,
        revealedBy: 'desk.log.read',
        hints: [
          'The note said people never look down. Where would you leave something small in a waiting area?',
          'Check the waiting bench in the south-east of the room. A faint glow may show from underneath.',
          'Stand at the front edge of the bench and look at the floor beneath it, then press E.',
        ],
      },
      { id: 'obj.glass', group: 'inspection', title: 'Examine the glass partition (optional)', flag: 'glass.examined', required: false },
      {
        id: 'obj.proceed',
        group: 'inspection',
        title: 'Go through the open door',
        flag: 'corridor.reception.entered',
        required: false,
        followUp: true,
        revealedBy: 'room.reception.inspected',
        hints: [
          'Something in this room has changed.',
          'A door has opened in the north wall, in the north-west corner.',
          'Walk through the open door in the north wall, left of the reception desk.',
        ],
      },
      {
        id: 'obj.pz.pod',
        group: 'authorization',
        title: 'Calibrate the pod cycle counter',
        flag: 'puzzle.pz.pod-sequence.done',
        required: true,
        revealedBy: 'pod.inspected',
        hints: [
          'The pod you inspected has a counter that is no longer blank.',
          'Go back to Admission Pod 07 and look for the option to begin calibration.',
          'Stand next to Pod 07 in the south-west corner, press E, then press F or the calibration button.',
        ],
      },
      {
        id: 'obj.leave',
        group: 'authorization',
        title: 'Leave through the exit at the end of the corridor',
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
        title: 'Read the Testing Room briefing',
        flag: 'dlg.testing-brief.done',
        required: true,
        hints: [
          'NOVA usually explains what is expected of you.',
          'A terminal stands against the south wall, left of the entrance.',
          'Use the terminal on the south wall (left of where you arrived) and answer NOVA with 1 or 2.',
        ],
      },
      {
        id: 'obj.t.lamps',
        group: 'inspection',
        title: 'Study the lamp rack',
        flag: 'lamps.seen',
        required: true,
        hints: [
          'Something on the walls here is showing a state. Look for lights.',
          'A column of five lamps is mounted on the west wall, north of the middle.',
          'Stand at the west wall near the lamp column (north-west) and press E.',
        ],
      },
      {
        id: 'obj.t.switch',
        group: 'inspection',
        title: 'Inspect the calibration panel',
        flag: 'switch.inspected',
        required: true,
        hints: [
          'Walls are a good place for panels with switches.',
          'The calibration panel is on the west wall, south of the lamps.',
          'Stand at the magenta panel in the south-west of the west wall and press E.',
        ],
      },
      {
        id: 'obj.t.maint',
        group: 'inspection',
        title: 'Inspect the maintenance panel',
        flag: 'maint.inspected',
        required: true,
        hints: [
          'The note in the visitor log mentioned a maintenance panel.',
          'Look along the east wall.',
          'Stand at the magenta panel in the east wall, north of the middle, and press E.',
        ],
      },
      { id: 'obj.t.hatch', group: 'inspection', title: 'Look for a hidden compartment (optional)', flag: 'hatch.found', required: false, revealedBy: 'switch.inspected' },
      { id: 'obj.t.tally', group: 'inspection', title: 'Examine the scratched wall (optional)', flag: 'tally.seen', required: false, revealedBy: 'lamps.seen' },
      {
        id: 'obj.proceed.t',
        group: 'inspection',
        title: 'Go through the open door',
        flag: 'corridor.testing.entered',
        required: false,
        followUp: true,
        revealedBy: 'room.testing.inspected',
        hints: ['Something in this room has changed.', 'A door has opened in the north wall, in the north-west corner.', 'Walk through the open door left of the north wall.'],
      },
      {
        id: 'obj.pz.switch',
        group: 'authorization',
        title: 'Calibrate the switch panel',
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
        title: 'Open the maintenance panel',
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
        id: 'obj.leave.t',
        group: 'authorization',
        title: 'Leave through the exit at the end of the corridor',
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
        title: 'Look through the observation glass',
        flag: 'cells.seen',
        required: true,
        hints: [
          'This room is for watching. Something is being watched.',
          'A long glass wall runs along the east side of the room.',
          'Stand near the glass wall in the east of the room and press E.',
        ],
      },
      {
        id: 'obj.o.records',
        group: 'inspection',
        title: 'Check the records console',
        flag: 'records.read',
        required: true,
        hints: [
          'Records usually live on a console.',
          'The console stands against the west side of the room.',
          'Walk up to the console in the west of the room and press E.',
        ],
      },
      {
        id: 'obj.o.rec',
        group: 'inspection',
        title: 'Find and play the processing recording',
        flag: 'rec.processing.heard',
        required: true,
        hints: [
          'Somebody left a message about how subjects are processed.',
          'A tape lectern stands in the north of the room, left of the middle.',
          'Press E at the lectern near the north wall, left of the centre.',
        ],
      },
      { id: 'obj.o.intercom', group: 'inspection', title: 'Speak to NOVA on the intercom (optional)', flag: 'dlg.observation-intercom.done', required: false },
      { id: 'obj.o.s04', group: 'inspection', title: 'Read a subject file (optional)', flag: 's04.read', required: false, revealedBy: 'cells.seen' },
      { id: 'obj.o.archive', group: 'inspection', title: 'Open the locked archive (optional)', flag: 'archive.opened', required: false, revealedBy: 'puzzle.pz.maintenance-dials.done' },
      {
        id: 'obj.proceed.o',
        group: 'inspection',
        title: 'Go through the open door',
        flag: 'corridor.observation.entered',
        required: false,
        followUp: true,
        revealedBy: 'room.observation.inspected',
        hints: ['Something in this room has changed.', 'A door has opened in the north wall, in the north-west corner.', 'Walk through the open door left of the north wall.'],
      },
      {
        id: 'obj.pz.timeline',
        group: 'authorization',
        title: 'Verify the subject records',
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
        id: 'obj.leave.o',
        group: 'authorization',
        title: 'Leave through the exit at the end of the corridor',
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
        title: 'Power the exit lock with the access chip',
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
        title: 'Enter the authorization code',
        flag: 'exit.unlocked',
        required: true,
        hints: [
          'The code uses the five digits you collected. Their order matters.',
          'The recording in the Observation Room describes the processing order.',
          'Admission, calibration, maintenance, verification, retrieval. Match each stage to where you earned its digit.',
        ],
      },
      { id: 'obj.x.terminal', group: 'authorization', title: 'Speak to NOVA (optional)', flag: 'dlg.exit-final.done', required: false },
      { id: 'obj.x.names', group: 'authorization', title: 'Read the wall of names (optional)', flag: 'names.seen', required: false },
    ],
  },
};
