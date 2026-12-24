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
const doorPanelInteractable = (title, after, inspectedFlag, x = -5.2) => {
  const room = /^room\.(\w+)\.inspected$/.exec(inspectedFlag)?.[1]; // the final door has no next room
  return {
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
    lines: ['Room inspection: {done} of {total} items checked.', 'The door will release automatically once every item has been checked.'],
  },
  // "Inspection complete" only when every task of the room is done AND the corridor exit to the next room has opened
  variants: [
    ...(room ? [{
      requires: [`room.${room}.solved`, `room.${room}.exitOpen`],
      content: { tag: `PANEL // ${title}`, title: `${title} \u2014 INSPECTION COMPLETE`, lines: ['Inspection complete. Every task in this room is done.', 'The corridor exit is open.', after] },
    }] : []),
    {
      requires: [inspectedFlag],
      content: {
        tag: `PANEL // ${title}`,
        title: `${title} \u2014 UNLOCKED`,
        lines: ['Door released. Room tasks still open: {left}.', 'Inspection is not complete until every task is done and the corridor exit has opened.'],
      },
    },
  ],
  };
};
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

/**
 * A glass pane on a wall (wall: north | south | east | west, `at`: where along it). The figure appears in these panes,
 * one at a time (world/GlassShadow.js). Returns the glass and its thin glowing frame.
 */
const wallGlass = (id, wall, at, color = 0x22d3ee) => {
  const ns = wall === 'north' || wall === 'south';
  const w = ns ? (wall === 'north' ? -7.92 : 7.92) : wall === 'west' ? -9.92 : 9.92;
  const pos = (y) => (ns ? [at, y, w] : [w, y, at]);
  const size = (h, t) => (ns ? [1.5, h, t] : [t, h, 1.5]);
  return [
    { ...glass(id, pos(1.5), size(2.4, 0.05), { collide: false, opacity: 0.28, emissiveIntensity: 0.12 }), wall, shadowOffset: 0.04 },
    glow(`${id}-frame-top`, pos(2.73), size(0.05, 0.07), color, 1.2),
    glow(`${id}-frame-bottom`, pos(0.27), size(0.05, 0.07), color, 1.2),
  ];
};

/**
 * Something Subject 04 left behind. It only appears once the player chose to stay in the room at the one-way door
 * (flag stay.<room>), and goes into the inventory for Chapter 2.
 * Nothing lies on the floor in plain sight: each thing is hidden in a special place, like the vent note. A plain
 * cover is always there (a loose wall tile, a hatch, a small cabinet, a box behind furniture, a floor tile); once the
 * player stays, a faint "04" scratch glows on it, and opening it moves the cover and gives the item.
 *
 * spot: { cover: [pos, size], open: delta the cover moves by, mark: pos of the "04" scratch, at: [x, z] where the
 *         player stands, y: marker height, prompt, find: the first line (what the player does to find it) }
 */
