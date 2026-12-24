import * as THREE from 'three';

/**
 * Finds the nearest interactable in range, highlights it, and emits events:
 *   interaction:available  { id, label, prompt, status } | null
 *   interaction:activated  { id, interactable }
 * Also draws a subtle floating marker over nearby interactables.
 * `room` only needs a setHighlight(interactable, on, color) method.
 *
 * `statusOf(interactable)` says whether the player already inspected it:
 *   'new'   not yet: cyan marker
 *   'open'  inspected, but its puzzle is still to do: amber marker with a ring
 *   'done'  inspected, nothing left to do there: green marker with a ring, and it glows green when in range
 */
export const STATUS_COLORS = { new: 0x22d3ee, open: 0xffc857, done: 0x34f5a1 };

export class InteractionSystem {
  constructor({ scene, bus, room, statusOf = () => 'new' }) {
    this.statusOf = statusOf;
    this.bus = bus;
    this.room = room;
    this.items = room.interactables;
    this.current = null;
    this.locked = false;

    this.scene = scene;
    this.indicators = new Map();
    const geo = new THREE.OctahedronGeometry(0.11);
    const ringGeo = new THREE.TorusGeometry(0.2, 0.014, 6, 28);
    for (const it of this.items) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: STATUS_COLORS.new, transparent: true, opacity: 0, depthWrite: false }),
      );
      // The "already inspected" ring around the marker
      const ring = new THREE.Mesh(ringGeo, mesh.material);
      ring.rotation.x = Math.PI / 2;
      ring.visible = false;
      mesh.add(ring);
      mesh.userData.ring = ring;
      mesh.position.set(it.x, it.indicatorY, it.z);
      scene.add(mesh);
      this.indicators.set(it.id, mesh);
    }
  }

  /** Remove the floating markers (the level is being rebuilt). */
  dispose() {
    for (const m of this.indicators.values()) {
      this.scene.remove(m);
      m.material.dispose();
    }
    this.indicators.clear();
    this.items = [];
    this.current = null;
  }

  update(time, playerPos) {
    let best = null;
    let bestDist = Infinity;

    this.items.forEach((it, i) => {
      const d = Math.hypot(playerPos.x - it.x, playerPos.z - it.z);
      const ind = this.indicators.get(it.id);
      const status = it.enabled ? this.statusOf(it) : 'new';
      it.status = status;
      ind.material.color.setHex(STATUS_COLORS[status] ?? STATUS_COLORS.new);
      ind.userData.ring.visible = status !== 'new';
      // Hidden interactables only reveal their marker once the player is already close (or has found them before)
      const far = it.hidden && status === 'new' ? 0 : d <= it.radius * 2.5 ? (status === 'new' ? 0.3 : 0.5) : 0;
      const target = !it.enabled ? 0 : d <= it.radius ? 0.95 : far;
      ind.material.opacity += (target - ind.material.opacity) * 0.15;
      ind.visible = ind.material.opacity > 0.02;
      ind.position.y = it.indicatorY + Math.sin(time * 2 + i) * 0.06;
      ind.rotation.y = time * 1.2;

      if (it.enabled && d <= it.radius && d < bestDist) {
        best = it;
        bestDist = d;
      }
    });

    if (this.locked) best = null;
    if (best !== this.current || (best && best.status !== this._shownStatus)) {
      if (this.current) this.room.setHighlight(this.current, false);
      this.current = best;
      this._shownStatus = best?.status;
      if (best) this.room.setHighlight(best, true, best.status === 'done' ? STATUS_COLORS.done : undefined);
      this.bus.emit(
        'interaction:available',
        best ? { id: best.id, label: best.label, prompt: best.prompt, status: best.status } : null,
      );
    }
  }

  /** Called when the player presses E. Returns true if something was activated. */
  activate() {
    if (!this.current || this.locked) return false;
    this.bus.emit('interaction:activated', { id: this.current.id, interactable: this.current });
    return true;
  }
}
