// Keyboard and mouse, turned into one small input object per frame.
// Keys: WASD/arrows move, click or Space swings, 1-4 craft, B berries, E meat,
// P pause, M mute, H help, R restart after game over.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.swingQueued = false;
    this.craftQueued = null;
    this.eatQueued = null;
    this.pauseQueued = false;
    this.muteQueued = false;
    this.helpQueued = false;
    this.restartQueued = false;
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      const key = event.key.toLowerCase();
      this.keys.add(key);
      if (key === ' ') { this.swingQueued = true; event.preventDefault(); }
      if (key === '1') this.craftQueued = 'campfire';
      if (key === '2') this.craftQueued = 'wall';
      if (key === '3') this.craftQueued = 'torch';
      if (key === '4') this.craftQueued = 'spear';
      if (key === 'b') this.eatQueued = 'berry';
      if (key === 'e') this.eatQueued = 'meat';
      if (key === 'p') this.pauseQueued = true;
      if (key === 'm') this.muteQueued = true;
      if (key === 'h') this.helpQueued = true;
      if (key === 'r') this.restartQueued = true;
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.mouse.down = true;
        this.swingQueued = true;
      }
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  // Movement vector from the keys held down right now.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    return { x, y };
  }

  // One frame's worth of input; one-shot queues are consumed here.
  // `zoom` converts the mouse's screen pixels into world coordinates.
  frame(playerX, playerY, camera, zoom = 1) {
    const move = this.moveVector();
    const input = {
      mx: move.x, my: move.y,
      swing: this.swingQueued,
      craft: this.craftQueued,
      eat: this.eatQueued,
    };
    // Aim the swing at the mouse: the player faces the cursor when it moves.
    if (this.mouse.x !== 0 || this.mouse.y !== 0) {
      const wx = this.mouse.x / zoom + camera.x;
      const wy = this.mouse.y / zoom + camera.y;
      input.aim = Math.atan2(wy - playerY, wx - playerX);
    }
    this.swingQueued = false;
    this.craftQueued = null;
    this.eatQueued = null;
    return input;
  }

  consumeToggles() {
    const toggles = {
      pause: this.pauseQueued,
      mute: this.muteQueued,
      help: this.helpQueued,
      restart: this.restartQueued,
    };
    this.pauseQueued = false;
    this.muteQueued = false;
    this.helpQueued = false;
    this.restartQueued = false;
    return toggles;
  }
}
