// Headless logic tests for Phase 1: movement, collision, camera clamping, interaction.
// Runs in plain Node (no DOM / WebGL): `npm test`
import * as THREE from 'three';
import { ROOMS } from '../src/data/rooms.js';
import { buildColliders, buildInteractables } from '../src/world/RoomLogic.js';
import { CharacterModel } from '../src/player/CharacterModel.js';
import { PlayerController } from '../src/player/PlayerController.js';
import { CameraController } from '../src/player/CameraController.js';
import { InteractionSystem } from '../src/world/InteractionSystem.js';
import { EventBus } from '../src/core/EventBus.js';
import { GameState } from '../src/core/GameState.js';
import { corridorBounds, doorBounds } from '../src/world/RoomLogic.js';
import { DoorController } from '../src/world/DoorController.js';
import { ObjectiveManager } from '../src/progression/ObjectiveManager.js';
import { HintManager } from '../src/progression/HintManager.js';
import { OBJECTIVE_SETS } from '../src/data/objectives.js';
import { resolveContent } from '../src/world/InteractionContent.js';

const room = ROOMS.reception;
const { w, d, h } = room.size;
let failures = 0;
const check = (name, cond, extra = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!cond) failures++;
};

function makePlayer() {
  const colliders = buildColliders(room);
  const model = new CharacterModel();
  const player = new PlayerController({ model, colliders, spawn: room.spawn });
  return { colliders, player };
}

function run(player, input, seconds, dt = 1 / 60, yaw = 0) {
  for (let t = 0; t < seconds; t += dt) player.update(dt, input, yaw);
}

// 1. Moving forward works, and running is faster than walking
{
  const a = makePlayer();
  const z0 = a.player.position.z;
  run(a.player, { forward: 1, strafe: 0, run: false }, 1);
  const walked = z0 - a.player.position.z;
  const b = makePlayer();
  run(b.player, { forward: 1, strafe: 0, run: true }, 1);
  const ran = z0 - b.player.position.z;
  check('player moves forward (-Z)', walked > 2, `walked ${walked.toFixed(2)} m in 1 s`);
  check('running is faster than walking', ran > walked * 1.5, `ran ${ran.toFixed(2)} m`);
}

// 2. Desk blocks the player
{
  const { player } = makePlayer();
  run(player, { forward: 1, strafe: 0, run: true }, 4);
  const deskFace = -5.6 + 0.55; // z of desk's south face
  check('desk collision stops the player', player.position.z >= deskFace + player.radius - 0.02, `z=${player.position.z.toFixed(3)}`);
}

// 3. Walls hold, even at run speed with a large timestep
for (const dt of [1 / 60, 0.05]) {
  const { player } = makePlayer();
  player.teleport(0, 3.5);
  run(player, { forward: 0, strafe: -1, run: true }, 6, dt); // run west
  check(`west wall holds (dt=${dt.toFixed(3)})`, player.position.x >= -w / 2 + player.radius - 0.02, `x=${player.position.x.toFixed(3)}`);
  player.teleport(0, 3.5);
  run(player, { forward: 0, strafe: 1, run: true }, 6, dt);
  check(`east wall holds (dt=${dt.toFixed(3)})`, player.position.x <= w / 2 - player.radius + 0.02, `x=${player.position.x.toFixed(3)}`);
  player.teleport(0, 0);
  run(player, { forward: -1, strafe: 0, run: true }, 6, dt, Math.PI); // run south
  check(`south wall holds (dt=${dt.toFixed(3)})`, player.position.z <= d / 2 - player.radius + 0.02, `z=${player.position.z.toFixed(3)}`);
}

// 4. Glass partition and pod block movement
{
  const { player } = makePlayer();
  player.teleport(0, -1);
  run(player, { forward: 0, strafe: -1, run: true }, 3); // run west into the partition at x=-4.5
  check('glass partition blocks', player.position.x >= -4.5 + 0.05 + player.radius - 0.02, `x=${player.position.x.toFixed(3)}`);
  const p2 = makePlayer().player;
  run(p2, { forward: 0, strafe: -1, run: true }, 4); // west along z=5.5 into the pod
  check('pod blocks', p2.position.x >= -7 + 1.0 + p2.radius - 0.05, `x=${p2.position.x.toFixed(3)}`);
}

