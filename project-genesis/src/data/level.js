/**
 * Level-wide rules for THE ARRIVAL (four connected areas).
 *  rooms:       play order. Each room's corridor leads to the next one.
 *  codeOrder:   the order in which the five digits must be entered. The player finds this order in the
 *               world (the processing recording in the Observation Room), never in the UI.
 *  solvedFlag:  set when every digit puzzle is complete (the final keypad needs it).
 *  A room is "solved" (flag room.<id>.solved) when all of its mandatory puzzles are done: its exit lights
 *  up and the exit door at the end of the corridor opens.
 */
export const LEVEL = {
  id: 'arrival',
  rooms: ['reception', 'testing', 'observation', 'exit'],
  finalRoom: 'exit',
  solvedFlag: 'code.complete',
  exitPuzzle: 'pz.exit-lock',
  exitFlag: 'exit.unlocked',
  codeOrder: ['pz.pod-sequence', 'pz.switch-grid', 'pz.maintenance-dials', 'pz.timeline-order', 'pz.chip-hunt'],
};
