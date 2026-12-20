import * as THREE from 'three';

/**
 * Finds the nearest interactable in range, highlights it, and emits events:
 *   interaction:available  { id, label, prompt } | null
 *   interaction:activated  { id, interactable }
 * Also draws a subtle floating marker over nearby interactables.
 * `room` only needs a setHighlight(interactable, on) method.
 */
export class InteractionSystem {
  constructor({ scene, bus, room }) {
    this.bus = bus;
    this.room = room;
    this.items = room.interactables;
    this.current = null;
    this.locked = false;

    this.scene = scene;
    this.indicators = new Map();
    const geo = new THREE.OctahedronGeometry(0.11);
    for (const it of this.items) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0, depthWrite: false }),
      );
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
      // Hidden interactables only reveal their marker once the player is already close
      const target = !it.enabled ? 0 : d <= it.radius ? 0.95 : it.hidden ? 0 : d <= it.radius * 2.5 ? 0.3 : 0;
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
    if (best !== this.current) {
      if (this.current) this.room.setHighlight(this.current, false);
      this.current = best;
      if (best) this.room.setHighlight(best, true);
      this.bus.emit(
        'interaction:available',
        best ? { id: best.id, label: best.label, prompt: best.prompt } : null,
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
