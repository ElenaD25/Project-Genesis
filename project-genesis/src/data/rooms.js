import { VISITOR_LOG } from './journal.js';
import {
  glow,
  solid,
  glass,
  columnProps,
  doorPanel,
  doorPanelInteractable,
  backDoor,
  entryFrame,
  exitStatus,
  SPAWN_NEXT,
  CORRIDOR,
  terminalProps,
  wallGlass,
  WALLS,
  wallSpot,
  s04Stash,
} from './roomKit.js';
import { CH2_ROOMS } from './chapter2/rooms.js';
import { CH3_ROOMS } from './chapter3/rooms.js';

/**
 * Room definitions (data-driven). Coordinates are metres; Y is up.
 * Chapter 1 (THE ARRIVAL) is the Arrival Wing: the Reception Room and the Testing Room. The Testing Room's corridor is
 * the way out of the chapter. Chapter 2's rooms are in data/chapter2/rooms.js.
 * Every room is centred on the origin: x in [-w/2, w/2], z in [-d/2, d/2]. A yaw of 0 looks toward -Z ("north").
 * Every room shares one template: a door in the north wall (opens when the room is inspected) leads
 * to a corridor whose end door opens when the room's mandatory puzzles are solved and leads to the next room.
 *
 * Room fields:
 *   next:      the room the corridor leads to       flagColors: [{ flag, prop, color }] recolour props when a flag is set
 *   door.openFlag: flag that opens the north door   corridor.status: prop recoloured when the room is solved
 *
 *   shadow:    { glass, offset } the figure that follows the player behind that glass prop (world/GlassShadow.js);
 *              raises shadow.<room>.seen once the player has had a clear look at it
 *
 * Interactable fields:
 *   hidden:    marker only shows when the player is already in range
 *   variants:  conditional content (first match wins). A variant may also carry `journal`, `setsFlag`, `effects`.
 *   effects:   one-time world reactions (slideProp / hideProp / setPropColor / disable / giveItem), persisted in the save
 *   opens:     a cabinet or drawer that opens while its panel is open and closes after (world/RoomManager.operate):
 *              { parts: [{ prop, hinge: [x, z], angle } | { prop, slide: [dx, dy, dz] }], lockedUntil: flag }.
 *              Until `lockedUntil` is set it only rattles; once its lock opens it swings open for a moment.
 *   puzzle:    puzzle id this object starts (a button appears in its panel when the puzzle is available)
 *   dialogue:  conversation id (data/dialogue.js); keys 1-3 pick an answer
 *   uses:      an inventory item consumed by interacting (e.g. half a keycard at a hidden compartment)
 *   door.label: [name, subtitle] shown on a sign above the room's door; entry.label: the same above the door the player
 *   came in by; `labels`: more signs ({ text, pos, yaw, w, h })
 *   journal:   journal entry added the first time the object is examined
 *   sfx:       'recording' plays the tape sound
 */
const NOTES = {
  // Chapter 1 is introductory: Subject 04 has left nothing here, no hiding places, no whispers and no figure in the
  // glass. Everything Subject 04 left behind starts in Chapter 2's rooms (items.js, s04: 'ch2').
  reception: [],
  testing: [],
};
const notes = (room) => ({ props: NOTES[room].flatMap((n) => n.props), interactables: NOTES[room].map((n) => n.interactable) });

const NOVA = 'TERMINAL // RECEPTION';

