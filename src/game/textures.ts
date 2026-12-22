import * as THREE from 'three';
import { createRng } from './noise';

export interface AtlasUV {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const TILE_SIZE = 32;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 8;
const ATLAS_W = TILE_SIZE * ATLAS_COLS;
const ATLAS_H = TILE_SIZE * ATLAS_ROWS;

// Helper to clamp color channels
function rgb(r: number, g: number, b: number, a = 1): string {
  const rr = Math.max(0, Math.min(255, Math.round(r)));
  const gg = Math.max(0, Math.min(255, Math.round(g)));
  const bb = Math.max(0, Math.min(255, Math.round(b)));
  return a >= 1 ? `rgb(${rr},${gg},${bb})` : `rgba(${rr},${gg},${bb},${a})`;
}

type DrawFn = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rng: () => number) => void;

function drawNoisyRect(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  s: number,
  base: [number, number, number],
  variance: number,
  rng: () => number,
  pixelSize = 2
) {
  for (let py = 0; py < s; py += pixelSize) {
    for (let px = 0; px < s; px += pixelSize) {
      const n = (rng() - 0.5) * 2 * variance;
      ctx.fillStyle = rgb(base[0] + n, base[1] + n, base[2] + n);
      ctx.fillRect(ox + px, oy + py, pixelSize, pixelSize);
    }
  }
}

function drawOre(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  s: number,
  rng: () => number,
  oreColor: [number, number, number],
  highlight: [number, number, number]
) {
  drawNoisyRect(ctx, ox, oy, s, [122, 125, 130], 18, rng, 2);
  // Subtle stone cracks
  ctx.fillStyle = 'rgba(60,64,70,0.4)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(ox + Math.floor(rng() * 14) * 2, oy + Math.floor(rng() * 14) * 2, 4, 2);
  }
  // Ore nuggets
  const count = 6 + Math.floor(rng() * 3);
  for (let i = 0; i < count; i++) {
    const cx = ox + 4 + Math.floor(rng() * 10) * 2;
    const cy = oy + 4 + Math.floor(rng() * 10) * 2;
    ctx.fillStyle = rgb(oreColor[0] * 0.65, oreColor[1] * 0.65, oreColor[2] * 0.65);
    ctx.fillRect(cx - 2, cy, 6, 4);
    ctx.fillStyle = rgb(oreColor[0], oreColor[1], oreColor[2]);
    ctx.fillRect(cx, cy - 2, 4, 4);
    ctx.fillStyle = rgb(highlight[0], highlight[1], highlight[2]);
    ctx.fillRect(cx, cy - 2, 2, 2);
  }
}

