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
npm test                                   # headless logic tests (sim, phase2, phase3, chapter3)

# Browser tests (needs Playwright + Chromium installed):
npm run build && npx vite preview --port 4173 &
node tests/e2e.mjs http://localhost:4173/ ./screenshots       # Chapters 1 and 2, into Chapter 3
node tests/e2e-ch3.mjs http://localhost:4173/ ./screenshots   # Chapter 3, from a save at its start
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

Controls: WASD, Shift run, Space jump, E interact/close, F begin puzzle from a panel, I inventory, J journal, H hint, M mute, ESC pause.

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

## Chapter structure (five chapters) — current

`CHAPTERS` in `src/data/level.js`. Each chapter has a `difficulty`, how NOVA behaves (`nova`, `punishes`), its first
room (`start`) and its chapter-complete screen (`end`). A chapter is made of **logical rooms**; a logical room can span
several areas (the room definitions in `rooms.js`).

| Chapter | Rooms | Difficulty | Status |
|---|---|---|---|
| 1 The Arrival | Arrival Wing (Reception + Testing Room) | very easy | built |
| 2 The Forgotten Subject | Transfer Corridor, Records Archive, Observation Wing | easy, rising to a little medium | built |
| 3 The Hidden Truth | Recovery Ward, Dormitory, Reset Theatre, Cycle Control, Service Tunnels | medium | built |
| 4 The Truth Behind Genesis | 7 planned | medium to hard | not built |
| 5 The Final Protocol | 1 planned | hard | not built |

**Chapter 1 = one logical room**, "Arrival Wing" = Reception + Testing Room. The HUD shows "ROOM 1/1 · RECEPTION ROOM".
The old Observation Room and Exit Chamber, the 5-digit exit code, the keypad, the access-chip lock and Endings A/B were
removed: Chapter 1 is very easy, so the player gets used to the atmosphere and the kinds of puzzles.
- Between Reception and Testing the player walks freely, both ways (the glowing entry frame of the Testing Room leads
  back). Nothing is reset; things missed on the first look can still be found.
- The end of the Testing corridor asks plainly **"LEAVE THE ARRIVAL WING?"** (Go through the door / Not yet). Chapter 1
  hides nothing, so there is no "stay and keep looking" here; "Not yet" can be chosen as often as the player likes.
  Walking through shows the **CHAPTER 1 COMPLETE** screen (THE ARRIVAL, NOVA: "Well done, Subject 07. You did very well
  today…") with **CONTINUE — CHAPTER 2**. Continue after a reload shows that screen again.
- Puzzles are easier: three-symbol sequences shown slowly (pod, memory station), a 3x3 tile pattern, a simple number
  series with three options, and method notes for everyone.
- **No Subject 04 in Chapter 1**: no figure in the glass, no whispers, no hiding places, no chip. The visitor-log slip
  that gives the maintenance lock is now signed by Facilities, and the "04" scratch in the maintenance panel is gone.
  The chapter screen has no "Left by Subject 04" row when a chapter hides nothing.
- **Endings come in Chapter 5** (not built yet): a good ending for a player who pieces together everything Subject 04
  left behind, and a bad one for a player who followed NOVA entirely. `state.ending` stays `null` until then.
- The checkpoint is saved when the room is first entered. Flags: `room.ch1.r1.entered/solved/done`, `stay.ch1.r1`,
  `chapter.ch1.done`.

**Opening and closing animations** (`RoomManager.operate`, data field `opens` on an interactable): cabinet and locker
doors swing on their hinges, drawers slide out, while the object is being looked at. They close again when the panel or
puzzle closes. A locked one (`lockedUntil` flag not set yet) rattles and stays shut. Solving its puzzle swings it open,
and it closes by itself a moment later. Used by the desk drawer, the supply locker, the maintenance cabinet, the personnel
drawers, Subject 04's file drawer, the restricted drawer R, and **every hiding place of Subject 04** (its cover slides
open and closes again; opened later, it says it is empty).

