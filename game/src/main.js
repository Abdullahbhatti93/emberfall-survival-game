// Emberfall — the game loop. Owns the screens (title / play / over), the
// frame clock, and the wiring between input, world, renderer and sound.
// ?shot=<name>&seed=<n> stages a screenshot scene instead of playing.
import { VIEW, STEP } from './config.js';
import { World, EVENT_OVER } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') ?? '1', 10) || 1;

const world = new World(seed);
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sounds = new SoundBank();

const ui = { paused: false, help: false, muted: false };
let screen = 'title';
let staged = null;

if (shotName) {
  // A staged shot: run the autopilot, then draw one frame and stop.
  staged = stageShot(shotName, world);
  screen = staged.screen;
  renderer.draw(world, screen, ui);
  document.title = `Emberfall — ${shotName}`;
} else {
  let last = performance.now();
  let accumulator = 0;

  function playEventSounds(events) {
    for (const name of events) sounds.play(name);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;

    const toggles = input.consumeToggles();
    if (toggles.mute) ui.muted = sounds.toggleMute();
    if (toggles.help) ui.help = !ui.help;
    if (toggles.pause && screen === 'play') {
      ui.paused = !ui.paused;
      sounds.ensure();
    }
    if (toggles.restart && screen === 'over') {
      world.reset();
      screen = 'title';
      ui.paused = false;
    }

    if (screen === 'title') {
      // The title floats over a living vale: let the world idle behind it,
      // with vitals held full so nobody starves before pressing start.
      world.step(dt, { mx: 0, my: 0 });
      world.state.player.hunger = 100;
      world.state.player.warmth = 100;
      world.state.player.health = 100;
      if (input.swingQueued || input.keys.has('enter')) {
        input.swingQueued = false;
        screen = 'play';
        sounds.ensure();
        sounds.play('day');
      }
    } else if (screen === 'play' && !ui.paused && !ui.help) {
      accumulator += dt;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const frameInput = input.frame(world.state.player.x, world.state.player.y, renderer.camera, renderer.zoom);
        // Aim the swing at the mouse.
        if (frameInput.aim !== undefined) world.state.player.angle = frameInput.aim;
        const events = world.step(STEP, frameInput);
        playEventSounds(world.state.events);
        if (events & EVENT_OVER) {
          screen = 'over';
          sounds.play('over');
        }
      }
    }

    renderer.draw(world, screen, ui);
  }

  requestAnimationFrame(frame);
}
