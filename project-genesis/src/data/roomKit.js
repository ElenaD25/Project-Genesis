import { placeOf } from './level.js';

/**
 * Building blocks shared by the room definitions of every chapter (data/rooms.js, data/chapter2/rooms.js).
 * All rooms use the same 20 x 16 m template: walls at x = ±10 and z = ±8, the door in the north wall (-Z), its
 * corridor behind it and, at the corridor's end, the exit door to the next room.
 */
export const glow = (id, pos, size, color, intensity = 1.4, extra = {}) => ({
  id,
  pos,
  size,
  color,
  emissive: color,
  emissiveIntensity: intensity,
  ...extra,
});
export const solid = (id, pos, size, color = 0x1b1b2e, extra = {}) => ({ id, pos, size, color, collide: true, blocksCamera: true, ...extra });
export const glass = (id, pos, size, extra = {}) => ({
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

export const columnProps = (positions) =>
  positions.flatMap(([x, z], i) => [
    solid(`column-${i}`, [x, 2.1, z], [0.8, 4.2, 0.8], 0x15151f),
    glow(`column-ring-${i}`, [x, 1.0, z], [0.88, 0.06, 0.88], 0xff2bd6, 1.6),
    glow(`column-ring-top-${i}`, [x, 3.4, z], [0.88, 0.06, 0.88], 0xa855f7, 1.6),
  ]);

export const doorPanel = (x = -5.2) => glow('door-panel', [x, 1.4, -7.95], [0.5, 0.8, 0.06], 0xff3b6b, 1.2);
export const doorPanelInteractable = (title, after, inspectedFlag, x = -5.2) => {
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
  // "Inspection complete" only when every task of the logical room is done AND its corridor exit has opened.
  // The first area of a two-area room says "area cleared" instead: the room goes on in the next area.
  variants: [
    ...(room ? (() => {
      const at = placeOf(room);
      if (at && !at.last) {
        return [{
          requires: [`room.${room}.solved`, `room.${room}.exitOpen`],
          content: { tag: `PANEL // ${title}`, title: `${title} \u2014 AREA CLEARED`, lines: ['Every task in this area is done. The corridor exit is open.', `The ${at.room.name.toLowerCase()} goes on beyond it. ${after}`] },
        }];
      }
      const areas = at ? at.room.areas : [room];
      return [{
        requires: [...areas.map((a) => `room.${a}.solved`), `room.${room}.exitOpen`],
        content: { tag: `PANEL // ${title}`, title: `${title} \u2014 INSPECTION COMPLETE`, lines: [`Inspection complete. Every task in the ${(at?.room.name ?? 'room').toLowerCase()} is done.`, 'The corridor exit is open.', after] },
      }];
    })() : []),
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
/**
 * The way back to the previous area of the same logical room (data/level.js CHAPTERS): the glowing entry frame.
 * `back`: the area it leads to. The player arrives in that area's corridor, facing into it.
 */
export const backDoor = (to, name) => ({
  id: 'entry-back',
  label: `Back to the ${name}`,
  prompt: `Go back to the ${name}`,
  pos: [0, 7.1],
  radius: 1.6,
  indicatorY: 2.2,
  highlight: ['entry-frame'],
  back: to,
  content: { tag: 'PASSAGE', title: name.toUpperCase(), lines: [`The passage back to the ${name}.`] },
});
/**
 * The door the player came in through, in the south wall: a closed double door like the room's own exit (two leaves,
 * a lit frame, a lock panel). `locked`: it does not open again (red); otherwise it leads back (cyan). Its sign is the
 * room's `entry.label`.
 */
export const entryFrame = ({ locked = true } = {}) => {
  const c = locked ? 0xff3b6b : 0x22d3ee;
  const leaf = { color: 0x14141f, roughness: 0.35, metalness: 0.85 };
  return [
    glow('entry-frame', [0, 1.4, 7.94], [2.4, 2.8, 0.04], c, 0.12, { color: 0x14141f }),
    { id: 'entry-leaf-l', pos: [-0.6, 1.39, 7.88], size: [1.19, 2.76, 0.1], ...leaf },
    { id: 'entry-leaf-r', pos: [0.6, 1.39, 7.88], size: [1.19, 2.76, 0.1], ...leaf },
    glow('entry-seam', [0, 1.4, 7.825], [0.035, 2.5, 0.02], c, 1.2),
    glow('entry-post-l', [-1.24, 1.42, 7.87], [0.08, 2.84, 0.12], c, 1.4),
    glow('entry-post-r', [1.24, 1.42, 7.87], [0.08, 2.84, 0.12], c, 1.4),
    glow('entry-lintel', [0, 2.84, 7.87], [2.56, 0.08, 0.12], c, 1.4),
    glow('entry-lock', [-1.75, 1.4, 7.92], [0.4, 0.6, 0.06], c, locked ? 1.0 : 0.7),
  ];
};
export const exitStatus = (x = -7) => glow('exit-status', [x, 2.9, -14.36], [1.2, 0.08, 0.05], 0xff3b6b, 1.4);
export const SPAWN_NEXT = { x: 0, z: 6.2, yaw: 0 };
export const CORRIDOR = (label, next) => ({
  depth: 6,
  height: 3.2,
  label,
  exit: { width: 1.8, height: 2.6 },
  status: 'exit-status',
  next,
});
export const terminalProps = (id, x, z, color = 0x22d3ee) => [
  solid(`${id}-base`, [x, 0.55, z], [0.9, 1.1, 0.6], 0x1a1a2c, { emissive: color, emissiveIntensity: 0.12 }),
  glow(`${id}-screen`, [x, 1.4, z - 0.12], [0.8, 0.5, 0.05], color, 1.1, { rot: [0.35, 0, 0] }),
];

/**
 * A glass pane on a wall (wall: north | south | east | west, `at`: where along it). The figure appears in these panes,
 * one at a time (world/GlassShadow.js). Returns the glass and its thin glowing frame.
 */
export const wallGlass = (id, wall, at, color = 0x22d3ee) => {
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
export const WALLS = {
  north: { in: [0, 1], fixed: (at, y) => [at, y, -7.9], size: (w, h) => [w, h, 0.05], along: [1, 0] },
  south: { in: [0, -1], fixed: (at, y) => [at, y, 7.9], size: (w, h) => [w, h, 0.05], along: [1, 0] },
  west: { in: [1, 0], fixed: (at, y) => [-9.9, y, at], size: (w, h) => [0.05, h, w], along: [0, 1] },
  east: { in: [-1, 0], fixed: (at, y) => [9.9, y, at], size: (w, h) => [0.05, h, w], along: [0, 1] },
};
/** A loose part of a wall. `open`: 'out' (pulled into the room), 'side' (slid along the wall) or 'down' (it drops). */
export const wallSpot = (wall, at, y, w, h, open, prompt, find) => {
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
export const s04Stash = (n, area, spot, item, label, lines) => {
  const room = placeOf(area)?.room.id ?? area; // staying once at the logical room's one-way door reveals them
  return {
  props: [
    { id: `s04-cover-${n}`, pos: spot.cover[0], size: spot.cover[1], color: 0x2a2a44, emissive: 0x8888aa, emissiveIntensity: 0.08 },
    glow(`s04-note-${n}`, spot.mark, spot.markSize ?? [0.12, 0.02, 0.12], 0xffc857, 0.7, { appearsWith: `stay.${room}` }),
  ],
  interactable: {
    id: `s04-note-${n}`,
    label,
    prompt: spot.prompt,
    pos: spot.at,
    radius: 1.4,
    indicatorY: spot.y,
    hidden: true,
    appearsWith: `stay.${room}`,
    highlight: [`s04-cover-${n}`],
    setsFlag: `s04.note.${n}`,
    // The cover opens while the panel is open and closes after, like every drawer (RoomManager.operate)
    opens: { parts: [{ prop: `s04-cover-${n}`, slide: spot.open }] },
    effects: [{ type: 'giveItem', id: item }, { type: 'hideProp', id: `s04-note-${n}` }],
    content: { tag: 'SUBJECT 04 // LEFT BEHIND', title: label.toUpperCase(), lines: [spot.find, ...lines, 'You keep it. It may matter later.'] },
    variants: [{ requires: [`s04.note.${n}`], content: { tag: 'SUBJECT 04 // LEFT BEHIND', title: 'EMPTY NOW', lines: ['The hiding place is empty. You already took what Subject 04 left here.'] } }],
  },
  };
};