**Signs** (`door.label` and `labels` in the room data, drawn by `RoomManager._addSign`): every room's door has a sign
above it (DOOR 01 · TESTING ROOM, GATE B · RECORDS ARCHIVE...). In the Observation Wing the cells read CELL 1-4 (Cell 2:
SUBJECT 04) and the booth door OBSERVATION BOOTH · RESTRICTED.
The door the player came in by is a real closed double door (`entryFrame`: two leaves, a lit frame, a lock panel;
red when it is one-way, cyan in the Testing Room where it leads back) with its own sign from `entry.label`
(ENTRANCE · FROM THE ARRIVAL WING, ...). In the Transfer Corridor each sealed room is numbered above its window:
ROOM W1 and W3 · SEALED on the left, ROOM W2 and W4 · READY on the right, as the records number them.

**The player character** (`src/player/CharacterModel.js`) is a fitted jumpsuit with the number 07 on the chest, rounded
limbs with knees and elbows that bend when he walks, hands, shoes, and a face (eyes, brows, nose, mouth, ears, short
hair). Standing still he breathes and turns his head a little.

**Jump** (SPACE, `PlayerController`, `input.jump`): about half a metre, knees drawn up in the air. A jump only goes up and
comes down: walls and furniture still stop the player in the air (collisions use the floor height, not the feet), so it
never reaches a place walking cannot, and puzzles cannot be skipped. No jump while a punishment holds the player; SPACE
never presses a button that still has the focus.

**NOVA's voice** is a little faster (rate 1.3) at a natural pitch, and prefers the most natural voice on the device
(Edge's "Natural" voices, then Google's, then the macOS voices); the older robotic desktop voices come last. The first talk
in the Testing Room no longer says a file is "not relevant" (that line comes only on a later visit).
In the intro she tells the story at a storyteller's pace (tone `narrate`: rate 1.15, pitch 1.0); the television advert
has a brighter announcer's tone (`advert`), the countdown stays `cold`. How natural she sounds depends on the voices
on the device: Windows itself only has the older David, Mark and Zira voices. Edge adds Microsoft's "Natural" online
voices (Aria, Jenny...) and Chrome adds Google's; the game picks those first, and Settings lets the player choose.

**Journal:** picking an entry low in the list keeps the list where it was scrolled to.

**NOVA no longer says she will keep the first answer.** Every answer can still be used once (it stays listed as ASKED).

**Saves are version 5.** v4 -> v5 removes the access chip and map piece B1 from the inventory (the keycard half is kept:
it is now hidden in Chapter 2 and still opens the hatch). v3 -> v4: a v3 save made in the removed Observation Room or Exit Chamber, or one that had reached an
ending or finished Chapter 1, is moved to the end of Chapter 1 (Testing Room solved, `chapter.ch1.done`). Its code
digits are dropped and its ending is cleared. Items, journal, coins and flags are kept.

## Chapter 2 - THE FORGOTTEN SUBJECT (three logical rooms)

Theme: suspicion. It starts right after Chapter 1: the CHAPTER 1 COMPLETE screen has **CONTINUE — CHAPTER 2**, which
keeps the same save (inventory, journal, coins, choices), restores full lives and starts in the Transfer Corridor.
Its data lives in `src/data/chapter2/` (rooms, puzzles, objectives, journal, dialogue) and is merged into the same
`ROOMS`, `PUZZLES`, `OBJECTIVE_SETS`, `JOURNAL` and `DIALOGUES` tables, so every manager works unchanged.
The shared room-building helpers moved to `src/data/roomKit.js`.

