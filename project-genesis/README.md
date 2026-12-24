# PROJECT GENESIS

3D psychological escape room (Three.js + Vite). **Status: Phase 1 - Core Prototype.**

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve dist/ on http://localhost:4173
```

## Controls

| Key | Action |
| --- | --- |
| W A S D | Move (camera-relative) |
| Mouse | Look (click the game to capture the mouse) |
| Shift | Run |
| E | Interact / close panel |
| H | Hint for the current task or puzzle (press again for stronger hints; in a puzzle, extra hints cost a Genesis coin) |
| M | Mute / unmute sound |
| Esc | Close panel / pause / resume |

## Tests

```bash
npm test                                   # headless logic tests (movement, collision, camera, interaction)

# Browser tests (needs Playwright + Chromium installed):
npm run build && npx vite preview --port 4173 &
node tests/e2e.mjs http://localhost:4173/ ./screenshots   # Phase 3 playthrough
```

## Gameplay in Phase 1

- **Tracker (top right):** 4 required inspection tasks + 1 optional clue. One task (the access chip) stays hidden until the visitor log reveals it.
- **Hints:** `H` gives hint 1/3, 2/3, 3/3 for the current task. If you make no progress for a while NOVA offers a gentle suggestion (stages 1-2 only). (Phase 1 rule; see Genesis coins below for puzzle hints.)
- **Inspection complete:** banner + NOVA message + chime, then a short cutscene shows Door 01 sliding open. A corridor behind it is the placeholder for the Testing Room.

## Structure

```
src/
  main.js                     entry, error fallback
  core/    Game, GameState, EventBus, Input
  progression/ ObjectiveManager, HintManager
  audio/   Sfx (synthesized effects)
  player/  PlayerController, CameraController, CharacterModel
  world/   RoomManager (render), RoomLogic (colliders, DOM-free), InteractionSystem, InteractionContent, DoorController, EnvironmentManager
  ui/      UIManager, HUD
  data/    rooms.js (layout, props, interactables), objectives.js (tasks + hints)
  styles/  main.css
