/**
 * Animated sliding door (DOM-free; works with any Object3D-like panels).
 * locked -> opening -> open. The collider is disabled once the gap is wide enough to walk through.
 * Indicators (frame, status light, control panel) switch from the locked to the open colour,
 * and corridor lights fade up when the door opens.
 * Events: door:opening, door:opened
 */
export class DoorController {
  constructor({
    bus,
    id,
    panels,
    slide,
    collider,
    indicators = [],
    lights = [],
    lockedColor = 0xff3b6b,
    openColor = 0x34f5a1,
    duration = 1.8,
  }) {
    this.bus = bus;
    this.id = id;
    this.panels = panels;
    this.slide = slide;
    this.collider = collider;
    this.indicators = indicators;
    this.lights = lights;
    this.lockedColor = lockedColor;
    this.openColor = openColor;
    this.duration = duration;
    this.state = 'locked';
    this.progress = 0;
    this.base = panels.map((p) => p.position.x);
    this._setColor(lockedColor);
  }

  get isOpen() {
    return this.state === 'open';
  }

  _setColor(hex) {
    for (const m of this.indicators) {
      if (!m || !m.material) continue;
      m.material.color.setHex(hex);
      m.material.emissive.setHex(hex);
      m.userData.baseEmissive = hex;
    }
  }

  unlock() {
    if (this.state !== 'locked') return false;
    this.state = 'opening';
    this.progress = 0;
    this._setColor(this.openColor);
    this.bus?.emit(this.eventNames?.opening ?? 'door:opening', { id: this.id });
    return true;
  }

  /** Jump straight to the open state (restoring a save). No events, no animation. */
  openInstant() {
    this.state = 'open';
    this.progress = 1;
    this.panels[0].position.x = this.base[0] - this.slide;
    this.panels[1].position.x = this.base[1] + this.slide;
    for (const l of this.lights) l.light.intensity = l.target;
    if (this.collider) this.collider.enabled = false;
    this._setColor(this.openColor);
  }

  /** Back to the closed, locked state (retry / new game rebuilds rooms, but tests use this too). */
  lockInstant() {
    this.state = 'locked';
    this.progress = 0;
    this.panels[0].position.x = this.base[0];
    this.panels[1].position.x = this.base[1];
    for (const l of this.lights) l.light.intensity = 0;
    if (this.collider) this.collider.enabled = true;
    this._setColor(this.lockedColor);
  }

  update(dt) {
    if (this.state !== 'opening') return;
    this.progress = Math.min(1, this.progress + dt / this.duration);
    const e = this.progress * this.progress * (3 - 2 * this.progress);
    this.panels[0].position.x = this.base[0] - this.slide * e;
    this.panels[1].position.x = this.base[1] + this.slide * e;
    for (const l of this.lights) l.light.intensity = l.target * e;
    if (this.collider && this.collider.enabled && this.progress > 0.6) this.collider.enabled = false;
    if (this.progress >= 1) {
      this.state = 'open';
      this.bus?.emit(this.eventNames?.opened ?? 'door:opened', { id: this.id });
    }
  }
}
