import { Intro, HANDOVER } from '../narrative/Intro.js';
import * as THREE from 'three';
import { EventBus } from './EventBus.js';
import { GameState, MAX_LIVES } from './GameState.js';
import { SaveManager } from './SaveManager.js';
import { Input } from './Input.js';
import { RoomManager } from '../world/RoomManager.js';
import { EnvironmentManager } from '../world/EnvironmentManager.js';
import { InteractionSystem } from '../world/InteractionSystem.js';
import { ExitController } from '../world/ExitController.js';
import { resolveContent } from '../world/InteractionContent.js';
import { CharacterModel } from '../player/CharacterModel.js';
import { PlayerController } from '../player/PlayerController.js';
import { CameraController } from '../player/CameraController.js';
import { ObjectiveManager } from '../progression/ObjectiveManager.js';
import { HintManager, FREE_PER_ROOM, OFFER_SECONDS } from '../progression/HintManager.js';
import { CoinManager, HINT_COST, ROOM_REWARD } from '../progression/CoinManager.js';
import { LivesManager } from '../progression/LivesManager.js';
import { DifficultyManager } from '../progression/DifficultyManager.js';
import { InventoryManager } from '../inventory/InventoryManager.js';
import { JournalManager } from '../investigation/JournalManager.js';
import { EvidenceManager } from '../investigation/EvidenceManager.js';
import { DialogueManager } from '../narrative/DialogueManager.js';
import { RoomProgress } from '../progression/RoomProgress.js';
import { PuzzleManager } from '../puzzles/PuzzleManager.js';
import { PuzzleRegistry } from '../puzzles/PuzzleRegistry.js';
import { OBJECTIVE_SETS } from '../data/objectives.js';
import { ROOMS } from '../data/rooms.js';
import { ITEMS } from '../data/items.js';
import { JOURNAL, CATEGORIES, journalOfChapter } from '../data/journal.js';
import { PUZZLES } from '../data/puzzles.js';
import { LEVEL, CHAPTERS, placeOf, sameRoom, chapterOf } from '../data/level.js';
import { DIALOGUES } from '../data/dialogue.js';
import { NovaVoice } from '../audio/NovaVoice.js';
import { FigureBehind } from '../world/GlassShadow.js';
import { GRIP, ICE } from '../player/PlayerController.js';
import { Punishments, PUNISHMENTS, secondsOf, unsteadiness } from '../narrative/Punishments.js';
import { NovaMood } from '../narrative/NovaMood.js';

/** What NOVA says when she catches the player looking for the woman in the glass. */
const CAUGHT = [
  'I saw you looking. There is no one there.',
  'Still looking for her? She does not exist.',
  'You keep checking the glass. I keep checking you.',
];
// Chapter 1 (LEVEL.novaPunishes off): when NOVA notices the long look she only worries about the player
const NOTICED_KIND = [
  'Are you all right, Subject 07? You keep looking at the glass.',
  'Your eyes are tired. Look at something close for a moment. It helps.',
  'Nothing in the glass can hurt you. I am keeping watch.',
];
// Chapter 2 (NOVA evasive, still no punishments): she notices the long look, denies it and moves the player on
const NOTICED_EVASIVE = [
  'There is nothing in the glass, Subject 07. Please continue.',
  'Your attention keeps drifting to the windows. That has been noted.',
  'Those rooms are empty. They have been empty for a long time.',
];
// What the prompt adds once the object was inspected (world/InteractionSystem.js draws the matching marker)
const INSPECTED_TAG = { done: '   \u2713 INSPECTED', open: '   \u2713 INSPECTED \u00B7 STILL TO SOLVE' };
const CHAPTER_END = '#chapter-end'; // the one-way prompt at the final exit (no next area)
const KIND_MOOD = { angry: 'calm', cold: 'calm', lie: 'calm' }; // the faces NOVA does not show while she is kind
import { Sfx } from '../audio/Sfx.js';
import { UIManager } from '../ui/UIManager.js';
import { PuzzleUI } from '../ui/PuzzleUI.js';
import { InventoryUI } from '../ui/InventoryUI.js';
import { JournalUI } from '../ui/JournalUI.js';

const wrapAngle = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};

const OVERLAY_MODES = ['panel', 'puzzle', 'inventory', 'journal'];
const STUCK_SECONDS = { guided: 40, standard: 75, expert: 150 };

/** Everything the save needs to recognise: unknown ids in a modified save are dropped. */
export function knownIds() {
  const effects = new Set();
  for (const room of Object.values(ROOMS)) {
    for (const it of room.interactables) {
      if (it.effects) effects.add(it.id);
      if ((it.variants ?? []).some((v) => v.effects)) effects.add(`${it.id}#v`);
    }
  }
  for (const p of Object.values(PUZZLES)) if (p.effects) effects.add(`puzzle:${p.id}`);
  return {
    rooms: new Set(Object.keys(ROOMS)),
    items: new Set(Object.keys(ITEMS)),
    journal: new Set(Object.keys(JOURNAL)),
    puzzles: new Set(Object.keys(PUZZLES)),
    effects,
  };
}

const WHISPER_GAP = 25; // seconds at least between two whispers
const WHISPER_WAIT = 15; // seconds a whisper may wait for NOVA to finish before it is dropped
const CALM = 15; // seconds of grace after the player gets control, before NOVA watches for staring at the glass

/**
 * Game owns the loop and wires systems together through the EventBus.
 * Modes: menu | intro | playing | panel (inspecting / dialogue) | puzzle | inventory | journal | paused | cutscene | transition | gameover | ending
 */