// 5. Camera never leaves the room, wherever the player stands or looks
{
  const { colliders, player } = makePlayer();
  const camera = new THREE.PerspectiveCamera();
  const cam = new CameraController(camera, colliders);
  let bad = 0;
  let worst = '';
  for (let i = 0; i < 4000; i++) {
    const x = (Math.random() - 0.5) * (w - 2 * player.radius);
    const z = (Math.random() - 0.5) * (d - 2 * player.radius);
    player.position.set(x, 0, z);
    cam.yaw = Math.random() * Math.PI * 2;
    cam.pitch = cam.minPitch + Math.random() * (cam.maxPitch - cam.minPitch);
    cam.currentDistance = cam.distance;
    cam.update(1 / 60, player.position);
    const c = camera.position;
    const ok = Math.abs(c.x) < w / 2 && Math.abs(c.z) < d / 2 && c.y > 0 && c.y < h;
    if (!ok) {
      bad++;
      worst = `(${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}) player (${x.toFixed(2)}, ${z.toFixed(2)})`;
    }
  }
  check('camera stays inside the room (4000 random poses)', bad === 0, bad ? `${bad} escaped, e.g. ${worst}` : '');
}

// 6. Camera is over the shoulder: character is visible and offset to the left of centre
{
  const { colliders, player } = makePlayer();
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
  const cam = new CameraController(camera, colliders, { yaw: room.spawn.yaw });
  cam.update(1, player.position);
  camera.updateMatrixWorld(true);
  const ndc = new THREE.Vector3(player.position.x, 1.1, player.position.z).project(camera);
  check('character is in view', Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1 && ndc.z < 1, `ndc=(${ndc.x.toFixed(2)}, ${ndc.y.toFixed(2)})`);
  check('character sits left of centre (over-the-shoulder)', ndc.x < -0.05, `ndc.x=${ndc.x.toFixed(2)}`);
}

// 7. Camera pulls in when a wall is behind the player
{
  const { colliders, player } = makePlayer();
  const camera = new THREE.PerspectiveCamera();
  const cam = new CameraController(camera, colliders, { yaw: Math.PI }); // looking south; camera sits north of player
  player.position.set(0, 0, -7.7); // right by the north wall
  cam.update(1 / 60, player.position);
  check('camera distance shrinks against a wall', cam.currentDistance < 1, `distance=${cam.currentDistance.toFixed(2)}`);
}

// 8. Interaction: prompt event only in range; E activates
{
  const { player } = makePlayer();
  const bus = new EventBus();
  const interactables = buildInteractables(room);
  const roomStub = { interactables, setHighlight() {} };
  const scene = new THREE.Scene();
  const sys = new InteractionSystem({ scene, bus, room: roomStub });
  const available = [];
  const activated = [];
  bus.on('interaction:available', (i) => available.push(i && i.id));
  bus.on('interaction:activated', (i) => activated.push(i.id));

  player.teleport(0, 5.5);
  sys.update(0, player.position);
  check('no prompt when nothing is near', sys.current === null);

  player.teleport(5.5, -1.6); // just south of the terminal
  sys.update(0.1, player.position);
  check('prompt appears near terminal', sys.current && sys.current.id === 'terminal-01' && available.includes('terminal-01'));
  check('E activates the terminal', sys.activate() && activated.includes('terminal-01'));

  player.teleport(0, 5.5);
  sys.update(0.2, player.position);
  check('prompt clears when walking away', sys.current === null && available[available.length - 1] === null);

  // Can the player actually reach the terminal's range by walking (colliders must not make it unreachable)?
  const real = makePlayer();
  real.player.teleport(5.5, 3);
  run(real.player, { forward: 1, strafe: 0, run: false }, 4);
  const dist = Math.hypot(real.player.position.x - 5.5, real.player.position.z + 3.2);
  check('terminal is reachable on foot', dist <= interactables[0].radius, `distance ${dist.toFixed(2)} <= ${interactables[0].radius}`);

  // Pod too
  const pod = makePlayer();
  pod.player.teleport(-3, 5.5);
  run(pod.player, { forward: 0, strafe: -1, run: false }, 4);
  const pd = Math.hypot(pod.player.position.x + 7, pod.player.position.z - 5.5);
  check('pod is reachable on foot', pd <= interactables[1].radius, `distance ${pd.toFixed(2)} <= ${interactables[1].radius}`);
}

