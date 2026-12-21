import { VISITOR_LOG } from './journal.js';

/**
 * Room definitions (data-driven). Coordinates are metres; Y is up.
 * Every room is centred on the origin: x in [-w/2, w/2], z in [-d/2, d/2]. A yaw of 0 looks toward -Z ("north").
 * All four rooms share one template: a door in the north wall (opens when the room is inspected) leads
 * to a corridor whose end door opens when the room's mandatory puzzles are solved and leads to the next room.
 *
 * Room fields:
 *   next:      the room the corridor leads to       flagColors: [{ flag, prop, color }] recolour props when a flag is set
 *   door.openFlag: flag that opens the north door   corridor.status: prop recoloured when the room is solved
 *   lock:      { pips, status } props of the final keypad console (exit chamber)
 *
 *   shadow:    { glass, offset } the figure that follows the player behind that glass prop (world/GlassShadow.js);
 *              raises shadow.<room>.seen once the player has had a clear look at it
 *
 * Interactable fields:
 *   hidden:    marker only shows when the player is already in range
 *   variants:  conditional content (first match wins). A variant may also carry `journal`, `setsFlag`, `effects`.
 *   effects:   one-time world reactions (slideProp / hideProp / setPropColor / disable / giveItem), persisted in the save
 *   puzzle:    puzzle id this object starts (a button appears in its panel when the puzzle is available)
 *   dialogue:  conversation id (data/dialogue.js); keys 1-3 pick an answer
 *   uses:      an inventory item consumed by interacting (e.g. the access chip at the exit lock)
 *   journal:   journal entry added the first time the object is examined
 *   sfx:       'recording' plays the tape sound
 */
const glow = (id, pos, size, color, intensity = 1.4, extra = {}) => ({
  id,
  pos,
  size,
  color,
  emissive: color,
  emissiveIntensity: intensity,
  ...extra,
});
const solid = (id, pos, size, color = 0x1b1b2e, extra = {}) => ({ id, pos, size, color, collide: true, blocksCamera: true, ...extra });
const glass = (id, pos, size, extra = {}) => ({
  id,
  pos,
  size,
  color: 0x7ee7ff,
  emissive: 0x22d3ee,
  emissiveIntensity: 0.05,
  opacity: 0.18,
  roughness: 0.05,
  metalness: 0.1,
  collide: true,
  ...extra,
});

const columnProps = (positions) =>
  positions.flatMap(([x, z], i) => [
    solid(`column-${i}`, [x, 2.1, z], [0.8, 4.2, 0.8], 0x15151f),
    glow(`column-ring-${i}`, [x, 1.0, z], [0.88, 0.06, 0.88], 0xff2bd6, 1.6),
    glow(`column-ring-top-${i}`, [x, 3.4, z], [0.88, 0.06, 0.88], 0xa855f7, 1.6),
  ]);

