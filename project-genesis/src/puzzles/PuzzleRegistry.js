import { SequencePuzzle } from './puzzles/SequencePuzzle.js';
import { OrderPuzzle } from './puzzles/OrderPuzzle.js';
import { DialPuzzle } from './puzzles/DialPuzzle.js';
import { KeypadPuzzle } from './puzzles/KeypadPuzzle.js';
import { SwitchPuzzle } from './puzzles/SwitchPuzzle.js';
import { DiscoveryPuzzle } from './puzzles/DiscoveryPuzzle.js';

/** Maps a puzzle `type` in the data to its logic class. Add a type here and in ui/PuzzleUI.js to extend the framework. */
export class PuzzleRegistry {
  constructor() {
    this.types = new Map();
  }

  register(type, cls) {
    this.types.set(type, cls);
    return this;
  }

  create(def, ctx) {
    const Cls = this.types.get(def.type);
    if (!Cls) throw new Error(`Unknown puzzle type: ${def.type}`);
    return new Cls(def, ctx);
  }

  static withDefaults() {
    return new PuzzleRegistry()
      .register('sequence', SequencePuzzle)
      .register('order', OrderPuzzle)
      .register('dial', DialPuzzle)
      .register('keypad', KeypadPuzzle)
      .register('discovery', DiscoveryPuzzle)
      .register('switches', SwitchPuzzle);
  }
}