const TILE_DRAWERS: Record<string, DrawFn> = {
  grass_top: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [96, 158, 62], 22, rng, 2);
    for (let i = 0; i < 36; i++) {
      const px = Math.floor(rng() * 16) * 2;
      const py = Math.floor(rng() * 16) * 2;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(130,196,82,0.55)' : 'rgba(66,118,40,0.45)';
      ctx.fillRect(ox + px, oy + py, 2, 2);
    }
  },
  grass_side: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [132, 92, 60], 18, rng, 2);
    // Tiny pebbles in dirt
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(104,70,44,0.6)' : 'rgba(155,112,78,0.5)';
      ctx.fillRect(ox + Math.floor(rng() * 15) * 2, oy + 8 + Math.floor(rng() * 11) * 2, 2, 2);
    }
    // Overhanging grass lip
    for (let px = 0; px < s; px += 2) {
      const depth = 6 + (Math.floor(rng() * 3) * 2);
      for (let py = 0; py < depth; py += 2) {
        const shade = py === depth - 2 ? -22 : (rng() - 0.5) * 20;
        ctx.fillStyle = rgb(94 + shade, 156 + shade, 58 + shade);
        ctx.fillRect(ox + px, oy + py, 2, 2);
      }
      ctx.fillStyle = 'rgba(54,36,22,0.35)';
      ctx.fillRect(ox + px, oy + depth, 2, 2);
    }
  },
  snow_grass_side: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [126, 90, 60], 16, rng, 2);
    for (let px = 0; px < s; px += 2) {
      const depth = 6 + Math.floor(rng() * 4) * 2;
      for (let py = 0; py < depth; py += 2) {
        const n = (rng() - 0.5) * 14;
        ctx.fillStyle = rgb(236 + n, 242 + n, 248 + n);
        ctx.fillRect(ox + px, oy + py, 2, 2);
      }
      ctx.fillStyle = 'rgba(170,190,210,0.45)';
      ctx.fillRect(ox + px, oy + depth, 2, 2);
    }
  },
  dirt: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [130, 91, 58], 18, rng, 2);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(96,64,38,0.55)' : 'rgba(162,120,84,0.45)';
      ctx.fillRect(ox + Math.floor(rng() * 15) * 2, oy + Math.floor(rng() * 15) * 2, 2, 2);
    }
  },
  stone: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [124, 128, 134], 16, rng, 2);
    for (let i = 0; i < 10; i++) {
      const sx = ox + Math.floor(rng() * 12) * 2;
      const sy = oy + Math.floor(rng() * 14) * 2;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(90,94,100,0.45)' : 'rgba(160,164,170,0.35)';
      ctx.fillRect(sx, sy, 4 + Math.floor(rng() * 3) * 2, 2);
    }
  },
  cobblestone: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [76, 78, 82], 10, rng, 2);
    const stones = [
      [2, 2, 12, 8], [16, 2, 14, 10], [2, 12, 10, 10], [14, 14, 16, 8],
      [2, 24, 14, 6], [18, 24, 12, 6],
    ];
    for (const [x, y, w, h] of stones) {
      const shade = 112 + (rng() - 0.5) * 32;
      ctx.fillStyle = rgb(shade, shade + 2, shade + 4);
      ctx.fillRect(ox + x, oy + y, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(ox + x, oy + y, w, 2);
      ctx.fillRect(ox + x, oy + y, 2, h);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(ox + x, oy + y + h - 2, w, 2);
    }
  },
  sand: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [224, 206, 152], 14, rng, 2);
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(196,174,118,0.5)' : 'rgba(245,232,188,0.5)';
      ctx.fillRect(ox + Math.floor(rng() * 14) * 2, oy + Math.floor(rng() * 15) * 2, 4, 2);
    }
  },
  sandstone_side: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [212, 192, 138], 12, rng, 2);
    ctx.fillStyle = 'rgba(176,152,98,0.55)';
    ctx.fillRect(ox, oy + 6, s, 2);
    ctx.fillRect(ox, oy + 18, s, 2);
    ctx.fillRect(ox, oy + 26, s, 2);
    ctx.fillStyle = 'rgba(240,224,174,0.45)';
    ctx.fillRect(ox, oy, s, 4);
  },
  sandstone_top: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [222, 202, 148], 12, rng, 2);
    ctx.strokeStyle = 'rgba(178,154,102,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 1, oy + 1, s - 2, s - 2);
  },
  log_side: (ctx, ox, oy, s, rng) => {
    for (let px = 0; px < s; px += 2) {
      const ridge = Math.sin(px * 0.9) * 10;
      for (let py = 0; py < s; py += 2) {
        const n = (rng() - 0.5) * 14 + ridge;
        ctx.fillStyle = rgb(104 + n, 76 + n * 0.75, 48 + n * 0.55);
        ctx.fillRect(ox + px, oy + py, 2, 2);
      }
    }
    ctx.fillStyle = 'rgba(54,36,20,0.45)';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(ox + Math.floor(rng() * 15) * 2, oy + Math.floor(rng() * 12) * 2, 2, 6);
    }
  },
  spruce_side: (ctx, ox, oy, s, rng) => {
    for (let px = 0; px < s; px += 2) {
      const ridge = Math.sin(px * 1.1) * 9;
      for (let py = 0; py < s; py += 2) {
        const n = (rng() - 0.5) * 12 + ridge;
        ctx.fillStyle = rgb(68 + n, 48 + n * 0.75, 32 + n * 0.5);
        ctx.fillRect(ox + px, oy + py, 2, 2);
      }
    }
  },
  birch_side: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [224, 220, 210], 10, rng, 2);
    for (let i = 0; i < 9; i++) {
      const by = Math.floor(rng() * 15) * 2;
      const bx = Math.floor(rng() * 11) * 2;
      const bw = 4 + Math.floor(rng() * 5) * 2;
      ctx.fillStyle = rng() > 0.35 ? 'rgb(58,56,52)' : 'rgb(120,116,108)';
      ctx.fillRect(ox + bx, oy + by, bw, 2);
    }
  },
  log_top: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [176, 138, 86], 10, rng, 2);
    ctx.strokeStyle = 'rgb(138,104,60)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 5, oy + 5, s - 10, s - 10);
    ctx.strokeRect(ox + 11, oy + 11, s - 22, s - 22);
    ctx.strokeStyle = 'rgb(96,68,42)';
    ctx.lineWidth = 4;
    ctx.strokeRect(ox + 2, oy + 2, s - 4, s - 4);
  },
  planks: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [178, 138, 86], 12, rng, 2);
    for (let py = 0; py < s; py += 8) {
      const shift = (rng() - 0.5) * 14;
      ctx.fillStyle = `rgba(${shift > 0 ? '255,235,190' : '90,60,30'},0.14)`;
      ctx.fillRect(ox, oy + py, s, 6);
      ctx.fillStyle = 'rgba(104,74,40,0.65)';
      ctx.fillRect(ox, oy + py + 6, s, 2);
      const joint = ((py / 8) % 2 === 0 ? 10 : 22);
      ctx.fillRect(ox + joint, oy + py, 2, 8);
    }
  },
  leaves: (ctx, ox, oy, s, rng) => {
    ctx.clearRect(ox, oy, s, s);
    for (let py = 0; py < s; py += 2) {
      for (let px = 0; px < s; px += 2) {
        if (rng() > 0.2) {
          const n = (rng() - 0.5) * 34;
          ctx.fillStyle = rgb(62 + n, 128 + n, 44 + n * 0.7);
          ctx.fillRect(ox + px, oy + py, 2, 2);
        }
      }
    }
  },
  spruce_leaves: (ctx, ox, oy, s, rng) => {
    ctx.clearRect(ox, oy, s, s);
    for (let py = 0; py < s; py += 2) {
      for (let px = 0; px < s; px += 2) {
        if (rng() > 0.16) {
          const n = (rng() - 0.5) * 26;
          ctx.fillStyle = rgb(40 + n, 88 + n, 58 + n * 0.7);
          ctx.fillRect(ox + px, oy + py, 2, 2);
        }
      }
    }
  },
  birch_leaves: (ctx, ox, oy, s, rng) => {
    ctx.clearRect(ox, oy, s, s);
    for (let py = 0; py < s; py += 2) {
      for (let px = 0; px < s; px += 2) {
        if (rng() > 0.22) {
          const n = (rng() - 0.5) * 30;
          ctx.fillStyle = rgb(118 + n, 158 + n, 68 + n * 0.7);
          ctx.fillRect(ox + px, oy + py, 2, 2);
        }
      }
    }
  },
  water: (ctx, ox, oy, s, rng) => {
    ctx.clearRect(ox, oy, s, s);
    for (let py = 0; py < s; py += 2) {
      for (let px = 0; px < s; px += 2) {
        const wave = Math.sin((px + py) * 0.35) * 14;
        ctx.fillStyle = rgb(42 + wave, 118 + wave, 206 + wave, 0.76);
        ctx.fillRect(ox + px, oy + py, 2, 2);
      }
    }
  },
  glass: (ctx, ox, oy, s) => {
    ctx.clearRect(ox, oy, s, s);
    ctx.fillStyle = 'rgba(200,235,255,0.22)';
    ctx.fillRect(ox, oy, s, s);
    ctx.strokeStyle = 'rgba(225,246,255,0.92)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 1, oy + 1, s - 2, s - 2);
    // Diagonal sheen
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(ox + 6, oy + 6, 4, 2);
    ctx.fillRect(ox + 8, oy + 4, 2, 4);
    ctx.fillRect(ox + 18, oy + 20, 4, 2);
  },
  ice: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [156, 208, 245], 12, rng, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(ox + 4, oy + 6, 10, 2);
    ctx.fillRect(ox + 16, oy + 18, 10, 2);
    ctx.strokeStyle = 'rgba(220,245,255,0.6)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 1, oy + 1, s - 2, s - 2);
  },
  coal_ore: (ctx, ox, oy, s, rng) => drawOre(ctx, ox, oy, s, rng, [32, 34, 38], [66, 70, 76]),
  iron_ore: (ctx, ox, oy, s, rng) => drawOre(ctx, ox, oy, s, rng, [196, 160, 132], [234, 204, 178]),
  gold_ore: (ctx, ox, oy, s, rng) => drawOre(ctx, ox, oy, s, rng, [238, 192, 52], [255, 242, 132]),
  diamond_ore: (ctx, ox, oy, s, rng) => drawOre(ctx, ox, oy, s, rng, [66, 218, 232], [186, 252, 255]),
  snow: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [240, 245, 252], 9, rng, 2);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = 'rgba(210,224,240,0.45)';
      ctx.fillRect(ox + Math.floor(rng() * 14) * 2, oy + Math.floor(rng() * 15) * 2, 4, 2);
    }
  },
  bricks: (ctx, ox, oy, s, rng) => {
    ctx.fillStyle = 'rgb(202,196,184)';
    ctx.fillRect(ox, oy, s, s);
    for (let row = 0; row < 4; row++) {
      const y = oy + row * 8;
      const offset = row % 2 === 0 ? 0 : 8;
      for (let x = -8; x < s; x += 16) {
        const bx = Math.max(0, x + offset);
        const bw = Math.min(s, x + offset + 14) - bx;
        if (bw > 0) {
          const n = (rng() - 0.5) * 22;
          ctx.fillStyle = rgb(162 + n, 76 + n * 0.6, 56 + n * 0.5);
          ctx.fillRect(ox + bx, y + 1, bw, 6);
          ctx.fillStyle = 'rgba(255,220,200,0.14)';
          ctx.fillRect(ox + bx, y + 1, bw, 2);
        }
      }
    }
  },
  bedrock: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [52, 54, 58], 34, rng, 2);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgb(20,20,24)' : 'rgb(104,106,112)';
      ctx.fillRect(ox + Math.floor(rng() * 14) * 2, oy + Math.floor(rng() * 14) * 2, 4, 4);
    }
  },
  gravel: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [132, 128, 126], 28, rng, 2);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(84,80,78,0.6)' : 'rgba(176,172,168,0.5)';
      ctx.fillRect(ox + Math.floor(rng() * 15) * 2, oy + Math.floor(rng() * 15) * 2, 4, 2);
    }
  },
  clay: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [154, 162, 178], 10, rng, 2);
  },
  crafting_top: (ctx, ox, oy, s, rng) => {
    TILE_DRAWERS.planks(ctx, ox, oy, s, rng);
    ctx.fillStyle = 'rgba(72,46,24,0.65)';
    ctx.fillRect(ox + 2, oy + 2, s - 4, s - 4);
    ctx.fillStyle = 'rgb(168,124,72)';
    ctx.fillRect(ox + 4, oy + 4, s - 8, s - 8);
    ctx.fillStyle = 'rgba(64,40,20,0.65)';
    ctx.fillRect(ox + 12, oy + 4, 2, s - 8);
    ctx.fillRect(ox + 19, oy + 4, 2, s - 8);
    ctx.fillRect(ox + 4, oy + 12, s - 8, 2);
    ctx.fillRect(ox + 4, oy + 19, s - 8, 2);
  },
  crafting_side: (ctx, ox, oy, s, rng) => {
    TILE_DRAWERS.planks(ctx, ox, oy, s, rng);
    ctx.strokeStyle = 'rgb(88,58,28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(ox + 2, oy + 2, s - 4, s - 4);
    // Tiny hammer & saw silhouettes
    ctx.fillStyle = 'rgb(180,188,198)';
    ctx.fillRect(ox + 8, oy + 10, 6, 4);
    ctx.fillStyle = 'rgb(96,64,34)';
    ctx.fillRect(ox + 10, oy + 14, 2, 10);
    ctx.fillStyle = 'rgb(200,208,216)';
    ctx.fillRect(ox + 19, oy + 10, 4, 10);
    ctx.fillStyle = 'rgb(96,64,34)';
    ctx.fillRect(ox + 19, oy + 20, 4, 4);
  },
  cactus_side: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [72, 134, 52], 14, rng, 2);
    ctx.fillStyle = 'rgba(42,90,30,0.5)';
    for (let px = 4; px < s; px += 8) ctx.fillRect(ox + px, oy, 2, s);
    ctx.fillStyle = 'rgba(220,235,190,0.85)';
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(ox + 2 + Math.floor(rng() * 12) * 2, oy + 2 + Math.floor(rng() * 12) * 2, 2, 2);
    }
  },
  cactus_top: (ctx, ox, oy, s, rng) => {
    drawNoisyRect(ctx, ox, oy, s, [86, 152, 62], 14, rng, 2);
    ctx.strokeStyle = 'rgb(52,102,38)';
    ctx.lineWidth = 4;
    ctx.strokeRect(ox + 2, oy + 2, s - 4, s - 4);
  },
  door: (ctx, ox, oy, s, rng) => {
    TILE_DRAWERS.planks(ctx, ox, oy, s, rng);
    ctx.strokeStyle = 'rgb(88,58,28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 2, oy + 2, s - 4, s - 4);
    ctx.fillStyle = 'rgba(180,220,240,0.55)';
    ctx.fillRect(ox + 8, oy + 6, 16, 10);
    ctx.fillStyle = 'rgb(245,198,66)';
    ctx.fillRect(ox + 24, oy + 20, 4, 4);
  },
  torch: (ctx, ox, oy, s) => {
    ctx.clearRect(ox, oy, s, s);
    ctx.fillStyle = 'rgb(112,78,44)';
    ctx.fillRect(ox + 14, oy + 12, 4, 20);
    ctx.fillStyle = 'rgb(255,140,20)';
    ctx.fillRect(ox + 13, oy + 6, 6, 7);
    ctx.fillStyle = 'rgb(255,232,96)';
    ctx.fillRect(ox + 14, oy + 8, 4, 4);
  },
  tall_grass: (ctx, ox, oy, s, rng) => {
    ctx.clearRect(ox, oy, s, s);
    for (let i = 0; i < 8; i++) {
      const bx = 4 + i * 3;
      const h = 10 + Math.floor(rng() * 14);
      ctx.fillStyle = rng() > 0.5 ? 'rgb(84,152,48)' : 'rgb(116,184,66)';
      ctx.fillRect(ox + bx, oy + s - h, 2, h);
      if (rng() > 0.4) ctx.fillRect(ox + bx + (rng() > 0.5 ? 2 : -2), oy + s - h - 2, 2, 4);
    }
  },
  flower_red: (ctx, ox, oy, s) => {
    ctx.clearRect(ox, oy, s, s);
    ctx.fillStyle = 'rgb(64,132,42)';
    ctx.fillRect(ox + 15, oy + 14, 2, 18);
    ctx.fillRect(ox + 11, oy + 22, 4, 2);
    ctx.fillRect(ox + 17, oy + 20, 4, 2);
    ctx.fillStyle = 'rgb(218,46,42)';
    ctx.fillRect(ox + 10, oy + 8, 12, 8);
    ctx.fillStyle = 'rgb(245,86,74)';
    ctx.fillRect(ox + 12, oy + 6, 8, 6);
    ctx.fillStyle = 'rgb(52,32,20)';
    ctx.fillRect(ox + 14, oy + 10, 4, 4);
  },
  flower_yellow: (ctx, ox, oy, s) => {
    ctx.clearRect(ox, oy, s, s);
    ctx.fillStyle = 'rgb(64,132,42)';
    ctx.fillRect(ox + 15, oy + 15, 2, 17);
    ctx.fillStyle = 'rgb(250,212,48)';
    ctx.fillRect(ox + 10, oy + 8, 12, 8);
    ctx.fillStyle = 'rgb(255,240,118)';
    ctx.fillRect(ox + 12, oy + 6, 8, 6);
    ctx.fillStyle = 'rgb(212,150,24)';
    ctx.fillRect(ox + 14, oy + 10, 4, 4);
  },
  kelp: (ctx, ox, oy, s, rng) => {
    ctx.clearRect(ox, oy, s, s);
    for (let py = 0; py < s; py += 2) {
      const sway = Math.round(Math.sin(py * 0.25) * 3);
      ctx.fillStyle = rng() > 0.4 ? 'rgb(34,134,82)' : 'rgb(52,168,104)';
      ctx.fillRect(ox + 14 + sway, oy + py, 4, 2);
      if (rng() > 0.55) {
        ctx.fillStyle = 'rgb(68,192,122)';
        ctx.fillRect(ox + 10 + sway + (rng() > 0.5 ? 8 : 0), oy + py, 4, 2);
      }
    }
  },
  coral_pink: (ctx, ox, oy, s, rng) => {
    ctx.clearRect(ox, oy, s, s);
    const branches = [[14, 14, 4, 18], [8, 10, 4, 14], [20, 8, 4, 16], [10, 18, 12, 4]];
    for (const [bx, by, bw, bh] of branches) {
      ctx.fillStyle = rng() > 0.45 ? 'rgb(236,88,136)' : 'rgb(252,126,166)';
      ctx.fillRect(ox + bx, oy + by, bw, bh);
    }
    ctx.fillStyle = 'rgb(255,186,210)';
    ctx.fillRect(ox + 8, oy + 10, 4, 2);
    ctx.fillRect(ox + 20, oy + 8, 4, 2);
  },
  coral_blue: (ctx, ox, oy, s, rng) => {
    ctx.clearRect(ox, oy, s, s);
    const branches = [[14, 12, 4, 20], [8, 8, 4, 16], [20, 10, 4, 14], [9, 16, 14, 4]];
    for (const [bx, by, bw, bh] of branches) {
      ctx.fillStyle = rng() > 0.45 ? 'rgb(34,158,218)' : 'rgb(76,204,242)';
      ctx.fillRect(ox + bx, oy + by, bw, bh);
    }
    ctx.fillStyle = 'rgb(168,242,255)';
    ctx.fillRect(ox + 8, oy + 8, 4, 2);
    ctx.fillRect(ox + 14, oy + 12, 4, 2);
  },
};