const doorPanel = (x = -5.2) => glow('door-panel', [x, 1.4, -7.95], [0.5, 0.8, 0.06], 0xff3b6b, 1.2);
const doorPanelInteractable = (title, after, inspectedFlag, x = -5.2) => ({
  id: 'door-panel',
  label: 'Door Control',
  prompt: 'Check door control',
  pos: [x, -7.6],
  radius: 2.2,
  indicatorY: 2.1,
  highlight: ['door-panel'],
  content: {
    tag: `PANEL // ${title}`,
    title: `${title} \u2014 LOCKED`,
    lines: ['Room inspection: {done} of {total} items complete.', 'The door will release automatically when the inspection is complete.'],
  },
  variants: [
    {
      requires: [inspectedFlag],
      content: { tag: `PANEL // ${title}`, title: `${title} \u2014 UNLOCKED`, lines: ['Inspection complete.', after] },
    },
  ],
});
const entryFrame = () => glow('entry-frame', [0, 1.4, 7.93], [2.4, 2.8, 0.05], 0x22d3ee, 0.22, { color: 0x14141f });
const exitStatus = () => glow('exit-status', [-7, 2.9, -14.36], [1.2, 0.08, 0.05], 0xff3b6b, 1.4);
const SPAWN_NEXT = { x: 0, z: 6.2, yaw: 0 };
const CORRIDOR = (label, next) => ({
  depth: 6,
  height: 3.2,
  label,
  exit: { width: 1.8, height: 2.6 },
  status: 'exit-status',
  next,
});
const terminalProps = (id, x, z, color = 0x22d3ee) => [
  solid(`${id}-base`, [x, 0.55, z], [0.9, 1.1, 0.6], 0x1a1a2c, { emissive: color, emissiveIntensity: 0.12 }),
  glow(`${id}-screen`, [x, 1.4, z - 0.12], [0.8, 0.5, 0.05], color, 1.1, { rot: [0.35, 0, 0] }),
];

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
    door: { id: 'door-01', x: -7, width: 2.4, height: 2.9, panelProp: 'door-panel', openFlag: 'room.reception.inspected' },
    corridor: CORRIDOR(['TESTING ROOM', 'AREA CLEARANCE REQUIRED'], 'testing'),
    shadow: { glass: 'glass-partition', offset: 0.15 },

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

      glass('glass-partition', [-4.5, 1.5, -1], [0.1, 3, 6]),
      glow('glass-frame-top', [-4.5, 3.05, -1], [0.2, 0.1, 6.1], 0x22d3ee, 1.0),
      glow('glass-etch', [-4.43, 1.6, -1.4], [0.01, 0.7, 1.8], 0xff2bd6, 0.25, { opacity: 0.35 }),

      // Waiting bench: a seat on legs, so the floor underneath is visible. The invisible block is its collider.
      { id: 'bench-seat', pos: [4, 0.45, 4.5], size: [3, 0.1, 0.8], color: 0x20203a },
      { id: 'bench-leg-a', pos: [2.7, 0.2, 4.5], size: [0.12, 0.4, 0.7], color: 0x20203a },
      { id: 'bench-leg-b', pos: [5.3, 0.2, 4.5], size: [0.12, 0.4, 0.7], color: 0x20203a },
      { id: 'bench-block', pos: [4, 0.25, 4.5], size: [3, 0.5, 0.8], collide: true, invisible: true },
      glow('chip', [4.7, 0.035, 4.35], [0.28, 0.03, 0.18], 0x22d3ee, 0.35, { metalness: 0.8 }),
      glow('chip-glow', [4.7, 0.012, 4.35], [0.1, 0.01, 0.1], 0x22d3ee, 0.5, {
        shape: 'cylinder',
        radius: 0.4,
        height: 0.01,
        opacity: 0.25,
      }),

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
            'Begin by inspecting this room. Four items need your attention.',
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
              lines: ['Inspection complete. Door 01 is unlocked.', 'The corridor exit activates once the pod counter is calibrated.'],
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
        effects: [
          { type: 'slideProp', id: 'desk-drawer', delta: [0, 0, 0.32] },
          { type: 'slideProp', id: 'desk-handle', delta: [0, 0, 0.32] },
        ],
        content: { tag: 'DOCUMENT // VISITOR LOG', title: 'VISITOR LOG', lines: VISITOR_LOG },
      },
      {
        id: 'bench-chip',
        label: 'Waiting Bench',
        prompt: 'Look under bench',
        pos: [4, 4.5],
        radius: 2.0,
        indicatorY: 0.9,
        hidden: true,
        highlight: ['chip', 'chip-glow'],
        setsFlag: 'chip.found',
        journal: 'jr.chip',
        effects: [
          { type: 'giveItem', id: 'item.chip-s06' },
          { type: 'hideProp', id: 'chip' },
          { type: 'hideProp', id: 'chip-glow' },
          { type: 'disable' },
        ],
        content: {
          tag: 'OBJECT // ACCESS CHIP',
          title: 'ACCESS CHIP S-06',
          lines: [
            'A thin access chip, worn smooth. Etched on the back: S-06.',
            'It was hidden here on purpose. Whoever left it wanted a later subject to find it.',
            'You take the chip.',
          ],
        },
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
    next: 'observation',
    inspectedMessage: 'Door 02 is now unlocked. The Observation Room is next.',
    flagColors: [{ flag: 'dlg.testing-brief.done', prop: 'brief-terminal-screen', color: 0x34f5a1 }],
    door: { id: 'door-02', x: -7, width: 2.4, height: 2.9, panelProp: 'door-panel', openFlag: 'room.testing.inspected' },
    corridor: CORRIDOR(['OBSERVATION ROOM', 'AREA CLEARANCE REQUIRED'], 'observation'),

    props: [
      entryFrame(),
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

      doorPanel(),
      exitStatus(),
    ],

    interactables: [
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
          lines: ['Five lamps are mounted in a column on the west wall. Some are lit and some are dark.', 'They have been left in exactly this state. Remember it.'],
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
          lines: ['A sealed service panel in the east wall, with three rotating rings. Each ring carries four symbols.'],
        },
        variants: [
          {
            requires: ['puzzle.pz.maintenance-dials.done'],
            content: {
              tag: 'PANEL // MAINTENANCE',
              title: 'MAINTENANCE PANEL',
              lines: ['The panel stands open. The compartment inside is empty now.'],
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
          lines: ['Hundreds of tally marks, in groups of five, scratched into the wall.', 'The last group has only three lines.'],
        },
      },
      doorPanelInteractable('DOOR 02', 'Proceed to the Observation Room.', 'room.testing.inspected'),
    ],
  },

  // =========================================================== AREA 3: OBSERVATION ROOM
  observation: {
    id: 'observation',
    name: 'OBSERVATION ROOM',
    size: { w: 20, d: 16, h: 4.2 },
    spawn: SPAWN_NEXT,
    neon: { north: 0x22d3ee, south: 0xa855f7, east: 0xff3b6b, west: 0xffa63d },
    next: 'exit',
    inspectedMessage: 'Door 03 is now unlocked. The Exit Chamber is next.',
    flagColors: [{ flag: 'records.read', prop: 'records-console-screen', color: 0x34f5a1 }],
    door: { id: 'door-03', x: -7, width: 2.4, height: 2.9, panelProp: 'door-panel', openFlag: 'room.observation.inspected' },
    corridor: CORRIDOR(['EXIT CHAMBER', 'FINAL AUTHORIZATION'], 'exit'),
    shadow: { glass: 'cell-glass', offset: 0.5 },

    props: [
      entryFrame(),
      // East: observation cells behind glass
      glass('cell-glass', [6.5, 1.5, 0], [0.1, 3, 12]),
      glow('cell-frame-top', [6.5, 3.05, 0], [0.2, 0.1, 12.1], 0xff3b6b, 1.0),
      ...[-4, 0, 4].flatMap((z, i) => [
        { id: `cell-bed-${i}`, pos: [8.8, 0.3, z], size: [1.8, 0.5, 1.0], color: 0x20203a },
        glow(`cell-plate-${i}`, [6.38, 2.3, z], [0.04, 0.25, 0.6], 0xff3b6b, 1.2),
      ]),
      { id: 'cell-cup', pos: [8.2, 0.62, -4.3], size: [0.12, 0.14, 0.12], color: 0xdddddd },
      // West: records console and the files
      solid('records-console-base', [-6, 0.55, 2], [0.9, 1.1, 1.0], 0x1a1a2c, { emissive: 0x22d3ee, emissiveIntensity: 0.12 }),
      glow('records-console-screen', [-5.52, 1.4, 2], [0.05, 0.5, 0.8], 0x22d3ee, 1.1, { rot: [0, 0, 0.35] }),
      solid('cabinet-a', [-9.4, 1.0, -4.5], [0.8, 2, 1.0], 0x20203a),
      solid('cabinet-b', [-9.4, 1.0, -2.6], [0.8, 2, 1.0], 0x20203a),
      glow('cabinet-a-label', [-8.98, 1.6, -4.5], [0.03, 0.2, 0.5], 0xffa63d, 0.8),
      glow('cabinet-b-label', [-8.98, 1.6, -2.6], [0.03, 0.2, 0.5], 0xffa63d, 0.8),
      // North: recording lectern and the locked archive cabinet
      solid('lectern', [-1, 0.55, -5.8], [0.8, 1.1, 0.6], 0x1a1a2c),
      glow('lectern-deck', [-1, 1.15, -5.7], [0.5, 0.08, 0.3], 0xa855f7, 1.0),
      solid('archive-cabinet', [4, 1.0, -7.4], [1.4, 2, 0.8], 0x2a1020, { emissive: 0xff3b6b, emissiveIntensity: 0.25 }),
      glow('archive-lock', [4, 1.2, -6.98], [0.2, 0.2, 0.04], 0xff3b6b, 1.4),
      // South: intercom and a bench with a tape recorder
      glow('intercom-panel', [-8, 1.5, 7.93], [0.6, 0.8, 0.04], 0x22d3ee, 0.8),
      { id: 'bench-obs', pos: [3, 0.25, 6.5], size: [2.6, 0.5, 0.7], color: 0x20203a, collide: true },
      glow('recorder-s03', [3.2, 0.56, 6.5], [0.3, 0.1, 0.2], 0xa855f7, 1.0),

      doorPanel(),
      exitStatus(),
    ],

    interactables: [
      {
        id: 'cells',
        label: 'Observation Cells',
        prompt: 'Look through the glass',
        pos: [5.6, 0],
        radius: 3.2,
        indicatorY: 2.6,
        highlight: ['cell-plate-0', 'cell-plate-1', 'cell-plate-2'],
        setsFlag: 'cells.seen',
        journal: 'jr.cells',
        content: {
          tag: 'OBSERVATION // CELLS',
          title: 'THREE EMPTY CELLS',
          lines: [
            'Three glass cells line the east wall. Nameplates: SUBJECT 03, SUBJECT 04, SUBJECT 06.',
            'The cells are empty but lived in. The beds are made and a cup stands beside one of them.',
            'Other people were here. Not long ago.',
          ],
        },
      },
      {
        id: 'records-console',
        label: 'Records Console',
        prompt: 'Use console',
        pos: [-4.8, 2],
        radius: 2.2,
        indicatorY: 2.2,
        highlight: ['records-console-base'],
        setsFlag: 'records.read',
        journal: 'jr.records-console',
        puzzle: 'pz.timeline-order',
        content: {
          tag: 'CONSOLE // RECORDS',
          title: 'ARCHIVE CONSOLE',
          lines: ['The console holds check-in times for previous subjects but will not sort them.', 'It asks the operator to confirm the order of arrival.'],
        },
        variants: [
          {
            requires: ['puzzle.pz.timeline-order.done'],
            content: { tag: 'CONSOLE // RECORDS', title: 'ARCHIVE CONSOLE', lines: ['Records verified. The sequence has been accepted.'] },
          },
        ],
      },
      {
        id: 'rec-processing',
        label: 'Tape Lectern',
        prompt: 'Play recording',
        pos: [-1, -5.0],
        radius: 2.0,
        indicatorY: 1.8,
        highlight: ['lectern', 'lectern-deck'],
        setsFlag: 'rec.processing.heard',
        journal: 'jr.rec-processing',
        sfx: 'recording',
        content: {
          tag: 'RECORDING // PROCESSING',
          title: 'PROCESSING SEQUENCE',
          lines: [
            'A tape loop plays, in a clipped, professional voice:',
            '"Standard processing sequence. One: ADMISSION. Two: CALIBRATION. Three: MAINTENANCE. Four: VERIFICATION. Five: RETRIEVAL."',
            '"Authorization codes are entered in processing order. Repeat: in processing order."',
          ],
        },
      },
      {
        id: 'file-s04',
        label: 'Filing Cabinet',
        prompt: 'Open file',
        pos: [-8.3, -4.5],
        radius: 1.3,
        indicatorY: 2.4,
        highlight: ['cabinet-a'],
        setsFlag: 's04.read',
        journal: 'jr.s04-file',
        content: {
          tag: 'DOCUMENT // OPTIONAL',
          title: 'FILE \u2014 SUBJECT 04',
          lines: ['STATUS: WITHDRAWN. Reason: repeated recall of a prior cycle.', 'NOVA note: "Resolved by standard procedure."', 'There is no record of Subject 04 leaving the building.'],
        },
      },
      {
        id: 'file-s06',
        label: 'Filing Cabinet',
        prompt: 'Open file',
        pos: [-8.3, -2.6],
        radius: 1.3,
        indicatorY: 2.4,
        highlight: ['cabinet-b'],
        setsFlag: 's06.read',
        journal: 'jr.s06-file',
        content: {
          tag: 'DOCUMENT // OPTIONAL',
          title: 'FILE \u2014 SUBJECT 06',
          lines: [
            'STATUS: RELEASED. Access chip S-06 was issued on arrival.',
            'A margin note, handwritten: "Released? I hid the chip under the bench so someone could follow me. \u2014 S."',
          ],
        },
      },
      {
        id: 'archive-cabinet',
        label: 'Archive Cabinet',
        prompt: 'Examine cabinet',
        pos: [4, -6.5],
        radius: 2.0,
        indicatorY: 2.5,
        highlight: ['archive-cabinet', 'archive-lock'],
        uses: { item: 'item.service-key', flag: 'archive.unlocked', message: 'The Service Key turns. The archive cabinet unlocks.' },
        content: {
          tag: 'CABINET // RESTRICTED',
          title: 'ARCHIVE CABINET',
          lines: ['A heavy cabinet with a red lock. A stencil reads: RESTRICTED \u2014 CLEARANCE REQUIRED.', 'The keyhole looks like it takes a maintenance key.'],
        },
        variants: [
          {
            requires: ['archive.unlocked'],
            journal: 'jr.restricted-memo',
            setsFlag: 'archive.opened',
            effects: [{ type: 'setPropColor', id: 'archive-lock', color: 0x34f5a1 }],
            content: {
              tag: 'DOCUMENT // RESTRICTED',
              title: 'TERMINATION MEMO',
              lines: [
                'GENESIS CORPORATION // INTERNAL // RESTRICTED',
                'The cognitive evaluation programme is terminated. All subjects are to be released and all records sealed.',
                'Subject 07: do not archive. Do not release. Await further instruction. NOVA is to continue the evaluation without disclosure.',
              ],
            },
          },
        ],
      },
      {
        id: 'recorder-s03',
        label: 'Tape Recorder',
        prompt: 'Play tape',
        pos: [3.2, 5.7],
        radius: 1.7,
        indicatorY: 1.2,
        hidden: true,
        highlight: ['recorder-s03'],
        setsFlag: 'rec.s03.heard',
        journal: 'jr.rec-s03',
        sfx: 'recording',
        content: {
          tag: 'RECORDING // OPTIONAL',
          title: 'SUBJECT 03',
          lines: [
            'A shaky voice, very close to the microphone:',
            '"This is Subject 03. If you are Subject 07, do not trust the green lights. They turn green when you stop asking questions."',
            'The tape ends with the sound of a door.',
          ],
        },
      },
      {
        id: 'intercom',
        label: 'Intercom',
        prompt: 'Use intercom',
        pos: [-8, 7.0],
        radius: 1.8,
        indicatorY: 2.2,
        highlight: ['intercom-panel'],
        dialogue: 'dlg.observation-intercom',
        content: { tag: 'INTERCOM // NOVA', title: 'NOVA', lines: ['The intercom crackles.'] },
      },
      doorPanelInteractable('DOOR 03', 'Proceed to the Exit Chamber.', 'room.observation.inspected'),
    ],
  },

  // =========================================================== AREA 4: EXIT CHAMBER
  exit: {
    id: 'exit',
    name: 'EXIT CHAMBER',
    size: { w: 20, d: 16, h: 4.2 },
    spawn: SPAWN_NEXT,
    neon: { north: 0xf2f2ff, south: 0xff2bd6, east: 0xa855f7, west: 0x22d3ee },
    next: null,
    flagColors: [],
    door: { id: 'door-final', x: -7, width: 2.4, height: 2.9, panelProp: 'door-panel', openFlag: 'exit.unlocked' },
    corridor: CORRIDOR(['EXIT', 'AUTHORIZED'], null),
    lock: { pips: ['lock-pip-0', 'lock-pip-1', 'lock-pip-2', 'lock-pip-3', 'lock-pip-4'], status: 'lock-status' },

    props: [
      entryFrame(),
      // Central lock console
      solid('lock-console', [0, 0.6, -2], [1.2, 1.2, 0.9], 0x1a1a2c, { emissive: 0x22d3ee, emissiveIntensity: 0.15 }),
      glow('lock-status', [0, 1.28, -1.52], [0.9, 0.08, 0.04], 0xff3b6b, 1.4),
      ...[0, 1, 2, 3, 4].map((i) => glow(`lock-pip-${i}`, [-0.4 + i * 0.2, 0.95, -1.52], [0.12, 0.12, 0.04], 0x3a2a55, 0.9)),
      glow('lock-ring', [0, 0.04, -2], [2.4, 0.04, 2.4], 0xa855f7, 0.8),
      // NOVA terminal and the wall of names
      ...terminalProps('chamber-terminal', -6, 7.2, 0xffffff),
      glow('names-wall', [-9.92, 1.8, -2], [0.05, 2.2, 4], 0xffffff, 0.2, { color: 0x14141f }),
      ...columnProps([
        [-7, -3],
        [7, -3],
      ]),
      doorPanel(),
      exitStatus(),
    ],

    interactables: [
      {
        id: 'exit-lock',
        label: 'Exit Lock',
        prompt: 'Use exit lock',
        pos: [0, -0.6],
        radius: 1.9,
        indicatorY: 2.2,
        highlight: ['lock-console'],
        journal: 'jr.exit-lock',
        puzzle: 'pz.exit-lock',
        uses: { item: 'item.chip-s06', flag: 'exit.powered', message: 'You insert Access Chip S-06. The lock powers on.' },
        content: {
          tag: 'LOCK // EXIT',
          title: 'EXIT LOCK \u2014 OFFLINE',
          lines: ['A five-digit authorization lock. The display is dark.', 'There is a slot for an access chip.', 'A line is etched beside the keypad: "In order of processing."'],
        },
        variants: [
          {
            requires: ['exit.unlocked'],
            content: { tag: 'LOCK // EXIT', title: 'EXIT LOCK \u2014 OPEN', lines: ['Authorization accepted.'] },
          },
          {
            requires: ['exit.powered', 'code.complete'],
            content: {
              tag: 'LOCK // EXIT',
              title: 'EXIT LOCK \u2014 READY',
              lines: ['All {digitTotal} authorization digits are on record.', 'Enter the code in the correct order.', 'Processing order \u2014 the Observation Room recording described it.'],
            },
          },
          {
            requires: ['exit.powered'],
            content: {
              tag: 'LOCK // EXIT',
              title: 'EXIT LOCK \u2014 AWAITING DIGITS',
              lines: ['The lock has power and is waiting for authorization digits.', '{digits} of {digitTotal} digits are on record.', 'Digits are entered in processing order.'],
            },
          },
        ],
      },
      {
        id: 'chamber-terminal',
        label: 'Chamber Terminal',
        prompt: 'Access terminal',
        pos: [-6, 6.1],
        radius: 2.2,
        indicatorY: 2.2,
        highlight: ['chamber-terminal-base'],
        dialogue: 'dlg.exit-final',
        content: { tag: 'TERMINAL // EXIT', title: 'NOVA', lines: ['The terminal is waiting.'] },
      },
      {
        id: 'names-wall',
        label: 'Wall of Names',
        prompt: 'Read names',
        pos: [-9.0, -2],
        radius: 2.4,
        indicatorY: 3.2,
        highlight: ['names-wall'],
        setsFlag: 'names.seen',
        journal: 'jr.names-wall',
        content: {
          tag: 'OBJECT // OPTIONAL',
          title: 'WALL OF NAMES',
          lines: [
            'Names are etched into the wall: SUBJECT 01 to SUBJECT 06. Then a last line, still unfinished: SUBJECT 07 \u2014',
            'Beside it, in different handwriting: "you are not the first to reach this door."',
          ],
        },
      },
      doorPanelInteractable('FINAL DOOR', 'The exit is open.', 'exit.unlocked'),
    ],
  },
};