tests/     sim.mjs (Node logic tests), e2e.mjs (browser tests)
```

## Design notes / assumptions

- Kinematic controller (circle vs AABB, sub-stepped), no physics engine.
- Over-the-shoulder camera: right-shoulder offset, ray-cast against camera-blocking colliders (walls, tall props).
  Low props (bench, glass) block the player but not the camera.
- Rooms and interactables are defined in `src/data/rooms.js`; add content there without touching game logic.
- Systems communicate through `EventBus` (`interaction:available`, `interaction:activated`, `state:flag`).
- Avatar is procedural; `CharacterModel` takes colour options so Phase 2 customization can reuse it.
- Not yet implemented (later phases): inventory, journal, puzzles, lives, hints, saves, audio, dialogue system, other rooms.


## Phase 2 - Gameplay systems

Implemented and tested (`npm test`: 60 Phase 1 + Phase 2 logic checks; `node tests/e2e.mjs`: 100 browser checks):

- Puzzle framework (`src/puzzles`): data-driven, five types (sequence, order, dial, keypad, discovery). Add a type by writing a class + a renderer in `ui/PuzzleUI.js`.
- Lives (5): only a wrong mandatory puzzle answer or a wrong final code costs one. Hints, exploring, reading never do. Zero lives -> game over -> retry from the level-start checkpoint.
- Digits + code: each mandatory puzzle awards one digit; the UI lists them by source, never in code order and never the full code. Code order = `LEVEL.codeOrder` (answer for this level: 4183).
- Inventory (I) and journal (J, unread badges, optional/restricted entries feed the narrative state for Phase 3 endings).
- Hint system: 3 progressive free hints per puzzle (H), NOVA offers stage 1 if the player is stuck.
- Adaptive assistance, silent: it can ease things (guided) but never makes the puzzles harder (no automatic expert). Settings > Guidance can pin a profile, expert included.
- Exit controller: chip powers the lock, pips show collected digits, correct code opens the exit door -> level-complete screen.
- Save system (LocalStorage, versioned, validated, corrupt saves set aside), autosave, Continue after refresh, separate settings record.
- Menus: Main menu (Continue/New Game/Settings/Credits), pause, game over, level complete.

Controls: WASD, Shift, E interact/close, F begin puzzle from a panel, I inventory, J journal, H hint, M mute, ESC pause.

Known limitations / assumptions:
- One room: retry returns to level start (per-room checkpoints arrive in Phase 3). The four puzzles are redistributed across rooms then.
- Character customization data is saved but its screen is not built yet.
- Keypad accepts mouse clicks only (no keyboard digits yet).
- Mouse-look/pointer-lock was not exercised in headless tests (keyboard events and the game step were).
- Audio is synthesized blips only.

## Phase 3.1 - Stage 0 fixes (decided after the Phase 3 review)

- **Forgiving first puzzle.** Only `pz.pod-sequence` (`forgiveFirstWrong: true`) forgives its first wrong symbol. No life is lost, a calm note says so, and `forgiven` is stored in the save so a refresh cannot reuse it. A Retry that restores an earlier checkpoint also restores the forgiveness, because it restores the puzzle state.
- **Exit Chamber reminder.** The exit lock now says the digits go in processing order and, once powered, that the Observation Room recording described it. The order itself is still only on the Observation Room tape.
- **One-way door warning.** About 1.4 m before the open end door of a room, a panel says the door is one-way, the room cannot be revisited and unfinished optional evidence will be lost. "Stay" (or E / ESC) steps the player back; "Go through" starts the transition. Keys 1 and 2 also work. No return doors were added.
- Not changed: Ending A and Ending B.
- Tested: `npm test` and the headless browser playthrough (162 checks). Not tested: a human playthrough, the wording and feel of the warning, whether the reminder is too subtle or too obvious.

## Phase 3 - THE ARRIVAL (four-room demo level)

Reception -> Testing Room -> Observation Room -> Exit Chamber, joined by corridors. Each room is a 20x16 m template:
finish its inspection and the room's numbered door opens; solve its mandatory puzzles and the exit door at the end of the
corridor opens (green status light). Walking through it fades to the next room, where a checkpoint is saved.

**Puzzles (20 mandatory, 9 types):** Reception 3, Testing Room 6, Observation Room 8, Exit Chamber 3 (with the keypad).
Types: sequence, order, dial, switches, keypad, discovery, plus combination locks (`combo`), multiple choice (`choice`),
tile patterns (`cells`) and connect-the-dots (`dots`: one unbroken line through every dot, start ring to black dot,
only up/down/left/right, plus a rule per board: never join two pink dots / pass the numbers in order). Each new puzzle
needs a clue found in its room first (the clock, the tally, the station monitor, the vent, the cell nameplates, the
S04 file, the wall of names). Five of them award the digits of the 5-digit exit code; the others award none, but a
wrong answer to any mandatory puzzle costs a life like before.
**Code order:** the digits are listed by where they were found, never in code order. The order is spoken on a tape in the
Observation Room (the "processing sequence"), so the player has to find and apply it.
**Narrative:** NOVA dialogue is data (`src/data/dialogue.js`): conditional lines, answer choices (keys 1-3 or click),
a personality that changes with the evidence found. Journal entries marked optional/restricted are the evidence.
After each reply the other answers can be tried too; only the first answer counts towards the ending. Every answer can
be used once per game: afterwards it stays listed, ticked and greyed ("ASKED"), and cannot be picked again, also when the
conversation is opened later (flags `asked.<dialogue>.<node>.<n>`, saved like every flag).
**Free questions** (`src/narrative/NovaChat.js`): every NOVA panel has a box "Ask NOVA anything" (T or a click to type,
Enter to ask). NOVA recognises the topic by keywords and answers kindly, offline. Asked for help she names the next task
in the list; asked for an answer or a code she refuses; she knows the coin balance; questions about the glass, Subject 04
or the other subjects get reassurance. Nothing typed counts as a choice, a hint or a challenge, and nothing is punished.
**Intro** (`src/data/intro.js`, `src/narrative/Intro.js`): a new game opens with how the player got here (the advertisement on television,
the application, the letter of admission, the arrival), told by NOVA, and ends
with the first steps out of the pod, where the player takes over. Space, Enter or Esc skips it; Continue and Retry do not play it.
**Voice:** NOVA speaks through the browser's speech synthesis (`src/audio/NovaVoice.js`); the voice depends on the
player's system and can be chosen or switched off in Settings; the text is always shown.
**Face:** a 3D hologram sculpted in code (`src/ui/NovaHead.js`), animated by `src/ui/NovaFace.js`; moods: calm, pleased, cold, angry, lie.
**Chapter 1: NOVA is kind** (`LEVEL.novaPunishes: false` in `src/data/level.js`). No punishment, glitch or "unexpected
answer" alarm anywhere in the four rooms, and her face stays calm or pleased. Her replies reassure ("your imagination",
"you are safe here") instead of threatening. If the player stares at the figure in the glass she only worries
("Are you all right, Subject 07?"). The punishment system below is kept, switched off, for a later chapter.
**Punishments** (`src/narrative/Punishments.js`, off in Chapter 1): an unwanted question brings exactly one punishment when the panel is closed.
Durations: blurred sight 10 s, watched 5 s, vertigo 10 s, seizures 10 s, power off 15 s, disoriented 13 s, exhausted 10 s
(walking at a fifth of the pace), false life count 30 s. Questions about the other subjects or the figure draw from the
harsher list, and so does looking for the figure for more than three seconds (only once the player has noticed it, and
never in the first 15 seconds after the player gets control).
**The first room is gentle** (`gentle: true` on the Reception): no punishments, no strikes, no staring catch, and NOVA's
face stays calm or merely evasive there. Her other face shows from the Testing Room on.
A new one replaces the old one. Lives and progress are never touched.
Vertigo and seizures also disturb the steering and the view (`unsteadiness`).
**The shadow** (`src/world/GlassShadow.js`): a figure shaped like the player's own avatar follows the player behind the glass, in short
irregular glimpses, and is gone when the player comes close. Every room has three or four glass panes on its walls
(`wallGlass` in `rooms.js`, listed in `shadow.glass`); `GlassFigures` keeps the figure in one pane at a time and moves it to
another pane near the player (one in view if possible) after each glimpse. It is Subject 04, and it is faint: a blurred
shape at most about a third opaque (`FADED`), easy to miss unless you look. Once seen, NOVA can be asked about it once, and gently calls it imagination.
**Subject 04** whispers from the Testing Room on (`whispers` in each room): each time the figure appears, at most every 25 s,
a quiet line in another voice with a breath sound, shown as a gold toast. These are the hints Subject 04 left behind.
**Left behind for Chapter 2:** at a one-way door, choosing to stay reveals three of Subject 04's hiding places in
that room (Reception, Testing, Observation: 9 in all). Nothing lies on the floor: like the vent note, each is a special
place (a loose skirting tile, a service hatch behind the desk, a cracked wall tile, a baseboard, a small wall cabinet, a
panel with a missing screw, a wall tile between the cabinets, a box taped behind the archive cabinet, a loose floor
tile). A faint gold "04" scratch shows on each once the player stays; opening it moves the cover. Picked up, they go into the inventory as gold items marked for
Chapter 2 (`chapter2: true` in `items.js`), are kept in the save, and are counted on the ending screen.
Staying is offered only once per room: having stayed, the next walk up to the door takes the player straight through.
**Subject 04** left everything behind: the access chip S-04 under the bench, the margin note in their file ("I never
left"), the desk-log note, the vent note, the 9 Chapter 2 items and the whispers. Subject 06 is still on the official
records (visitor log, cell nameplate, released file, wall of names). Internal ids (`item.chip-s06`, `s6.*`) are
unchanged so older saves still load.
**Inspected objects:** once looked at, an object's floating marker turns green and gets a ring, it glows green when the
player is near, and the prompt adds "✓ INSPECTED". If its puzzle (or item use) is still to do the marker is amber and the
prompt says "✓ INSPECTED · STILL TO SOLVE" (flags `seen.<room>.<id>`).
**Directions:** no compass words. Tasks and hints say "left / right wall (facing Door 0N)", "the door end", "the entrance
wall", or name a landmark ("right of the long desk", "the capsule you woke up in").
**Door panels:** "Inspection complete" appears only once every task of the room is done and the corridor exit to the
next room has opened (flag `room.<id>.exitOpen`). Before that the panel says the door is unlocked and how many tasks are
still open, and the banners say "DOOR UNLOCKED" / "ALL TASKS DONE".
**End of Chapter 1:** after the final code the exit opens and the player walks out on their own (task "Walk out through
the open exit door"). The figure is gone from the glass now. If the player looks into
a pane for 1.5 s, hoping to see it, NOVA notices and calms them (`dlg.glass-calm`: no punishment, nothing counts towards
the ending). Walking through the exit shows the ending. A save made during the walk resumes there.
While the power is off it suddenly stands right behind the player for 3 seconds (`APPEARS`, `STAYS`).
**Endings** (`src/data/endings.js`, `src/narrative/EndingResolver.js`), never random:
score = optional evidence found + extra for restricted files; Ending B needs score >= 5 and at least one dialogue
answer that challenges NOVA. Otherwise Ending A. Both show a "to be continued - Chapter 2" teaser.
**Lives:** unchanged (5 lives, only a wrong mandatory answer or wrong final code costs one).
**Hints and Genesis coins** (`src/progression/HintManager.js`, `CoinManager.js`): every task and puzzle has its own
progressive hints (puzzles 5, tasks 3). The first 2 new hints the player asks for in a room are free (tasks and puzzles
together); from the third one on, each new hint in that room costs 1 Genesis coin. The price is shown before paying: the
hint button reads "HINT · 1 COIN", the first press only offers it ("Press H again"), the second press within 8 s buys it.
Presses less than 0.6 s apart are ignored, so a double click buys once. Hints already seen are free to show again, and
NOVA's own suggestions are free and do not use up the free ones. Without coins a paid hint is refused (the balance never
goes below zero). A new game starts with 3 coins; leaving a cleared room for the next one earns 1, once per room. The
balance, the rewarded rooms and the hints used per room (`coins`, `coinLog`) are saved, carried between rooms and
kept by a Retry; only a genuinely new game resets them. No hint, free or paid, gives the answer away: they point to the clue and explain the method (a test checks for codes, answer options
and lists of symbols, switch states or moves in every hint).
**Voices:** NOVA and Subject 04 are never heard together. A whisper waits until NOVA has finished (up to 15 s); if NOVA
starts speaking during a whisper, the whisper and its breath sound stop. Choosing to go straight through a one-way door
silences any whisper there and then. The figure shows itself less often: glimpses of 1.5-3.5 s, 7-16 s apart.
**Saves:** per-room checkpoint. Retry returns to the start of the current room with full lives; earlier rooms stay solved.
Continue restores room, position, narrative choices and, once finished, the ending screen.

### Tested
- `npm test`: Phase 1-3 logic (data integrity across all rooms, puzzles, room progress, dialogue, ending rule, both
  endings through a scripted playthrough, save/load of ending and choices, punishment durations, the dots rules and
  that each board has only one or two solutions, the figure in one pane at a time).
- `node tests/e2e.mjs`: headless browser, two full playthroughs through the real UI (clicks and key presses): Ending B
  (all evidence, challenges, refresh mid-level, refresh on the ending) and Ending A (mandatory only, game over, retry
  from the room checkpoint), plus a corrupt save.

### Known limitations / assumptions
- Tape recordings are text transcripts with a tape sound effect, not recorded voice.
- The keypad and puzzle screens are mouse-driven; dialogue answers also work with keys 1-3.
- Character customization UI and full audio (ambience, music) are still to come (Phase 4).
- The e2e test was only run in headless Chromium with software WebGL; no real-GPU or gamepad testing yet.
- The old Phase 1-2 browser test is kept as `tests/e2e-phase2.legacy.mjs.txt` (not run; its data assumptions are outdated).
