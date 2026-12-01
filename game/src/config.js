// Emberfall — Survive the Ashen Vale. Tuned constants for the whole game.
// Every number lives here so balancing the game means editing one file.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1800 };
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 210,
  swingRange: 96,
  swingArc: 1.9,
  swingTime: 0.32,
  axeDamage: 1,
  spearDamage: 2,
  spearRange: 128,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
};

// One full day: daylight, then night. Night is when the wolves come.
export const DAY_LENGTH = 75;
export const NIGHT_LENGTH = 45;
export const CYCLE_LENGTH = DAY_LENGTH + NIGHT_LENGTH;

// Hunger falls to zero in about two and a half minutes without food.
export const HUNGER_DRAIN = 100 / 150;
export const STARVE_DAMAGE = 2.5; // health per second while hungry
export const FREEZE_DAMAGE = 3; // health per second while freezing at night
export const REGEN_RATE = 2.5; // health per second, fed and warm by a fire
export const WARMTH_DRAIN_NIGHT = 100 / 60;
export const WARMTH_RESTORE_DAY = 100 / 40;
export const CAMPFIRE_WARM_RADIUS = 260;
export const CAMPFIRE_LIGHT_RADIUS = 300;
export const TORCH_LIGHT_RADIUS = 190;

export const WOLF = {
  radius: 15,
  speed: 185,
  hp: 3,
  damage: 12,
  biteCooldown: 0.9,
  senseRadius: 900,
  // Wolves keep their distance from a lit campfire.
  fireFearRadius: 200,
};

// What each harvestable node gives, and how many hits it takes.
export const HARVEST = {
  tree: { hits: 3, yield: { wood: 3 } },
  rock: { hits: 3, yield: { stone: 2 } },
  bush: { hits: 1, yield: { berry: 2 }, regrow: 45 },
  grass: { hits: 1, yield: { fibre: 2 }, regrow: 30 },
};

// Crafting recipes: key, name, cost, and what it does.
export const RECIPES = [
  { key: '1', id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, blurb: 'Warmth, light, cooks meat' },
  { key: '2', id: 'wall', name: 'Wooden Wall', cost: { wood: 4 }, blurb: 'Blocks wolves' },
  { key: '3', id: 'torch', name: 'Torch', cost: { wood: 2, fibre: 1 }, blurb: 'Light that follows you' },
  { key: '4', id: 'spear', name: 'Spear', cost: { wood: 3, stone: 2 }, blurb: 'Longer reach, double damage' },
];

export const FOOD = {
  berry: { hunger: 16, health: 2 },
  meat: { hunger: 32, health: 4 },
};

export const SCORE = { perDay: 100, perWolf: 25, perGather: 2 };

export const COLORS = {
  grassDay: '#5d7d43',
  grassNight: '#2c3d2b',
  dirt: '#8a6b46',
  waterDay: '#4d7ea8',
  waterNight: '#1d3247',
  ember: '#ff9a3c',
};
