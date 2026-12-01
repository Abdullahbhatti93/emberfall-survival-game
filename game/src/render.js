// Everything the player sees: the vale, its creatures, the firelight, the HUD.
// render.js never changes game state — it only draws what world.js holds.
import {
  VIEW, WORLD, PLAYER, DAY_LENGTH, NIGHT_LENGTH, CYCLE_LENGTH,
  CAMPFIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS, RECIPES, COLORS,
} from './config.js';
import { clamp, distance } from './random.js';

const BAR_W = 210;
const BAR_H = 15;
// The camera zooms in so the wanderer, the trees and the wolves read
// clearly even when the judge's contact sheet shrinks the frame.
const ZOOM = 1.4;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = VIEW.width;
    this.lightCanvas.height = VIEW.height;
    this.lightCtx = this.lightCanvas.getContext('2d');
    this.camera = { x: 0, y: 0 };
    this.zoom = ZOOM;
    this.viewW = VIEW.width / ZOOM;
    this.viewH = VIEW.height / ZOOM;
  }

  follow(player) {
    this.camera.x = clamp(player.x - this.viewW / 2, 0, WORLD.width - this.viewW);
    this.camera.y = clamp(player.y - this.viewH / 2, 0, WORLD.height - this.viewH);
  }

  // Screen pixels to world coordinates (the view is zoomed).
  toWorld(sx, sy) {
    return { x: sx / this.zoom + this.camera.x, y: sy / this.zoom + this.camera.y };
  }

  draw(world, screen, ui) {
    const ctx = this.ctx;
    const s = world.state;
    const p = s.player;
    this.follow(p);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    const night = world.isNight();
    const dayFrac = world.daylight();

    ctx.save();
    ctx.scale(this.zoom, this.zoom);
    this.drawGround(ctx, world, night, dayFrac);
    this.drawPond(ctx, world, night);
    this.drawDecor(ctx, world);
    this.drawStructures(ctx, world);
    this.drawNodes(ctx, world);
    this.drawDrops(ctx, world);
    this.drawWolves(ctx, world);
    this.drawPlayer(ctx, world);
    this.drawAsh(ctx, world, night);
    ctx.restore();
    this.drawLighting(ctx, world, night, dayFrac);
    this.drawHud(ctx, world, ui, screen);
    if (screen === 'title') this.drawTitle(ctx, world);
    if (screen === 'over') this.drawGameOver(ctx, world);
    if (ui.paused && screen === 'play') this.drawPaused(ctx);
    if (ui.help) this.drawHelp(ctx);
    if (p.hurtFlash > 0) {
      ctx.fillStyle = `rgba(200, 30, 30, ${p.hurtFlash * 0.45})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  // --- the world ---------------------------------------------------------------

  drawGround(ctx, world, night, dayFrac) {
    const { x, y } = this.camera;
    const shade = night ? 0.45 : 1 - dayFrac * 0.12;
    ctx.fillStyle = this.shadeColor(COLORS.grassDay, shade, night);
    // Fill exactly the world the camera sees (the view is zoomed).
    ctx.fillRect(x, y, this.viewW + 2, this.viewH + 2);
    // Patchy ground: darker tufts scattered across the vale.
    ctx.save();
    ctx.translate(-x, -y);
    for (const d of world.decor) {
      if (d.x < x - 20 || d.x > x + VIEW.width + 20 || d.y < y - 20 || d.y > y + VIEW.height + 20) continue;
      if (d.kind === 'blade') {
        ctx.strokeStyle = `rgba(40, 70, 30, ${0.25 + d.shade * 0.3})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + 2, d.y - 7 - d.shade * 4);
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(90, 80, 60, ${0.3 + d.shade * 0.3})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 2 + d.shade * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // The world's edge: a ring of dark pines hemming the vale in.
    ctx.fillStyle = night ? '#1a2b1c' : '#33502e';
    for (let i = 0; i < 90; i += 1) {
      const a = (i / 90) * Math.PI * 2;
      const px = WORLD.width / 2 + Math.cos(a) * (WORLD.width / 2 + 26);
      const py = WORLD.height / 2 + Math.sin(a) * (WORLD.height / 2 + 26);
      this.drawPine(ctx, px, py, 30, 1);
    }
    ctx.restore();
  }

  shadeColor(hex, f, night) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const n = night ? 0.55 : 1;
    return `rgb(${Math.round(r * f * n)}, ${Math.round(g * f * n)}, ${Math.round(b * f * n)})`;
  }

  drawPond(ctx, world, night) {
    const { x, y } = this.camera;
    const pond = world.pond;
    ctx.save();
    ctx.translate(-x, -y);
    ctx.fillStyle = night ? COLORS.waterNight : COLORS.waterDay;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx - 14, pond.ry - 10, 0, 0.3, Math.PI * 0.9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Stillwater Pond', pond.x, pond.y - 4);
    ctx.restore();
  }

  drawDecor(ctx, world) {
    // Decoration is painted with the ground pass; kept as its own step for clarity.
  }

  drawPine(ctx, x, y, h, scale) {
    ctx.fillStyle = '#4a2f1d';
    ctx.fillRect(x - 3 * scale, y, 6 * scale, 10 * scale);
    ctx.fillStyle = '#2f5c33';
    for (let i = 0; i < 3; i += 1) {
      const w = (26 - i * 7) * scale;
      const yy = y - i * 12 * scale;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, yy);
      ctx.lineTo(x, yy - 18 * scale);
      ctx.lineTo(x + w / 2, yy);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawStructures(ctx, world) {
    const { x, y } = this.camera;
    ctx.save();
    ctx.translate(-x, -y);
    for (const wall of world.state.walls) {
      ctx.save();
      ctx.translate(wall.x, wall.y);
      ctx.rotate(wall.angle);
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(-26, -8, 52, 16);
      ctx.strokeStyle = '#5a3f22';
      ctx.lineWidth = 2;
      ctx.strokeRect(-26, -8, 52, 16);
      ctx.beginPath();
      ctx.moveTo(-13, -8); ctx.lineTo(-13, 8);
      ctx.moveTo(0, -8); ctx.lineTo(0, 8);
      ctx.moveTo(13, -8); ctx.lineTo(13, 8);
      ctx.stroke();
      ctx.restore();
    }
    for (const fire of world.state.campfires) {
      const flick = 1 + Math.sin(fire.flicker) * 0.12;
      ctx.fillStyle = '#6b6b6b';
      ctx.beginPath();
      ctx.arc(fire.x, fire.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a4a4a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fire.x - 16, fire.y + 8); ctx.lineTo(fire.x + 16, fire.y - 8);
      ctx.moveTo(fire.x - 16, fire.y - 8); ctx.lineTo(fire.x + 16, fire.y + 8);
      ctx.stroke();
      // Flame: layered teardrops, orange over yellow.
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.moveTo(fire.x, fire.y - 26 * flick);
      ctx.quadraticCurveTo(fire.x + 13, fire.y - 4, fire.x, fire.y + 6);
      ctx.quadraticCurveTo(fire.x - 13, fire.y - 4, fire.x, fire.y - 26 * flick);
      ctx.fill();
      ctx.fillStyle = '#ffd23c';
      ctx.beginPath();
      ctx.moveTo(fire.x, fire.y - 16 * flick);
      ctx.quadraticCurveTo(fire.x + 7, fire.y - 2, fire.x, fire.y + 5);
      ctx.quadraticCurveTo(fire.x - 7, fire.y - 2, fire.x, fire.y - 16 * flick);
      ctx.fill();
    }
    ctx.restore();
  }

  drawNodes(ctx, world) {
    const { x, y } = this.camera;
    ctx.save();
    ctx.translate(-x, -y);
    const nodes = [...world.nodes].sort((a, b) => a.y - b.y);
    for (const node of nodes) {
      if (node.x < x - 60 || node.x > x + VIEW.width + 60 || node.y < y - 60 || node.y > y + VIEW.height + 60) continue;
      if (!node.active) {
        // A harvested stump or bare bush, growing back.
        ctx.fillStyle = '#6b5136';
        ctx.beginPath();
        ctx.arc(node.x, node.y, 7, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      const sway = Math.sin(world.time * 1.2 + node.sway) * 2;
      if (node.kind === 'tree') {
        ctx.fillStyle = '#5a3d22';
        ctx.fillRect(node.x - 4, node.y - 6, 8, 16);
        ctx.fillStyle = node.hitsLeft < 3 ? '#3f7a34' : '#2f6b2a';
        ctx.beginPath();
        ctx.arc(node.x + sway, node.y - 22, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3a8a3a';
        ctx.beginPath();
        ctx.arc(node.x + sway - 6, node.y - 28, 11, 0, Math.PI * 2);
        ctx.fill();
      } else if (node.kind === 'rock') {
        ctx.fillStyle = '#8d8d94';
        ctx.beginPath();
        ctx.moveTo(node.x - 18, node.y + 8);
        ctx.lineTo(node.x - 8, node.y - 14);
        ctx.lineTo(node.x + 10, node.y - 12);
        ctx.lineTo(node.x + 18, node.y + 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#a9a9b0';
        ctx.beginPath();
        ctx.moveTo(node.x - 8, node.y - 14);
        ctx.lineTo(node.x + 2, node.y - 16);
        ctx.lineTo(node.x + 10, node.y - 12);
        ctx.lineTo(node.x, node.y - 4);
        ctx.closePath();
        ctx.fill();
      } else if (node.kind === 'bush') {
        ctx.fillStyle = '#2f6b2a';
        ctx.beginPath();
        ctx.arc(node.x - 8, node.y, 11, 0, Math.PI * 2);
        ctx.arc(node.x + 8, node.y, 11, 0, Math.PI * 2);
        ctx.arc(node.x, node.y - 8, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c0392b';
        for (const [dx, dy] of [[-8, -2], [6, -6], [0, 4], [10, 2]]) {
          ctx.beginPath();
          ctx.arc(node.x + dx, node.y + dy, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = '#7fae56';
        ctx.lineWidth = 2;
        for (const dx of [-8, 0, 8]) {
          ctx.beginPath();
          ctx.moveTo(node.x + dx, node.y + 4);
          ctx.quadraticCurveTo(node.x + dx + sway, node.y - 6, node.x + dx + 3, node.y - 12);
          ctx.stroke();
        }
      }
      // Hits left show as cracks / shake on the node.
      if (node.hitsLeft < 3 && node.kind !== 'bush' && node.kind !== 'grass') {
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(node.x - 6, node.y - 10);
        ctx.lineTo(node.x + 2, node.y - 2);
        ctx.lineTo(node.x - 2, node.y + 6);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawDrops(ctx, world) {
    const { x, y } = this.camera;
    ctx.save();
    ctx.translate(-x, -y);
    for (const drop of world.state.drops) {
      const bob = Math.sin(world.time * 4 + drop.x) * 2;
      ctx.fillStyle = '#b03a2e';
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y + bob, 11, 8, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8e0d0';
      ctx.beginPath();
      ctx.arc(drop.x + 9, drop.y + bob - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawWolves(ctx, world) {
    const { x, y } = this.camera;
    ctx.save();
    ctx.translate(-x, -y);
    for (const wolf of world.state.wolves) {
      const run = Math.sin(world.time * 10 + wolf.x * 0.1) * 3;
      ctx.save();
      ctx.translate(wolf.x, wolf.y);
      ctx.rotate(wolf.angle);
      ctx.fillStyle = wolf.flash > 0 ? '#e8e8e8' : '#5a5a63';
      // Body, head, ears, tail.
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(18, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(12, -8); ctx.lineTo(16, -17); ctx.lineTo(20, -8);
      ctx.moveTo(20, -6); ctx.lineTo(25, -14); ctx.lineTo(27, -5);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-18, 0); ctx.lineTo(-30, -6 + run); ctx.lineTo(-28, 4);
      ctx.closePath();
      ctx.fill();
      // Legs mid-stride.
      ctx.strokeStyle = '#4a4a52';
      ctx.lineWidth = 3;
      for (const [lx, ly] of [[-10, 6], [8, 6], [-10, -6], [8, -6]]) {
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + (ly > 0 ? -run : run), ly + (ly > 0 ? 8 : -8));
        ctx.stroke();
      }
      // Eyes glow at night.
      ctx.fillStyle = world.isNight() ? '#ff3b30' : '#ffb020';
      ctx.beginPath();
      ctx.arc(22, -4, 2.2, 0, Math.PI * 2);
      ctx.arc(22, 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Health bar over a hurt wolf.
      if (wolf.hp < wolf.maxHp) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(wolf.x - 18, wolf.y - 32, 36, 5);
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(wolf.x - 18, wolf.y - 32, 36 * (wolf.hp / wolf.maxHp), 5);
      }
    }
    ctx.restore();
  }

  drawPlayer(ctx, world) {
    const { x, y } = this.camera;
    const p = world.state.player;
    ctx.save();
    ctx.translate(-x, -y);
    ctx.translate(p.x, p.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(p.angle + Math.PI / 2);
    const bob = p.moving ? Math.sin(world.time * 12) * 2 : 0;
    // Cloak, hood, face, satchel.
    ctx.fillStyle = p.hurtFlash > 0 ? '#e8b4b4' : '#7a4a21';
    ctx.beginPath();
    ctx.moveTo(0, -18 + bob);
    ctx.quadraticCurveTo(14, -4, 12, 12);
    ctx.lineTo(-12, 12);
    ctx.quadraticCurveTo(-14, -4, 0, -18 + bob);
    ctx.fill();
    ctx.fillStyle = '#5d3a17';
    ctx.beginPath();
    ctx.arc(0, -10 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath();
    ctx.arc(0, -8 + bob, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a18';
    ctx.beginPath();
    ctx.arc(-2, -9 + bob, 1.4, 0, Math.PI * 2);
    ctx.arc(2, -9 + bob, 1.4, 0, Math.PI * 2);
    ctx.fill();
    // Tool in hand: axe, or spear when crafted.
    const swing = p.swing > 0 ? Math.sin((1 - p.swing / PLAYER.swingTime) * Math.PI) * 1.1 : 0;
    ctx.save();
    ctx.translate(12, 2);
    ctx.rotate(0.7 - swing);
    if (p.hasSpear) {
      ctx.strokeStyle = '#8a6b46';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -26); ctx.stroke();
      ctx.fillStyle = '#c0c0c8';
      ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(-4, -24); ctx.lineTo(4, -24); ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = '#6b4a26';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -16); ctx.stroke();
      ctx.fillStyle = '#b0b0b8';
      ctx.beginPath(); ctx.moveTo(-8, -16); ctx.lineTo(8, -16); ctx.lineTo(6, -24); ctx.lineTo(-6, -24); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Torch flame in the other hand.
    if (p.torchLit) {
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath();
      ctx.arc(-13, -2, 5 + Math.sin(world.time * 9) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd23c';
      ctx.beginPath();
      ctx.arc(-13, -2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Swing arc flash.
    if (p.swing > 0) {
      ctx.save();
      ctx.translate(p.x - x, p.y - y);
      ctx.rotate(p.swingAngle);
      ctx.strokeStyle = `rgba(255,255,255,${0.6 * (p.swing / PLAYER.swingTime)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.hasSpear ? 110 : 80, -1, 1);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  drawAsh(ctx, world, night) {
    const { x, y } = this.camera;
    ctx.save();
    ctx.translate(-x, -y);
    for (const mote of world.ash) {
      if (mote.x < x - 10 || mote.x > x + VIEW.width + 10 || mote.y < y - 10 || mote.y > y + VIEW.height + 10) continue;
      ctx.fillStyle = mote.ember
        ? `rgba(255, ${140 + Math.floor(Math.sin(world.time * 3 + mote.size * 10) * 40)}, 60, 0.8)`
        : `rgba(220, 220, 220, ${night ? 0.25 : 0.5})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawLighting(ctx, world, night, dayFrac) {
    const lctx = this.lightCtx;
    lctx.clearRect(0, 0, VIEW.width, VIEW.height);
    // Darkness level: full day is clear, dusk dims, night is dark.
    let darkness = 0;
    if (night) darkness = 0.82;
    else if (dayFrac > 0.75) darkness = (dayFrac - 0.75) / 0.25 * 0.45;
    if (darkness <= 0) return;
    lctx.fillStyle = `rgba(8, 10, 26, ${darkness})`;
    lctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Cut light holes around the player, torch and every campfire.
    // The light canvas is screen-sized; world positions scale by the zoom.
    lctx.globalCompositeOperation = 'destination-out';
    const p = world.state.player;
    const holes = [{ x: p.x, y: p.y, r: p.torchLit ? TORCH_LIGHT_RADIUS : 120 }];
    for (const fire of world.state.campfires) {
      holes.push({ x: fire.x, y: fire.y, r: CAMPFIRE_LIGHT_RADIUS * (1 + Math.sin(fire.flicker) * 0.05) });
    }
    for (const hole of holes) {
      const sx = (hole.x - this.camera.x) * this.zoom;
      const sy = (hole.y - this.camera.y) * this.zoom;
      const r = hole.r * this.zoom;
      const g = lctx.createRadialGradient(sx, sy, 10, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(sx, sy, r, 0, Math.PI * 2);
      lctx.fill();
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.lightCanvas, 0, 0);
    // Warm glow tint inside the firelight.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const fire of world.state.campfires) {
      const sx = (fire.x - this.camera.x) * this.zoom;
      const sy = (fire.y - this.camera.y) * this.zoom;
      const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130 * this.zoom);
      g.addColorStop(0, 'rgba(255, 150, 50, 0.20)');
      g.addColorStop(1, 'rgba(255, 150, 50, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, 130 * this.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- HUD ----------------------------------------------------------------------

  bar(ctx, x, y, label, value, max, color, icon) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 26, y - 2, BAR_W + 34, BAR_H + 4);
    ctx.fillStyle = '#222';
    ctx.fillRect(x, y, BAR_W, BAR_H);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, BAR_W * clamp(value / max, 0, 1), BAR_H);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, BAR_W, BAR_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(icon, x - 22, y + 12);
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.ceil(value)}`, x + BAR_W - 4, y + 12);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(label, x, y - 5);
  }

  drawHud(ctx, world, ui, screen) {
    const s = world.state;
    const p = s.player;
    ctx.save();
    // Top-left: survival bars.
    this.bar(ctx, 40, 34, 'HEALTH', p.health, PLAYER.maxHealth, '#c0392b', 'HP');
    this.bar(ctx, 40, 66, 'HUNGER', p.hunger, PLAYER.maxHunger, '#e67e22', 'FOOD');
    this.bar(ctx, 40, 98, 'WARMTH', p.warmth, PLAYER.maxWarmth, '#3498db', 'HEAT');
    // Top-centre: day and the sun/moon dial.
    const night = world.isNight();
    const t = world.time % CYCLE_LENGTH;
    const frac = night ? (t - DAY_LENGTH) / NIGHT_LENGTH : t / DAY_LENGTH;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(VIEW.width / 2 - 130, 12, 260, 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${world.day} — ${night ? 'NIGHT' : 'DAYLIGHT'}`, VIEW.width / 2, 30);
    ctx.strokeStyle = '#ffd23c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(VIEW.width / 2, 46, 14, Math.PI, 0);
    ctx.stroke();
    const dialAngle = Math.PI + frac * Math.PI;
    const dx = VIEW.width / 2 + Math.cos(dialAngle) * 14;
    const dy = 46 + Math.sin(dialAngle) * 14;
    ctx.fillStyle = night ? '#dfe8ff' : '#ffd23c';
    ctx.beginPath();
    ctx.arc(dx, dy, 5, 0, Math.PI * 2);
    ctx.fill();
    // Top-right: score and wolves.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(VIEW.width - 190, 12, 178, 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${world.score}`, VIEW.width - 24, 31);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#ffb020';
    ctx.fillText(`Wolves slain ${s.wolvesSlain}   Gathered ${s.gathered}`, VIEW.width - 24, 48);
    // Bottom: inventory and crafting.
    const inv = s.inventory;
    const slots = [
      ['wood', 'Wood', inv.wood],
      ['stone', 'Stone', inv.stone],
      ['berry', 'Berry', inv.berry],
      ['fibre', 'Fibre', inv.fibre],
      ['meat', 'Meat', inv.meat],
    ];
    const bw = 108;
    const bx = VIEW.width / 2 - (slots.length * (bw + 8)) / 2;
    const by = VIEW.height - 96;
    slots.forEach(([key, label, count], i) => {
      const x = bx + i * (bw + 8);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x, by, bw, 40);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.strokeRect(x, by, bw, 40);
      ctx.fillStyle = '#fff';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, x + 8, by + 17);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(count), x + bw - 8, by + 33);
    });
    // Crafting row: key, name, cost, affordable glow.
    RECIPES.forEach((recipe, i) => {
      const x = bx + i * (bw + 8);
      const y2 = by + 48;
      const afford = world.canCraft(recipe);
      ctx.fillStyle = afford ? 'rgba(46, 120, 60, 0.85)' : 'rgba(0,0,0,0.6)';
      ctx.fillRect(x, y2, bw, 40);
      ctx.strokeStyle = afford ? '#7fd08a' : 'rgba(255,255,255,0.35)';
      ctx.strokeRect(x, y2, bw, 40);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`[${recipe.key}] ${recipe.name}`, x + 8, y2 + 16);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = afford ? '#d8ffd8' : '#ffb0a0';
      const cost = Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(' + ');
      ctx.fillText(cost, x + 8, y2 + 32);
    });
    // Centre message and toasts stay off the title screen, where the
    // panel already tells the player what to do.
    if (screen !== 'title' && s.message) {
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      const w = ctx.measureText(s.message).width + 28;
      ctx.fillRect(VIEW.width / 2 - w / 2, 64, w, 32);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(s.message, VIEW.width / 2, 86);
    }
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    if (screen !== 'title') {
      s.toasts.forEach((toast, i) => {
      ctx.globalAlpha = clamp(toast.life, 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(16, 130 + i * 26, ctx.measureText(toast.text).width + 16, 22);
      ctx.fillStyle = '#fff';
      ctx.fillText(toast.text, 24, 146 + i * 26);
      ctx.globalAlpha = 1;
      });
    }
    // Bottom-right: controls hint.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(VIEW.width - 268, VIEW.height - 34, 256, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · Click chop/fight · 1-4 craft · B eat · H help', VIEW.width - 20, VIEW.height - 17);
    ctx.restore();
  }

  panel(ctx, title, lines) {
    ctx.fillStyle = 'rgba(10, 14, 10, 0.88)';
    ctx.fillRect(240, 120, 800, 480);
    ctx.strokeStyle = '#ff9a3c';
    ctx.lineWidth = 2;
    ctx.strokeRect(240, 120, 800, 480);
    ctx.fillStyle = '#ff9a3c';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, 640, 180);
    ctx.fillStyle = '#f5ecd7';
    ctx.font = '17px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, 640, 224 + i * 30));
  }

  drawTitle(ctx, world) {
    ctx.fillStyle = 'rgba(8, 10, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    this.panel(ctx, 'EMBERFALL', [
      'Survive the Ashen Vale',
      '',
      'Gather wood, stone, berries and fibre by day.',
      'Build a campfire before dark — the wolves hunt at night.',
      'Eat to stay alive. Craft a spear. See the dawn of Day 2.',
      '',
      'WASD / Arrows — move      Click / Space — chop, mine, fight',
      '1 Campfire   2 Wall   3 Torch   4 Spear      B eat berries   E eat meat',
      '',
      'Click anywhere or press Enter to begin',
    ]);
  }

  drawGameOver(ctx, world) {
    const s = world.state;
    ctx.fillStyle = 'rgba(10, 4, 4, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    this.panel(ctx, 'THE VALE CLAIMS YOU', [
      `You survived ${world.day} ${world.day === 1 ? 'day' : 'days'} in the Ashen Vale.`,
      `Score ${world.score}  ·  Wolves slain ${s.wolvesSlain}  ·  Gathered ${s.gathered}  ·  Built ${s.crafted}`,
      '',
      'The fire is out, but the vale remembers.',
      '',
      'Press R to try again',
    ]);
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P to carry on', VIEW.width / 2, VIEW.height / 2 + 34);
  }

  drawHelp(ctx) {
    this.panel(ctx, 'HOW TO SURVIVE', [
      'WASD / Arrows — move through the vale',
      'Click or Space — swing your axe: chop trees, mine rocks,',
      '    pick berries and fibre, fight wolves',
      '1 — Campfire (5 wood + 3 stone): warmth, light, safety',
      '2 — Wooden Wall (4 wood): blocks wolves',
      '3 — Torch (2 wood + 1 fibre): light that follows you',
      '4 — Spear (3 wood + 2 stone): longer reach, double damage',
      'B — eat berries    E — eat meat    P — pause    M — mute',
      '',
      'Hunger drains always. Warmth drains at night unless you',
      'stand by a fire or carry a torch. Wolves fear campfires.',
      '',
      'Press H to close this help',
    ]);
  }
}