// ================= Tasks, hints, door =================

// 9. Door + corridor: locked door blocks, opening lets the player through, corridor is closed at the end
{
  const door = room.door;
  const hd = d / 2;
  const cb = corridorBounds(room);
  const db = doorBounds(room);
  const { colliders, player } = makePlayer();
  player.teleport(door.x, -4);
  run(player, { forward: 1, strafe: 0, run: true }, 4);
  check('locked door blocks the doorway', player.position.z >= -hd + player.radius - 0.02, `z=${player.position.z.toFixed(2)}`);

  const mk = (x) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
    m.position.x = x;
    return m;
  };
  const panels = [mk(door.x - door.width / 4), mk(door.x + door.width / 4)];
  const indicator = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xff3b6b }));
  const light = new THREE.PointLight();
  const bus = new EventBus();
  const evs = [];
  bus.on('door:opening', () => evs.push('opening'));
  bus.on('door:opened', () => evs.push('opened'));
  const dc = new DoorController({
    bus,
    id: door.id,
    panels,
    slide: door.width / 2,
    collider: colliders.find((c) => c.id === 'door'),
    indicators: [indicator],
    lights: [{ light, target: 20 }],
  });
  check('door starts locked with the locked colour', dc.state === 'locked' && indicator.material.color.getHex() === 0xff3b6b);
  for (let i = 0; i < 120; i++) dc.update(1 / 60);
  check('door does nothing until unlocked', dc.state === 'locked' && colliders.find((c) => c.id === 'door').enabled);
  dc.unlock();
  check('unlock() is idempotent', dc.unlock() === false);
  for (let i = 0; i < 40; i++) dc.update(1 / 60);
  check('door is still opening mid-animation', dc.state === 'opening');
  for (let i = 0; i < 100; i++) dc.update(1 / 60);
  check('door opens, emits events, recolours', dc.state === 'open' && evs.join() === 'opening,opened' && indicator.material.color.getHex() === 0x34f5a1);
  check('door collider disabled when open', colliders.find((c) => c.id === 'door').enabled === false);
  check('door panels slid apart', panels[0].position.x < door.x - door.width / 4 - 1 && panels[1].position.x > door.x + door.width / 4 + 1);
  check('corridor light faded up', light.intensity > 19);

  player.teleport(door.x, -4);
  run(player, { forward: 1, strafe: 0, run: true }, 3);
  check('player walks through the open door', player.position.z < cb.zNear - 0.5, `z=${player.position.z.toFixed(2)}`);
  run(player, { forward: 1, strafe: 0, run: true }, 3);
  check('corridor end wall holds', player.position.z >= cb.zEnd + player.radius - 0.02, `z=${player.position.z.toFixed(2)}`);
  check('player stays in the corridor width', player.position.x > db.x0 && player.position.x < db.x1);

  // Camera must stay inside the corridor or the room, never in the walls
  const camera = new THREE.PerspectiveCamera();
  const cam = new CameraController(camera, colliders);
  let bad = 0;
  let worst = '';
  for (let i = 0; i < 3000; i++) {
    const r = player.radius;
    const x = cb.x0 + r + Math.random() * (cb.x1 - cb.x0 - 2 * r);
    const z = cb.zEnd + r + Math.random() * (-hd - 0.2 - (cb.zEnd + r));
    player.position.set(x, 0, z);
    cam.yaw = Math.random() * Math.PI * 2;
    cam.pitch = cam.minPitch + Math.random() * (cam.maxPitch - cam.minPitch);
    cam.currentDistance = cam.distance;
    cam.update(1 / 60, player.position);
    const c = camera.position;
    const inCorridor = c.x > cb.x0 - 0.02 && c.x < cb.x1 + 0.02 && c.z > cb.zEnd - 0.02 && c.z <= -hd + 0.02 && c.y > 0 && c.y < cb.height;
    const inRoom = Math.abs(c.x) < w / 2 && c.z > -hd && c.z < hd && c.y > 0 && c.y < h;
    if (!inCorridor && !inRoom) {
      bad++;
      worst = `(${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}) player (${x.toFixed(2)}, ${z.toFixed(2)})`;
    }
  }
  check('camera stays inside corridor/room (3000 poses)', bad === 0, bad ? `${bad} escaped, e.g. ${worst}` : '');
}