export const ROOMS = {
  // =========================================================== AREA 1: RECEPTION
  reception: {
    id: 'reception',
    name: 'RECEPTION ROOM',
    size: { w: 20, d: 16, h: 4.2 },
    spawn: { x: 0, z: 5.5, yaw: 0 },
    neon: { north: 0xa855f7, south: 0xff2bd6, east: 0x22d3ee, west: 0x22d3ee },
    next: 'testing',
    inspectedMessage: 'Door 01 is now unlocked. Please proceed to the Testing Room.',
    flagColors: [{ flag: 'terminal.read', prop: 'terminal-screen', color: 0x34f5a1 }],
    door: { id: 'door-01', x: -7, width: 2.4, height: 2.9, panelProp: 'door-panel', openFlag: 'room.reception.inspected', label: ['DOOR 01', 'TESTING ROOM'] },
    corridor: CORRIDOR(['TESTING ROOM', 'AREA CLEARANCE REQUIRED'], 'testing'),
    gentle: true, // the first room: NOVA is still all kindness here, no punishments

    props: [
      solid('desk', [0, 0.55, -5.6], [6, 1.1, 1.1]),
      glow('desk-glow', [0, 1.12, -5.6], [6.05, 0.04, 1.15], 0x22d3ee, 1.4),
      { id: 'desk-drawer', pos: [-1.8, 0.6, -5.04], size: [1.1, 0.3, 0.05], color: 0x2a2a44 },
      glow('desk-handle', [-1.8, 0.68, -4.99], [0.35, 0.04, 0.05], 0x22d3ee, 0.5),

      solid('terminal-base', [5.5, 0.55, -3.2], [0.9, 1.1, 0.7], 0x1a1a2c, { emissive: 0x22d3ee, emissiveIntensity: 0.12 }),
      glow('terminal-screen', [5.5, 1.4, -3.2], [0.8, 0.5, 0.05], 0x22d3ee, 1.1, { rot: [-0.35, 0, 0] }),

      { id: 'pod-base', pos: [-7, 0.15, 5.5], radius: 1.0, height: 0.3, shape: 'cylinder', color: 0x1a1a2c, collide: true },
      {
        id: 'pod-glass',
        pos: [-7, 1.5, 5.5],
        radius: 0.85,
        height: 2.4,
        shape: 'cylinder',
        color: 0x7ee7ff,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.08,
        opacity: 0.2,
        roughness: 0.05,
        metalness: 0.1,
        collide: true,
      },
      { id: 'pod-cap', pos: [-7, 2.85, 5.5], radius: 1.0, height: 0.3, shape: 'cylinder', color: 0x1a1a2c },

      { ...glass('glass-partition', [-4.5, 1.5, -1], [0.1, 3, 6]), shadowOffset: 0.15 },
      glow('glass-frame-top', [-4.5, 3.05, -1], [0.2, 0.1, 6.1], 0x22d3ee, 1.0),
      glow('glass-etch', [-4.43, 1.6, -1.4], [0.01, 0.7, 1.8], 0xff2bd6, 0.25, { opacity: 0.35 }),

      // Waiting bench: a seat on legs, so the floor underneath is visible. The invisible block is its collider.
      { id: 'bench-seat', pos: [4, 0.45, 4.5], size: [3, 0.1, 0.8], color: 0x20203a },
      { id: 'bench-leg-a', pos: [2.7, 0.2, 4.5], size: [0.12, 0.4, 0.7], color: 0x20203a },
      { id: 'bench-leg-b', pos: [5.3, 0.2, 4.5], size: [0.12, 0.4, 0.7], color: 0x20203a },
      { id: 'bench-block', pos: [4, 0.25, 4.5], size: [3, 0.5, 0.8], collide: true, invisible: true },

      // A wall clock that stopped at 04:17, and the keypad beside the entrance that asks for the time
      { id: 'clock-face', pos: [9.95, 2.6, -5], radius: 0.38, height: 0.05, shape: 'cylinder', color: 0xe8e6ff, emissive: 0xe8e6ff, emissiveIntensity: 0.35, rot: [0, 0, Math.PI / 2] },
      { id: 'clock-hour', pos: [9.91, 2.6 + 0.09 * Math.cos(2.243), -5 + 0.09 * Math.sin(2.243)], size: [0.02, 0.18, 0.035], color: 0x14141f, rot: [2.243, 0, 0] },
      { id: 'clock-minute', pos: [9.9, 2.6 + 0.14 * Math.cos(1.78), -5 + 0.14 * Math.sin(1.78)], size: [0.02, 0.28, 0.025], color: 0x14141f, rot: [1.78, 0, 0] },
      glow('entry-keypad', [1.9, 1.4, 7.93], [0.35, 0.5, 0.05], 0xff3b6b, 1.0),
      ...wallGlass('pane-r1', 'east', 1),
      ...wallGlass('pane-r2', 'south', -3.5),
      ...wallGlass('pane-r3', 'north', 4),
      ...wallGlass('pane-r4', 'west', -5),
      ...notes('reception').props,

      doorPanel(),
      exitStatus(),
      ...columnProps([
        [-7, -2.5],
        [7, -2.5],
        [-7, 2.5],
        [7, 2.5],
      ]),
    ],

    interactables: [
      {
        id: 'terminal-01',
        label: 'Reception Terminal',
        prompt: 'Access terminal',
        pos: [5.5, -3.2],
        radius: 2.3,
        indicatorY: 2.2,
        highlight: ['terminal-base'],
        setsFlag: 'terminal.read',
        journal: 'jr.nova-welcome',
        dialogue: 'dlg.reception', // opens with the lines below
        content: {
          tag: NOVA,
          title: 'NOVA',
          lines: [
            'Welcome, Subject 07. I am NOVA, your designated assistant.',
            'Please remain calm. Gaps in your memory are expected.',
            'Begin by inspecting this room. Three items need your attention.',
          ],
        },
        variants: [
          {
            requires: ['room.reception.solved'],
            content: {
              tag: NOVA,
              title: 'NOVA',
              lines: ['The exit at the end of the corridor is active, Subject 07.', 'Please proceed to the Testing Room.'],
            },
          },
          {
            requires: ['room.reception.inspected'],
            content: {
              tag: NOVA,
              title: 'NOVA',
              lines: ['Door 01 is unlocked.', 'The corridor exit opens once every task in this room is done.'],
            },
          },
          {
            requires: ['desk.log.read'],
            content: {
              tag: NOVA,
              title: 'NOVA',
              lines: [
                'That file is not relevant to your evaluation. I recommend focusing on the task ahead.',
                'The visitor log does not apply to you.',
              ],
            },
          },
        ],
      },
      {
        id: 'pod-07',
        label: 'Admission Pod 07',
        prompt: 'Inspect pod',
        pos: [-7, 5.5],
        radius: 2.6,
        indicatorY: 3.4,
        highlight: ['pod-base'],
        setsFlag: 'pod.inspected',
        journal: 'jr.pod-label',
        puzzle: 'pz.pod-sequence',
        content: {
          tag: 'OBJECT // INSPECTION',
          title: 'ADMISSION POD 07',
          lines: [
            'The glass is still warm. The interior is empty.',
            'A label along the rim reads: SUBJECT 07 \u2014 DO NOT WAKE BEFORE SCHEDULED CYCLE.',
            'The cycle counter above it is blank, but its keypad has started to glow.',
          ],
        },
        variants: [
          {
            requires: ['puzzle.pz.pod-sequence.done'],
            content: {
              tag: 'OBJECT // INSPECTION',
              title: 'ADMISSION POD 07',
              lines: ['The cycle counter is calibrated and steady.', 'The tray below the keypad is empty now.'],
            },
          },
        ],
      },
      {
        id: 'desk-drawer',
        label: 'Reception Desk Drawer',
        prompt: 'Open drawer',
        pos: [-1.8, -5.6],
        radius: 2.3,
        indicatorY: 1.7,
        highlight: ['desk-drawer'],
        setsFlag: 'desk.log.read',
        journal: 'jr.visitor-log',
        opens: { parts: [{ prop: 'desk-drawer', slide: [0, 0, 0.32] }, { prop: 'desk-handle', slide: [0, 0, 0.32] }] },
        content: { tag: 'DOCUMENT // VISITOR LOG', title: 'VISITOR LOG', lines: VISITOR_LOG },
      },
      {
        id: 'glass-etching',
        label: 'Glass Partition',
        prompt: 'Examine glass',
        pos: [-4.5, -1],
        radius: 2.0,
        indicatorY: 2.4,
        highlight: ['glass-etch'],
        setsFlag: 'glass.examined',
        journal: 'jr.glass-etching',
        content: {
          tag: 'OBJECT // OPTIONAL',
          title: 'SCRATCHED GLASS',
          lines: [
            'Faint scratches cover the glass, in the same handwriting, repeated dozens of times:',
            '"YOU HAVE BEEN HERE BEFORE."',
          ],
        },
      },
      {
        id: 'wall-clock',
        label: 'Wall Clock',
        prompt: 'Look at clock',
        pos: [9.1, -5],
        radius: 2.0,
        indicatorY: 3.2,
        highlight: ['clock-face'],
        setsFlag: 'clock.seen',
        journal: 'jr.clock',
        content: {
          tag: 'OBJECT // OBSERVATION',
          title: 'WALL CLOCK',
          lines: ['The clock stopped at 04:17.', 'The second hand twitches, but it never moves on.'],
        },
      },
      {
        id: 'entry-panel',
        label: 'Entry Panel',
        prompt: 'Use panel',
        pos: [1.9, 7.1],
        radius: 1.5,
        indicatorY: 2.0,
        highlight: ['entry-keypad'],
        setsFlag: 'entry.inspected',
        puzzle: 'pz.arrival-clock',
        content: { tag: 'PANEL // ARRIVALS', title: 'ARRIVAL RECORD', lines: ['ARRIVAL TIME OF SUBJECT 07: NOT RECORDED.', 'Please enter the time of arrival.'] },
        variants: [{ requires: ['puzzle.pz.arrival-clock.done'], content: { tag: 'PANEL // ARRIVALS', title: 'ARRIVAL RECORD', lines: ['ARRIVAL TIME OF SUBJECT 07: 04:17.', 'ARRIVAL No. 4.'] } }],
      },
      ...notes('reception').interactables,
      doorPanelInteractable('DOOR 01', 'Proceed to the Testing Room.', 'room.reception.inspected'),
    ],
  },

  // =========================================================== AREA 2: TESTING ROOM
  testing: {
    id: 'testing',
    name: 'TESTING ROOM',
    size: { w: 20, d: 16, h: 4.2 },
    spawn: SPAWN_NEXT,
    neon: { north: 0xffa63d, south: 0x22d3ee, east: 0xff2bd6, west: 0x34f5a1 },
    next: null, // the last room of Chapter 1: its corridor leads out of the chapter
    inspectedMessage: 'Door 02 is now unlocked. The way out of the Arrival Wing lies beyond it.',
    flagColors: [{ flag: 'dlg.testing-brief.done', prop: 'brief-terminal-screen', color: 0x34f5a1 }],
    door: { id: 'door-02', x: -7, width: 2.4, height: 2.9, panelProp: 'door-panel', openFlag: 'room.testing.inspected', label: ['DOOR 02', 'ARRIVAL WING EXIT'] },
    corridor: CORRIDOR(['ARRIVAL WING', 'EXIT'], null),
    entry: { label: ['DOOR 01', 'RECEPTION'] },

    props: [
      ...entryFrame({ locked: false }),
      ...terminalProps('brief-terminal', -3.5, 7.2, 0xffa63d),
      // Test table and two stations in the middle of the room
      solid('test-table', [2, 0.5, -1], [3.2, 1, 1.2]),
      glow('test-table-top', [2, 1.03, -1], [3.25, 0.04, 1.25], 0xffa63d, 1.2),
      { id: 'station-0', pos: [-3.5, 0.4, -3], radius: 0.6, height: 0.8, shape: 'cylinder', color: 0x1a1a2c, collide: true },
      { id: 'station-1', pos: [5, 0.4, -5], radius: 0.6, height: 0.8, shape: 'cylinder', color: 0x1a1a2c, collide: true },

      // West wall: the lamp rack (reference state) and the calibration switch panel
      { id: 'lamp-plate', pos: [-9.93, 2.2, -2], size: [0.05, 1.8, 0.5], color: 0x14141f },
      ...[1, 0, 1, 1, 0].map((on, i) =>
        on
          ? glow(`lamp-${i}`, [-9.88, 2.9 - i * 0.35, -2], [0.06, 0.22, 0.22], 0x34f5a1, 1.8)
          : { id: `lamp-${i}`, pos: [-9.88, 2.9 - i * 0.35, -2], size: [0.06, 0.22, 0.22], color: 0x2a2a44 },
      ),
      glow('switch-panel-body', [-9.9, 1.3, 3.5], [0.1, 0.9, 1.2], 0xff2bd6, 0.45),

      // East wall: maintenance panel with a sliding cover
      glow('maint-panel', [9.95, 1.3, -3], [0.1, 0.9, 0.7], 0xff2bd6, 0.45),
      glow('maint-cover', [9.88, 1.3, -3], [0.05, 0.84, 0.64], 0x22d3ee, 0.2, { color: 0x2a2a44 }),

      // Hidden compartment under a floor panel, tally marks on the south wall
      glow('hatch', [6.5, 0.025, 4.5], [1.1, 0.04, 1.1], 0x22d3ee, 0.15, { color: 0x2a2a44 }),
      glow('tally', [8, 1.5, 7.93], [1.6, 1.0, 0.04], 0xff2bd6, 0.15, { color: 0x14141f }),

      // More tests: the supply locker, the memory station, the station monitor and the aptitude screen
      solid('supply-locker-body', [4.5, 1.0, 7.55], [1.0, 2.0, 0.6], 0x20203a),
      { id: 'supply-locker-door', pos: [4.5, 1.0, 7.22], size: [0.94, 1.9, 0.04], color: 0x262642 },
      glow('locker-light', [4.5, 1.6, 7.19], [0.3, 0.12, 0.04], 0xff3b6b, 1.2),
      glow('station-0-ring', [-3.5, 0.82, -3], [0.9, 0.04, 0.9], 0xffa63d, 1.2, { shape: 'cylinder', radius: 0.62, height: 0.04 }),
      glow('station-1-screen', [5, 1.15, -4.62], [0.7, 0.45, 0.05], 0x22d3ee, 1.0, { rot: [-0.3, 0, 0] }),
      solid('aptitude-screen-base', [-1.5, 0.55, -7.2], [0.9, 1.1, 0.6], 0x1a1a2c, { emissive: 0xa855f7, emissiveIntensity: 0.12 }),
      glow('aptitude-screen-display', [-1.5, 1.4, -7.0], [0.8, 0.5, 0.05], 0xa855f7, 1.1, { rot: [-0.35, 0, 0] }),
      ...wallGlass('pane-t1', 'east', 3, 0x34f5a1),
      ...wallGlass('pane-t2', 'north', 3, 0x34f5a1),
      ...wallGlass('pane-t3', 'south', -6.5, 0x34f5a1),
      ...wallGlass('pane-t4', 'west', -6, 0x34f5a1),
      ...notes('testing').props,

      doorPanel(),
      exitStatus(),
    ],

    interactables: [
      backDoor('reception', 'Reception'), // Room 1: back from the Testing area
      {
        id: 'testing-terminal',
        label: 'Testing Room Terminal',
        prompt: 'Access terminal',
        pos: [-3.5, 6.1],
        radius: 2.2,
        indicatorY: 2.2,
        highlight: ['brief-terminal-base'],
        dialogue: 'dlg.testing-brief',
        content: { tag: 'TERMINAL // TESTING', title: 'NOVA', lines: ['The terminal is waiting.'] },
      },
      {
        id: 'lamp-rack',
        label: 'Lamp Rack',
        prompt: 'Study lamps',
        pos: [-9.0, -2],
        radius: 1.9,
        indicatorY: 3.4,
        highlight: ['lamp-plate'],
        setsFlag: 'lamps.seen',
        journal: 'jr.lamp-rack',
        content: {
          tag: 'OBJECT // OBSERVATION',
          title: 'LAMP RACK',
          lines: ['Five lamps are mounted in a column on the left wall. Some are lit and some are dark.', 'They have been left in exactly this state. Remember it.'],
        },
      },
      {
        id: 'switch-panel',
        label: 'Calibration Panel',
        prompt: 'Inspect panel',
        pos: [-9.0, 3.5],
        radius: 2.0,
        indicatorY: 2.1,
        highlight: ['switch-panel-body'],
        setsFlag: 'switch.inspected',
        journal: 'jr.switch-panel',
        puzzle: 'pz.switch-grid',
        content: {
          tag: 'PANEL // CALIBRATION',
          title: 'CALIBRATION PANEL',
          lines: ['Five switches, all off. A plate underneath reads: MATCH THE REFERENCE.'],
        },
        variants: [
          {
            requires: ['puzzle.pz.switch-grid.done'],
            content: { tag: 'PANEL // CALIBRATION', title: 'CALIBRATION PANEL', lines: ['The panel is calibrated. The indicator is steady green.'] },
          },
        ],
      },
      {
        id: 'maintenance-panel',
        label: 'Maintenance Panel',
        prompt: 'Inspect panel',
        pos: [9.3, -3],
        radius: 2.2,
        indicatorY: 2.1,
        highlight: ['maint-panel'],
        setsFlag: 'maint.inspected',
        journal: 'jr.maintenance-panel',
        puzzle: 'pz.maintenance-dials',
        content: {
          tag: 'PANEL // MAINTENANCE',
          title: 'MAINTENANCE PANEL',
          lines: ['A sealed service panel in the right-hand wall, with three rotating rings. Each ring carries four symbols.'],
        },
        variants: [
          {
            requires: ['puzzle.pz.maintenance-dials.done'],
            content: {
              tag: 'PANEL // MAINTENANCE',
              title: 'MAINTENANCE PANEL',
              lines: ['The panel stands open. The compartment inside is empty.'],
            },
          },
        ],
      },
      {
        id: 'floor-hatch',
        label: 'Floor Panel',
        prompt: 'Lift panel',
        pos: [6.5, 4.5],
        radius: 1.7,
        indicatorY: 0.8,
        hidden: true,
        highlight: ['hatch'],
        setsFlag: 'hatch.found',
        journal: 'jr.s05-notebook',
        effects: [{ type: 'slideProp', id: 'hatch', delta: [1.0, 0, 0] }, { type: 'disable' }],
        content: {
          tag: 'OBJECT // OPTIONAL',
          title: 'LOOSE FLOOR PANEL',
          lines: ['One floor panel is not quite flush. Underneath, wrapped in cloth, is a small notebook.', 'Subject 05\u2019s handwriting. You read it quickly.'],
        },
      },
      {
        id: 'tally-wall',
        label: 'Scratched Wall',
        prompt: 'Examine wall',
        pos: [8, 7.0],
        radius: 1.8,
        indicatorY: 2.3,
        highlight: ['tally'],
        setsFlag: 'tally.seen',
        journal: 'jr.tally',
        content: {
          tag: 'OBJECT // OPTIONAL',
          title: 'TALLY MARKS',
          lines: ['Tally marks, scratched into the wall in groups of five.', 'You count forty-seven full groups. The last group has only three lines.'],
        },
      },
      {
        id: 'supply-locker',
        label: 'Supply Locker',
        prompt: 'Try locker',
        pos: [4.5, 6.7],
        radius: 1.6,
        indicatorY: 2.4,
        highlight: ['supply-locker-body', 'supply-locker-door'],
        puzzle: 'pz.days-lock',
        opens: { parts: [{ prop: 'supply-locker-door', hinge: [4.03, 7.22], angle: 1.75 }, { prop: 'locker-light', hinge: [4.03, 7.22], angle: 1.75 }], lockedUntil: 'puzzle.pz.days-lock.done' },
        content: { tag: 'OBJECT // LOCKER', title: 'SUPPLY LOCKER', lines: ['A tall locker with a three-digit lock. The dial is labelled DAYS.'] },
        variants: [{ requires: ['puzzle.pz.days-lock.done'], content: { tag: 'OBJECT // LOCKER', title: 'SUPPLY LOCKER', lines: ['Spare uniforms, all numbered 05. Somebody lived here for a long time.'] } }],
      },
      {
        id: 'memory-station',
        label: 'Memory Station',
        prompt: 'Use station',
        pos: [-3.5, -1.9],
        radius: 1.6,
        indicatorY: 1.6,
        highlight: ['station-0'],
        puzzle: 'pz.memory-station',
        content: { tag: 'STATION // RECALL', title: 'MEMORY STATION', lines: ['A standard recall test. Symbols will light in order.'] },
        variants: [{ requires: ['puzzle.pz.memory-station.done'], content: { tag: 'STATION // RECALL', title: 'MEMORY STATION', lines: ['RECALL: WITHIN EXPECTED RANGE.'] } }],
      },
      {
        id: 'station-monitor',
        label: 'Station Monitor',
        prompt: 'Read monitor',
        pos: [5, -3.9],
        radius: 1.7,
        indicatorY: 1.9,
        highlight: ['station-1-screen'],
        setsFlag: 'station.viewed',
        journal: 'jr.station-pattern',
        content: {
          tag: 'MONITOR // REFERENCE',
          title: 'REFERENCE PATTERN 7',
          lines: ['DISPLAYED MIRRORED, LEFT TO RIGHT.', '\u25A0 \u25A0 \u25A1', '\u25A1 \u25A1 \u25A0', '\u25A1 \u25A0 \u25A1'],
        },
      },
      {
        id: 'test-grid',
        label: 'Test Table',
        prompt: 'Use table',
        pos: [2, 0.2],
        radius: 1.8,
        indicatorY: 1.6,
        highlight: ['test-table-top'],
        puzzle: 'pz.station-pattern',
        content: { tag: 'TABLE // PATTERN', title: 'TEST TABLE', lines: ['Nine tiles are set into the table, all dark.', 'A label: LOAD REFERENCE PATTERN 7.'] },
        variants: [{ requires: ['puzzle.pz.station-pattern.done'], content: { tag: 'TABLE // PATTERN', title: 'TEST TABLE', lines: ['The pattern is accepted and the tiles glow green.'] } }],
      },
      {
        id: 'aptitude-screen',
        label: 'Aptitude Screen',
        prompt: 'Use screen',
        pos: [-1.5, -6.1],
        radius: 1.6,
        indicatorY: 2.2,
        highlight: ['aptitude-screen-base'],
        puzzle: 'pz.number-series',
        content: { tag: 'TERMINAL // APTITUDE', title: 'COGNITIVE BATTERY', lines: ['One question remains unanswered.'] },
        variants: [{ requires: ['puzzle.pz.number-series.done'], content: { tag: 'TERMINAL // APTITUDE', title: 'COGNITIVE BATTERY', lines: ['All questions answered. Results sent to NOVA.'] } }],
      },
      ...notes('testing').interactables,
      doorPanelInteractable('DOOR 02', 'The corridor leads out of the Arrival Wing.', 'room.testing.inspected'),
    ],
  },

  // =========================================================== CHAPTER 2 (data/chapter2/rooms.js)
  ...CH2_ROOMS,
  ...CH3_ROOMS,
};