// Item / Tool 2D canvas icon drawers
function drawItemIcon(key: string): string {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const drawPick = (head: string, hi: string) => {
    ctx.fillStyle = '#8b5e34';
    for (let i = 0; i < 6; i++) ctx.fillRect(6 + i * 3, 24 - i * 3, 4, 4);
    ctx.fillStyle = head;
    ctx.fillRect(10, 4, 16, 4);
    ctx.fillRect(22, 6, 6, 14);
    ctx.fillRect(8, 6, 4, 4);
    ctx.fillStyle = hi;
    ctx.fillRect(12, 5, 10, 2);
    ctx.fillRect(24, 8, 2, 8);
  };

  const drawAxe = (head: string, hi: string) => {
    ctx.fillStyle = '#8b5e34';
    for (let i = 0; i < 6; i++) ctx.fillRect(6 + i * 3, 24 - i * 3, 4, 4);
    ctx.fillStyle = head;
    ctx.fillRect(14, 4, 12, 12);
    ctx.fillRect(18, 14, 6, 6);
    ctx.fillStyle = hi;
    ctx.fillRect(16, 6, 6, 4);
  };

  const drawSword = (blade: string, hi: string, hilt = '#8b5e34') => {
    ctx.fillStyle = '#634121';
    ctx.fillRect(4, 24, 6, 4);
    ctx.fillRect(6, 22, 4, 4);
    ctx.fillStyle = hilt;
    ctx.fillRect(6, 16, 10, 4);
    ctx.fillRect(10, 16, 4, 10);
    ctx.fillStyle = blade;
    for (let i = 0; i < 6; i++) ctx.fillRect(12 + i * 2.5, 16 - i * 2.5, 5, 5);
    ctx.fillStyle = hi;
    for (let i = 0; i < 5; i++) ctx.fillRect(13 + i * 2.5, 15 - i * 2.5, 2, 3);
  };

  switch (key) {
    case 'item_stick':
      ctx.fillStyle = '#8b5e34';
      for (let i = 0; i < 7; i++) ctx.fillRect(6 + i * 3, 24 - i * 3, 4, 4);
      ctx.fillStyle = '#b4824f';
      for (let i = 0; i < 7; i++) ctx.fillRect(6 + i * 3, 24 - i * 3, 2, 2);
      break;
    case 'item_coal':
      ctx.fillStyle = '#1e2024'; ctx.fillRect(7, 8, 18, 16); ctx.fillRect(10, 5, 12, 22);
      ctx.fillStyle = '#484d57'; ctx.fillRect(10, 9, 6, 6);
      break;
    case 'item_iron':
      ctx.fillStyle = '#c8cdd4'; ctx.fillRect(5, 11, 22, 12);
      ctx.fillStyle = '#f0f4f8'; ctx.fillRect(7, 11, 16, 4);
      ctx.fillStyle = '#7e848d'; ctx.fillRect(5, 20, 22, 3);
      break;
    case 'item_gold':
      ctx.fillStyle = '#eab308'; ctx.fillRect(5, 11, 22, 12);
      ctx.fillStyle = '#fef08a'; ctx.fillRect(7, 11, 16, 4);
      ctx.fillStyle = '#a16207'; ctx.fillRect(5, 20, 22, 3);
      break;
    case 'item_diamond':
      ctx.fillStyle = '#06b6d4'; ctx.fillRect(10, 6, 12, 20); ctx.fillRect(6, 10, 20, 12);
      ctx.fillStyle = '#a5f3fc'; ctx.fillRect(10, 9, 6, 6);
      ctx.fillStyle = '#22d3ee'; ctx.fillRect(16, 14, 6, 6);
      break;
    case 'item_wool':
      // Rich fluffy woven cream-white wool bundle with knit folds & twine wrap
      ctx.fillStyle = '#c8bfb0'; ctx.fillRect(5, 8, 22, 18); ctx.fillRect(8, 5, 16, 23);
      ctx.fillStyle = '#e8e2d6'; ctx.fillRect(6, 7, 20, 16); ctx.fillRect(9, 5, 14, 19);
      ctx.fillStyle = '#f8f5ee';
      // Puffy wool tufts & highlights
      ctx.fillRect(7, 7, 7, 6); ctx.fillRect(16, 6, 8, 6);
      ctx.fillRect(9, 13, 8, 6); ctx.fillRect(18, 12, 6, 5);
      // Soft woven shade seams
      ctx.fillStyle = '#b4aa9a';
      ctx.fillRect(6, 21, 20, 2); ctx.fillRect(13, 9, 2, 10);
      ctx.fillRect(8, 13, 5, 2); ctx.fillRect(19, 17, 6, 2);
      // Cozy rustic twine tie across center
      ctx.fillStyle = '#8b623c'; ctx.fillRect(14, 5, 3, 22);
      ctx.fillStyle = '#b08256'; ctx.fillRect(15, 5, 1, 22);
      break;
    case 'item_apple':
      ctx.fillStyle = '#dc2626'; ctx.fillRect(7, 9, 18, 16); ctx.fillRect(10, 7, 12, 20);
      ctx.fillStyle = '#f87171'; ctx.fillRect(10, 10, 5, 5);
      ctx.fillStyle = '#78350f'; ctx.fillRect(15, 3, 2, 5);
      ctx.fillStyle = '#4ade80'; ctx.fillRect(17, 4, 5, 3);
      break;
    case 'item_beef':
    case 'item_pork':
      ctx.fillStyle = key === 'item_beef' ? '#991b1b' : '#f472b6';
      ctx.fillRect(6, 10, 20, 14);
      ctx.fillStyle = key === 'item_beef' ? '#ef4444' : '#fbcfe8';
      ctx.fillRect(8, 12, 14, 8);
      ctx.fillStyle = '#fef2f2'; ctx.fillRect(18, 14, 6, 4);
      break;
    case 'item_cooked_beef':
      ctx.fillStyle = '#5c2d16'; ctx.fillRect(6, 10, 20, 14);
      ctx.fillStyle = '#92400e'; ctx.fillRect(8, 12, 14, 8);
      ctx.fillStyle = '#d97706'; ctx.fillRect(10, 13, 6, 3);
      break;
    case 'item_chicken':
      ctx.fillStyle = '#fde68a'; ctx.fillRect(9, 8, 14, 14);
      ctx.fillStyle = '#f59e0b'; ctx.fillRect(11, 10, 10, 10);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(19, 18, 7, 4);
      break;
    case 'tool_wood_pickaxe': drawPick('#a36e3b', '#c7935b'); break;
    case 'tool_stone_pickaxe': drawPick('#8a8f98', '#b7bcc4'); break;
    case 'tool_iron_pickaxe': drawPick('#cbd5e1', '#f8fafc'); break;
    case 'tool_diamond_pickaxe': drawPick('#22d3ee', '#cffafe'); break;
    case 'tool_wood_axe': drawAxe('#a36e3b', '#c7935b'); break;
    case 'tool_stone_axe': drawAxe('#8a8f98', '#b7bcc4'); break;
    case 'tool_iron_axe': drawAxe('#cbd5e1', '#f8fafc'); break;
    case 'tool_gold_axe': drawAxe('#f0b429', '#ffe478'); break;
    case 'tool_diamond_axe': drawAxe('#26c6da', '#a5f3fc'); break;
    case 'tool_wood_sword': drawSword('#a36e3b', '#c7935b', '#7c4d25'); break;
    case 'tool_stone_sword': drawSword('#8a8f98', '#b7bcc4', '#7c4d25'); break;
    case 'tool_iron_sword': drawSword('#cbd5e1', '#f8fafc', '#eab308'); break;
    case 'tool_diamond_sword': drawSword('#22d3ee', '#cffafe', '#eab308'); break;
    default: break;
  }
  return c.toDataURL();
}

