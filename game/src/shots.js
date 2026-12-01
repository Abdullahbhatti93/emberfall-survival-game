// Staged screenshot scenes behind ?shot=start|day|night|dawn.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot, so every frame is what
// a short game really looks like — and the same seed always gives the same frame.
import { STEP, PLAYER } from './config.js';
import { WORLD } from './config.js';
import { EVENT_OVER } from './world.js';
import { distance } from './random.js';

const START_SECONDS = 0; // the cover: a fresh dawn vale under the title
const DAY_SECONDS = 24;
const NIGHT_SECONDS = 80; // five seconds into the first night: the fire is lit and the wolves are closing in
const DAWN_SECONDS = 132;
const SAMPLE = STEP;

// The autopilot's plan: gather what the next craft needs, then build it.
function autopilot(world) {
  const s = world.state;
  const p = s.player;
  const inv = s.inventory;
  // Night: stay by the fire and fight the wolves that come close.
  if (world.isNight()) {
    if (p.hunger < 45 && inv.meat > 0) return { mx: 0, my: 0, swing: false, eat: 'meat' };
    if (p.hunger < 45 && inv.berry > 0) return { mx: 0, my: 0, swing: false, eat: 'berry' };
    // Pick up a meat drop from a slain wolf before hunting the next one.
    const drop = s.drops[0];
    if (drop && !world.nearestWolf(p.x, p.y, 200)) {
      const dd = distance(p.x, p.y, drop.x, drop.y);
      if (dd > 24) {
        const a = Math.atan2(drop.y - p.y, drop.x - p.x);
        return { mx: Math.cos(a), my: Math.sin(a), swing: false };
      }
    }
    const wolf = world.nearestWolf(p.x, p.y, 260);
    if (wolf) {
      const gap = distance(p.x, p.y, wolf.x, wolf.y) - wolf.radius;
      if (gap < (p.hasSpear ? PLAYER.spearRange : PLAYER.swingRange) - 4) {
        return { mx: 0, my: 0, swing: true };
      }
      const a = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      return { mx: Math.cos(a), my: Math.sin(a), swing: false };
    }
    const fire = s.campfires[0];
    if (fire) {
      const d = distance(p.x, p.y, fire.x, fire.y);
      if (d > 90) {
        const a = Math.atan2(fire.y - p.y, fire.x - p.x);
        return { mx: Math.cos(a), my: Math.sin(a), swing: false };
      }
      return { mx: 0, my: 0, swing: false };
    }
  }
  // Day: eat when hungry, pick up any meat left from the night, craft a campfire first, then a torch, then a wall, then a spear.
  if (p.hunger < 55 && inv.berry > 0) return { mx: 0, my: 0, swing: false, eat: 'berry' };
  const dayDrop = s.drops[0];
  if (dayDrop) {
    const dd = distance(p.x, p.y, dayDrop.x, dayDrop.y);
    if (dd > 24) {
      const a = Math.atan2(dayDrop.y - p.y, dayDrop.x - p.x);
      return { mx: Math.cos(a), my: Math.sin(a), swing: false };
    }
  }
  if (!s.campfires.length && inv.wood >= 5 && inv.stone >= 3) return { mx: 0, my: 0, swing: false, craft: 'campfire' };
  if (!p.hasTorch && inv.wood >= 2 && inv.fibre >= 1) return { mx: 0, my: 0, swing: false, craft: 'torch' };
  if (!s.walls.length && inv.wood >= 4 && s.campfires.length) return { mx: 0, my: 0, swing: false, craft: 'wall' };
  if (!p.hasSpear && inv.wood >= 3 && inv.stone >= 2) return { mx: 0, my: 0, swing: false, craft: 'spear' };
  // Otherwise walk to the nearest thing worth gathering.
  const needWood = inv.wood < 5 || !s.campfires.length;
  const needStone = inv.stone < 3 || !s.campfires.length;
  const needFibre = !p.hasTorch && inv.fibre < 1;
  let target = null;
  let targetD = Infinity;
  for (const node of world.nodes) {
    if (!node.active) continue;
    if (node.kind === 'tree' && !needWood && s.campfires.length) continue;
    if (node.kind === 'rock' && !needStone && s.campfires.length) continue;
    if (node.kind === 'grass' && !needFibre) continue;
    const d = distance(p.x, p.y, node.x, node.y);
    if (d < targetD) { targetD = d; target = node; }
  }
  if (!target) return { mx: 0, my: 0, swing: false };
  // Swing only inside the world's own hit range: the gap between the
  // player and the node must be inside the swing's reach.
  const gap = targetD - target.radius;
  if (gap < (p.hasSpear ? PLAYER.spearRange : PLAYER.swingRange) - 4) {
    return { mx: 0, my: 0, swing: true };
  }
  const a = Math.atan2(target.y - p.y, target.x - p.x);
  return { mx: Math.cos(a), my: Math.sin(a), swing: false };
}

function runFor(world, seconds) {
  for (let t = 0; t < seconds; t += SAMPLE) {
    const input = autopilot(world);
    if (world.step(SAMPLE, input) & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: title over a fresh dawn vale. day: mid-day, chopping a tree.
 * night: first night, campfire lit, wolves closing in. dawn: morning of
 * day 2, fire and wall standing, a wolf slain, stores full.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    runFor(world, DAY_SECONDS);
    return { screen: 'play', best: 0 };
  }
  if (name === 'night') {
    runFor(world, NIGHT_SECONDS);
    return { screen: 'play', best: world.score };
  }
  if (name === 'dawn') {
    runFor(world, DAWN_SECONDS);
    return { screen: 'play', best: world.score };
  }
  // start (and anything unknown): a few seconds into a fresh dawn.
  runFor(world, START_SECONDS);
  return { screen: 'title', best: 0 };
}

// Keep the camera centred on the action for a staged shot.
export function shotCamera(world) {
  const p = world.state.player;
  return {
    x: Math.max(0, Math.min(WORLD.width - 1280, p.x - 640)),
    y: Math.max(0, Math.min(WORLD.height - 720, p.y - 360)),
  };
}
