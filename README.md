# Emberfall — Survive the Ashen Vale

![Emberfall](https://make.fun/badge/best-survival-game-20261130-2200.svg)

A complete, original 2D survival game for the make.fun bounty
[Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200).
It runs offline in a desktop browser from its own static files — no network
requests, no libraries, all art and sound drawn and synthesized in code.

## Play

Open `game/index.html` in desktop Chrome, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

**Goal:** gather by day, build a campfire before dark, and see the dawn of
Day 2. Wolves hunt at night; hunger and cold drain your health.

| Control | Action |
| --- | --- |
| WASD / Arrows | Move |
| Click / Space | Swing axe — chop trees, mine rocks, pick berries and fibre, fight wolves |
| 1 | Campfire (5 wood + 3 stone) — warmth, light, safety |
| 2 | Wooden Wall (4 wood) — blocks wolves |
| 3 | Torch (2 wood + 1 fibre) — light that follows you |
| 4 | Spear (3 wood + 2 stone) — longer reach, double damage |
| B | Eat berries |
| E | Eat meat (dropped by slain wolves) |
| P | Pause · M mute · H help · R restart after game over |

## The game

- **World:** a 2400×1800 procedurally generated vale (seeded, so every run
  of the same seed is the same vale) with a pond, pine forest edge, trees,
  rocks, berry bushes and grass that regrow after harvest.
- **Day and night:** a 75-second day and a 45-second night. Dusk dims the
  world; night is dark except for firelight and torchlight. Wolves spawn
  at nightfall and fear lit campfires.
- **Survival:** health, hunger and warmth bars. Hunger always drains;
  warmth drains at night unless you stand by a fire or carry a torch.
  Fed and warm by a fire, you heal.
- **Gather and build:** chop, mine and pick to stock wood, stone, berries
  and fibre, then craft campfires, walls, torches and a spear.
- **Threat:** wolves chase, bite and chew through walls; slain wolves drop
  meat. Score counts days survived, wolves slain and resources gathered.
- **Feel:** synthesized WebAudio effects (chop, craft, growl, hurt, dawn
  chime), drifting ash and embers, firelight that follows the flame.

## Layout

```
game/
  index.html        the page a browser opens
  src/
    config.js       every tuned number in one place
    random.js       seeded RNG (mulberry32) and helpers
    world.js        terrain, resources, wolves, survival rules
    input.js        keyboard and mouse
    render.js       the vale, its creatures, firelight, HUD, screens
    audio.js        synthesized WebAudio effects, no audio files
    shots.js        staged screenshot scenes (autopilot plays the real rules)
    main.js         screens, frame clock, wiring
main.ts             the make.fun hand-in program (copies game/ + screenshots/
                    to /output and writes dossier.json)
vendor/
  makefun-game.ts   the kit's library, unchanged
screenshots/       4 real renders of the game's own code
shots.json          the ?shot= query behind each screenshot
```

## Screenshots

The four screenshots are staged by `game/src/shots.js`: each plays the real
rules forward from a fresh world with a simple autopilot, so every frame is
what a short game really looks like.

1. `1-start.jpg` — title over a fresh dawn vale
2. `2-day.jpg` — mid-day, chopping a tree, stores growing
3. `3-night.jpg` — first night, campfire lit, wolves closing in
4. `4-dawn.jpg` — morning of Day 2, fire and wall standing, a wolf slain

## License

MIT — see `LICENSE`.
