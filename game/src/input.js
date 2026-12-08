// Keyboard + mouse input. Movement WASD/arrows, mouse aims passes and shots,
// J/Z/click pass, K/X through ball, hold SPACE/L to charge a shot,
// F tackle/press, E/Q switch, B substitution, P/Esc pause, M mute.
import { mx, my, clamp } from './config.js';

export class InputController {
  constructor(canvas, onAnyKey) {
    this.keys = new Set();
    this.mouse = { x: 900, y: 360 };
    this.clicked = false; this.rightClicked = false;
    this.pressed = new Set();
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Tab'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code); if (onAnyKey) onAnyKey(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (1280 / r.width);
      this.mouse.y = (e.clientY - r.top) * (720 / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      if (onAnyKey) onAnyKey('Mouse');
      if (e.button === 0) this.clicked = true;
      if (e.button === 2) this.rightClicked = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  aimMeters() {
    return { x: clamp(mx(this.mouse.x), -2, 107), y: clamp(my(this.mouse.y), -2, 70) };
  }
  frame() {
    const k = this.keys, p = this.pressed;
    const input = {
      mx: (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0),
      my: (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0),
      sprint: k.has('ShiftLeft') || k.has('ShiftRight'),
      aim: this.aimMeters(),
      pass: p.has('KeyJ') || p.has('KeyZ') || this.clicked,
      through: p.has('KeyK') || p.has('KeyX') || this.rightClicked,
      shootHeld: k.has('Space') || k.has('KeyL'),
      shootReleased: p.has('Space') || p.has('KeyL'),
      tackle: p.has('KeyF'),
      switchPlayer: p.has('KeyE') || p.has('KeyQ'),
      sub: p.has('KeyB'),
      skill: p.has('KeyR'),
      mentality: p.has('KeyT'),
      takeSetPiece: p.has('Enter') || this.clicked,
    };
    // A charged shot fires on release: track the hold ourselves.
    if (input.shootHeld) this.wasCharging = true;
    input.shootReleased = false;
    if (this.wasCharging && !input.shootHeld) { input.shootReleased = true; this.wasCharging = false; }
    this.clicked = false; this.rightClicked = false; this.pressed.clear();
    return input;
  }
  wasPressed(code) { return this.pressed.has(code); }
}