Each room is one area, and each door between rooms is one way, with "stay and keep looking" once (from Chapter 2 on:
staying reveals Subject 04's hiding places). HUD: "ROOM 1/3 ·
TRANSFER CORRIDOR". The checkpoint is saved when a room is first entered (the chapter checkpoint on arrival).
Flags: `room.ch2.r1..r3.entered/solved/done`, `stay.ch2.r1..r3`, `chapter.ch2.started`, `chapter.ch2.done`.

1. **Transfer Corridor** (`transfer`): a corridor between partitions; sealed, abandoned rooms behind the left windows,
   kept rooms behind the right ones. Inspection: transfer terminal, protocol board, both windows, maintenance cabinet.
   Puzzles: cabinet dials (stage marks from the protocol board), gate camera (6-symbol sequence), corridor breaker
   (6 switches from the maintenance card and the window lamps), and Subject 04's **transfer log** (5 entries ordered by
   times taken from the terminal, the escort roster and the gate camera). Result: TR-0447, WITHDRAWN, destination blank;
   a note says it was removed on purpose. Optional: Subject 04's hidden note under a floor grate (the code of drawer R).
2. **Records Archive** (`archive`): server racks, drawers, photographs, old terminals. Inspection: index terminal,
   photographs, personnel drawer, server printout. Puzzles: **archive search with the TR reference from Room 1**,
   shredded memo (5 strips in the layout of a framed sample), integrity check (records changed after creation),
   **cycle audit** comparing the personnel record with the photographs and the cycle reports, and the reel of the
   session where Subject 04 remembered a previous cycle. Optional, **restricted**: drawer R (retention order).
3. **Observation Wing** (`wing`): four empty glass cells, monitoring screens, a mirrored observation booth, a hidden
   hatch. After its code the **booth door opens and the player can walk inside**; the booth log lies on a desk in there.
   Puzzles: booth code (Cell 2's subject + the cycles counted in Room 2), distorted recording (7-symbol
   sequence), sensor grid (dots with pink AND numbered dots, two ways to finish), camera feeds from the sensor log.
   The booth log shows Subject 04 present after the official withdrawal. Optional: the hatch opens with the keycard
   half kept from Chapter 1. The **life-sign scan** ends the chapter: "SUBJECT 04 — PRESENCE DETECTED", then
   "NO ACTIVE SUBJECTS DETECTED", then NOVA: "Your evaluation is becoming increasingly irregular, Subject 07. We will
   continue." Walking out shows the CHAPTER 2 COMPLETE screen (Continue shows it again after a reload).

- **NOVA** is still kind and supportive in the Transfer Corridor (`novaKind` on the room: no cold face, no glitch,
  gentle answers even about Subject 04). From the Records Archive on she is calm but evasive: questions about Subject 04 appear only once the evidence is found, her face can turn
  cold or evasive, an unwanted question gets a short glitch, and some evidence makes her speak on her own once the panel
  closes (journal `nova` field). No punishments in Chapter 2.
- **Subject 04** first appears here, only a few times: the figure comes back only every 20-40 s (14-28 s in the wing,
  `shadow.absence`), shows more clearly in the wing (`shadow.faded`), and stands where nobody can be (sealed rooms, the
  locked server cage, the booth, the empty cells). Two whispers per room (three in Chapter 3). nothing says who Subject 04 is or where they are now. No record releases them.
- **Difficulty**: easy, rising to a little medium. Transfer Corridor: method notes for every puzzle, a 4-symbol gate
  sequence shown slowly. Records Archive: notes on the search and the tape, the cycle audit with 3 options. Observation
  Wing: a 6-symbol recording at medium speed, no notes. Most puzzles still need two or more sources.
- Subject 04 left eight things here: map piece B2 and **half a keycard** in the Transfer Corridor (the keycard opens the
  hatch in the Observation Wing), the photograph, letter and capsules in the Archive (the capsules in the one dark blade of the first server rack, among
  blades with their lights on; it slides out like a drawer), and the wristband, map piece B3 and
  the recorder in the Wing. Map piece B1 is missing here: it is hidden in Chapter 3's Service Tunnels.
  The Records Archive also has Subject 04's personnel file (WITHDRAWN), optional evidence in its own drawer.

## Chapter 3 - THE HIDDEN TRUTH (five logical rooms)