export class Game {
  constructor(container) {
    this.container = container;
    this.mode = 'menu';
    this.bus = new EventBus();
    this.state = new GameState(this.bus);
    this.input = new Input();
    this.clock = new THREE.Clock();
    this.pendingCutscene = false;
    this.cutscene = null;
    this.intro = null;
    this.panelPuzzle = null;
    this.currentPuzzle = null;
    this.stuck = 0;
    this._pausedAt = -1e9;
    this._expectUnlock = false;
    this._lockTouched = -1e9;
    this._cutCam = new THREE.PerspectiveCamera();
    this._posTimer = 0;
    this._roll = 0; // camera tilt (a punishment)
    this._caught = 0; // times NOVA caught the player looking for the figure
    this.mood = new NovaMood(this.state); // Chapter 3: NOVA's irritation and the linger remarks (words and face only)
    this._calm = 0; // seconds before NOVA starts watching where the player looks
    this._whispered = -1e9; // when Subject 04 last whispered (ms)
    this._whisperIndex = {};
    this._pending04 = null; // a whisper waiting for NOVA to finish: { text, until }
    this._returnMode = 'playing';
    this.transition = null;
    this.fadeEl = document.getElementById('fade');

    // Renderer / scene
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);
    this.canvas = this.renderer.domElement;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);

    // Save + settings
    this.save = new SaveManager({
      bus: this.bus,
      state: this.state,
      known: knownIds(),
      getPosition: () => this._position(),
    });
    this.settings = this.save.loadSettings();

    // Gameplay systems (all read through `state`)
    this.lives = new LivesManager({ bus: this.bus, state: this.state, max: MAX_LIVES });
    this.inventory = new InventoryManager({ bus: this.bus, state: this.state, items: ITEMS });
    this.journal = new JournalManager({ bus: this.bus, state: this.state, entries: JOURNAL });
    this.evidence = new EvidenceManager({ state: this.state, entries: JOURNAL });
    this.difficulty = new DifficultyManager({
      bus: this.bus,
      state: this.state,
      puzzles: PUZZLES,
      getSetting: () => this.settings.difficulty,
    });
    this.puzzles = new PuzzleManager({
      bus: this.bus,
      state: this.state,
      defs: PUZZLES,
      registry: PuzzleRegistry.withDefaults(),
      ctx: {},
      getProfile: () => this.difficulty.profile,
    });
    this.roomProgress = new RoomProgress({ bus: this.bus, state: this.state, puzzles: PUZZLES, rooms: ROOMS });
    this.dialog = new DialogueManager({ bus: this.bus, state: this.state, dialogues: DIALOGUES, journal: this.journal, stern: !!LEVEL.novaPunishes });
    this.objectives = new ObjectiveManager({ bus: this.bus, state: this.state, set: OBJECTIVE_SETS[this.state.currentRoom] });
    this.coins = new CoinManager({ bus: this.bus, state: this.state });
    this.hints = new HintManager({ bus: this.bus, objectives: this.objectives, coins: this.coins, state: this.state, getProfile: () => this.difficulty.profile });
    this.exit = new ExitController();
    this.sfx = new Sfx();
    this.sfx.setVolume(this.settings.volume);
    this.sfx.setMuted(this.settings.muted);
    this.voice = new NovaVoice();
    this.voice.onWhisperCut = () => this.sfx.stopWhisper(); // NOVA speaks: the breath stops with the whisper
    this.voice.configure(this.settings);

    // World
    this.env = new EnvironmentManager(this.scene);
    this.rooms = new RoomManager(this.scene, this.bus);
    this.model = new CharacterModel();
    this.scene.add(this.model.root);
    this.behind = new FigureBehind(this.scene);
    this.player = null;
    this.cameraCtl = null;
    this.interaction = null;
    this.room = null;

    // UI
    this.ui = new UIManager({
      onNewGame: () => this.requestNewGame(),
      onConfirmNew: () => {
        this.ui.showConfirm(false);
        this.newGame();
      },
      onContinue: () => this.continueGame(),
      onResume: () => this.resume(),
      onMainMenu: () => this.goToMenu(),
      onRetry: () => this.retry(),
      onSettings: (s) => this.applySettings(s),
      onPanelAction: () => this.beginPanelPuzzle(),
      onChoice: (i) => this.chooseDialogue(i),
      onNextChapter: () => this.startNextChapter(),
    });
    const listVoices = () => this.ui.setVoices(this.voice.voiceNames(), this.settings.voiceName);
    listVoices();
    globalThis.speechSynthesis?.addEventListener?.('voiceschanged', listVoices); // Chrome loads them late
    this.ui.setSettings(this.settings);
    this.punish = new Punishments({
      say: (line) => {
        this._nova(line, 4500);
        this.ui.glitch();
        this.sfx.glitch();
      },
      on: {
        stare: (on) => this.ui.stare(on),
        vision: (on) => this.ui.blur(on),
        blackout: (on) => {
          this.env.setPower(on ? 0 : 1);
          // The exposure hides the whole room; only the player stays faintly lit, with the figure behind them
          this.model.root.traverse((o) => {
            if (!o.material) return;
            o.material.toneMapped = !on;
            o.material.needsUpdate = true;
          });
          this.behind.show(on);
        },
        // Only the display: the real number of lives never changes
        lives: (on) => {
          this.ui.hud.setLives(on ? Math.min(1, this.state.lives) : this.state.lives, MAX_LIVES);
          this.ui.hud.lives.classList.toggle('seized', on);
        },
      },
    });
    this.puzzleUI = new PuzzleUI({
      root: this.ui.el.puzzle,
      submit: (answer) => this.puzzles.submit(this.currentPuzzle.id, answer),
      onHint: (def) => this.hints.requestFor(def),
      hintButton: (def) => this._hintButton(def),
      onClose: () => this.closePuzzle(),
      onSolved: (def) => this.puzzleSolved(def),
      getProfile: () => this.difficulty.profile,
    });
    this.inventoryUI = new InventoryUI({ root: this.ui.el.inventory, getItems: () => this.inventory.list() });
    this.journalUI = new JournalUI({
      root: this.ui.el.journal,
      getEntries: () => this.journal.list(),
      categories: CATEGORIES,
      onRead: (id) => this.journal.markRead(id),
    });

    this.buildLevel();
    this.env.initParticles(this.room.data.size);
    this._refreshHud();
    this._refreshMenu();
    this._bindEvents();
  }

  // ------------------------------------------------------------------ level / world

  /** (Re)build the room from data and restore everything the state says has happened. Safe to call repeatedly. */
  buildLevel() {
    this.interaction?.dispose();
    this.room = this.rooms.load(this.state.currentRoom);
    const spawn = this.room.data.spawn;
    if (!this.player) {
      this.player = new PlayerController({
        model: this.model,
        colliders: this.room.colliders,
        spawn,
        getFloorHeight: (x, z) => this.room.getFloorHeight(x, z),
      });
      this.cameraCtl = new CameraController(this.camera, this.room.colliders, { yaw: spawn.yaw });
    } else {
      this.player.colliders = this.room.colliders;
      this.cameraCtl.colliders = this.room.colliders;
    }
    const pos = this.state.position;
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.z) && this._insideRoom(pos.x, pos.z)) {
      this.player.teleport(pos.x, pos.z);
      this.cameraCtl.yaw = Number.isFinite(pos.yaw) ? pos.yaw : spawn.yaw;
    } else {
      this.player.teleport(spawn.x, spawn.z);
      this.cameraCtl.yaw = spawn.yaw;
    }
    this.cameraCtl.pitch = 0;
    this.cameraCtl.update(1, this.player.position);

    this.interaction = new InteractionSystem({ scene: this.scene, bus: this.bus, room: this.room, statusOf: (it) => this._inspectStatus(it) });
    this.interaction.locked = false;
    this.exit.setRoom(this.room);
    this.dialog.stern = !this._novaKind; // a cold face for unwanted answers, only where NOVA is no longer kind
    this.objectives.setSet(OBJECTIVE_SETS[this.state.currentRoom]);
    this.mood.enter(this.room.data.id); // the linger timer starts again in every room
    this.roomProgress.check(this.state.currentRoom); // repairs a save made between the last solve and the flag
    this._checkLogicalRooms();
    this._syncWorld();
  }

  _insideRoom(x, z) {
    const { w, d } = this.room.data.size;
    const { corridor: c, door } = this.room.data;
    if (Math.abs(x) <= w / 2 - 0.3 && Math.abs(z) <= d / 2 - 0.3) return true;
    return !!(c && door && this.state.getFlag(door.openFlag) && z < -d / 2 && z > -d / 2 - c.depth - 3);
  }

  _position() {
    if (!this.player || this.mode === 'menu' || this.mode === 'intro') return null;
    const p = this.player.position;
    return { x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: +this.cameraCtl.yaw.toFixed(3) };
  }

  /** Put the freshly built room into the state's current condition (instantly, no sounds or toasts). */
  _syncWorld() {
    const room = this.room;
    const data = room.data;
    for (const p of data.props) if (p.appearsWith) room.setPropVisible(p.id, this.state.getFlag(p.appearsWith));
    for (const it of room.interactables) if (it.def.appearsWith) it.enabled = this.state.getFlag(it.def.appearsWith);
    for (const fc of data.flagColors ?? []) if (this.state.getFlag(fc.flag)) room.setPropColor(fc.prop, fc.color);
    if (data.door && this.state.getFlag(data.door.openFlag)) room.door?.openInstant();
    const solved = this._finalExitOpen(data) || this.state.getFlag(`room.${data.id}.solved`);
    if (data.corridor?.status) room.setPropColor(data.corridor.status, solved ? 0x34f5a1 : 0xff3b6b);
    if (solved) this.exit.openDoor(true);
    if (this.state.getFlag(`room.${data.id}.solved`)) this.state.setFlag(`room.${data.id}.exitOpen`, true); // restored open
    for (const key of this.state.effects) {
      if (key.startsWith('puzzle:')) this._runEffects(PUZZLES[key.slice(7)]?.effects, null, true);
      else if (key.endsWith('#v')) {
        const it = room.interactables.find((i) => `${i.id}#v` === key);
        if (it) for (const v of it.def.variants ?? []) this._runEffects(v.effects, it, true);
      } else {
        const it = room.interactables.find((i) => i.id === key);
        if (it) this._runEffects(it.def.effects, it, true);
      }
    }
  }

  /** Things that only appear once `flag` is set (what Subject 04 left behind, after the player chose to stay). */
  _showAppearing(flag) {
    for (const p of this.room.data.props) if (p.appearsWith === flag) this.room.setPropVisible(p.id, true);
    for (const it of this.room.interactables) if (it.def.appearsWith === flag && !this.state.effects.includes(it.id)) it.enabled = true;
  }

  /** The notes of Subject 04 in this room, and how many have been picked up. */
  _notes() {
    const list = this.room.interactables.filter((it) => it.def.appearsWith?.startsWith('stay.'));
    return { list, found: list.filter((it) => this.state.getFlag(it.def.setsFlag)).length };
  }

  _countNotes() {
    const { list, found } = this._notes();
    const all = `s04.${this.room.data.id}.all`;
    if (found) this.state.setFlag('s04.found', true); // NOVA can tell, at the very end
    if (list.length && found === list.length && !this.state.getFlag(all)) {
      this.state.setFlag(all, true);
      this.ui.hud.toast(`SUBJECT 04 \u2014 ${found} of ${found} found here. Kept for later.`, 'good', 6000);
    }
  }

  /** Label and look of the puzzle screen's hint button: free hint, extra hint for a coin, waiting for the second press. */
  _hintButton(def) {
    const next = this.hints.nextFor(def);
    if (next === 'buy') return { text: `HINT \u00B7 ${HINT_COST} COIN (H)`, cls: 'buy' };
    if (next === 'confirm') return { text: `BUY FOR ${HINT_COST} COIN? (H)`, cls: 'confirm' };
    if (next === 'free') return { text: `HINT (H) \u00B7 ${this.hints.freeLeft} FREE`, cls: '' };
    return { text: 'HINT (H)', cls: '' };
  }

  /** Subject 04 whispers when the figure shows itself in the glass, from the second room on, now and then. */
  _whisper(room) {
    const lines = this.room.data.whispers;
    if (!lines?.length || this.room.data.gentle || this.mode !== 'playing' || performance.now() - this._whispered < WHISPER_GAP * 1000) return;
    const i = (this._whisperIndex[room] = ((this._whisperIndex[room] ?? -1) + 1) % lines.length);
    this._say04(lines[i]);
  }

  /** Subject 04 speaks only when NOVA is silent: otherwise the whisper waits (a while) until she has finished. */
  _say04(text, { keep = false } = {}) {
    this._whispered = performance.now();
    if (this.voice.speaking || this.mode !== 'playing') {
      // `keep`: an important line (after staying) waits as long as it takes; a passing whisper only a while
      this._pending04 = { text, keep, until: keep ? Infinity : performance.now() + WHISPER_WAIT * 1000 };
      return;
    }
    this._pending04 = null;
    this.ui.hud.toast(`\u201C${text}\u201D`, 'whisper', 6000);
    this.sfx.whisper();
    this.voice.whisper(text);
  }

  /** NOVA's reaction to evidence the player just found: said once the player is back in control and she is quiet. */
  _pendingNova() {
    if (!this._novaLater || this.voice.speaking || this.mode !== 'playing' || this.transition) return;
    const line = this._novaLater;
    this._novaLater = null;
    this._nova(line, 7500, { irritated: this._novaIrritated });
  }

  /** A waiting whisper, once NOVA is quiet and the player is back in control. Dropped if it has waited too long. */
  _pendingWhisper() {
    const p = this._pending04;
    if (!p) return;
    if (performance.now() > p.until) this._pending04 = null;
    else if (!this.voice.speaking && this.mode === 'playing') this._say04(p.text, { keep: p.keep });
  }

  /** The player walks on without staying: Subject 04 falls silent (voice, breath and the words on screen). */
  _hush04() {
    this._pending04 = null;
    this.voice.stopWhisper();
    this.sfx.stopWhisper();
    for (const el of document.querySelectorAll('#toasts .toast.whisper')) el.remove();
  }

  /** The player chose to stay at the one-way door (only offered once per room): Subject 04's things show up here. */
  _stayed() {
    const at = placeOf(this.room.data.id);
    const roomId = at?.room.id ?? this.room.data.id;
    const flag = `stay.${roomId}`;
    const { total } = this._roomNotes(roomId);
    if (!total || this.state.getFlag(flag)) return; // nothing hidden here (Chapter 1): there is no "stay" to remember
    this.state.setFlag(flag, true);
    const where = at && at.room.areas.length > 1 ? 'in these rooms. You can walk back' : 'here';
    this._say04(`You stayed. Good. I left ${total === 1 ? 'something' : `${total} things`} for you ${where}. Look closely at the walls.`, { keep: true });
  }

  /** One-time world reactions (drawer slides, chip vanishes, panel opens...). `instant` = restoring a save. */
  _runEffects(effects, interactable, instant = false) {
    for (const e of effects ?? []) {
      if (e.type === 'slideProp') this.room.slideProp(e.id, e.delta, instant ? 0 : e.duration);
      else if (e.type === 'hideProp') this.room.setPropVisible(e.id, false);
      else if (e.type === 'setPropColor') this.room.setPropColor(e.id, e.color);
      else if (e.type === 'disable' && interactable) interactable.enabled = false;
      else if (e.type === 'setCollider') this.room.setColliderEnabled(e.id, e.enabled); // e.g. the booth door, once open
      else if (e.type === 'giveItem' && !instant) this.inventory.add(e.id);
    }
  }

  _applyOnce(key, effects, interactable) {
    if (!effects || this.state.effects.includes(key)) return;
    this.state.effects.push(key);
    this._runEffects(effects, interactable, false);
    this.bus.emit('effects:applied', { key });
  }

  /** "ROOM 1/2 · RECEPTION ROOM": the logical room of the chapter, then the area the player is in. */
  _roomLabel(id = this.room.data.id) {
    const at = placeOf(id);
    return at ? `ROOM ${at.roomIndex + 1}/${at.chapter.rooms.length} \u00B7 ${ROOMS[id].name}` : ROOMS[id].name;
  }

  /** Subject 04's hiding places of a whole logical room (all its areas), and how many were opened. */
  _roomNotes(roomId) {
    const list = Object.values(ROOMS).flatMap((r) => r.interactables.filter((i) => i.appearsWith === `stay.${roomId}`));
    return { total: list.length, found: list.filter((i) => this.state.getFlag(i.setsFlag)).length };
  }

  /** A logical room is solved once every area of it is. */
  _checkLogicalRooms() {
    for (const chapter of CHAPTERS) {
      for (const r of chapter.rooms) {
        const done = r.areas.every((a) => this.state.getFlag(`room.${a}.solved`));
        if (done && !this.state.getFlag(`room.${r.id}.solved`)) this.state.setFlag(`room.${r.id}.solved`, true);
      }
    }
  }

  _refreshHud() {
    const hud = this.ui.hud;
    hud.setRoom(this._roomLabel());
    hud.setObjectives(this.objectives.snapshot());
    hud.setLives(this.state.lives, MAX_LIVES);
    hud.setCoins(this.coins.coins);
    hud.setBadges({ items: this.state.inventory.length, unread: this.journal.unreadCount });
  }

  // ------------------------------------------------------------------ events

  _bindEvents() {
    const hud = this.ui.hud;

    this.bus.on('interaction:available', (info) => hud.setPrompt(info ? info.prompt + (INSPECTED_TAG[info.status] ?? '') : null));
    this.bus.on('interaction:activated', ({ interactable }) => this._onInteract(interactable));

    this.bus.on('state:flag', ({ key }) => {
      if (/^room\.\w+\.solved$/.test(key)) this._checkLogicalRooms();
      for (const fc of this.room.data.flagColors ?? []) if (fc.flag === key) this.room.setPropColor(fc.prop, fc.color);
      this._showAppearing(key);
      if (key.startsWith('s04.note.')) this._countNotes();
      if (key === `corridor.${this.room.data.id}.entered`) {
        const id = this.room.data.id;
        const solved = this.state.getFlag(`room.${id}.solved`);
        this._nova(
          solved
            ? 'The way ahead is open, Subject 07.'
            : id === 'reception'
              ? 'This door requires authorization. The evaluation is not finished yet.'
              : 'The far door opens when this area is complete.',
        );
      }
    });

    // --- Tasks ---
    this.bus.on('objectives:changed', (snap) => hud.setObjectives(snap));
    this.bus.on('objective:completed', ({ objective }) => {
      hud.toast(`TASK COMPLETE \u2014 ${objective.title.replace(' (optional)', '')}`, 'good');
      this.sfx.complete();
    });
    this.bus.on('objective:revealed', ({ objective }) => {
      hud.toast(`NEW TASK \u2014 ${objective.title}`, 'info');
      this.sfx.blip();
    });

    // --- Room inspected: tell the player, then show the door opening (cutscene starts when the panel closes) ---
    this.bus.on('room:inspected', ({ room }) => {
      if (room !== this.room.data.id) return;
      const d = this.room.data;
      this.pendingCutscene = true;
      hud.banner('DOOR UNLOCKED', d.inspectedMessage ?? 'The door is unlocked.');
      this.voice.say(`${d.inspectedMessage ?? 'The door is unlocked.'}`); // the banner is the text for this
      this.sfx.chime();
    });
    this.bus.on('room:solved', ({ id }) => {
      if (id !== this.room.data.id) return;
      const d = this.room.data;
      if (d.corridor?.status) this.room.setPropColor(d.corridor.status, 0x34f5a1);
      this.exit.openDoor(false);
      hud.banner('ALL TASKS DONE', 'The door at the end of the corridor is opening');
      this.voice.say('All tasks complete, Subject 07. The corridor exit is opening.');
      this.sfx.chime();
    });
    this.bus.on('door:opening', () => this.sfx.door());
    this.bus.on('shadow:appeared', ({ room }) => this._whisper(room));
    this.bus.on('exit:opening', () => this.sfx.door());
    // "Inspection complete" only once every task of the room is done AND the way to the next room has opened
    this.bus.on('exit:opened', () => {
      const d = this.room.data;
      if (!this.state.getFlag(`room.${d.id}.solved`) || this.state.getFlag(`room.${d.id}.exitOpen`)) return;
      this.state.setFlag(`room.${d.id}.exitOpen`, true);
      if (!d.next) {
        // The last room of a chapter: its exit leads out of the chapter
        hud.banner('INSPECTION COMPLETE', 'Every task in this room is done. The way out is open.', 5200);
        this.voice.say('Inspection complete, Subject 07. The way out is open.');
      } else if (sameRoom(d.id, d.next)) {
        // The first area of a two-area room: the room goes on, so its inspection is not complete yet
        hud.banner('AREA CLEARED', `Every task in this area is done. The way on to the ${ROOMS[d.next].name} is open.`, 5200);
        this.voice.say(`Area cleared, Subject 07. The way on to the ${ROOMS[d.next].name} is open.`);
      } else {
        hud.banner('INSPECTION COMPLETE', `Every task in this room is done. The way to the ${ROOMS[d.next].name} is open.`, 5200);
        this.voice.say(`Inspection complete, Subject 07. The way to the ${ROOMS[d.next].name} is open.`);
      }
      this.sfx.chime();
    });

    // --- Puzzles, rewards, lives ---
    this.bus.on('puzzle:completed', ({ id, def }) => {
      this._applyOnce(`puzzle:${id}`, def.effects, null);
      hud.toast(`PUZZLE SOLVED \u2014 ${def.title}`, 'good');
      this.sfx.complete();
    });
    this.bus.on('puzzle:wrong', () => this.sfx.error());
    this.bus.on('puzzle:forgiven', () => this._nova('The first mistake is free. No life was lost.'));
    this.bus.on('lives:changed', ({ lives, delta }) => {
      hud.setLives(this.punish.is('lives') ? Math.min(1, lives) : lives, MAX_LIVES);
      if (delta < 0) hud.toast(`Lives remaining: ${lives}`, 'info', 3500);
    });
    this.bus.on('lives:depleted', () => this._gameOver());
    this.bus.on('inventory:added', ({ def }) => {
      hud.toast(`ITEM ACQUIRED \u2014 ${def.name}`, 'good', 5500);
      hud.setBadges({ items: this.state.inventory.length, unread: this.journal.unreadCount });
      this.sfx.blip();
    });
    this.bus.on('journal:added', ({ def }) => {
      hud.toast(`JOURNAL UPDATED \u2014 ${def.title}`, 'info', 4500);
      if (def.nova) this._novaLater = def.nova; // she reacts once the player is back in control (_pendingNova)
      hud.setBadges({ items: this.state.inventory.length, unread: this.journal.unreadCount });
    });
    this.bus.on('journal:read', () => hud.setBadges({ items: this.state.inventory.length, unread: this.journal.unreadCount }));

    // --- Hints ---
    this.bus.on('hint:show', ({ stage, total, text, source, paid, freeLeft }) => {
      const tag =
        source === 'nova'
          ? `NOVA // SUGGESTION ${stage}/${total}`
          : paid
            ? `HINT ${stage}/${total} \u00B7 BOUGHT FOR ${HINT_COST} COIN`
            : `HINT ${stage}/${total} \u00B7 ${freeLeft ? `${freeLeft} FREE LEFT IN THIS ROOM` : 'NEXT ONE COSTS A COIN'}`;
      hud.showHint(tag, text);
      this.sfx.hint();
      this.voice.say(text);
      this.puzzleUI.refreshHint();
    });
    this.bus.on('hint:offer', ({ cost, coins }) => {
      const msg = `The ${FREE_PER_ROOM} free hints of this room are used. This hint costs ${cost} Genesis coin (you have ${coins}). Press H again to buy it.`;
      hud.showHint('HINT \u00B7 COSTS 1 COIN', msg, OFFER_SECONDS * 1000);
      this.puzzleUI.refreshHint();
      setTimeout(() => this.puzzleUI.refreshHint(), OFFER_SECONDS * 1000 + 50); // the offer runs out
      this.sfx.blip();
    });
    this.bus.on('hint:poor', ({ cost }) => {
      hud.showHint('NO GENESIS COINS', `The free hints of this room are used, and a hint costs ${cost} Genesis coin. Clear a room and move on to earn one.`, 6000);
      this.puzzleUI.refreshHint();
      this.sfx.error();
    });
    this.bus.on('coins:changed', ({ coins, delta, reason, room }) => {
      hud.setCoins(coins, delta);
      if (reason === 'room') hud.toast(`+${delta} GENESIS COIN \u2014 ${ROOMS[room]?.name ?? 'room'} cleared (${coins} in total)`, 'good', 6000);
      this.puzzleUI.refreshHint();
    });
    this.bus.on('hint:none', () => this._nova('You need no further guidance for now.', 3500));

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    document.addEventListener('mousemove', (e) => {
      if (this.mode !== 'playing') return;
      if (document.pointerLockElement === this.canvas || e.buttons & 1) {
        this.cameraCtl.addLook(e.movementX, e.movementY);
      }
    });

    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === this.canvas) {
        // A lock that arrives late (requested just before a clickable panel opened) must not swallow the clicks
        if (!['playing', 'intro', 'cutscene', 'transition'].includes(this.mode)) this._releasePointer();
        return;
      }
      if (this._expectUnlock || performance.now() - this._lockTouched < 800) {
        this._expectUnlock = false; // we released (or re-requested) it ourselves moments ago: not the player pressing ESC
        return;
      }
      // Lock lost (usually ESC). A panel just closes; normal play pauses. Click the game to re-capture the mouse.
      if (this.mode === 'panel') this.closePanel();
      else if (this.mode === 'playing') this.pause();
      else if (this.mode === 'intro') this.intro.end();
    });

    // ESC when the pointer is not locked (when locked, the browser reports it via pointerlockchange)
    // SPACE jumps while playing: it must not also press a button that still has the focus, or scroll the page
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || this.mode !== 'playing') return;
      e.preventDefault();
      document.activeElement?.blur?.();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || e.repeat) return;
      if (!this.ui.el.settings.classList.contains('hidden')) return this.ui.showSettings(false);
      if (!this.ui.el.credits.classList.contains('hidden')) return this.ui.showCredits(false);
      if (this.mode === 'panel') this.closePanel();
      else if (this.mode === 'puzzle') this.closePuzzle();
      else if (this.mode === 'inventory') this.closeInventory();
      else if (this.mode === 'journal') this.closeJournal();
      else if (this.mode === 'playing') this.pause();
      // Some browsers report one ESC twice (mouse released, then the key): it must not pause and resume at once
      else if (this.mode === 'paused' && performance.now() - this._pausedAt > 300) this.resume();
      else if (this.mode === 'intro') this.intro.end();
    });

    window.addEventListener('beforeunload', () => this.save.flush());
    window.addEventListener('pagehide', () => this.voice.stop()); // otherwise browsers keep speaking after a reload
    document.addEventListener('visibilitychange', () => document.hidden && this.mode !== 'menu' && this.save.flush());

    this.canvas.addEventListener('click', () => {
      if (this.mode === 'playing' && document.pointerLockElement !== this.canvas) {
        this._requestLock();
      }
    });
  }

  _onInteract(interactable) {
    const def = interactable.def;
    const hud = this.ui.hud;
    if (def.back) return this.changeRoom(def.back, { back: true }); // the passage back to the previous area of this room
    this.mode = 'panel';
    this.interaction.locked = true;
    hud.setPrompt(null);
    this._releasePointer(); // the panel has clickable buttons (puzzle, answers); keys E / F / 1-3 work too

    // 1. An item that is used here (half a keycard at the hidden compartment of the Observation Wing)
    const u = def.uses;
    if (u && !this.state.getFlag(u.flag) && this.inventory.has(u.item) && !this.inventory.isUsed(u.item)) {
      this.inventory.use(u.item, def.id);
      this.state.setFlag(u.flag, true);
      hud.toast(u.message, 'good', 5500);
      this.sfx.complete();
      hud.setBadges({ items: this.state.inventory.length, unread: this.journal.unreadCount });
    }

    // 1a. A cabinet or drawer: it opens while its panel is open and closes after (a locked one only rattles)
    if (def.opens) {
      const locked = !!def.opens.lockedUntil && !this.state.getFlag(def.opens.lockedUntil);
      this.room.operate(def.opens, true, { locked });
      if (locked) this.sfx.blip();
    }

    // 1b. The life-sign scan: once every system it needs is online, it runs instead of the plain panel
    if (def.scan && !this.state.getFlag(def.scan.flag) && def.scan.requires.every((f) => this.state.getFlag(f))) {
      this.state.setFlag(`seen.${this.room.data.id}.${def.id}`, true);
      return this._runScan(def);
    }

    // 2. What the panel says (decided before this interaction's own flag is set)
    const rp = this.roomProgress.progress(this.room.data.id);
    const tokens = { ...this.objectives.counts(), left: rp.total - rp.done };
    const content = resolveContent(def, (f) => this.state.getFlag(f), tokens);
    const ex = content.extras ?? {};

    // 3. Consequences: world effects, flags, journal. The object now counts as inspected (marker turns green / amber)
    this.state.setFlag(`seen.${this.room.data.id}.${def.id}`, true);
    this._applyOnce(def.id, def.effects, interactable);
    if (ex.effects) this._applyOnce(`${def.id}#v`, ex.effects, interactable);
    const flag = ex.setsFlag ?? def.setsFlag;
    if (flag) this.state.setFlag(flag, true);
    const jr = ex.journal ?? def.journal;
    if (jr) this.journal.add(jr);
    if (def.sfx === 'recording') this.sfx.recording();

    // 4. A conversation behind this object?
    this.panelPuzzle = null;
    if (def.dialogue) {
      const view = this.dialog.begin(def.dialogue, { intro: content.lines });
      if (view) {
        this._showDialogue(view);
        this.sfx.interact();
        return;
      }
    }

    // 5. A puzzle behind this object?
    let action = null;
    const pdef = def.puzzle ? PUZZLES[def.puzzle] : null;
    if (pdef && !this.puzzles.isCompleted(pdef.id)) {
      const chk = this.puzzles.check(pdef.id);
      if (chk.ok) {
        action = { label: `BEGIN: ${pdef.title.toUpperCase()}` };
        this.panelPuzzle = pdef.id;
      } else if (chk.message) {
        content.lines.push(chk.message);
      }
    }

    const nova = content.title === 'NOVA';
    this.ui.showPanel({ ...content, action, novaLines: nova });
    if (nova) this._speakPanel(content.lines);
    this.sfx.interact();
  }

  /**
   * The scan shows its steps one after another (data: interactable.scan.steps, each at its own second): the presence
   * that is detected, the correction, then NOVA. Closing the panel early still completes it.
   */
  _runScan(def) {
    this._scan = { def, t: 0, next: 0 };
    this.sfx.interact();
    this._stepScan(0);
  }

  _stepScan(dt) {
    const sc = this._scan;
    if (!sc) return;
    sc.t += dt;
    const steps = sc.def.scan.steps;
    while (sc.next < steps.length && sc.t >= steps[sc.next].at) {
      const st = steps[sc.next++];
      if (st.nova) return this._finishScan();
      this.ui.showPanel({ tag: sc.def.content.tag, title: st.title, lines: st.lines });
      if (st.alarm) {
        this.sfx.error();
        this.room.shadow?.reveal?.(st.alarm); // there she is, clearly, for a moment
      }
      if (st.glitch) {
        this.sfx.glitch();
        this.ui.glitch();
        this.room.shadow?.vanish(12);
      }
    }
  }

  _finishScan(closing = false) {
    const sc = this._scan;
    if (!sc) return;
    this._scan = null;
    const s = sc.def.scan;
    const line = s.steps.find((st) => st.nova)?.nova;
    this.state.setFlag(s.flag, true); // completes the scan task: the room is solved and its exit opens
    if (s.journal) this.journal.add(s.journal);
    if (this.mode === 'panel' && line && !closing) {
      this.ui.showPanel({ tag: 'NOVA', title: 'NOVA', lines: [line], mood: 'cold', novaLines: true });
      this._speakPanel([line], 'cold');
    } else if (line) this._novaLater = line; // said as soon as the player is back in control
  }

  /** 'new' (never inspected), 'open' (inspected, its puzzle or item use still to do) or 'done'. */
  _inspectStatus(it) {
    const def = it.def;
    if (!this.state.getFlag(`seen.${this.room.data.id}.${def.id}`)) return 'new';
    if (def.puzzle && PUZZLES[def.puzzle] && !this.puzzles.isCompleted(PUZZLES[def.puzzle].id)) return 'open';
    if (def.uses && !this.state.getFlag(def.uses.flag)) return 'open';
    if (def.scan && !this.state.getFlag(def.scan.flag)) return 'open';
    return 'done';
  }

  /** A short NOVA message: spoken, and shown as a small note. */
  _nova(text, ms = 5500, { irritated = false } = {}) {
    this.ui.hud.toast(`NOVA: ${text}`, irritated ? 'nova irritated' : 'nova', ms);
    this.voice.say(text, irritated ? 'cold' : 'calm');
  }

  /** NOVA reads the open panel aloud; the line being spoken is highlighted. */
  _speakPanel(lines, tone = 'calm') {
    this.sfx.nova();
    this.voice.converse(lines, { tone, onLine: (i) => this.ui.setSpeaking(i) });
    if (!this.voice.active) this.ui.face.mime(lines.join(' ').length * 0.045);
  }

  /** The chapter of the room the player is in (data/level.js CHAPTERS). */
  get _chapter() {
    return chapterOf(this.room?.data.id ?? this.state.room);
  }

  /**
   * Chapter 1: NOVA is kind everywhere. Chapter 2: kind in the Transfer Corridor (`novaKind`), then evasive.
   * Chapter 3: irritated (not kind): as evasive, plus the remarks of narrative/NovaMood.js.
   */
  get _novaKind() {
    return this._chapter.nova === 'kind' || !!this.room?.data.gentle || !!this.room?.data.novaKind;
  }

  /** NOVA punishes only where the chapter allows it: in neither Chapter 1 nor Chapter 2 (exploring is never punished). */
  get _novaIrritated() {
    return this._chapter.nova === 'irritated' && !this.room?.data.gentle;
  }

  get _novaPunishes() {
    return !!this._chapter.punishes && !!LEVEL.novaPunishes && !this.room?.data.gentle;
  }

  _showDialogue(view) {
    // While NOVA is kind: no cold, angry or evasive face, and no "unexpected answer" alarm, however the player answers
    const kind = this._novaKind;
    const mood = kind ? (KIND_MOOD[view.mood] ?? view.mood) : view.mood;
    const choices = view.ended ? view.followUps : view.choices;
    this.ui.showPanel({
      tag: view.tag,
      title: view.title,
      lines: view.lines,
      choices,
      choicesLabel: view.followUps.length ? 'Ask something else' : null,
      reaction: kind && view.reaction === 'unexpected' ? null : view.reaction,
      mood,
      novaLines: true,
    });
    this._speakPanel(view.lines, view.reaction === 'unexpected' && !kind ? 'cold' : 'calm');
  }

  /** Picks answer `index` (0-based) of the open conversation. */
  chooseDialogue(index) {
    if (this.mode === 'panel' && this.leaveOffer) return this._answerLeave(index);
    if (this.mode !== 'panel' || !this.dialog.active) return;
    const view = this.dialog.choose(index);
    if (view) {
      this._showDialogue(view);
      if (view.topic === 'subjects' && this._novaIrritated) {
        const remark = this.mood.asked04();
        if (remark) this._novaLater = remark;
      }
      if (view.reaction === 'unexpected' && !this._novaKind) {
        // Evasive NOVA: the answer she did not want gets a short glitch. Only a chapter that allows it punishes too
        this.sfx.glitch();
        this.ui.glitch();
        if (this._novaPunishes) this.punish.strike(view.topic); // begins when the panel is closed
        if (view.mood === 'lie' || view.mood === 'angry') this.room.shadow?.vanish(8); // "there is nothing there"
      } else this.sfx.blip();
    }
  }

  // ------------------------------------------------------------------ modes

  _requestLock(tries = 4) {
    if (this.mode !== 'playing' && this.mode !== 'intro') return; // panels and menus are clickable: never capture the mouse there
    this._lockTouched = performance.now();
    clearTimeout(this._lockTimer);
    try {
      // Browsers refuse to capture the mouse for about a second after ESC: ask again until it works
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) {
        p.catch(() => {
          clearTimeout(this._lockTimer);
          if (tries > 0) this._lockTimer = setTimeout(() => document.pointerLockElement !== this.canvas && this._requestLock(tries - 1), 450);
          else if (this.mode === 'playing') this.ui.hud.toast('Click the game to look around with the mouse.', 'info', 5000);
        });
      }
    } catch {
      /* pointer lock unavailable: keyboard play still works */
    }
  }

  /** Free the cursor for a clickable screen without it counting as "the player pressed ESC". */
  _releasePointer() {
    this._lockTouched = performance.now();
    if (document.pointerLockElement === this.canvas) {
      this._expectUnlock = true;
      document.exitPointerLock();
    }
  }

  _enterPlay(lock = true) {
    this.sfx.unlock();
    this.ui.showStart(false);
    this.ui.hud.setVisible(true);
    this.input.clear();
    this.mode = 'playing';
    this._calm = CALM;
    if (lock) this._requestLock();
  }

  requestNewGame() {
    if (this.save.hasSave()) this.ui.showConfirm(true);
    else this.newGame();
  }

  newGame() {
    this.sfx.unlock();
    this.save.clear();
    this.state.reset();
    this._resetRuntime();
    this.buildLevel();
    this.state.setFlag(`room.${placeOf(this.state.room)?.room.id}.entered`, true);
    this.state.setFlag(`room.${this.state.room}.arrived`, true);
    this.save.captureCheckpoint(); // Room 1's checkpoint
    this.save.flush();
    this._refreshHud();
    this._playIntro();
  }

  /** How the player got here, up to the first steps out of the pod. Then the player takes over, exactly where it ends. */
  _playIntro() {
    this.ui.showStart(false);
    this.ui.hud.setVisible(false);
    this.input.clear();
    this.mode = 'intro';
    this._requestLock();
    this.intro = new Intro({
      ui: this.ui,
      voice: this.voice,
      sfx: this.sfx,
      env: this.env,
      player: this.player,
      model: this.model,
      room: this.room,
      camera: this.camera,
      setFade: (v) => (this.fadeEl.style.opacity = String(v)),
      onEnd: () => {
        this.intro = null;
        this.cameraCtl.yaw = HANDOVER.yaw;
        this.cameraCtl.pitch = 0;
        this._enterPlay(document.pointerLockElement !== this.canvas);
        this._nova('Welcome, Subject 07. Three items in this room need your attention. Press H for guidance.', 7000);
        this.save.scheduleSave();
      },
    });
    this.cameraCtl.yaw = HANDOVER.yaw;
    this.cameraCtl.pitch = 0;
  }

  /** @returns {boolean} true if a saved game was loaded */
  continueGame() {
    this.sfx.unlock();
    const res = this.save.load();
    if (!res.ok) {
      this._refreshMenu();
      return false;
    }
    this.state.hydrate(res.progress);
    this._resetRuntime();
    this.buildLevel();
    if (!this.save.checkpoint) this.save.captureCheckpoint();
    this._refreshHud();
    const finished = this.state.lives <= 0 || this._chapterOver(); // exit open but not walked through yet: back to the walk
    this._enterPlay(!finished); // a finished game shows a clickable screen: never capture the mouse
    this.ui.hud.toast('Game loaded. Progress is saved automatically.', 'info', 3500);
    if (this.state.lives <= 0) this._gameOver();
    else if (finished) this._showChapterEnd();
    return true;
  }

  /** Clears per-session runtime state that is not part of the save. */
  _resetRuntime() {
    this.voice.stop();
    this.puzzles.instances.clear();
    this.hints.reset();
    this.pendingCutscene = false;
    this.cutscene = null;
    this.currentPuzzle = null;
    this.panelPuzzle = null;
    this.stuck = 0;
    this.transition = null;
    this.dialog.reset();
    this.punish.reset();
    this._novaLater = null;
    this._scan = null;
    if (this.fadeEl) this.fadeEl.style.opacity = '0';
    this.ui.hud.setLetterbox(false);
    for (const k of ['panel', 'puzzle', 'inventory', 'journal', 'gameover', 'ending', 'pause']) {
      this.ui.el[k].classList.add('hidden');
    }
  }

  /**
   * Try again after a game over: the game resumes exactly where the last autosave was (room, position, puzzles, items,
   * journal, choices, coins), with full lives. The checkpoint of the logical room is only a fallback if that save
   * cannot be read.
   */
  retry() {
    const stats = this.state.stats;
    this.save.flush();
    const res = this.save.load();
    if (res.ok) this.state.hydrate(res.progress);
    else if (this.save.checkpoint) this.state.hydrate(this.save.checkpoint);
    this.state.stats = { ...stats, retries: stats.retries + 1 };
    this.state.lives = MAX_LIVES;
    this._resetRuntime();
    this.buildLevel();
    this._refreshHud();
    this.save.flush();
    this._enterPlay();
    this._nova('Evaluation resumed, Subject 07. Your progress is intact.', 4500);
  }

  _gameOver() {
    if (this.mode === 'gameover') return;
    this.voice.stop();
    this._closeOverlays();
    this.mode = 'gameover';
    this.cutscene = null;
    this.ui.hud.setLetterbox(false);
    this._releasePointer();
    this.ui.showGameOver(true, {
      detail: 'All lives were used. Try again from where you were: everything you found and solved is kept, and your lives are restored.',
    });
    this.save.flush();
  }

  _closeOverlays() {
    this.ui.hidePanel();
    this.puzzleUI.close();
    this.inventoryUI.close();
    this.journalUI.close();
    this.interaction.locked = false;
  }

  goToMenu() {
    this.voice.stop();
    this.punish.reset();
    this.save.flush();
    this._closeOverlays();
    this.ui.showPause(false);
    this.ui.showGameOver(false);
    this.ui.showEnding(false);
    if (this.fadeEl) this.fadeEl.style.opacity = '0';
    this.transition = null;
    this.ui.hud.setVisible(false);
    this._releasePointer();
    this.mode = 'menu';
    this.cutscene = null;
    this.ui.hud.setLetterbox(false);
    this._refreshMenu();
    this.ui.showStart(true);
  }

  _refreshMenu() {
    const peek = this.save.peek();
    if (peek.ok) {
      const p = peek.progress;
      const ch = chapterOf(p.room);
      this.ui.setContinue(`Saved game \u2014 Chapter ${ch.number} \u00B7 ${ROOMS[p.room]?.name ?? ''} \u00B7 ${p.lives} lives`);
    } else {
      this.ui.setContinue(null);
      if (peek.recovered) this.ui.$('menu-save-info').textContent = 'The saved game could not be read and was set aside. Start a new game.';
    }
  }

  applySettings(s) {
    const newVoice = s.voiceName !== undefined && s.voiceName !== this.settings.voiceName;
    this.settings = { ...this.settings, ...s };
    this.sfx.setVolume(this.settings.volume);
    this.sfx.setMuted(this.settings.muted);
    this.voice.configure(this.settings);
    if (newVoice) this.voice.converse(['I am NOVA. I will be your voice of reason.']); // let the player hear it
    this.save.saveSettings(this.settings);
    this.hints.reset();
  }

  pause() {
    this.mode = 'paused';
    this._pausedAt = performance.now();
    this.voice.stop();
    this.input.clear();
    this.ui.hud.setPrompt(null);
    this._releasePointer();
    this.ui.showPause(true);
  }

  resume() {
    this.ui.showPause(false);
    this.ui.el.settings.classList.add('hidden'); // not showSettings(false): that goes back to the pause screen
    this.ui.showStart(false);
    this.input.clear();
    this.mode = 'playing';
    this._requestLock();
  }

  closePanel() {
    if (this._scan) this._finishScan(true); // the scan completes even when its panel is closed early
    if (this.leaveOffer) {
      // Closing the warning (button, E or ESC) means "stay": step back from the door so the player is not carried through it
      const d = this.room.data;
      this.player.teleport(d.door.x, -d.size.d / 2 - 0.4 - d.corridor.depth + 2.4);
      this.leaveOffer = null;
      this._stayed();
    }
    this.leaveOffer = null;
    this.room?.closeAll(); // cabinet doors swing shut, drawers slide back
    this.dialog.close();
    this.voice.stopConversation();
    this.ui.hidePanel();
    this.interaction.locked = false;
    this.mode = 'playing';
    this.panelPuzzle = null;
    this._requestLock();
    if (this.pendingCutscene) {
      this.pendingCutscene = false;
      this._startCutscene('door');
    }
  }

  beginPanelPuzzle() {
    if (this.mode !== 'panel' || !this.panelPuzzle) return;
    const id = this.panelPuzzle;
    this.ui.hidePanel();
    this.openPuzzle(id);
  }

  openPuzzle(id) {
    const started = this.puzzles.start(id);
    if (!started) {
      this.closePanel();
      return;
    }
    this.currentPuzzle = started.def;
    this.mode = 'puzzle';
    this.stuck = 0;
    this.interaction.locked = true;
    this.ui.hud.setPrompt(null);
    this._releasePointer();
    this.puzzleUI.open(started.def, started.instance);
  }

  closePuzzle() {
    this.room?.closeAll();
    this.puzzleUI.close();
    this.currentPuzzle = null;
    this.interaction.locked = false;
    if (this.mode === 'puzzle') {
      this.mode = 'playing';
      this.input.clear();
      this._requestLock();
      // The inspection can finish while the panel that started a puzzle was open: show the door opening now
      if (this.pendingCutscene) {
        this.pendingCutscene = false;
        this._startCutscene('door');
      }
    }
  }

  puzzleSolved(def) {
    if (this.mode !== 'puzzle') return;
    this.closePuzzle();
    // The lock just opened: the cabinet or drawer it kept shut swings open for a moment, then closes again
    const it = this.room.interactables.find((i) => i.def.puzzle === def.id && i.def.opens);
    if (it) this.room.operate(it.def.opens, true, { closeAfter: 2.5 });
  }

  openInventory() {
    this.mode = 'inventory';
    this.interaction.locked = true;
    this.ui.hud.setPrompt(null);
    this._releasePointer();
    this.inventoryUI.open();
  }

  closeInventory() {
    this.inventoryUI.close();
    this.interaction.locked = false;
    this.mode = 'playing';
    this.input.clear();
    this._requestLock();
  }

  openJournal() {
    this.mode = 'journal';
    this.interaction.locked = true;
    this.ui.hud.setPrompt(null);
    this._releasePointer();
    this.journalUI.open();
  }

  closeJournal() {
    this.journalUI.close();
    this.interaction.locked = false;
    this.mode = 'playing';
    this.input.clear();
    this._requestLock();
  }

  // ------------------------------------------------------------------ cutscenes

  /** 'door': camera turns to the room's north door and it slides open. */
  _startCutscene(kind) {
    const d = this.room.data;
    const door = d.door;
    const hd = d.size.d / 2;
    const p = this.player.position;
    const hw = d.size.w / 2;
    this.cutscene = {
      kind,
      t: 0,
      dur: 4.6,
      unlockAt: 1.0,
      unlocked: false,
      yaw: Math.atan2(-(door.x - p.x), -(-hd - p.z)),
      // Establishing shot: a spot inside the room with a clear view of the door
      vantage: new THREE.Vector3(Math.min(hw - 1, door.x + 4.5), 1.9, -hd + 5),
      look: new THREE.Vector3(door.x, 1.4, -hd),
    };
    this.ui.hud.banner('DOOR UNLOCKED', d.inspectedMessage ?? 'The door is unlocked.', 5200);
    this.mode = 'cutscene';
    this.input.clear();
    this.interaction.locked = true;
    this.ui.hud.setPrompt(null);
    this.ui.hud.setLetterbox(true);
  }

  /** Blend the gameplay camera towards the establishing shot and back, so control returns without a jump. */
  _blendCutsceneCamera() {
    const c = this.cutscene;
    if (!c.vantage) return;
    const sm = (x) => x * x * (3 - 2 * x);
    const clamp01 = (x) => Math.min(1, Math.max(0, x));
    const b = Math.min(sm(clamp01(c.t / 1.0)), sm(clamp01((c.dur - c.t) / 0.9)));
    this._cutCam.position.copy(c.vantage);
    this._cutCam.lookAt(c.look);
    this.camera.position.lerp(c.vantage, b);
    this.camera.quaternion.slerp(this._cutCam.quaternion, b);
  }

  _stepCutscene(dt) {
    const c = this.cutscene;
    c.t += dt;
    const k = 1 - Math.exp(-3.5 * dt);
    this.cameraCtl.yaw += wrapAngle(c.yaw - this.cameraCtl.yaw) * k;
    this.cameraCtl.pitch += (-0.1 - this.cameraCtl.pitch) * k;
    if (!c.unlocked && c.t >= c.unlockAt) {
      c.unlocked = true;
      this.room.door.unlock();
    }
    if (c.t >= c.dur) {
      this.cutscene = null;
      this.ui.hud.setLetterbox(false);
      this.mode = 'playing';
      this.interaction.locked = false;
    }
  }

  /** Through the open exit at the end of a chapter: its chapter-complete screen. */
  _leaveChapter() {
    if (this.mode !== 'playing') return;
    const at = placeOf(this.room.data.id);
    this.state.setFlag(`room.${this.room.data.id}.exited`, true);
    if (this.state.getFlag(`room.${this.room.data.id}.solved`)) this.coins.rewardRoom(this.room.data.id); // the last room is cleared too
    if (at) {
      this.state.setFlag(`room.${at.room.id}.done`, true);
      this.state.setFlag(`chapter.${at.chapter.id}.done`, true);
    }
    this._showChapterEnd();
  }

  /** Is the chapter the player is in already over (its end screen is what a loaded game shows)? */
  _chapterOver() {
    return this.state.getFlag(`chapter.${this._chapter.id}.done`);
  }

  /** The chapter-complete screen (data/level.js `end`), with what was found in this chapter. */
  _showChapterEnd() {
    const ch = this._chapter;
    this._closeOverlays();
    this.mode = 'ending';
    this.cutscene = null;
    this.ui.hud.setLetterbox(false);
    this._releasePointer();
    this.voice.stop();
    this.voice.converse(ch.end.lines.filter((l, i) => i === 0 || l.startsWith('NOVA:')));
    const areas = new Set(ch.rooms.flatMap((r) => r.areas));
    const puzzles = Object.values(PUZZLES).filter((p) => areas.has(p.room) && p.mandatory !== false);
    const evidence = journalOfChapter(ch.id).filter((e) => e.optional);
    const left = Object.values(ITEMS).filter((i) => i.s04 === ch.id);
    const next = CHAPTERS[CHAPTERS.indexOf(ch) + 1];
    const s = Math.floor(this.state.stats.playSeconds);
    this.ui.showEnding(true, { id: ch.number, tag: ch.end.tag, title: ch.end.title, lines: ch.end.lines, teaser: ch.end.teaser }, [
      ['Lives remaining', `${this.state.lives} / ${MAX_LIVES}`],
      ['Puzzles solved in this chapter', `${puzzles.filter((p) => this.puzzles.isCompleted(p.id)).length} / ${puzzles.length}`],
      ['Genesis coins', this.coins.coins],
      ['Optional evidence in this chapter', `${evidence.filter((e) => this.state.journal.includes(e.id)).length} / ${evidence.length}`],
      ['Restricted files opened', evidence.filter((e) => e.restricted && this.state.journal.includes(e.id)).length],
      ...(left.length ? [['Left by Subject 04 in this chapter', `${left.filter((i) => this.state.inventory.includes(i.id)).length} / ${left.length}`]] : []), // none in Chapter 1
      ['Total time', `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`],
    ], { next: next?.start && ROOMS[next.start] ? `CONTINUE \u2014 CHAPTER ${next.number}` : null });
    this.save.flush();
  }

  /**
   * From the end of a chapter into the next one: the same save goes on (inventory, journal, coins and choices are kept),
   * with full lives, in the first room of the next chapter. Its checkpoint is saved on arrival.
   */
  startNextChapter() {
    if (this.mode !== 'ending') return;
    const i = CHAPTERS.indexOf(this._chapter);
    const next = CHAPTERS[i + 1];
    if (!next?.start || !ROOMS[next.start]) return;
    this.voice.stop();
    this.ui.showEnding(false);
    this._resetRuntime();
    for (const el of document.querySelectorAll('#toasts .toast')) el.remove(); // nothing from the last chapter's final moments
    this.state.room = next.start;
    this.state.position = null;
    this.state.lives = MAX_LIVES;
    this.state.setFlag(`chapter.${next.id}.started`, true);
    this.buildLevel();
    this.state.setFlag(`room.${placeOf(next.start).room.id}.entered`, true);
    this.state.setFlag(`room.${next.start}.arrived`, true);
    this.save.captureCheckpoint(); // the chapter checkpoint
    this.save.flush();
    this._refreshHud();
    this._enterPlay();
    const n = this.objectives.counts();
    this.ui.hud.banner(`CHAPTER ${next.number} \u2014 ${next.title.toUpperCase()}`, `${this.room.data.name} \u00B7 ${n.total} items need your attention`, 6000);
    this._nova(`Your evaluation continues, Subject 07. ${n.total} items in the ${this.room.data.name.toLowerCase()} need your attention.`, 7000);
  }

  /** NOVA starts a conversation on her own (no terminal involved). */
  _openNovaDialogue(id) {
    const view = this.dialog.begin(id);
    if (!view) return false;
    this.mode = 'panel';
    this.interaction.locked = true;
    this.panelPuzzle = null;
    this.ui.hud.setPrompt(null);
    this._releasePointer();
    this._showDialogue(view);
    return true;
  }

  /** Is the way out of a chapter's last room open? Once the room is solved. */
  _finalExitOpen(data) {
    return !data.next && this.state.getFlag(`room.${data.id}.solved`);
  }

  /** Walking into the open doorway completes the follow-up task; walking through the open end door moves to the next room. */
  _checkZones() {
    const d = this.room.data;
    const door = d.door;
    if (!door || !this.room.door || this.room.door.state === 'locked') return;
    const hd = d.size.d / 2;
    const p = this.player.position;
    const inCorridor = p.z < -hd - 0.5 && Math.abs(p.x - door.x) < door.width / 2;
    if (inCorridor) this.state.setFlag(`corridor.${d.id}.entered`, true);
    const zEnd = -hd - 0.4 - d.corridor.depth;
    // The final exit: the last one-way door of the chapter (staying once lets the player go back and look again)
    if (!d.next && inCorridor && this._finalExitOpen(d) && this.room.exitDoor?.state === 'open') {
      if (p.z < zEnd - 0.9) return this._leaveChapter();
      if (p.z < zEnd + 1.4) return this._promptLeave(null);
      return;
    }
    if (d.next && this.room.exitDoor && this.room.exitDoor.state !== 'locked' && inCorridor) {
      // Into the next area of the same logical room: just walk on (the entry frame there leads back)
      if (sameRoom(d.id, d.next)) {
        if (p.z < zEnd - 0.9) this.changeRoom(d.next);
        return;
      }
      if (p.z < zEnd - 0.9) {
        this.changeRoom(d.next);
      } else if (p.z < zEnd + 1.4) {
        this._promptLeave(d.next); // approaching the point of no return: warn (staying steps the player back)
      }
    }
  }

  // ------------------------------------------------------------------ room transitions

  /**
   * One-way door warning, only between two logical rooms and at the final exit (`next` null). The room cannot be
   * revisited; unfinished optional evidence there is lost for good.
   */
  _promptLeave(next) {
    if (this.mode !== 'playing') return;
    const at = placeOf(this.room.data.id);
    const roomId = at?.room.id ?? this.room.data.id;
    // Already chose to stay and look around once: this time the door simply takes the player through
    if (this.state.getFlag(`stay.${roomId}`)) {
      this._hush04();
      if (next) this.changeRoom(next);
      else this._leaveChapter();
      return;
    }
    const here = at ? `the ${at.room.name.toLowerCase()} (${at.room.areas.map((a) => ROOMS[a].name.toLowerCase()).join(' and ')})` : 'this room';
    const notes = this._roomNotes(roomId);
    this.leaveOffer = next ?? CHAPTER_END;
    this.mode = 'panel';
    this.interaction.locked = true;
    this.input.clear();
    this.ui.hud.setPrompt(null);
    this._releasePointer();
    // Nothing hidden in this room (Chapter 1): a plain question, which can be declined as often as the player likes
    if (!notes.total) {
      this.ui.showPanel({
        tag: 'DOOR // ONE WAY',
        title: `LEAVE THE ${(at?.room.name ?? this.room.data.name).toUpperCase()}?`,
        lines: [`The door will lock behind you: you cannot return to ${here}.`],
        choices: [
          { index: 0, text: 'Go through the door' },
          { index: 1, text: 'Not yet' },
        ],
      });
      this.sfx.blip();
      return;
    }
    this.ui.showPanel({
      tag: 'DOOR // ONE WAY',
      title: `LEAVING THE ${(at?.room.name ?? this.room.data.name).toUpperCase()}`,
      lines: [
        `This is a one-way door: you cannot return to ${here}. Optional evidence you have not found will be lost.`,
        ...(notes.total > notes.found ? ['Something tells you Subject 04 left more behind than you have found.'] : []),
      ],
      choices: [
        { index: 0, text: 'Go through the door' },
        { index: 1, text: 'Stay and keep looking (only once: next time the door takes you through)' },
      ],
    });
    this.sfx.blip();
  }

  _answerLeave(index) {
    const next = this.leaveOffer;
    if (index === 0) {
      this._hush04(); // going straight on: no whisper follows the player through the door
      this.leaveOffer = null; // going through: not a "stay"
      this.closePanel();
      if (next === CHAPTER_END) this._leaveChapter();
      else this.changeRoom(next);
    } else if (index === 1) {
      this.closePanel();
    }
  }

  /** Fade out, build the next room, save a checkpoint there, fade in. */
  changeRoom(next, { back = false } = {}) {
    if (this.mode === 'transition' || !ROOMS[next]) return;
    const from = this.room.data.id;
    if (!back) {
      this.state.setFlag(`room.${from}.exited`, true);
      if (this.state.getFlag(`room.${from}.solved`)) this.coins.rewardRoom(from); // a cleared area, left for the next: 1 coin, once
      if (!sameRoom(from, next) && placeOf(from)) this.state.setFlag(`room.${placeOf(from).room.id}.done`, true);
    }
    this.mode = 'transition';
    this.transition = { t: 0, phase: 'out', next, back };
    this.input.clear();
    this.interaction.locked = true;
    this.ui.hud.setPrompt(null);
  }

  _stepTransition(dt) {
    const tr = this.transition;
    const FADE = 0.6;
    tr.t += dt;
    if (tr.phase === 'out') {
      this.fadeEl.style.opacity = String(Math.min(1, tr.t / FADE));
      if (tr.t >= FADE) {
        this.state.room = tr.next;
        // Walking back: the player comes out of that area's corridor, facing into it
        const nd = ROOMS[tr.next];
        this.state.position = tr.back && nd.door && nd.corridor ? { x: nd.door.x, z: -nd.size.d / 2 - 0.4 - nd.corridor.depth + 2.5, yaw: Math.PI } : null;
        this.buildLevel();
        // The checkpoint of a logical room is saved when the player first enters it (not between its areas)
        const at = placeOf(tr.next);
        if (at && !this.state.getFlag(`room.${at.room.id}.entered`)) {
          this.state.setFlag(`room.${at.room.id}.entered`, true);
          this.save.captureCheckpoint();
        }
        tr.again = this.state.getFlag(`room.${tr.next}.arrived`);
        this.state.setFlag(`room.${tr.next}.arrived`, true);
        this._refreshHud();
        this.bus.emit('room:changed', { id: tr.next });
        this.save.flush();
        tr.phase = 'in';
        tr.t = 0;
      }
    } else {
      this.fadeEl.style.opacity = String(Math.max(0, 1 - tr.t / FADE));
      if (tr.t >= FADE) {
        this.fadeEl.style.opacity = '0';
        this.transition = null;
        this.mode = 'playing';
        this._calm = CALM;
        this.interaction.locked = false;
        this.input.clear();
        const n = this.objectives.counts();
        if (tr.again) {
          this.ui.hud.banner(this.room.data.name, this._roomLabel(), 3000); // back in an area already visited
        } else {
          this.ui.hud.banner(this.room.data.name, `${n.total} items need your attention`, 4200);
          this.voice.say(`${this.room.data.name.toLowerCase()}. ${n.total} items need your attention, Subject 07.`);
        }
      }
    }
  }

  // ------------------------------------------------------------------ loop

  start() {
    this.clock.start();
    const loop = () => {
      requestAnimationFrame(loop);
      this.tick();
    };
    loop();
  }

  tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;
    this.step(dt, t);
    this.renderer.render(this.scene, this.camera);
  }

  /** Simulation step, separated from rendering so tests can drive it. */
  step(dt, t = this.clock.elapsedTime) {
    const idle = { forward: 0, strafe: 0, run: false };
    const pressed = (code) => this.input.wasPressed(code);

    if (pressed('KeyM') && this.mode !== 'menu') {
      this.applySettings({ muted: !this.settings.muted });
      this.ui.setSettings(this.settings);
      this.ui.hud.toast(this.settings.muted ? 'Sound muted' : 'Sound on', 'info', 1800);
    }

    if (this.mode === 'intro') {
      if (pressed('Space') || pressed('Enter')) this.intro.end();
      else this.intro.update(dt);
    } else if (this.mode === 'playing') {
      const axis = this.input.axis;
      this.player.grip = this.punish.is('tilt') ? ICE : GRIP; // vertigo: the floor turns to ice
      if (this.punish.is('steer')) {
        axis.forward *= -1;
        axis.strafe *= -1;
      }
      if (this.punish.active === 'tilt' || this.punish.active === 'freeze') {
        const u = unsteadiness(this.punish.active, secondsOf(this.punish.active) - this.punish.left);
        const { forward, strafe } = axis;
        axis.forward = forward * Math.cos(u.turn) - strafe * Math.sin(u.turn) + u.forward;
        axis.strafe = forward * Math.sin(u.turn) + strafe * Math.cos(u.turn) + u.strafe;
        this.cameraCtl.yaw += u.look * dt;
      }
      const pace = this.punish.holding ? 0 : this.punish.is('slow') ? 0.2 : 1;
      if (pace < 1) {
        axis.forward *= pace;
        axis.strafe *= pace;
        axis.run = false;
        axis.jump = false;
      }
      this.player.update(dt, axis, this.cameraCtl.yaw);
      this.interaction.update(t, this.player.position);
      if (pressed('KeyE')) this.interaction.activate();
      if (pressed('KeyH')) this.hints.request();
      if (pressed('KeyI')) this.openInventory();
      else if (pressed('KeyJ')) this.openJournal();
      this.hints.update(dt);
      this._pendingNova();
      this._pendingWhisper();
      this._checkZones();
      this.state.stats.playSeconds += dt;
      this._posTimer += dt;
      if (this._posTimer > 5) {
        this._posTimer = 0;
        this.save.scheduleSave(); // keeps the saved position fresh
      }
    } else if (this.mode === 'panel') {
      this.player.grip = GRIP; // no sliding away behind an open panel
      this.player.update(dt, idle, this.cameraCtl.yaw);
      this._stepScan(dt);
      if (pressed('KeyE')) this.closePanel();
      else if (pressed('KeyF')) this.beginPanelPuzzle();
      else if (this.dialog.active || this.leaveOffer) {
        for (let i = 0; i < 4; i++) if (pressed(`Digit${i + 1}`) || pressed(`Numpad${i + 1}`)) this.chooseDialogue(i);
      }
    } else if (this.mode === 'transition') {
      this._stepTransition(dt);
    } else if (this.mode === 'puzzle') {
      this.player.update(dt, idle, this.cameraCtl.yaw);
      if (pressed('KeyH') && this.currentPuzzle) this.hints.requestFor(this.currentPuzzle);
      this.stuck += dt;
      if (this.currentPuzzle && this.stuck > (STUCK_SECONDS[this.difficulty.profile] ?? 75)) {
        this.stuck = 0;
        this.hints.offerFor(this.currentPuzzle);
      }
    } else if (this.mode === 'inventory') {
      if (pressed('KeyI')) this.closeInventory();
    } else if (this.mode === 'journal') {
      if (pressed('KeyJ')) this.closeJournal();
    } else if (this.mode === 'cutscene') {
      this.player.update(dt, idle, this.cameraCtl.yaw);
      this._stepCutscene(dt);
    }

    // A punishment begins only once every panel is closed, but its time keeps running behind one
    if (['playing', 'panel', 'puzzle', 'inventory', 'journal'].includes(this.mode)) this.punish.update(dt, this.mode === 'playing' && !this.pendingCutscene);
    this.ui.hud.setPenalty(this.punish.active ? PUNISHMENTS[this.punish.active].label : null, this.punish.left, this.punish.active ? secondsOf(this.punish.active) : 1);
    this.room.update(dt);
    this._stepShadow(dt);
    this._stepMood(dt);
    this.cameraCtl.update(dt, this.player.position);
    this._shake(t);
    // The exposure falls with the power, so glowing strips and screens go dark as well
    this.renderer.toneMappingExposure = 1.1 * this.env.power;
    this.behind.update(dt, this.player.position, this.player.facing, this.camera.position);
    this._roll += ((this.punish.is('tilt') ? 0.15 * Math.sin(this.punish.left * 1.3) : 0) - this._roll) * (1 - Math.exp(-3 * dt));
    if (Math.abs(this._roll) > 0.0005) this.camera.rotateZ(this._roll);
    if (this.cutscene) this._blendCutsceneCamera();
    this.intro?.film();
    // Hide the avatar when the camera is squeezed against a wall so it never clips into the head.
    this.model.root.visible = !!this.intro || this.cameraCtl.currentDistance > 0.7;
    this.env.update(t, dt, this.player.position);
    this.input.endFrame();
  }

  /** Seizures: the character trembles for as long as they last, violently while one holds the player still. */
  _shake(t) {
    const root = this.model.root;
    const on = this.punish.active === 'freeze';
    if (!on && !this._shaking) return;
    this._shaking = on;
    const k = !on ? 0 : this.punish.lit ? 1 : 0.3;
    const p = this.player.position;
    root.position.set(p.x + 0.05 * k * Math.sin(t * 83), p.y + 0.015 * k * Math.abs(Math.sin(t * 61)), p.z + 0.05 * k * Math.sin(t * 71 + 1));
    root.rotation.z = 0.06 * k * Math.sin(t * 67);
    root.rotation.x = 0.045 * k * Math.sin(t * 59 + 2);
  }

  /** Chapter 3: lingering once the corridor exit is open (30 / 60 / 90 s) makes NOVA remark on it, once each. */
  _stepMood(dt) {
    if (!this._novaIrritated || !this.room) return;
    const id = this.room.data.id;
    const line = this.mood.step(dt, {
      roomId: id,
      exitOpen: this.state.getFlag(`room.${id}.exitOpen`),
      active: ['playing', 'panel', 'puzzle', 'inventory', 'journal'].includes(this.mode) && !this.transition,
      canSpeak: this.mode === 'playing' && !this.voice.speaking && !this.transition && !this.leaveOffer,
    });
    if (line) this._nova(line, 6000, { irritated: true });
  }

  /** The figure behind the glass. The first clear look at it is what lets the player ask NOVA about it. */
  _stepShadow(dt) {
    const shadow = this.room.shadow;
    if (!shadow || ['menu', 'paused', 'intro'].includes(this.mode)) return;
    if (this.punish.active === 'blackout') shadow.vanish(3); // she is not behind the glass now
    shadow.update(dt, this.player.position, { x: this.camera.position.x, z: this.camera.position.z, yaw: this.cameraCtl.yaw });
    // Staring at her for too long: NOVA notices. Not while a punishment is already running, not before the player
    // has noticed her (the first look is innocent), and not in the first moments after arriving
    if (this.mode === 'playing') this._calm = Math.max(0, this._calm - dt);
    const noticed = this.state.getFlag(`shadow.${this.room.data.id}.seen`);
    if (this.mode === 'playing' && noticed && !this.room.data.gentle && this._calm === 0 && !this.punish.active && !this.punish.waiting) {
      if (shadow.watch(dt, this.camera.position, this.cameraCtl.yaw, shadow.isNear(this.player.position))) {
        if (this._novaKind) {
          this._nova(NOTICED_KIND[this._caught++ % NOTICED_KIND.length]); // she notices, and only worries
          this._calm = CALM;
        } else if (this._novaIrritated && !this._novaPunishes) {
          this._nova(this.mood.stared(), 5500, { irritated: true }); // she notices, and is irritated
          this._calm = CALM;
        } else if (!this._novaPunishes) {
          this._nova(NOTICED_EVASIVE[this._caught++ % NOTICED_EVASIVE.length]); // she notices, denies, moves the player on
          this._calm = CALM;
        } else this.punish.strike('figure', { line: CAUGHT[this._caught++ % CAUGHT.length] });
        shadow.vanish(8);
      }
    } else shadow.watched = 0;
    const flag = `shadow.${this.room.data.id}.seen`;
    if (shadow.seen && this.mode === 'playing' && !this.state.getFlag(flag)) {
      this.state.setFlag(flag, true);
      this.ui.hud.toast('Was someone in the glass? NOVA might know.', 'info', 6000);
    }
  }

  /** Snapshot used by automated tests. */
  debug() {
    const p = this.player.position;
    const c = this.camera.position;
    return {
      mode: this.mode,
      player: { x: p.x, y: p.y, z: p.z },
      camera: { x: c.x, y: c.y, z: c.z },
      speed: this.player.speed,
      interaction: this.interaction.current ? this.interaction.current.id : null,
      flags: { ...this.state.flags },
      objectives: this.objectives.counts(),
      door: this.room.door ? this.room.door.state : null,
      exitDoor: this.room.exitDoor ? this.room.exitDoor.state : null,
      parts: this.room.partsState(),
      room: this.state.room,
      chapter: this._chapter.id,
      cutscene: !!this.cutscene,
      lives: this.state.lives,
      coins: this.state.coins,
      inventory: [...this.state.inventory],
      journal: [...this.state.journal],
      profile: this.difficulty.profile,
    };
  }
}