export class TextureAtlas {
  public readonly canvas: HTMLCanvasElement;
  public readonly bumpCanvas: HTMLCanvasElement;
  public readonly normalCanvas: HTMLCanvasElement;
  public readonly roughnessCanvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  public readonly bumpTexture: THREE.CanvasTexture;
  public readonly normalTexture: THREE.CanvasTexture;
  public readonly roughnessTexture: THREE.CanvasTexture;
  public readonly uvs: Map<string, AtlasUV> = new Map();
  public readonly icons: Map<string, string> = new Map();

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = ATLAS_W;
    this.canvas.height = ATLAS_H;
    const ctx = this.canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const keys = Object.keys(TILE_DRAWERS);
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = TILE_SIZE;
    tileCanvas.height = TILE_SIZE;
    const tileCtx = tileCanvas.getContext('2d')!;

    // Glossy/semi-smooth tile roughness overrides (lower value = shinier)
    const smoothTiles: Record<string, number> = {
      ice: 55,
      glass: 45,
      water: 35,
      snow: 185,
      gold_ore: 130,
      diamond_ore: 115,
      iron_ore: 155,
      stone: 210,
      cobblestone: 225,
      bricks: 215,
    };

    this.bumpCanvas = document.createElement('canvas');
    this.bumpCanvas.width = ATLAS_W;
    this.bumpCanvas.height = ATLAS_H;
    const bumpCtx = this.bumpCanvas.getContext('2d')!;