Theme: the hidden truth. The CHAPTER 2 COMPLETE screen now has **CONTINUE — CHAPTER 3** (same save, full lives, the
Recovery Ward). Data: `src/data/chapter3/` (rooms, puzzles, objectives, journal, dialogue), merged into the same tables
as Chapter 2. One area per room, one-way doors with "stay and keep looking". HUD: "ROOM 1/5 · RECOVERY WARD".
Flags: `room.ch3.r1..r5.entered/solved/done`, `stay.ch3.r1..r5`, `chapter.ch3.started`, `chapter.ch3.done`.
Medium difficulty: three required puzzles per room, each needing two or three sources, often with a twist (a crossed-out
line, a label printed backwards, a rule with an exception); sequences of 6 and 7 symbols, quicker. Five hints each.

1. **Recovery Ward** (`ward`): beds 01-07, and where bed 04 stood only an outline on the floor. Inspection: nurse
   terminal, charts of beds 01-03, the chart of bed 07, ward board, medicine cabinet, vitals monitor. Puzzles: the wake
   register (times in two formats, sorted), the medicine cabinet (bed 07's chart through the board's marks, minding the
   crossed-out line), the vitals trace (6 symbols).
2. **Dormitory** (`dorm`): bunks 01-08, lockers 01-08 (04 and 07 IN USE), the warden's desk. Inspection: rules,
   logbook, locker nameplates, tally marks under bunk 07, a floor vent. Puzzles: locker 07 (marks + bunk: 1707),
   the reading lamps (three sources and one exception), the vent grid (dots, two ways to finish).
3. **Reset Theatre** (`theatre`): the reset chair, its console, the protocol poster, a capsule dispenser, the headset
   trolley, the session terminal. Puzzles: the reset protocol (poster with gaps + the console log), the headset
   (the poster's pattern minus two rows), the session reel (its label printed backwards).
4. **Cycle Control** (`control`): eight dark subject feeds (S04: no record), the cycle board, Subject 08's screen, the
   printer, the override console. Puzzles: the feeds (WITHDRAWN subjects are still on site; the screens light up, all
   but S04), Subject 08's preparation (dated slips; the start waits for Subject 07's outcome), the override (7 symbols).
5. **Service Tunnels** (`tunnels`): Subject 04's camp behind the pipes, drawings, valves, pipe tags, the maintenance
   map, the service lift. Puzzles: the valves (Subject 04's drawing, counted from the other side), the map (follow the
   pipe tags), the lift (a three-digit day). Optional: a tin box that the small key from the dormitory opens.
   Walking out to the lift shows CHAPTER 3 COMPLETE (next: Chapter 4, not built yet).

- **NOVA is irritated** (`nova: 'irritated'` in `level.js`, `src/narrative/NovaMood.js`). Words and face only: it never
  costs a life, a coin or anything else, and there are still no punishments. She is irritated when the player:
  asks about Subject 04 again (from the second question in the chapter: "You have asked about Subject 04 before,
  Subject 07." and two stronger lines), keeps staring at the glass ("Stop looking at the glass, Subject 07." and two
  more), or lingers once a room's corridor exit is open (at 30, 60 and 90 s, once each per room: "The door is open,
  Subject 07. Please proceed.", "You are finished here. There is no reason to stay.", "Your delay has been recorded,
  Subject 07."). These notes are red-edged and spoken in her cold tone; in conversations her face turns cold, angry or
  lying. The time only counts while the game runs (not paused), and a remark waits until she has finished speaking.
  A hidden count is kept for later chapters and the endings.
- **Subject 04, more than in Chapter 2:** twelve hidden things (2-3 per room, after staying): bed tag, pill diary,
  drawing of the building, small brass key ("down"), dormitory photograph, cut electrode wire, empty foil strip, torn
  printout, visitor badge 04, map fragment B1, candle stub, cassette tape. Three whispers per room, the figure every
  15-30 s, and in every room a message scratched into a wall that can be read without staying (optional journal entries).
  Nothing releases Subject 04 on record. Subject 07's own past stays vague: only hints, no sealed letter opened.
