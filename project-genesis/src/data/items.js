/** Collectible items. `icon` is a glyph rendered in the inventory; `usableAt` names the interactable that accepts it. */
export const ITEMS = {
  'item.chip-s06': {
    id: 'item.chip-s06',
    name: 'Access Chip S-06',
    type: 'ACCESS CARD',
    icon: '\u25A3',
    color: 'cyan',
    description:
      'A thin access chip, worn smooth. Etched on the back: S-06. It carries enough charge to power a facility lock.',
    usableAt: 'exit-lock',
  },
  'item.memory-fragment-1': {
    id: 'item.memory-fragment-1',
    name: 'Memory Fragment \u03B1',
    type: 'MEMORY FRAGMENT',
    icon: '\u25C8',
    color: 'magenta',
    description:
      'A shard of recorded cognition recovered from the pod counter. It hums faintly when held. It does not belong to any recorded subject.',
  },
  'item.service-key': {
    id: 'item.service-key',
    name: 'Service Key',
    type: 'KEY',
    icon: '\u26BF',
    color: 'purple',
    description: 'A maintenance key from inside the panel. No hatch in this room accepts it. Keep it.',
  },
};