// 10. Objectives: discovery chain, optional task, room completion fires once
{
  const set = OBJECTIVE_SETS.reception;
  const bus = new EventBus();
  const state = new GameState(bus);
  const om = new ObjectiveManager({ bus, state, set });
  const ev = [];
  bus.on('objective:revealed', (e) => ev.push('rev:' + e.objective.id));
  bus.on('objective:completed', (e) => ev.push('done:' + e.objective.id));
  bus.on('room:inspected', () => ev.push('room'));

  check('starts at 0/3 required (Chapter 1: no chip task any more)', om.counts().done === 0 && om.counts().total === 3);
  check('the chip task is gone with Subject 04 from Chapter 1', !set.objectives.some((o) => o.id === 'obj.chip'));
  state.setFlag('terminal.read');
  state.setFlag('pod.inspected');
  check('2/3 after terminal and pod', om.counts().done === 2);
  state.setFlag('glass.examined');
  check('optional task does not count or finish the room', om.counts().done === 2 && !ev.includes('room'));
  state.setFlag('desk.log.read');
  check('room:inspected fires after the 3rd required task', ev.filter((e) => e === 'room').length === 1 && state.getFlag(set.groups[0].completeFlag));
  check('completion event comes before room:inspected', ev.indexOf('done:obj.log') < ev.indexOf('room'));
  check('follow-up task is revealed after inspection', ev.includes('rev:obj.proceed'));
  state.setFlag('terminal.read', true);
  state.setFlag('desk.log.read', true);
  check('repeating a flag does not repeat events', ev.filter((e) => e === 'room').length === 1 && ev.filter((e) => e === 'done:obj.log').length === 1);
}