- **Saves:** no new save version (still 5). The new rooms, puzzles, items and journal entries are new ids, which the
  save sanitiser learns from the data. NOVA's irritation is kept in `narrative.choices` (`nova.irritation`,
  `nova.asked04`, numbers, which saves already accept) and the linger remarks as flags (`nova.linger.<room>.<n>`), so
  no migration is needed and older saves load unchanged.
- The "found here" note after taking everything Subject 04 hid in a room now says "Kept for later." in every chapter.

## Phase 3 - THE ARRIVAL (history: four areas, two logical rooms)

> Superseded by the restructure above: the Observation Room, the Exit Chamber, the exit code, the keypad and Endings A/B
> no longer exist. This section is kept as the record of how Phase 3 was built.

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
**Difficulty, Chapter 1 vs Chapter 2** (`src/data/puzzles.js`): `PUZZLES_CH2` keeps every puzzle exactly as hard as it was
tuned; it is kept for Chapter 2. Chapter 1 plays `PUZZLES`, the same puzzles made easier by `CHAPTER1_EASIER`: sequences of
4 / 4 / 5 symbols instead of 5 / 6 / 7, shown more slowly; 3 answer options instead of 4 (aptitude screen with a simpler
series, occupancy audit, last question); 3 timeline cards instead of 4; 3 pink dots instead of 6 on the circuit board and
2 numbered dots instead of 3 on the power grid; and the method notes once shown only to struggling players are shown to
everyone, with new ones for the dial locks, the DAYS lock, the arrival clock and the cell control. Clues, rewards, digits,
the exit code and the number of puzzles are unchanged.
**Code order:** the digits are listed by where they were found, never in code order. The order is spoken on a tape in the
Observation Room (the "processing sequence"), so the player has to find and apply it.
**Narrative:** NOVA dialogue is data (`src/data/dialogue.js`): conditional lines, answer choices (keys 1-3 or click),
a personality that changes with the evidence found. Journal entries marked optional/restricted are the evidence.
After each reply the other answers can be tried too; only the first answer counts towards the ending. Every answer can
be used once per game: afterwards it stays listed, ticked and greyed ("ASKED"), and cannot be picked again, also when the
conversation is opened later (flags `asked.<dialogue>.<node>.<n>`, saved like every flag).
**Intro** (`src/data/intro.js`, `src/narrative/Intro.js`): about **two minutes** when not skipped (11 shots, ~125 s), told by
NOVA: an ordinary evening alone in his flat, the advertisement on television, the application with its strange questions,
three weeks of medical pre-screening (card), the letter of admission, the journey and the visitor pass (phone, keys and
wallet kept at the gate), the arrival in the quiet facility, the hesitation at the pod, the countdown, and the wake. It ends
with the first steps out of the pod, where the player takes over. Each line may carry its own `tone`; the cards of
#intro are listed in `INTRO_CARDS`; shots in the flat are marked `home`. Space, Enter or Esc skips it; Continue and Retry do not play it.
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
**The shadow** (`src/world/GlassShadow.js`): a figure drawn to the proportions of the player's own avatar (the same short
hair, rounded shoulders, jumpsuit with its lit collar, cuffs and chest badge) follows the player behind the glass, in short
irregular glimpses, and is gone when the player comes close. Every room has three or four glass panes on its walls
(`wallGlass` in `rooms.js`, listed in `shadow.glass`); `GlassFigures` keeps the figure in one pane at a time and moves it to
another pane near the player (one in view if possible) after each glimpse. It is Subject 04, and it is faint: a blurred
shape at most about a third opaque (`FADED`), easy to miss unless you look. Once seen, NOVA can be asked about it once, and gently calls it imagination.
**Subject 04** whispers from the Testing Room on (`whispers` in each room): each time the figure appears, at most every 25 s,
a quiet line in another voice with a breath sound, shown as a gold toast. These are the hints Subject 04 left behind.
**Left behind for Chapter 2:** at a room's one-way door, choosing to stay reveals Subject 04's hiding places in that
whole room. Chapter 1 is introductory, so the player should follow NOVA and find little evidence: Room 1 hides only
two (a service hatch behind the Reception desk, a Testing panel with a missing screw), Room 2 three (a wall tile
between the cabinets, a box taped behind the archive cabinet, a loose floor tile); Room 2's stay is offered at the
final exit, and the player walks back to the Observation Room. The other four things of Subject 04 (photograph,
wristband, map piece B2, capsules) keep their items (`reservedFor: 'ch2'`) for Chapter 2. Nothing lies on the floor in
plain sight. A faint gold "04" scratch shows on each once the player stays; opening it moves the cover. Picked up, they go into the inventory as gold items marked for
Chapter 2 (`chapter2: true` in `items.js`), are kept in the save, and are counted on the ending screen.
Staying is offered only once per room: having stayed, the next walk up to the door takes the player straight through.
The ending screen counts what Chapter 1 hides (x / 5).
**Subject 04** left everything behind: the access chip S-04 under the bench, the margin note in their file ("I never
left"), the desk-log note, the vent note, the 9 Chapter 2 items and the whispers. Subject 06 is still on the official
records (cell nameplate, released file, wall of names). Subject 04 was officially WITHDRAWN for repeated recall
of a prior cycle, and no record shows them leaving: the visitor log says "WITHDRAWN (no exit logged)", never released.
Internal ids follow the story (`item.chip-s04`, `item.s04-*`, flags `s04.*`, `s04-note-*`). Saves are version 2:
an older version-1 save is migrated on load (`migrate` in `SaveManager.js`), keeping its items, flags and opened
hiding places. Subject 06's own ids (`s06.read`, `jr.s06-file`, `file-s06`) are unchanged.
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
the ending). The final exit is Room 2's one-way door (stay once, or go). Walking through it shows the ending. A save made during the walk resumes there.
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
**Saves:** autosaved continuously, plus one checkpoint per logical room. After a game over, **Retry resumes exactly
where the last autosave was** (room, position, puzzles, items, journal, choices, coins) with full lives; the room
checkpoint is only a fallback if that save cannot be read. Save version 3 (older saves are migrated: v1 -> v2 renames
Subject 04's ids, v2 -> v3 adds the logical-room flags and keeps every item already found).
Continue restores room, position, narrative choices and, once finished, the ending screen.

### Tested
Results after the latest change: **Chapter 3** (five rooms, NOVA irritated, Subject 04's twelve things). Before it: the jump, the server blade, the figure drawn like Subject 07, the intro voice; before
them: room numbers in the Transfer Corridor, entrance doors with signs, the new character; before them: the two-minute intro; before it: no Subject 04 in Chapter 1, signs, the walk-in booth, the voice):
- `npm run build`: OK.
- `node tests/sim.mjs`: all Phase 1 logic tests passed. `node tests/phase2.mjs`: all Phase 2 logic tests passed.
- `node tests/chapter3.mjs` (new): all 136 checks passed. Chapter data (five rooms in order, one-way doors, NOVA irritated, no punishments, the end screen); for every room: unique ids, everything highlighted exists, every object reachable (inside the room, not inside furniture, not too close to another), journal entries and conversations exist, three puzzles whose clues are all in that room, five hints each, every task can be completed by playing; no compass words; every puzzle's answer is valid and matches its clues, the vent grid has exactly two ways to finish; the maintenance map (every pipe tag is a step of the answer, start and end named WATER IN / DRAIN, a wrong order says how many sections are right, other order puzzles unchanged); a full play-through of the five rooms with the real managers (puzzles locked until their clues are found, doors open, rooms solved, no life lost); a Chapter 3 save with NOVA's irritation count loads back; Subject 04's twelve things each hidden once, three whispers per room, the figure every 15-30 s, the scratched messages readable without staying, no release record; NovaMood (the first question about Subject 04 is free, then the lines; the stare lines; linger remarks at 30/60/90 s only once the exit is open, not while paused, waiting while NOVA speaks, not repeated after a reload, one set per room; no lives or coins lost).
- `node tests/phase3.mjs`: all 351 checks passed (updated for Chapter 3: ten rooms, twenty hiding places, eight Chapter 2 and twelve Chapter 3 items; the Chapter 1-only rules no longer read Chapter 3's conversations). New checks: the jump (height, landing, no double jump, a low obstacle still blocks, no jump under a punishment), Subject 04's blade inside the server rack among lit blades, the intro tones; the W1-W4 signs above their windows, the entrance doors and their signs, the character (pivots, face, knees and elbows, height 1.85 m, knees bend when walking); the intro lasts about two minutes, its shots are in order, every card exists, every line has time to be said; no figure, whispers, hiding places or chip in Chapter 1;
  two whispers and rare apparitions per Chapter 2 room; the eight Chapter 2 hiding places (keycard half in the Transfer
  Corridor) open and close like drawers and are empty afterwards; NOVA kind in the Transfer Corridor; the first Testing
  Room talk without the "not relevant" line; the signs (doors, cells, booth); the booth door collider, and a log reachable
  only inside the booth; the voice tones and voice choice; the v4 -> v5 save migration.
- `node tests/e2e-ch3.mjs` (new, headless Chrome, software WebGL): all 134 checks passed. It saves at the start of Chapter 3 and loads it with Continue, then plays the five rooms through the real UI: every inspection, all fifteen puzzles with real clicks, the scratched message before staying, "Where is bed 04?" (a cold face, no remark yet), 30 s after the ward's exit opened "The door is open, Subject 07. Please proceed." (red-edged, counted, no life lost), staying and taking Subject 04's things in the ward, dorm and tunnels ("Kept for later."), a reload in the Dormitory, staring at the glass ("Stop looking at the glass"), a second question about Subject 04 (an angry face, then "You have asked about Subject 04 before"), the feeds lighting up, the maintenance map screen (water-flow wording, WATER IN / DRAIN slots, no Chapter 1 text), the tin box opened with the dorm key, CHAPTER 3 COMPLETE (8 / 12 of Subject 04's things, no button to Chapter 4), and Continue showing it again. No console errors.
- `node tests/e2e.mjs` (headless Chrome, software WebGL): all 313 checks passed (new: CHAPTER 2 COMPLETE has CONTINUE — CHAPTER 3, which leads into the Recovery Ward with the HUD "ROOM 1/5 · RECOVERY WARD" and the items kept; before that: a real SPACE press jumps and lands, the figure in the glass drawn like the player, the dark server blade; the Transfer Corridor room numbers and entrance sign, the closed entrance door). Run 1 first plays the whole intro (all ten shots before the wake, the four cards, screenshots of the evening, the screening and the visitor pass), then Chapter 1: no figure or
  whispers, door signs, the drawer and locker animations, a reload, then the plain "LEAVE THE ARRIVAL WING?" question
  (Not yet, asked again, Go) and CHAPTER 1 COMPLETE. Run 2: mandatory content only, a game over and Retry, then all of
  Chapter 2. It stays in the Transfer Corridor and takes map B2 and the keycard half; the hiding place slides open and
  closes, and is empty later. NOVA answers kindly there. The keycard opens the hatch. It walks into the booth with real
  key presses and reads the log at the desk. Picking the last journal entry keeps the list scrolled. CHAPTER 2 COMPLETE
  counts 2 / 8.
- Not tested: a human playthrough (also of Chapter 3's difficulty); the glass stare in Chapter 3 is forced in the e2e test (the look itself is the same code as in Chapter 2); how the voice sounds (depends on the voices installed on the player's device); how
  the signs and animations look on a real GPU.

### Known limitations / assumptions
- Tape recordings are text transcripts with a tape sound effect, not recorded voice.
- The puzzle screens are mouse-driven; dialogue answers also work with keys 1-3.
- Character customization UI and full audio (ambience, music) are still to come (Phase 4).
- The e2e test was only run in headless Chromium with software WebGL; no real-GPU or gamepad testing yet.
- The old Phase 1-2 browser test is kept as `tests/e2e-phase2.legacy.mjs.txt` (not run; its data assumptions are outdated).
