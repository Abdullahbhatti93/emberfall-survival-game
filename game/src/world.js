// The vale itself: terrain, resources, wolves, fires, and the survival rules.
// World.step(dt, input) advances everything one tick; render.js only draws.
import {
  WORLD, PLAYER, DAY_LENGTH, NIGHT_LENGTH, CYCLE_LENGTH, HUNGER_DRAIN,
  STARVE_DAMAGE, FREEZE_DAMAGE, REGEN_RATE, WARMTH_DRAIN_NIGHT,
  WARMTH_RESTORE_DAY, CAMPFIRE_WARM_RADIUS, WOLF, HARVEST, RECIPES,
  FOOD, SCORE,
} from './config.js';
import { mulberry32, range, clamp, distance, angleTo } from './random.js';

export const EVENT_OVER = 1;
export const EVENT_DAY = 2;
export const EVENT_NIGHT = 4;
export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_GRASS = 'grass';

const NODE_RADIUS = { tree: 20, rock: 18, bush: 16, grass: 12 };

function makeNode(random, kind, x, y) {
  return {
    kind, x, y, radius: NODE_RADIUS[kind],
    hitsLeft: HARVEST[kind].hits, active: true, regrow: 0,
    sway: random() * Math.PI * 2,
  };
}

function makeWolf(random, x, y, day) {
  return {
    kind: 'wolf', x, y, radius: 15, hp: WOLF.hp + Math.floor(day / 3),
    maxHp: WOLF.hp + Math.floor(day / 3), speed: WOLF.speed + day * 4,
    biteTimer: 0, growlTimer: range(random, 0, 2), flash: 0,
    angle: random() * Math.PI * 2,
  };
}

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.reset();
  }

  reset() {
    const random = mulberry32(this.seed);
    this.random = random;
    this.time = 0; // seconds since dawn of day 1
    this.day = 1;
    this.wasNight = false;
    this.nightSpawned = false;
    this.state = {
      player: {
        x: WORLD.width / 2, y: WORLD.height / 2,
        angle: -Math.PI / 2, moving: false,
        health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, warmth: PLAYER.maxWarmth,
        swing: 0, swingAngle: 0, hurtFlash: 0,
        hasTorch: false, hasSpear: false, torchLit: false,
      },
      inventory: { wood: 0, stone: 0, berry: 2, fibre: 0, meat: 0 },
      campfires: [],
      walls: [],
      wolves: [],
      drops: [],
      gathered: 0,
      wolvesSlain: 0,
      crafted: 0,
      over: false,
      paused: false,
      toasts: [],
      events: [],
      message: '',
      messageTimer: 0,
    };
    // Scatter the vale: a pond, trees, rocks, berry bushes and grass tufts.
    this.nodes = [];
    this.pond = { x: WORLD.width * 0.24, y: WORLD.height * 0.3, rx: 220, ry: 150 };
    const scatter = (kind, count, minGap) => {
      let placed = 0;
      let guard = 0;
      while (placed < count && guard < count * 40) {
        guard += 1;
        const x = range(random, 70, WORLD.width - 70);
        const y = range(random, 70, WORLD.height - 70);
        if (this.inPond(x, y, 30)) continue;
        if (distance(x, y, WORLD.width / 2, WORLD.height / 2) < 120) continue;
        if (this.nodes.some((n) => distance(n.x, n.y, x, y) < minGap)) continue;
        this.nodes.push(makeNode(random, kind, x, y));
        placed += 1;
      }
    };
    scatter(KIND_TREE, 46, 90);
    scatter(KIND_ROCK, 26, 100);
    scatter(KIND_BUSH, 22, 90);
    scatter(KIND_GRASS, 34, 70);
    // Drifting ash motes, for weather and mood.
    this.ash = [];
    for (let i = 0; i < 90; i += 1) {
      this.ash.push({
        x: random() * WORLD.width, y: random() * WORLD.height,
        size: range(random, 1, 3.2), speed: range(random, 8, 26),
        drift: range(random, -12, 12), ember: random() < 0.3,
      });
    }
    // Grass blades and pebbles: static decoration, drawn cheaply.
    this.decor = [];
    for (let i = 0; i < 420; i += 1) {
      this.decor.push({
        x: random() * WORLD.width, y: random() * WORLD.height,
        kind: random() < 0.7 ? 'blade' : 'pebble',
        shade: random(),
      });
    }
  }

  inPond(x, y, pad = 0) {
    const dx = (x - this.pond.x) / (this.pond.rx + pad);
    const dy = (y - this.pond.y) / (this.pond.ry + pad);
    return dx * dx + dy * dy < 1;
  }

  isNight() {
    return (this.time % CYCLE_LENGTH) >= DAY_LENGTH;
  }

  // 0 at dawn, 1 at dusk; night counts past 1 so the dark can deepen.
  daylight() {
    const t = this.time % CYCLE_LENGTH;
    if (t < DAY_LENGTH) return t / DAY_LENGTH;
    return 1 + (t - DAY_LENGTH) / NIGHT_LENGTH;
  }

  nearCampfire(x, y, radius = CAMPFIRE_WARM_RADIUS) {
    return this.state.campfires.some((f) => distance(f.x, f.y, x, y) < radius);
  }

  toast(text) {
    this.state.toasts.push({ text, life: 2.6 });
    if (this.state.toasts.length > 4) this.state.toasts.shift();
  }

  say(text) {
    this.state.message = text;
    this.state.messageTimer = 3;
  }

  get score() {
    return this.day * SCORE.perDay + this.state.wolvesSlain * SCORE.perWolf
      + this.state.gathered * SCORE.perGather;
  }

  // --- gathering and fighting -------------------------------------------------

  nearestHarvestable(x, y, rangePx) {
    let best = null;
    let bestD = rangePx;
    for (const node of this.nodes) {
      if (!node.active) continue;
      const d = distance(x, y, node.x, node.y) - node.radius;
      if (d < bestD) { bestD = d; best = node; }
    }
    return best;
  }

  nearestWolf(x, y, rangePx) {
    let best = null;
    let bestD = rangePx;
    for (const wolf of this.state.wolves) {
      const d = distance(x, y, wolf.x, wolf.y) - wolf.radius;
      if (d < bestD) { bestD = d; best = wolf; }
    }
    return best;
  }

  swing() {
    const p = this.state.player;
    if (p.swing > 0 || this.state.over) return;
    const rangePx = p.hasSpear ? PLAYER.spearRange : PLAYER.swingRange;
    p.swing = PLAYER.swingTime;
    p.swingAngle = p.angle;
    // A wolf in reach is always the target; otherwise the nearest resource.
    const wolf = this.nearestWolf(p.x, p.y, rangePx + PLAYER.radius);
    if (wolf) {
      wolf.hp -= p.hasSpear ? PLAYER.spearDamage : PLAYER.axeDamage;
      wolf.flash = 0.15;
      this.state.events.push('hit');
      if (wolf.hp <= 0) {
        this.state.wolves = this.state.wolves.filter((w) => w !== wolf);
        this.state.wolvesSlain += 1;
        this.state.drops.push({ kind: 'meat', x: wolf.x, y: wolf.y, radius: 10 });
        this.toast('Wolf slain! +meat');
        this.state.events.push('slay');
      }
      return;
    }
    const node = this.nearestHarvestable(p.x, p.y, rangePx);
    if (node) {
      node.hitsLeft -= 1;
      this.state.events.push('chop');
      if (node.hitsLeft <= 0) {
        node.active = false;
        node.regrow = HARVEST[node.kind].regrow ?? 0;
        const loot = HARVEST[node.kind].yield;
        for (const [item, n] of Object.entries(loot)) {
          this.state.inventory[item] = (this.state.inventory[item] ?? 0) + n;
        }
        this.state.gathered += 1;
        const names = Object.entries(loot).map(([item, n]) => `+${n} ${item}`).join(', ');
        this.toast(names);
        this.state.events.push('gather');
      }
      return;
    }
    this.state.events.push('swing');
  }

  // --- crafting -----------------------------------------------------------------

  canCraft(recipe) {
    return Object.entries(recipe.cost).every(
      ([item, n]) => (this.state.inventory[item] ?? 0) >= n,
    );
  }

  craft(id) {
    const recipe = RECIPES.find((r) => r.id === id);
    const p = this.state.player;
    if (!recipe || this.state.over) return false;
    if (!this.canCraft(recipe)) {
      const missing = Object.entries(recipe.cost)
        .filter(([item, n]) => (this.state.inventory[item] ?? 0) < n)
        .map(([item, n]) => `${n - (this.state.inventory[item] ?? 0)} more ${item}`)
        .join(', ');
      this.say(`Need ${missing} for ${recipe.name}`);
      this.state.events.push('deny');
      return false;
    }
    for (const [item, n] of Object.entries(recipe.cost)) {
      this.state.inventory[item] -= n;
    }
    if (id === 'campfire') {
      this.state.campfires.push({ x: p.x + Math.cos(p.angle) * 44, y: p.y + Math.sin(p.angle) * 44, flicker: this.random() * 10 });
      this.toast('Campfire built — warmth and light');
    } else if (id === 'wall') {
      this.state.walls.push({ x: p.x + Math.cos(p.angle) * 52, y: p.y + Math.sin(p.angle) * 52, angle: p.angle + Math.PI / 2, hp: 4 });
      this.toast('Wooden wall raised');
    } else if (id === 'torch') {
      p.hasTorch = true;
      p.torchLit = true;
      this.toast('Torch lit — the dark keeps its distance');
    } else if (id === 'spear') {
      p.hasSpear = true;
      this.toast('Spear crafted — longer reach, double damage');
    }
    this.state.crafted += 1;
    this.state.events.push('craft');
    return true;
  }

  eat(kind) {
    const p = this.state.player;
    if ((this.state.inventory[kind] ?? 0) <= 0) {
      this.say(kind === 'berry' ? 'No berries — pick a bush (click it)' : 'No meat — slay a wolf');
      return false;
    }
    this.state.inventory[kind] -= 1;
    p.hunger = clamp(p.hunger + FOOD[kind].hunger, 0, PLAYER.maxHunger);
    p.health = clamp(p.health + FOOD[kind].health, 0, PLAYER.maxHealth);
    this.toast(kind === 'berry' ? 'Ate berries (+hunger)' : 'Ate meat (+hunger)');
    this.state.events.push('eat');
    return true;
  }

  // --- wolves -------------------------------------------------------------------

  spawnWolves() {
    const p = this.state.player;
    const count = Math.min(1 + this.day, 5);
    for (let i = 0; i < count; i += 1) {
      const angle = this.random() * Math.PI * 2;
      const dist = range(this.random, 620, 780);
      const x = clamp(p.x + Math.cos(angle) * dist, 40, WORLD.width - 40);
      const y = clamp(p.y + Math.sin(angle) * dist, 40, WORLD.height - 40);
      this.state.wolves.push(makeWolf(this.random, x, y, this.day));
    }
    this.say(`Night ${this.day} — ${count} ${count === 1 ? 'wolf' : 'wolves'} hunt in the dark`);
    this.state.events.push('growl');
  }

  stepWolf(wolf, dt) {
    const p = this.state.player;
    const d = distance(wolf.x, wolf.y, p.x, p.y);
    wolf.flash = Math.max(0, wolf.flash - dt);
    wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
    wolf.growlTimer -= dt;
    if (wolf.growlTimer <= 0) {
      wolf.growlTimer = range(this.random, 3, 7);
      this.state.events.push('growl');
    }
    // A lit campfire keeps wolves at bay.
    const fire = this.state.campfires.find((f) => distance(wolf.x, wolf.y, f.x, f.y) < WOLF.fireFearRadius);
    if (fire && d > 130) {
      const away = angleTo(fire.x, fire.y, wolf.x, wolf.y);
      wolf.x += Math.cos(away) * wolf.speed * 0.6 * dt;
      wolf.y += Math.sin(away) * wolf.speed * 0.6 * dt;
      wolf.angle = away;
      return;
    }
    if (d < WOLF.senseRadius) {
      const toward = angleTo(wolf.x, wolf.y, p.x, p.y);
      wolf.angle = toward;
      // Walls block wolves: stop at the wall and chew through it.
      const wall = this.state.walls.find((w) => distance(wolf.x, wolf.y, w.x, w.y) < 46);
      if (wall) {
        wall.hp -= dt;
        if (wall.hp <= 0) {
          this.state.walls = this.state.walls.filter((w) => w !== wall);
          this.toast('A wolf broke through a wall!');
        }
        return;
      }
      wolf.x += Math.cos(toward) * wolf.speed * dt;
      wolf.y += Math.sin(toward) * wolf.speed * dt;
      if (d < wolf.radius + PLAYER.radius + 6 && wolf.biteTimer <= 0) {
        wolf.biteTimer = WOLF.biteCooldown;
        p.health -= WOLF.damage;
        p.hurtFlash = 0.4;
        this.state.events.push('hurt');
        if (p.health <= 0) this.die();
      }
    } else {
      // No scent: prowl in a slow circle.
      wolf.angle += dt * 0.5;
      wolf.x += Math.cos(wolf.angle) * wolf.speed * 0.35 * dt;
      wolf.y += Math.sin(wolf.angle) * wolf.speed * 0.35 * dt;
      wolf.x = clamp(wolf.x, 30, WORLD.width - 30);
      wolf.y = clamp(wolf.y, 30, WORLD.height - 30);
    }
  }

  die() {
    this.state.over = true;
    this.state.player.health = 0;
    this.state.events.push('over');
  }

  // --- one tick -------------------------------------------------------------------

  step(dt, input = {}) {
    const s = this.state;
    const p = s.player;
    s.events = [];
    if (s.over || s.paused) return 0;
    this.time += dt;
    const night = this.isNight();
    if (night && !this.wasNight) {
      this.nightSpawned = false;
      this.state.events.push('night');
    }
    if (!night && this.wasNight) {
      this.day += 1;
      this.nightSpawned = false;
      // Dawn breaks the hunt: the wolves melt back into the forest.
      const fled = this.state.wolves.length;
      this.state.wolves = [];
      this.state.events.push('day');
      this.say(fled > 0 ? `Day ${this.day} — the wolves retreat at dawn` : `Day ${this.day} — the vale is yours again`);
    }
    this.wasNight = night;
    if (night && !this.nightSpawned) {
      this.nightSpawned = true;
      this.spawnWolves();
    }

    // Movement, blocked by the pond, walls and the world's edge.
    let mx = input.mx ?? 0;
    let my = input.my ?? 0;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    p.moving = len > 0.05;
    if (p.moving) {
      p.angle = Math.atan2(my, mx);
      const nx = clamp(p.x + mx * PLAYER.speed * dt, 24, WORLD.width - 24);
      const ny = clamp(p.y + my * PLAYER.speed * dt, 24, WORLD.height - 24);
      const blockedByWall = this.state.walls.some((w) => distance(nx, ny, w.x, w.y) < 34);
      if (!this.inPond(nx, ny, -6) && !blockedByWall) {
        p.x = nx;
        p.y = ny;
      }
    }
    if (input.swing) this.swing();
    if (input.craft) this.craft(input.craft);
    if (input.eat) this.eat(input.eat);

    p.swing = Math.max(0, p.swing - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);

    // Pick up drops by walking over them.
    for (const drop of [...this.state.drops]) {
      if (distance(p.x, p.y, drop.x, drop.y) < PLAYER.radius + drop.radius + 6) {
        this.state.inventory[drop.kind] = (this.state.inventory[drop.kind] ?? 0) + 1;
        this.state.drops = this.state.drops.filter((d) => d !== drop);
        this.toast(`+1 ${drop.kind}`);
        this.state.events.push('pickup');
      }
    }

    // Hunger, warmth, health.
    p.hunger = clamp(p.hunger - HUNGER_DRAIN * dt, 0, PLAYER.maxHunger);
    const byFire = this.nearCampfire(p.x, p.y);
    if (night) {
      p.warmth = byFire || p.torchLit
        ? clamp(p.warmth + WARMTH_RESTORE_DAY * dt * 0.5, 0, PLAYER.maxWarmth)
        : clamp(p.warmth - WARMTH_DRAIN_NIGHT * dt, 0, PLAYER.maxWarmth);
    } else {
      p.warmth = clamp(p.warmth + WARMTH_RESTORE_DAY * dt, 0, PLAYER.maxWarmth);
    }
    if (p.hunger <= 0) p.health -= STARVE_DAMAGE * dt;
    if (p.warmth <= 0) p.health -= FREEZE_DAMAGE * dt;
    if (p.hunger > 60 && p.health > 0 && (byFire || !night)) {
      p.health = clamp(p.health + REGEN_RATE * dt, 0, PLAYER.maxHealth);
    }
    if (p.health <= 0) this.die();

    // Wolves hunt.
    for (const wolf of [...this.state.wolves]) this.stepWolf(wolf, dt);

    // Bushes and grass grow back.
    for (const node of this.nodes) {
      if (!node.active && node.regrow > 0) {
        node.regrow -= dt;
        if (node.regrow <= 0) {
          node.active = true;
          node.hitsLeft = HARVEST[node.kind].hits;
        }
      }
    }

    // Ash drifts; campfires flicker.
    for (const mote of this.ash) {
      mote.y += mote.speed * dt;
      mote.x += mote.drift * dt + Math.sin(this.time + mote.size * 9) * 6 * dt;
      if (mote.y > WORLD.height + 10) { mote.y = -10; mote.x = this.random() * WORLD.width; }
      if (mote.x < -10) mote.x = WORLD.width + 10;
      if (mote.x > WORLD.width + 10) mote.x = -10;
    }
    for (const fire of this.state.campfires) fire.flicker += dt * 7;

    // Toasts fade; the centre message fades.
    for (const toast of s.toasts) toast.life -= dt;
    s.toasts = s.toasts.filter((t) => t.life > 0);
    if (s.messageTimer > 0) {
      s.messageTimer -= dt;
      if (s.messageTimer <= 0) s.message = '';
    }

    let events = 0;
    if (s.events.includes('day')) events |= EVENT_DAY;
    if (s.events.includes('night')) events |= EVENT_NIGHT;
    if (s.over) events |= EVENT_OVER;
    return events;
  }
}