    this.roughnessCanvas = document.createElement('canvas');
    this.roughnessCanvas.width = ATLAS_W;
    this.roughnessCanvas.height = ATLAS_H;
    const roughCtx = this.roughnessCanvas.getContext('2d')!;

    keys.forEach((key, idx) => {
      const col = idx % ATLAS_COLS;
      const row = Math.floor(idx / ATLAS_COLS);
      const ox = col * TILE_SIZE;
      const oy = row * TILE_SIZE;
      const rng = createRng(1337 + idx * 97);
      TILE_DRAWERS[key](ctx, ox, oy, TILE_SIZE, rng);

      // Build matching PBR bump & roughness tile from luminance
      const imgData = ctx.getImageData(ox, oy, TILE_SIZE, TILE_SIZE);
      const bumpData = bumpCtx.createImageData(TILE_SIZE, TILE_SIZE);
      const roughData = roughCtx.createImageData(TILE_SIZE, TILE_SIZE);
      const baseRough = smoothTiles[key] ?? 232;

      for (let i = 0; i < imgData.data.length; i += 4) {
        const r = imgData.data[i];
        const g = imgData.data[i + 1];
        const b = imgData.data[i + 2];
        const a = imgData.data[i + 3];
        const lum = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
        const bv = Math.max(0, Math.min(255, Math.round(128 + (lum - 128) * 1.35)));
        bumpData.data[i] = bv;
        bumpData.data[i + 1] = bv;
        bumpData.data[i + 2] = bv;
        bumpData.data[i + 3] = a > 0 ? 255 : 0;

        // Brighter ore nuggets catch extra specular glint
        const isBrightOre = (key === 'diamond_ore' || key === 'gold_ore' || key === 'iron_ore') && lum > 155;
        const rv = isBrightOre ? 65 : Math.max(40, Math.min(250, baseRough + Math.round((128 - lum) * 0.25)));
        roughData.data[i] = rv;
        roughData.data[i + 1] = rv;
        roughData.data[i + 2] = rv;
        roughData.data[i + 3] = 255;
      }
      bumpCtx.putImageData(bumpData, ox, oy);
      roughCtx.putImageData(roughData, ox, oy);

      // Tiny inset to avoid texture bleeding on mipmaps
      const pad = 0.0012;
      const u0 = col / ATLAS_COLS + pad;
      const u1 = (col + 1) / ATLAS_COLS - pad;
      const v1 = 1 - row / ATLAS_ROWS - pad;
      const v0 = 1 - (row + 1) / ATLAS_ROWS + pad;
      this.uvs.set(key, { u0, v0, u1, v1 });

      // Generate UI icon data URL for this tile
      tileCtx.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
      tileCtx.drawImage(this.canvas, ox, oy, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
      this.icons.set(key, tileCanvas.toDataURL());
    });

    // Generate non-block item icons
    const itemKeys = [
      'item_stick', 'item_coal', 'item_iron', 'item_gold', 'item_diamond', 'item_wool',
      'item_apple', 'item_beef', 'item_cooked_beef', 'item_pork', 'item_chicken',
      'tool_wood_pickaxe', 'tool_stone_pickaxe', 'tool_iron_pickaxe', 'tool_diamond_pickaxe',
      'tool_wood_axe', 'tool_stone_axe', 'tool_iron_axe', 'tool_gold_axe', 'tool_diamond_axe',
      'tool_wood_sword', 'tool_stone_sword', 'tool_iron_sword', 'tool_diamond_sword',
    ];
    for (const k of itemKeys) {
      this.icons.set(k, drawItemIcon(k));
    }

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestMipmapLinearFilter;
    this.texture.generateMipmaps = true;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.needsUpdate = true;

    this.bumpTexture = new THREE.CanvasTexture(this.bumpCanvas);
    this.bumpTexture.magFilter = THREE.NearestFilter;
    this.bumpTexture.minFilter = THREE.NearestMipmapLinearFilter;
    this.bumpTexture.generateMipmaps = true;
    this.bumpTexture.needsUpdate = true;

    // Generate crisp Sobel tangent-space Normal Map from bump heightfield
    this.normalCanvas = document.createElement('canvas');
    this.normalCanvas.width = ATLAS_W;
    this.normalCanvas.height = ATLAS_H;
    const normCtx = this.normalCanvas.getContext('2d')!;
    const src = bumpCtx.getImageData(0, 0, ATLAS_W, ATLAS_H).data;
    const dst = normCtx.createImageData(ATLAS_W, ATLAS_H);
    const sampleH = (x: number, y: number): number => {
      const cx = Math.max(0, Math.min(ATLAS_W - 1, x));
      const cy = Math.max(0, Math.min(ATLAS_H - 1, y));
      return src[(cy * ATLAS_W + cx) * 4] / 255;
    };
    const strength = 2.6;
    for (let y = 0; y < ATLAS_H; y++) {
      for (let x = 0; x < ATLAS_W; x++) {
        const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * strength;
        const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * strength;
        const dz = 1.0;
        const inv = 1.0 / Math.hypot(dx, dy, dz);
        const idx = (y * ATLAS_W + x) * 4;
        dst.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        dst.data[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
        dst.data[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
        dst.data[idx + 3] = 255;
      }
    }
    normCtx.putImageData(dst, 0, 0);

    this.normalTexture = new THREE.CanvasTexture(this.normalCanvas);
    this.normalTexture.magFilter = THREE.LinearFilter;
    this.normalTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.normalTexture.generateMipmaps = true;
    this.normalTexture.needsUpdate = true;

    this.roughnessTexture = new THREE.CanvasTexture(this.roughnessCanvas);
    this.roughnessTexture.magFilter = THREE.NearestFilter;
    this.roughnessTexture.minFilter = THREE.NearestMipmapLinearFilter;
    this.roughnessTexture.generateMipmaps = true;
    this.roughnessTexture.needsUpdate = true;
  }

  public setFilterMode(smooth: boolean): void {
    const mag = smooth ? THREE.LinearFilter : THREE.NearestFilter;
    this.texture.magFilter = mag;
    this.texture.needsUpdate = true;
    this.bumpTexture.magFilter = mag;
    this.bumpTexture.needsUpdate = true;
    this.normalTexture.magFilter = smooth ? THREE.LinearFilter : THREE.NearestFilter;
    this.normalTexture.needsUpdate = true;
    this.roughnessTexture.magFilter = mag;
    this.roughnessTexture.needsUpdate = true;
  }

  public getUV(name: string): AtlasUV {
    return this.uvs.get(name) ?? this.uvs.get('stone')!;
  }

  public getIcon(name: string): string {
    return this.icons.get(name) ?? '';
  }

  public dispose(): void {
    this.texture.dispose();
    this.bumpTexture.dispose();
    this.normalTexture.dispose();
    this.roughnessTexture.dispose();
  }
}
