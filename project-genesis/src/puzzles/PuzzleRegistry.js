import { SequencePuzzle } from './puzzles/SequencePuzzle.js';
import { OrderPuzzle } from './puzzles/OrderPuzzle.js';
import { DialPuzzle } from './puzzles/DialPuzzle.js';
import { KeypadPuzzle } from './puzzles/KeypadPuzzle.js';
import { SwitchPuzzle } from './puzzles/SwitchPuzzle.js';
import { DiscoveryPuzzle } from './puzzles/DiscoveryPuzzle.js';
import { ComboPuzzle } from './puzzles/ComboPuzzle.js';
import { ChoicePuzzle } from './puzzles/ChoicePuzzle.js';
import { CellsPuzzle } from './puzzles/CellsPuzzle.js';
import { DotsPuzzle } from './puzzles/DotsPuzzle.js';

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
      .register('switches', SwitchPuzzle)
      .register('combo', ComboPuzzle)
      .register('choice', ChoicePuzzle)
      .register('cells', CellsPuzzle)
      .register('dots', DotsPuzzle);
  }
}
