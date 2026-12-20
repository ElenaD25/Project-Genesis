import * as THREE from 'three';

/**
 * DOM-free room logic: builds collision boxes and interactable records from room data.
 * Kept separate from RoomManager (rendering) so it can be unit-tested in Node.
 */

export const WALL_THICKNESS = 1; // collision thickness
export const WALL_VISUAL = 0.4; // visible wall thickness

function propBounds(p) {
  if (p.shape === 'cylinder') {
    const r = p.radius;
    const h = p.height / 2;
    return new THREE.Box3(
      new THREE.Vector3(p.pos[0] - r, p.pos[1] - h, p.pos[2] - r),
      new THREE.Vector3(p.pos[0] + r, p.pos[1] + h, p.pos[2] + r),
    );
  }
  const [w, h, d] = p.size;
  return new THREE.Box3(
    new THREE.Vector3(p.pos[0] - w / 2, p.pos[1] - h / 2, p.pos[2] - d / 2),
    new THREE.Vector3(p.pos[0] + w / 2, p.pos[1] + h / 2, p.pos[2] + d / 2),
  );
}

export function doorBounds(room) {
  const dr = room.door;
  if (!dr) return null;
  return { x0: dr.x - dr.width / 2, x1: dr.x + dr.width / 2, height: dr.height };
}

/** Exit door in the end wall of the corridor (centred on the corridor). */
export function exitBounds(room) {
  const ex = room.corridor?.exit;
  if (!ex || !room.door) return null;
  return { x0: room.door.x - ex.width / 2, x1: room.door.x + ex.width / 2, height: ex.height };
}

/** Corridor behind the door: x0..x1 wide, from zNear (outer wall face) to zEnd (end wall). */
export function corridorBounds(room) {
  if (!room.door || !room.corridor) return null;
  const { x0, x1 } = doorBounds(room);
  const hd = room.size.d / 2;
  const zNear = -hd - WALL_VISUAL;
  return { x0, x1, zNear, zEnd: zNear - room.corridor.depth, height: room.corridor.height };
}

export function buildColliders(room) {
  const { w, d, h } = room.size;
  const hw = w / 2;
  const hd = d / 2;
  const t = WALL_THICKNESS;
  const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const add = (id, b, blocksCamera = true) => colliders.push({ id, box: b, enabled: true, blocksCamera });

  const colliders = [];
  add('wall-south', box(-hw - t, 0, hd, hw + t, h, hd + t));
  add('wall-west', box(-hw - t, 0, -hd - t, -hw, h, hd + t));
  add('wall-east', box(hw, 0, -hd - t, hw + t, h, hd + t));
  // Floor and ceiling only matter to the camera ray (the player's feet are above the floor box).
  add('floor', box(-hw - t, -t, -hd - t, hw + t, 0, hd + t));
  add('ceiling', box(-hw - t, h, -hd - t, hw + t, h + t, hd + t));

  const db = doorBounds(room);
  if (db) {
    add('wall-north-west', box(-hw - t, 0, -hd - t, db.x0, h, -hd));
    add('wall-north-east', box(db.x1, 0, -hd - t, hw + t, h, -hd));
    add('wall-north-lintel', box(db.x0, db.height, -hd - t, db.x1, h, -hd));
    // The door itself: disabled by DoorController once open
    add('door', box(db.x0, 0, -hd - 0.3, db.x1, db.height, -hd));

    const cb = corridorBounds(room);
    if (cb) {
      add('corridor-wall-l', box(cb.x0 - t, 0, cb.zEnd - t, cb.x0, h, -hd));
      add('corridor-wall-r', box(cb.x1, 0, cb.zEnd - t, cb.x1 + t, h, -hd));
      const eb = exitBounds(room);
      if (eb) {
        // End wall with a doorway: the exit door is its own collider, a short vestibule is closed behind it
        add('corridor-end-l', box(cb.x0 - t, 0, cb.zEnd - 3, eb.x0, h, cb.zEnd));
        add('corridor-end-r', box(eb.x1, 0, cb.zEnd - 3, cb.x1 + t, h, cb.zEnd));
        add('corridor-end-lintel', box(eb.x0, eb.height, cb.zEnd - 3, eb.x1, h, cb.zEnd));
        add('exit-door', box(eb.x0, 0, cb.zEnd - 0.3, eb.x1, eb.height, cb.zEnd));
        add('exit-back', box(cb.x0 - t, 0, cb.zEnd - 3 - t, cb.x1 + t, h, cb.zEnd - 3));
      } else {
        add('corridor-end', box(cb.x0 - t, 0, cb.zEnd - t, cb.x1 + t, h, cb.zEnd));
      }
      add('corridor-floor', box(cb.x0 - t, -t, cb.zEnd - t, cb.x1 + t, 0, -hd));
      add('corridor-ceiling', box(cb.x0 - t, cb.height, cb.zEnd - t, cb.x1 + t, cb.height + t, -hd));
    }
  } else {
    add('wall-north', box(-hw - t, 0, -hd - t, hw + t, h, -hd));
  }

  for (const p of room.props) {
    if (!p.collide) continue;
    add(p.id, propBounds(p), p.blocksCamera ?? false);
  }
  return colliders;
}

export function buildInteractables(room) {
  return room.interactables.map((def) => ({
    id: def.id,
    label: def.label,
    prompt: def.prompt,
    x: def.pos[0],
    z: def.pos[1],
    radius: def.radius ?? 2,
    indicatorY: def.indicatorY ?? 2,
    hidden: !!def.hidden,
    enabled: true,
    def,
  }));
}