const WALLS = {
  north: { in: [0, 1], fixed: (at, y) => [at, y, -7.9], size: (w, h) => [w, h, 0.05], along: [1, 0] },
  south: { in: [0, -1], fixed: (at, y) => [at, y, 7.9], size: (w, h) => [w, h, 0.05], along: [1, 0] },
  west: { in: [1, 0], fixed: (at, y) => [-9.9, y, at], size: (w, h) => [0.05, h, w], along: [0, 1] },
  east: { in: [-1, 0], fixed: (at, y) => [9.9, y, at], size: (w, h) => [0.05, h, w], along: [0, 1] },
};
/** A loose part of a wall. `open`: 'out' (pulled into the room), 'side' (slid along the wall) or 'down' (it drops). */
const wallSpot = (wall, at, y, w, h, open, prompt, find) => {
  const W = WALLS[wall];
  const [cx, , cz] = W.fixed(at, y);
  const [ix, iz] = W.in;
  const [ax, az] = W.along;
  const delta = open === 'side' ? [ax * (w + 0.05), 0, az * (w + 0.05)] : open === 'down' ? [ix * 0.12, -Math.min(y - 0.05, h), iz * 0.12] : [ix * 0.3, 0, iz * 0.3];
  return {
    cover: [[cx, y, cz], W.size(w, h)],
    open: delta,
    mark: [cx + ix * 0.035, y + h * 0.25, cz + iz * 0.035],
    markSize: W.size(0.12, 0.05),
    at: [cx + ix * 0.95, cz + iz * 0.95],
    y: y + 0.7,
    prompt,
    find,
  };
};
const s6Note = (n, room, spot, item, label, lines) => ({
  props: [
    { id: `s6-cover-${n}`, pos: spot.cover[0], size: spot.cover[1], color: 0x2a2a44, emissive: 0x8888aa, emissiveIntensity: 0.08 },
    glow(`s6-note-${n}`, spot.mark, spot.markSize ?? [0.12, 0.02, 0.12], 0xffc857, 0.7, { appearsWith: `stay.${room}` }),
  ],
  interactable: {
    id: `s6-note-${n}`,
    label,
    prompt: spot.prompt,
    pos: spot.at,
    radius: 1.4,
    indicatorY: spot.y,
    hidden: true,
    appearsWith: `stay.${room}`,
    highlight: [`s6-cover-${n}`],
    setsFlag: `s6.note.${n}`,
    effects: [{ type: 'slideProp', id: `s6-cover-${n}`, delta: spot.open }, { type: 'giveItem', id: item }, { type: 'hideProp', id: `s6-note-${n}` }, { type: 'disable' }],
    content: { tag: 'SUBJECT 04 // LEFT BEHIND', title: label.toUpperCase(), lines: [spot.find, ...lines, 'You keep it. It may matter later.'] },
  },
});
const NOTES = {
  reception: [
    s6Note(1, 'reception', wallSpot('south', 8.0, 0.3, 0.6, 0.35, 'out', 'Pull out the loose skirting tile', 'A skirting tile in the corner is loose, with "04" scratched into it. Behind it, folded small:'), 'item.s6-photo', 'Torn photograph', ['A photograph, torn in half.', 'Two people in front of this building. One face is scratched out. The other looks like you.']),
    s6Note(2, 'reception', wallSpot('north', 2.0, 0.4, 0.5, 0.4, 'side', 'Slide open the service hatch', 'Behind the long desk, a small service hatch slides aside. Someone wedged a paper inside:'), 'item.s6-map-b1', 'Map fragment', ['A hand-drawn map of a level under this one, marked B1.', 'Most of it is missing.']),
    s6Note(3, 'reception', wallSpot('west', -2.0, 1.0, 0.4, 0.4, 'out', 'Pry the cracked wall tile', 'A cracked wall tile comes away in your hand. In the hollow behind it:'), 'item.s6-wristband', 'Cut wristband', ['A patient wristband, cut open: SUBJECT 04 \u2014 CYCLE 3.']),
  ],
  testing: [
    s6Note(4, 'testing', wallSpot('south', -8.6, 0.2, 0.7, 0.25, 'out', 'Lift away the loose baseboard', 'In the corner, a length of baseboard is only pressed into place. Rolled up behind it:'), 'item.s6-map-b2', 'Map fragment', ['Another piece of the hand-drawn map. This one is marked B2.', 'An arrow points at a wall and says: "door".']),
    s6Note(5, 'testing', wallSpot('east', 0.5, 1.2, 0.4, 0.5, 'side', 'Open the small wall cabinet', 'A first-aid cabinet set into the wall. Empty, except for a strip of foil taped to the back:'), 'item.s6-capsules', 'Unmarked capsules', ['Three blue capsules in foil.', 'On the back, in the same handwriting: "Do not take them. This is how they make you forget."']),
    s6Note(6, 'testing', wallSpot('north', 6.5, 0.6, 0.5, 0.4, 'down', 'Loosen the panel with the missing screw', 'One wall panel is missing a screw. It swings down, and something drops out:'), 'item.s6-keycard-half', 'Half a keycard', ['Half of a keycard, snapped clean. The other half is somewhere else.']),
  ],
  observation: [
    s6Note(7, 'observation', wallSpot('west', 0.2, 0.6, 0.45, 0.45, 'out', 'Pull out the loose wall tile', 'Between the file cabinets and the console, a wall tile is loose. Folded behind it:'), 'item.s6-map-b3', 'Map fragment', ['The last piece of the map: B3. The three pieces fit together.', 'At the bottom, circled twice: "ME".']),
    s6Note(8, 'observation', { cover: [[4.82, 0.2, -7.55], [0.2, 0.26, 0.3]], open: [0.4, 0, 0.35], mark: [4.93, 0.37, -7.55], markSize: [0.1, 0.02, 0.1], at: [5.5, -6.8], y: 0.9, prompt: 'Reach behind the archive cabinet', find: 'Behind the archive cabinet, a small box is stuck to the wall with tape. Inside:' }, 'item.s6-recorder', 'Pocket recorder', ['A pocket recorder with a dead battery.', 'A label on it: "FOR 07. PLAY WHEN YOU ARE OUTSIDE."']),
    s6Note(9, 'observation', { cover: [[-8.8, 0.025, -7.0], [0.6, 0.04, 0.6]], open: [0, 0.05, 0.62], mark: [-8.8, 0.05, -7.0], markSize: [0.14, 0.01, 0.06], at: [-8.6, -6.0], y: 0.8, prompt: 'Lift the loose floor tile', find: 'A floor tile in the corner rocks under your foot. You lift it. Underneath, wrapped in plastic:' }, 'item.s6-letter', 'Sealed letter', ['An envelope: "To 07, from 04." It is sealed.', 'Not yet, says a note on the back.']),
  ],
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
    door: { id: 'door-01', x: -7, width: 2.4, height: 2.9, panelProp: 'door-panel', openFlag: 'room.reception.inspected' },
    corridor: CORRIDOR(['TESTING ROOM', 'AREA CLEARANCE REQUIRED'], 'testing'),
    shadow: { glass: ['glass-partition', 'pane-r1', 'pane-r2', 'pane-r3', 'pane-r4'] },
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
      glow('chip', [4.7, 0.035, 4.35], [0.28, 0.03, 0.18], 0x22d3ee, 0.35, { metalness: 0.8 }),
      glow('chip-glow', [4.7, 0.012, 4.35], [0.1, 0.01, 0.1], 0x22d3ee, 0.5, {
        shape: 'cylinder',
        radius: 0.4,
        height: 0.01,
        opacity: 0.25,
      }),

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
          title: 'ACCESS CHIP S-04',
          lines: [
            'A thin access chip, worn smooth. Etched on the back: S-04.',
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
    next: 'observation',
    inspectedMessage: 'Door 02 is now unlocked. The Observation Room is next.',
    flagColors: [{ flag: 'dlg.testing-brief.done', prop: 'brief-terminal-screen', color: 0x34f5a1 }],
    door: { id: 'door-02', x: -7, width: 2.4, height: 2.9, panelProp: 'door-panel', openFlag: 'room.testing.inspected' },
    corridor: CORRIDOR(['OBSERVATION ROOM', 'AREA CLEARANCE REQUIRED'], 'observation'),
    shadow: { glass: ['pane-t1', 'pane-t2', 'pane-t3', 'pane-t4'] },
    // Subject 04, whispering from the glass: hints for this room
    whispers: [
      'The lamps remember. Read them from the top.',
      'I counted my days on the wall. Count all of them.',
      'The monitor lies about left and right. Mirror it.',
      'Two, three, five, nine. Each step doubles.',
      'Do not trust the voice in the terminals.',
    ],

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

      // More tests: the supply locker, the memory station, the station monitor and the aptitude screen
      solid('supply-locker-body', [4.5, 1.0, 7.55], [1.0, 2.0, 0.6], 0x20203a),
      glow('locker-light', [4.5, 1.6, 7.23], [0.3, 0.12, 0.04], 0xff3b6b, 1.2),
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
        highlight: ['supply-locker-body'],
        puzzle: 'pz.days-lock',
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
          lines: ['DISPLAYED MIRRORED, LEFT TO RIGHT.', '\u25A0 \u25A0 \u25A1 \u25A1', '\u25A1 \u25A0 \u25A1 \u25A0', '\u25A0 \u25A1 \u25A1 \u25A1', '\u25A1 \u25A1 \u25A0 \u25A0'],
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
        content: { tag: 'TABLE // PATTERN', title: 'TEST TABLE', lines: ['Sixteen tiles are set into the table, all dark.', 'A label: LOAD REFERENCE PATTERN 7.'] },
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
    shadow: { glass: ['cell-glass', 'pane-o1', 'pane-o2', 'pane-o3'] },
    whispers: [
      'I left you a note in the vent. Low, by the door.',
      'Read the files. Mine says I was withdrawn. I never left.',
      'Never two pink dots in a row.',
      'From the door to the entrance. Our numbers.',
      'She watches the cells. Let her think you are calm.',
    ],

    props: [
      entryFrame(),
      // East: observation cells behind glass
      { ...glass('cell-glass', [6.5, 1.5, 0], [0.1, 3, 12]), shadowOffset: 0.5 },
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

      // More to solve: the circuit table, camera feeds, a vent, the vitals monitor, a signal console, the audit and the cell control
      solid('dot-table', [0.5, 0.5, 2.0], [2.0, 1.0, 1.2]),
      glow('dot-table-top', [0.5, 1.03, 2.0], [2.05, 0.04, 1.25], 0xff2bd6, 1.0),
      glow('camera-panel-body', [-9.9, 1.4, 5.2], [0.1, 0.8, 1.0], 0xff2bd6, 0.5),
      glow('vent-grille', [-5.5, 0.35, 7.93], [0.8, 0.35, 0.05], 0x8888aa, 0.12, { color: 0x2a2a44 }),
      solid('vitals-base', [5.7, 0.55, 4.8], [0.6, 1.1, 0.6], 0x1a1a2c),
      glow('vitals-screen', [5.38, 1.35, 4.8], [0.05, 0.45, 0.55], 0xff3b6b, 1.0),
      solid('signal-base', [-3.6, 0.55, -7.3], [0.8, 1.1, 0.5], 0x1a1a2c),
      glow('signal-screen', [-3.6, 1.3, -7.02], [0.6, 0.4, 0.05], 0xa855f7, 1.0),
      glow('audit-panel', [1.8, 1.4, -7.93], [0.5, 0.6, 0.05], 0xffa63d, 1.0),
      glow('cell-control-body', [5.5, 1.4, 7.93], [0.5, 0.6, 0.05], 0xff3b6b, 1.0),
      ...wallGlass('pane-o1', 'north', -1, 0xff3b6b),
      ...wallGlass('pane-o2', 'south', -3.5, 0xff3b6b),
      ...wallGlass('pane-o3', 'west', -6.5, 0xff3b6b),
      ...notes('observation').props,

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
            'Three glass cells line the right-hand wall. From the door end to the entrance end, the nameplates read: SUBJECT 03, SUBJECT 04, SUBJECT 06.',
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
          lines: [
            'STATUS: WITHDRAWN. Reason: repeated recall of a prior cycle. Access chip S-04 issued on arrival, never returned.',
            'NOVA note: "Resolved by standard procedure."',
            'There is no record of Subject 04 leaving the building.',
            'A margin note, handwritten: "Withdrawn? I never left. I hid my chip under the bench so someone could follow me. \u2014 04"',
          ],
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
          lines: ['STATUS: RELEASED. Evaluation completed on schedule.', 'Exit interview: complete. Personal effects: returned.'],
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
      {
        id: 'dot-table',
        label: 'Circuit Table',
        prompt: 'Examine table',
        pos: [0.5, 3.1],
        radius: 1.7,
        indicatorY: 1.6,
        highlight: ['dot-table-top'],
        puzzle: 'pz.dots',
        content: { tag: 'TABLE // CIRCUIT', title: 'CIRCUIT BOARD', lines: ['Sixteen contacts are set into the table, some of them pink.', 'A card beside them lists the rules for closing the circuit.'] },
        variants: [{ requires: ['puzzle.pz.dots.done'], content: { tag: 'TABLE // CIRCUIT', title: 'CIRCUIT BOARD', lines: ['The circuit is closed. One word glows under the glass: AGAIN.'] } }],
      },
      {
        id: 'camera-panel',
        label: 'Camera Panel',
        prompt: 'Use panel',
        pos: [-9.0, 5.2],
        radius: 1.7,
        indicatorY: 2.2,
        highlight: ['camera-panel-body'],
        puzzle: 'pz.camera-feeds',
        content: { tag: 'PANEL // CAMERAS', title: 'CAMERA FEEDS', lines: ['Five switches, one per camera feed. All of them are off.'] },
        variants: [{ requires: ['puzzle.pz.camera-feeds.done'], content: { tag: 'PANEL // CAMERAS', title: 'CAMERA FEEDS', lines: ['The cells are being watched again.'] } }],
      },
      {
        id: 'vent',
        label: 'Loose Vent',
        prompt: 'Pull the grille',
        pos: [-5.5, 7.1],
        radius: 1.4,
        indicatorY: 0.9,
        hidden: true,
        highlight: ['vent-grille'],
        setsFlag: 'vent.found',
        journal: 'jr.vent-note',
        effects: [{ type: 'slideProp', id: 'vent-grille', delta: [0, 0, -0.3] }, { type: 'disable' }],
        content: {
          tag: 'OBJECT // HIDDEN',
          title: 'NOTE IN THE VENT',
          lines: ['Behind the grille, a folded note:', '"For 07. The monitor by the cells opens with: square, diamond, circle. Watch what it shows. \u2014 04"'],
        },
      },
      {
        id: 'vitals-monitor',
        label: 'Vitals Monitor',
        prompt: 'Use monitor',
        pos: [4.8, 4.8],
        radius: 1.5,
        indicatorY: 2.0,
        highlight: ['vitals-base'],
        setsFlag: 'monitor.inspected',
        puzzle: 'pz.vitals-dials',
        content: { tag: 'MONITOR // VITALS', title: 'VITALS MONITOR', lines: ['A vitals monitor for the cells, locked with three symbol rings.'] },
        variants: [
          {
            requires: ['puzzle.pz.vitals-dials.done'],
            content: { tag: 'MONITOR // VITALS', title: 'VITALS MONITOR', lines: ['Three lines of vitals. Two are flat. One still has a pulse, and it is not coming from a cell.'] },
          },
        ],
      },
      {
        id: 'signal-console',
        label: 'Signal Console',
        prompt: 'Use console',
        pos: [-3.6, -6.3],
        radius: 1.5,
        indicatorY: 2.0,
        highlight: ['signal-base'],
        puzzle: 'pz.heartbeat',
        content: { tag: 'CONSOLE // SIGNAL', title: 'SIGNAL CONSOLE', lines: ['The last signal received from the cells is stuck on the screen.'] },
        variants: [{ requires: ['puzzle.pz.heartbeat.done'], content: { tag: 'CONSOLE // SIGNAL', title: 'SIGNAL CONSOLE', lines: ['Signal cleared.'] } }],
      },
      {
        id: 'audit-panel',
        label: 'Audit Panel',
        prompt: 'Use panel',
        pos: [1.8, -7.1],
        radius: 1.4,
        indicatorY: 2.1,
        highlight: ['audit-panel'],
        puzzle: 'pz.missing-subject',
        content: { tag: 'PANEL // AUDIT', title: 'OCCUPANCY AUDIT', lines: ['The audit cannot close while a record is open.'] },
        variants: [{ requires: ['puzzle.pz.missing-subject.done'], content: { tag: 'PANEL // AUDIT', title: 'OCCUPANCY AUDIT', lines: ['AUDIT CLOSED. SUBJECT 04: STILL PRESENT.'] } }],
      },
      {
        id: 'cell-control',
        label: 'Cell Control',
        prompt: 'Use control',
        pos: [5.5, 7.1],
        radius: 1.4,
        indicatorY: 2.1,
        highlight: ['cell-control-body'],
        puzzle: 'pz.cell-release',
        content: { tag: 'PANEL // CELLS', title: 'CELL CONTROL', lines: ['A keypad for the cells behind the glass.'] },
        variants: [{ requires: ['puzzle.pz.cell-release.done'], content: { tag: 'PANEL // CELLS', title: 'CELL CONTROL', lines: ['OCCUPANTS CONFIRMED. The cells stay locked anyway.'] } }],
      },
      ...notes('observation').interactables,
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
    shadow: { glass: ['pane-x1', 'pane-x2', 'pane-x3', 'pane-x4'] },
    whispers: [
      'Count the names on the wall. Mine is there too.',
      'One, two, three. Follow the numbers on the floor.',
      'You are not the first to reach this door. Be the first to leave.',
    ],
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
      // The power grid in the floor and the pedestal with the last question
      glow('power-floor-plate', [5, 0.03, 3], [1.6, 0.04, 1.2], 0xff3b6b, 0.9),
      solid('pedestal', [-4, 0.5, -5], [0.5, 1.0, 0.5], 0x1a1a2c),
      glow('pedestal-top', [-4, 1.02, -5], [0.56, 0.04, 0.56], 0xa855f7, 1.2),
      ...wallGlass('pane-x1', 'north', 3, 0xf2f2ff),
      ...wallGlass('pane-x2', 'south', 4, 0xf2f2ff),
      ...wallGlass('pane-x3', 'west', 4.5, 0xf2f2ff),
      ...wallGlass('pane-x4', 'east', 0, 0xf2f2ff),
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
        uses: { item: 'item.chip-s06', flag: 'exit.powered', message: 'You insert Access Chip S-04. The lock powers on.' },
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
      {
        id: 'power-floor',
        label: 'Floor Grid',
        prompt: 'Route power',
        pos: [5, 3],
        radius: 1.7,
        indicatorY: 1.0,
        highlight: ['power-floor-plate'],
        puzzle: 'pz.power-grid',
        content: { tag: 'GRID // POWER', title: 'FLOOR GRID', lines: ['A grid of contacts in the floor. The exit lock draws its power through here.'] },
        variants: [{ requires: ['puzzle.pz.power-grid.done'], content: { tag: 'GRID // POWER', title: 'FLOOR GRID', lines: ['Power is routed to the lock.'] } }],
      },
      {
        id: 'pedestal',
        label: 'Pedestal',
        prompt: 'Read plate',
        pos: [-4, -4.2],
        radius: 1.5,
        indicatorY: 1.8,
        highlight: ['pedestal'],
        puzzle: 'pz.last-question',
        content: { tag: 'OBJECT // PEDESTAL', title: 'THE LAST QUESTION', lines: ['A plate on the pedestal: "Before you leave, answer truthfully."'] },
        variants: [{ requires: ['puzzle.pz.last-question.done'], content: { tag: 'OBJECT // PEDESTAL', title: 'THE LAST QUESTION', lines: ['"Truthfully," it said. You wonder if NOVA ever was.'] } }],
      },
      doorPanelInteractable('FINAL DOOR', 'The exit is open.', 'exit.unlocked'),
    ],
  },
};
