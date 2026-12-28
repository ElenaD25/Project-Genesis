/** Keyboard state. Movement reads held keys; actions read per-frame "pressed" edges. */
export class Input {
  constructor(target = window) {
    this.keys = new Set();
    this.pressed = new Set();
    this.enabled = true;

    this._down = (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
    };
    this._up = (e) => this.keys.delete(e.code);
    this._blur = () => this.keys.clear();

    target.addEventListener('keydown', this._down);
    target.addEventListener('keyup', this._up);
    window.addEventListener('blur', this._blur);
  }

  isDown(code) {
    return this.keys.has(code);
  }

  wasPressed(code) {
    return this.pressed.has(code);
  }

  get axis() {
    if (!this.enabled) return { forward: 0, strafe: 0, run: false, jump: false };
    const d = (a, b) => (this.isDown(a) || this.isDown(b) ? 1 : 0);
    return {
      forward: d('KeyW', 'ArrowUp') - d('KeyS', 'ArrowDown'),
      strafe: d('KeyD', 'ArrowRight') - d('KeyA', 'ArrowLeft'),
      run: this.isDown('ShiftLeft') || this.isDown('ShiftRight'),
      jump: this.wasPressed('Space'),
    };
  }

  endFrame() {
    this.pressed.clear();
  }

  clear() {
    this.keys.clear();
    this.pressed.clear();
  }
}