// 11. Hints: progressive, capped, per-task; NOVA offers gentle nudges when idle
{
  const set = OBJECTIVE_SETS.reception;
  const bus = new EventBus();
  const state = new GameState(bus);
  const om = new ObjectiveManager({ bus, state, set });
  let clock = 0;
  const hm = new HintManager({ bus, objectives: om, now: () => (clock += 1000) }); // presses a second apart
  const shown = [];
  bus.on('hint:show', (h) => shown.push(h));
  hm.request();
  hm.request();
  hm.request();
  hm.request();
  check('hints escalate 1,2,3 and cap at 3', shown.map((h) => h.stage).join() === '1,2,3,3');
  check('hint texts differ per stage', new Set(shown.slice(0, 3).map((h) => h.text)).size === 3);
  check('hints target the first unfinished task', shown.every((h) => h.objectiveId === 'obj.terminal') && shown.every((h) => h.source === 'player'));
  state.setFlag('terminal.read');
  shown.length = 0;
  hm.request();
  check('hints move to the next task, starting at stage 1', shown[0].objectiveId === 'obj.pod' && shown[0].stage === 1);

  const mkHints = (profile) => {
    const b = new EventBus();
    const s = new GameState(b);
    const o = new ObjectiveManager({ bus: b, state: s, set });
    const out = [];
    b.on('hint:show', (h) => out.push(h));
    return { hm: new HintManager({ bus: b, objectives: o, profile }), out, s };
  };
  const std = mkHints('standard');
  std.hm.update(44);
  check('no auto hint before the idle threshold', std.out.length === 0);
  std.hm.update(2);
  check('NOVA offers hint 1 after the threshold', std.out.length === 1 && std.out[0].source === 'nova' && std.out[0].stage === 1);
  std.hm.update(46);
  check('NOVA offers hint 2 later', std.out.length === 2 && std.out[1].stage === 2);
  std.hm.update(200);
  check('NOVA never volunteers the strongest hint', std.out.length === 2);
  std.hm.request();
  check('player can still request hint 3', std.out[2].stage === 3 && std.out[2].source === 'player');

  const g = mkHints('guided');
  g.hm.update(26);
  const e = mkHints('expert');
  e.hm.update(26);
  check('guided helps sooner than expert', g.out.length === 1 && e.out.length === 0);

  const prog = mkHints('standard');
  prog.hm.update(40);
  prog.s.setFlag('terminal.read');
  prog.hm.update(40);
  check('progress resets the idle timer', prog.out.length === 0);

  // Room finished and nothing left to hint -> hint:none
  const done = mkHints('standard');
  for (const o of OBJECTIVE_SETS.reception.objectives) done.s.setFlag(o.flag);
  let none = 0;
  done.hm.bus.on('hint:none', () => none++);
  done.hm.request();
  check('hint:none when every task is done', none === 1);
}

// 12. Conditional interaction content (NOVA gets evasive, door panel reports progress)
{
  const term = room.interactables.find((i) => i.id === 'terminal-01');
  const flags = new Set();
  const has = (f) => flags.has(f);
  check('terminal greets first', resolveContent(term, has).lines[0].startsWith('Welcome, Subject 07'));
  flags.add('desk.log.read');
  check('terminal is evasive after the log is read', resolveContent(term, has).lines[0].startsWith('That file is not relevant'));
  flags.add('room.reception.inspected');
  check('terminal points to the door when inspection is done, without calling it complete', resolveContent(term, has).lines[0].startsWith('Door 01 is unlocked'));
  const panel = room.interactables.find((i) => i.id === 'door-panel');
  const txt = resolveContent(panel, () => false, { done: 2, total: 4 }).lines[0];
  check('door panel shows live progress', txt === 'Room inspection: 2 of 4 items checked.', txt);
  const panelSays = (fl, left = 3) => resolveContent(panel, (f) => fl.includes(f), { done: 4, total: 4, left }).lines.join(' ');
  check('door unlocked but tasks left: the panel does not say inspection complete', !/Inspection complete/.test(panelSays(['room.reception.inspected'])) && /still open: 3/.test(panelSays(['room.reception.inspected'])));
  check('all tasks done but the corridor exit not open yet: still not complete', !/Inspection complete/.test(panelSays(['room.reception.inspected', 'room.reception.solved'], 0)));
  // The Reception is the first area of Room 1: its panel says "area cleared"; "inspection complete" belongs to the whole room
  const cleared = panelSays(['room.reception.inspected', 'room.reception.solved', 'room.reception.exitOpen'], 0);
  check('first area done and its corridor exit open: "area cleared", not yet inspection complete', /every task in this area is done/i.test(cleared) && !/Inspection complete/.test(cleared), cleared);
  const tpanel = ROOMS.testing.interactables.find((i) => i.id === 'door-panel');
  const tSays = (fl) => resolveContent(tpanel, (f) => fl.includes(f), { done: 4, total: 4, left: 0 }).lines.join(' ');
  check('Room 1 complete only when both of its areas are done and the exit is open', /Inspection complete/.test(tSays(['room.testing.inspected', 'room.reception.solved', 'room.testing.solved', 'room.testing.exitOpen'])) && !/Inspection complete/.test(tSays(['room.testing.inspected', 'room.testing.solved', 'room.testing.exitOpen'])));
}

console.log(failures === 0 ? '\nAll Phase 1 logic tests passed.' : `\n${failures} test(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
