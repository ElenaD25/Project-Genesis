/**
 * Collectible items. `icon` is a glyph rendered in the inventory; `usableAt` names the interactable that accepts it.
 * `s04`: left behind by Subject 04, and the chapter it is placed in ('ch1' | 'ch2'). Most are found only by staying in a
 *   room once at its one-way door. They are kept in the save: Chapter 5 asks the player to piece together everything
 *   Subject 04 left behind. Chapter 1 places none: Subject 04 first appears in Chapter 2 (Chapter 3 adds more).
 */
export const ITEMS = {
  'item.memory-fragment-1': {
    id: 'item.memory-fragment-1',
    name: 'Memory Fragment \u03B1',
    type: 'MEMORY FRAGMENT',
    icon: '\u25C8',
    color: 'magenta',
    description:
      'A shard of recorded cognition recovered from the pod counter. It hums faintly when held. It does not belong to any recorded subject.',
  },

  // Left behind by Subject 04
  'item.s04-photo': {
    id: 'item.s04-photo',
    name: 'Torn Photograph',
    type: 'SUBJECT 04 \u2014 LEFT BEHIND',
    icon: '\u25A7',
    color: 'gold',
    s04: 'ch2',
    description: "Two people in front of the facility. One face is scratched out. The other looks like you.",
  },
  'item.s04-wristband': {
    id: 'item.s04-wristband',
    name: 'Cut Wristband',
    type: 'SUBJECT 04 \u2014 LEFT BEHIND',
    icon: '\u25CC',
    color: 'gold',
    s04: 'ch2',
    description: "A patient wristband, cut open: SUBJECT 04 \u2014 CYCLE 3.",
  },
  'item.s04-map-b2': {
    id: 'item.s04-map-b2',
    name: 'Map Fragment B2',
    type: 'SUBJECT 04 \u2014 LEFT BEHIND',
    icon: '\u25A4',
    color: 'gold',
    s04: 'ch2',
    description: "Part of the hand-drawn map, marked B2. The edge marked B1 is torn off. An arrow points at a wall: \"door\".",
  },
  'item.s04-capsules': {
    id: 'item.s04-capsules',
    name: 'Unmarked Capsules',
    type: 'SUBJECT 04 \u2014 LEFT BEHIND',
    icon: '\u2B2D',
    color: 'gold',
    s04: 'ch2',
    description: "Three blue capsules. On the foil: \"Do not take them. This is how they make you forget.\"",
  },
  'item.s04-keycard-half': {
    id: 'item.s04-keycard-half',
    name: 'Half a Keycard',
    type: 'SUBJECT 04 \u2014 LEFT BEHIND',
    icon: '\u25E7',
    color: 'gold',
    s04: 'ch2',
    description: "Snapped clean in two. The other half is somewhere you have not been yet.",
  },
  'item.s04-map-b3': {
    id: 'item.s04-map-b3',
    name: 'Map Fragment B3',
    type: 'SUBJECT 04 \u2014 LEFT BEHIND',
    icon: '\u25A4',
    color: 'gold',
    s04: 'ch2',
    description: "Another piece of the map, marked B3. It joins B2; one piece is still missing. Circled twice at the bottom: \"ME\".",
  },
  'item.s04-recorder': {
    id: 'item.s04-recorder',
    name: 'Pocket Recorder',
    type: 'SUBJECT 04 \u2014 LEFT BEHIND',
    icon: '\u25C9',
    color: 'gold',
    s04: 'ch2',
    description: "The battery is dead. A label: \"FOR 07. PLAY WHEN YOU ARE OUTSIDE.\"",
  },
  'item.s04-letter': {
    id: 'item.s04-letter',
    name: 'Sealed Letter',
    type: 'SUBJECT 04 \u2014 LEFT BEHIND',
    icon: '\u2709',
    color: 'gold',
    s04: 'ch2',
    description: "Addressed \"To 07, from 04\". It is sealed, and a note on the back says: not yet.",
  },
};
