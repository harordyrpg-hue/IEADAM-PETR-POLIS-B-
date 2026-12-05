import { ChristmasAvatarGender } from '../../../types.js';
import { drawPixelCharacter } from './pixelCharacters.js';

export const PIXEL_W = 480;
export const PIXEL_H = 270;

export interface SceneRenderParams {
  sceneId: string;
  phase: number;
  frame: number;
  phaseTicks: number;
  avatarGender: ChristmasAvatarGender;
  viewerName: string;
  isSpeaking?: boolean;
  bannerText?: string;
}

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function hash2(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelDisc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  const rr = Math.round(r);
  const rSq = rr * rr;
  for (let dy = -rr; dy <= rr; dy++) {
    const span = Math.floor(Math.sqrt(Math.max(0, rSq - dy * dy)));
    ctx.fillRect(Math.round(cx - span), Math.round(cy + dy), span * 2 + 1, 1);
  }
}

function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) * (1 - clamped) + ((b >> 16) & 255) * clamped);
  const g = Math.round(((a >> 8) & 255) * (1 - clamped) + ((b >> 8) & 255) * clamped);
  const bl = Math.round((a & 255) * (1 - clamped) + (b & 255) * clamped);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

/**
 * 4x4 Bayer Matrix Dithered Sky
 */
function drawBayerSky(
  ctx: CanvasRenderingContext2D,
  bands: { h: number; color: string }[],
  startX = 0,
  width = PIXEL_W,
  startY = 0
) {
  let cy = startY;
  bands.forEach((b, idx) => {
    px(ctx, startX, cy, width, b.h, b.color);
    if (idx < bands.length - 1) {
      const nextColor = bands[idx + 1].color;
      const ditherH = Math.min(12, Math.floor(b.h * 0.48));
      const ditherStart = cy + b.h - ditherH;
      for (let dy = 0; dy < ditherH; dy++) {
        const threshold = ((dy + 0.5) / ditherH) * 16;
        for (let x = 0; x < width; x++) {
          const bayerVal = BAYER_4X4[(ditherStart + dy) & 3][(startX + x) & 3];
          if (bayerVal < threshold) {
            px(ctx, startX + x, ditherStart + dy, 1, 1, nextColor);
          }
        }
      }
    }
    cy += b.h;
  });
}

function drawDitherClouds(
  ctx: CanvasRenderingContext2D,
  frame: number,
  colorTop: string,
  colorBot: string,
  minX = 0,
  maxX = PIXEL_W,
  baseY = 58
) {
  const drift = (frame * 0.08) % (maxX - minX + 160);
  const clusters = [
    { ox: 32, y: baseY, w: 96, h: 20 },
    { ox: 175, y: baseY - 16, w: 120, h: 24 },
    { ox: 325, y: baseY + 6, w: 102, h: 18 },
  ];
  clusters.forEach((c) => {
    const cx = minX + ((c.ox + drift) % (maxX - minX + 90)) - 45;
    for (let dy = 0; dy < c.h; dy++) {
      for (let dx = 0; dx < c.w; dx++) {
        const nx = (dx / c.w) * 2 - 1;
        const ny = (dy / c.h) * 2 - 1;
        const dist = nx * nx + ny * ny;
        if (dist < 0.74) {
          const worldX = Math.round(cx + dx);
          if (worldX >= minX && worldX < maxX) {
            const bayer = BAYER_4X4[(c.y + dy) & 3][worldX & 3];
            if (dist < 0.44 || bayer > dist * 13.5) {
              px(ctx, worldX, c.y + dy, 1, 1, dy < c.h * 0.46 ? colorTop : colorBot);
            }
          }
        }
      }
    }
  });
}

function drawStarfield(ctx: CanvasRenderingContext2D, frame: number, count = 80, maxY = 165) {
  for (let i = 0; i < count; i++) {
    const sx = Math.floor(hash2(i * 3 + 1) * PIXEL_W);
    const sy = Math.floor(hash2(i * 7 + 2) * maxY);
    const twinkle = Math.floor((frame + i * 17) / 24) % 4;
    if (i % 13 === 0) {
      const col = twinkle === 0 ? '#ffffff' : '#fef08a';
      px(ctx, sx, sy - 2, 1, 5, col);
      px(ctx, sx - 2, sy, 5, 1, col);
      px(ctx, sx, sy, 1, 1, '#ffffff');
    } else if (i % 5 === 0) {
      const col = twinkle === 0 ? '#ffffff' : twinkle === 1 ? '#fef08a' : '#93c5fd';
      px(ctx, sx, sy, 2, 2, col);
    } else {
      const col = twinkle === 0 ? '#f8fafc' : '#64748b';
      px(ctx, sx, sy, 1, 1, col);
    }
  }
}

function drawBethlehemStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, frame: number, scale = 1) {
  const pulse = Math.sin(frame * 0.06) * 1.5;
  const vLen = Math.round((36 + pulse) * scale);
  const hLen = Math.round((24 + pulse) * scale);

  drawPixelDisc(ctx, cx, cy, Math.round(24 * scale), 'rgba(254, 240, 138, 0.09)');
  drawPixelDisc(ctx, cx, cy, Math.round(14 * scale), 'rgba(254, 240, 138, 0.16)');
  drawPixelDisc(ctx, cx, cy, Math.round(7 * scale), 'rgba(254, 249, 195, 0.34)');

  for (let i = 0; i < vLen; i++) {
    const t = 1 - i / vLen;
    const w = t > 0.72 ? 3 : 1;
    const col = t > 0.55 ? '#fef9c3' : '#fde047';
    px(ctx, cx - Math.floor(w / 2), cy - Math.round(i * 0.65), w, 1, col);
    px(ctx, cx - Math.floor(w / 2), cy + i, w, 1, col);
  }
  for (let i = 0; i < hLen; i++) {
    const t = 1 - i / hLen;
    const h = t > 0.72 ? 3 : 1;
    const col = t > 0.55 ? '#fef9c3' : '#fde047';
    px(ctx, cx - i, cy - Math.floor(h / 2), 1, h, col);
    px(ctx, cx + i, cy - Math.floor(h / 2), 1, h, col);
  }
  const dLen = Math.round(8 * scale);
  for (let d = 1; d <= dLen; d++) {
    px(ctx, cx - d, cy - d, 1, 1, '#fde047');
    px(ctx, cx + d, cy - d, 1, 1, '#fde047');
    px(ctx, cx - d, cy + d, 1, 1, '#fde047');
    px(ctx, cx + d, cy + d, 1, 1, '#fde047');
  }
  px(ctx, cx - 2, cy - 2, 5, 5, '#ffffff');
}

function drawPixelPalmTree(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, frame: number) {
  const sway = Math.round(Math.sin(frame * 0.035 + x) * 1);
  for (let i = 0; i < h; i += 3) {
    const curve = Math.round(Math.sin((i / h) * 1.4) * 3);
    px(ctx, x + curve - 1, y - i, 5, 3, '#1f140d');
    px(ctx, x + curve, y - i, 3, 3, i % 6 === 0 ? '#5c3c28' : '#3d281a');
  }
  const topX = x + 3 + sway;
  const topY = y - h;
  const fronds = [
    [-14, -3],
    [-11, -8],
    [13, -4],
    [10, -8],
    [-2, -11],
  ];
  fronds.forEach(([fx, fy]) => {
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      const pxX = topX + Math.round((fx * s) / steps);
      const pxY = topY + Math.round((fy * s) / steps) + Math.floor(s * s * 0.14);
      px(ctx, pxX - 1, pxY - 1, 4, 2, '#1a3a26');
      px(ctx, pxX, pxY - 1, 2, 1, '#3b7a4c');
    }
  });
}

function drawOrganicTree(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, frame: number, seed = 1) {
  const sway = Math.round(Math.sin(frame * 0.03 + seed) * 1);
  const trunkH = Math.round(52 * scale);
  const trunkW = Math.max(4, Math.round(8 * scale));

  px(ctx, x - Math.floor(trunkW / 2) - 1, y - trunkH, trunkW + 2, trunkH, '#1b110c');
  px(ctx, x - Math.floor(trunkW / 2), y - trunkH, trunkW, trunkH, '#4f311d');
  px(ctx, x - Math.floor(trunkW / 2) + 1, y - trunkH, Math.max(2, Math.floor(trunkW * 0.4)), trunkH, '#70472b');
  px(ctx, x - trunkW - 1, y - 4, trunkW * 2 + 2, 4, '#3a2214');

  const canopyY = y - trunkH - Math.round(12 * scale);
  const clusters = [
    { ox: -16, oy: 10, r: 17 },
    { ox: 15, oy: 8, r: 16 },
    { ox: -12, oy: -8, r: 16 },
    { ox: 10, oy: -10, r: 15 },
    { ox: 0, oy: -20, r: 17 },
    { ox: 0, oy: 2, r: 19 },
  ];

  clusters.forEach((c) => {
    drawPixelDisc(ctx, x + c.ox * scale + sway, canopyY + c.oy * scale, c.r * scale + 1, '#122618');
  });
  clusters.forEach((c) => {
    drawPixelDisc(ctx, x + c.ox * scale + sway, canopyY + c.oy * scale, c.r * scale, '#1d4a2a');
  });
  clusters.forEach((c) => {
    drawPixelDisc(ctx, x + (c.ox - 2) * scale + sway, canopyY + (c.oy - 3) * scale, c.r * scale * 0.78, '#2d6e3c');
  });
  clusters.forEach((c) => {
    drawPixelDisc(ctx, x + (c.ox - 3) * scale + sway, canopyY + (c.oy - 6) * scale, c.r * scale * 0.45, '#469652');
  });
}

function drawForegroundGrass(
  ctx: CanvasRenderingContext2D,
  y: number,
  frame: number,
  darkCol: string,
  lightCol: string
) {
  for (let gx = 4; gx < PIXEL_W; gx += 18) {
    const sway = Math.round(Math.sin(frame * 0.04 + gx * 0.1) * 1.5);
    px(ctx, gx, y - 5, 2, 6, darkCol);
    px(ctx, gx + sway, y - 8, 2, 4, lightCol);
    px(ctx, gx + 4, y - 4, 2, 5, darkCol);
    px(ctx, gx + 5 + sway, y - 7, 1, 3, lightCol);
  }
}

function drawHangingLantern(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number) {
  const sway = Math.round(Math.sin(frame * 0.05 + x) * 1);
  const flicker = Math.floor(frame / 11 + x) % 2;
  drawPixelDisc(ctx, x + sway, y + 8, 22 + flicker * 2, 'rgba(251, 191, 36, 0.16)');
  drawPixelDisc(ctx, x + sway, y + 8, 10, 'rgba(254, 240, 138, 0.25)');
  px(ctx, x, y - 6, 1, 7, '#1e293b');
  px(ctx, x + sway - 3, y + 1, 7, 2, '#0f172a');
  px(ctx, x + sway - 2, y + 3, 5, 7, flicker ? '#fef08a' : '#f59e0b');
  px(ctx, x + sway - 3, y + 10, 7, 2, '#0f172a');
}

function drawCobbleStreet(ctx: CanvasRenderingContext2D, yTop: number, baseCol: string, darkCol: string, lightCol: string) {
  px(ctx, 0, yTop, PIXEL_W, PIXEL_H - yTop, baseCol);
  px(ctx, 0, yTop, PIXEL_W, 3, darkCol);
  for (let row = 0; row < 5; row++) {
    const ry = yTop + 6 + row * 14;
    const offset = (row % 2) * 16;
    for (let x = -offset; x < PIXEL_W; x += 32) {
      px(ctx, x + 2, ry, 26, 9, darkCol);
      px(ctx, x + 3, ry + 1, 24, 7, lightCol);
      px(ctx, x + 4, ry + 1, 18, 2, baseCol);
    }
  }
}

function drawGalileanVillage(ctx: CanvasRenderingContext2D, baseY: number, frame: number) {
  drawPixelPalmTree(ctx, 412, baseY - 2, 46, frame);
  drawPixelPalmTree(ctx, 42, baseY - 6, 36, frame);

  const galHouses = [
    { x: 18, y: baseY - 82, w: 102, h: 82, c: '#dfd3be', s: '#b5a68e', awning: '#9f1239' },
    { x: 132, y: baseY - 96, w: 128, h: 96, c: '#d1c3ab', s: '#a89980', awning: '#b45309' },
    { x: 324, y: baseY - 88, w: 120, h: 88, c: '#dfd3be', s: '#b5a68e', awning: '#1e40af' },
  ];
  galHouses.forEach((h, idx) => {
    px(ctx, h.x - 1, h.y - 1, h.w + 2, h.h + 2, '#3b2f23');
    px(ctx, h.x, h.y, h.w, h.h, h.c);
    px(ctx, h.x + h.w - 16, h.y, 16, h.h, h.s);
    // Stone parapet & exposed timber roof beams
    px(ctx, h.x - 2, h.y - 3, h.w + 4, 4, '#ede4d5');
    for (let bx = h.x + 8; bx < h.x + h.w - 12; bx += 16) {
      px(ctx, bx, h.y + 4, 4, 3, '#5c3c24');
    }
    // Arched doorway + wooden shuttered window
    px(ctx, h.x + 16, h.y + h.h - 46, 24, 46, '#4a3728');
    drawPixelDisc(ctx, h.x + 28, h.y + h.h - 46, 12, '#4a3728');
    px(ctx, h.x + 56, h.y + 18, 18, 16, '#382a1e');
    px(ctx, h.x + 58, h.y + 20, 14, 12, idx % 2 === 0 ? '#7c9eb8' : '#f59e0b');
    // Market cloth awning
    px(ctx, h.x + 10, h.y + h.h - 50, 44, 6, h.awning);
    for (let sx = h.x + 12; sx < h.x + 52; sx += 8) {
      px(ctx, sx, h.y + h.h - 50, 4, 6, '#f8fafc');
    }
    // Clay amphora jar beside doorway
    px(ctx, h.x + 44, h.y + h.h - 14, 8, 14, '#9a3412');
    px(ctx, h.x + 45, h.y + h.h - 16, 6, 3, '#c2410c');
  });
  drawOrganicTree(ctx, 290, baseY + 2, 0.9, frame, 2);
}

function drawDetailedBoat(ctx: CanvasRenderingContext2D, boatX: number, boatY: number, frame: number, calm: boolean) {
  const sailBillow = calm ? 2 : Math.round(Math.sin(frame * 0.1) * 4);
  // Tall timber mast + yardarm
  px(ctx, boatX - 4, boatY - 96, 6, 86, '#3d2514');
  px(ctx, boatX - 3, boatY - 96, 2, 86, '#6e472b');
  px(ctx, boatX - 24, boatY - 84, 58, 4, '#5c3c24');
  // Rope rigging
  for (let ry = 0; ry < 64; ry += 4) {
    px(ctx, boatX - 4 - Math.floor(ry * 0.65), boatY - 90 + ry, 1, 3, '#94a3b8');
    px(ctx, boatX + 4 + Math.floor(ry * 0.65), boatY - 90 + ry, 1, 3, '#94a3b8');
  }
  // Billowing woven linen sail
  for (let sy = 0; sy < 52; sy++) {
    const curve = Math.round(Math.sin((sy / 52) * Math.PI) * (8 + sailBillow));
    px(ctx, boatX + 2, boatY - 81 + sy, 34 + curve, 1, sy % 12 === 0 ? '#cbd5e1' : '#f1f5f9');
  }

  // Planked wooden hull with ribbed ribs & gunwale
  px(ctx, boatX - 74, boatY - 17, 148, 28, '#1e1008');
  px(ctx, boatX - 72, boatY - 15, 144, 24, '#7c3f1c');
  px(ctx, boatX - 66, boatY - 10, 132, 6, '#9c5428');
  px(ctx, boatX - 62, boatY + 2, 124, 6, '#5c2c12');
  px(ctx, boatX - 54, boatY + 9, 108, 7, '#3d1c0a');
  // Gunwale rim + stern oar
  px(ctx, boatX - 76, boatY - 18, 152, 4, '#b5723c');
  px(ctx, boatX - 78, boatY - 8, 26, 4, '#5c3c24');
}

function drawSheep(ctx: CanvasRenderingContext2D, x: number, y: number, flip: boolean, frame: number, phaseShift = 0) {
  const hop = Math.floor((frame + phaseShift) / 30) % 2 === 0 ? 0 : -1;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + hop));
  ctx.scale(flip ? -1 : 1, 1);

  [-8, -3, 3, 8].forEach((lx) => {
    px(ctx, lx - 1, -6, 4, 6, '#1a1521');
    px(ctx, lx, -6, 2, 5, '#332b3d');
  });

  const woolPuffs = [
    { ox: -7, oy: -12, r: 6 },
    { ox: 0, oy: -14, r: 7 },
    { ox: 7, oy: -12, r: 6 },
    { ox: -3, oy: -9, r: 6 },
    { ox: 4, oy: -9, r: 6 },
  ];
  woolPuffs.forEach((p) => drawPixelDisc(ctx, p.ox, p.oy, p.r + 1, '#1e1826'));
  woolPuffs.forEach((p) => drawPixelDisc(ctx, p.ox, p.oy, p.r, '#cbd5e1'));
  woolPuffs.forEach((p) => drawPixelDisc(ctx, p.ox, p.oy - 2, Math.max(2, p.r - 1.5), '#f8fafc'));
  drawPixelDisc(ctx, -1, -16, 4, '#ffffff');

  drawPixelDisc(ctx, 11, -13, 5, '#1e1826');
  drawPixelDisc(ctx, 11, -13, 4, '#e2d2c3');
  px(ctx, 7, -14, 3, 4, '#b89f8d');
  px(ctx, 12, -14, 2, 2, '#1e1826');
  px(ctx, 14, -12, 2, 2, '#c2998a');
  ctx.restore();
}

function drawBethlehemTown(ctx: CanvasRenderingContext2D, baseY: number, frame: number) {
  for (let x = 0; x < PIXEL_W; x += 2) {
    const farH = Math.floor(38 + Math.sin(x * 0.016 + 0.9) * 14 + Math.cos(x * 0.04) * 5);
    px(ctx, x, baseY - farH, 2, farH, '#2c416b');
  }
  for (let x = 0; x < PIXEL_W; x += 2) {
    const midH = Math.floor(24 + Math.sin(x * 0.025) * 10);
    px(ctx, x, baseY - midH, 2, midH, '#213052');
  }

  drawPixelPalmTree(ctx, 294, baseY - 12, 24, frame);
  drawPixelPalmTree(ctx, 336, baseY - 22, 28, frame);
  drawPixelPalmTree(ctx, 434, baseY - 16, 22, frame);

  const houses = [
    { x: 248, y: baseY - 6, w: 30, h: 24, wall: '#3e4d69', shade: '#2a354a', dome: false },
    { x: 280, y: baseY - 10, w: 38, h: 32, wall: '#4e5f7d', shade: '#354359', dome: true },
    { x: 316, y: baseY - 4, w: 34, h: 26, wall: '#5e708f', shade: '#404e66', dome: false },
    { x: 350, y: baseY - 18, w: 46, h: 40, wall: '#485a78', shade: '#313e54', dome: true },
    { x: 394, y: baseY - 10, w: 42, h: 34, wall: '#647694', shade: '#435169', dome: false },
    { x: 432, y: baseY - 14, w: 46, h: 38, wall: '#516380', shade: '#374459', dome: false },
    { x: 264, y: baseY + 12, w: 36, h: 28, wall: '#6c7c96', shade: '#4a576b', dome: false },
    { x: 304, y: baseY + 10, w: 44, h: 32, wall: '#7888a3', shade: '#526075', dome: false },
    { x: 354, y: baseY + 12, w: 40, h: 30, wall: '#64748f', shade: '#445066', dome: false },
    { x: 402, y: baseY + 14, w: 48, h: 34, wall: '#72829c', shade: '#4d5a70', dome: true },
    { x: 448, y: baseY + 12, w: 32, h: 30, wall: '#5b6c87', shade: '#3d495e', dome: false },
  ];

  houses.forEach((h, idx) => {
    px(ctx, h.x - 1, h.y - h.h - 1, h.w + 2, h.h + 2, '#171c2e');
    px(ctx, h.x, h.y - h.h, h.w, h.h, h.wall);
    px(ctx, h.x + h.w - 8, h.y - h.h, 8, h.h, h.shade);
    px(ctx, h.x - 1, h.y - h.h, h.w + 2, 3, '#8f9eb8');
    if (h.dome) {
      drawPixelDisc(ctx, h.x + Math.floor(h.w * 0.42), h.y - h.h - 1, Math.floor(h.w * 0.24) + 1, '#171c2e');
      drawPixelDisc(ctx, h.x + Math.floor(h.w * 0.42), h.y - h.h - 1, Math.floor(h.w * 0.24), '#3d4d6b');
    }
    const flicker = (Math.floor(frame / 32) + idx) % 3 === 0 ? '#fef08a' : '#fbbf24';
    px(ctx, h.x + 6, h.y - h.h + 8, 5, 6, flicker);
    px(ctx, h.x + 6, h.y - h.h + 7, 5, 1, '#171c2e');
    if (h.w >= 36) {
      px(ctx, h.x + 17, h.y - h.h + 9, 5, 7, '#fde68a');
    }
    if (h.w >= 42) {
      px(ctx, h.x + 28, h.y - h.h + 8, 4, 6, '#f59e0b');
    }
  });
}

function drawGlowingStable(ctx: CanvasRenderingContext2D, sx: number, sy: number, frame: number) {
  drawPixelDisc(ctx, sx + 48, sy + 52, 58, 'rgba(254, 240, 138, 0.14)');
  drawPixelDisc(ctx, sx + 48, sy + 48, 36, 'rgba(250, 204, 21, 0.24)');

  px(ctx, sx + 8, sy + 16, 80, 48, '#26170f');
  drawPixelDisc(ctx, sx + 48, sy + 42, 32, 'rgba(254, 240, 138, 0.28)');
  drawPixelDisc(ctx, sx + 48, sy + 44, 18, 'rgba(254, 249, 195, 0.42)');

  for (let row = 0; row < 20; row++) {
    const rw = 20 + row * 4.4;
    const rx = sx + 48 - rw / 2;
    const ry = sy - 4 + row;
    px(ctx, rx - 1, ry, rw + 2, 1, '#1c110a');
    px(ctx, rx, ry, rw, 1, row % 3 === 0 ? '#a8713e' : '#c2874e');
  }
  px(ctx, sx - 2, sy + 14, 100, 5, '#1c110a');
  px(ctx, sx, sy + 15, 96, 3, '#7a4b25');

  [sx + 8, sx + 82].forEach((postX) => {
    px(ctx, postX - 1, sy + 17, 8, 48, '#1c110a');
    px(ctx, postX, sy + 17, 6, 47, '#5c381c');
    px(ctx, postX + 1, sy + 17, 2, 47, '#80502a');
  });

  px(ctx, sx + 28, sy + 48, 40, 14, '#1c110a');
  px(ctx, sx + 30, sy + 49, 36, 11, '#784824');
  px(ctx, sx + 32, sy + 50, 32, 3, '#9c6234');
  px(ctx, sx + 32, sy + 59, 4, 6, '#4a2b13');
  px(ctx, sx + 60, sy + 59, 4, 6, '#4a2b13');
  const shimmer = Math.floor(frame / 20) % 2;
  px(ctx, sx + 31, sy + 44, 34, 6, '#d97706');
  px(ctx, sx + 33, sy + 42, 30, 5, '#facc15');
  px(ctx, sx + 37, sy + 40, 22, 4, shimmer ? '#fef08a' : '#fde047');
  px(ctx, sx + 41, sy + 39, 14, 2, '#ffffff');
}

function drawWoodenFence(ctx: CanvasRenderingContext2D, xStart: number, xEnd: number, y: number) {
  px(ctx, xStart, y + 6, xEnd - xStart, 4, '#1c110a');
  px(ctx, xStart, y + 7, xEnd - xStart, 2, '#6e472b');
  px(ctx, xStart, y + 16, xEnd - xStart, 4, '#1c110a');
  px(ctx, xStart, y + 17, xEnd - xStart, 2, '#57361f');
  for (let fx = xStart + 8; fx < xEnd; fx += 34) {
    px(ctx, fx - 1, y - 1, 6, 28, '#1c110a');
    px(ctx, fx, y, 4, 26, '#7a5032');
    px(ctx, fx + 1, y, 1, 26, '#9e6b45');
  }
}

function drawStoneTomb(ctx: CanvasRenderingContext2D, cx: number, groundY: number, openAmount: number, glowAlpha = 0) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, PIXEL_W, groundY);
  ctx.clip();

  // Outlined rocky hillside tomb mound with mossy cracks
  drawPixelDisc(ctx, cx, groundY - 14, 62, '#181c29');
  drawPixelDisc(ctx, cx, groundY - 14, 60, '#3e495e');
  drawPixelDisc(ctx, cx - 10, groundY - 22, 46, '#526078');
  drawPixelDisc(ctx, cx - 14, groundY - 28, 30, '#697994');
  // Moss tufts
  px(ctx, cx - 38, groundY - 46, 16, 4, '#365314');
  px(ctx, cx + 18, groundY - 40, 14, 4, '#365314');

  // Dark arched doorway
  drawPixelDisc(ctx, cx, groundY - 24, 24, '#070912');
  px(ctx, cx - 24, groundY - 24, 48, 24, '#070912');

  if (glowAlpha > 0) {
    const innerCol = `rgba(254, 249, 195, ${Math.min(0.95, glowAlpha)})`;
    drawPixelDisc(ctx, cx, groundY - 20, 20, innerCol);
    px(ctx, cx - 20, groundY - 20, 40, 20, innerCol);
  }
  ctx.restore();

  if (glowAlpha > 0) {
    ctx.fillStyle = `rgba(250, 204, 21, ${Math.min(0.42, glowAlpha * 0.45)})`;
    ctx.beginPath();
    ctx.moveTo(cx - 20, groundY - 24);
    ctx.lineTo(cx + 20, groundY - 24);
    ctx.lineTo(cx + 104, groundY + 28);
    ctx.lineTo(cx - 104, groundY + 28);
    ctx.closePath();
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, PIXEL_W, groundY + 2);
  ctx.clip();
  const stoneX = Math.round(cx + openAmount * 50);
  drawPixelDisc(ctx, stoneX, groundY - 22, 24, '#181c29');
  drawPixelDisc(ctx, stoneX, groundY - 22, 22, '#64748b');
  drawPixelDisc(ctx, stoneX - 4, groundY - 26, 15, '#94a3b8');
  drawPixelDisc(ctx, stoneX + 5, groundY - 17, 10, '#475569');
  ctx.restore();
}

function drawCross(ctx: CanvasRenderingContext2D, cx: number, baseY: number, height: number, rimColor = '#facc15', woodColor = '#3b2114') {
  const beamW = Math.max(6, Math.round(height * 0.1));
  const armW = Math.round(height * 0.52);
  const armY = baseY - Math.round(height * 0.74);

  px(ctx, cx - Math.floor(beamW / 2) - 2, baseY - height - 2, beamW + 4, height + 2, '#09070d');
  px(ctx, cx - Math.floor(armW / 2) - 2, armY - 2, armW + 4, beamW + 4, '#09070d');

  px(ctx, cx - Math.floor(beamW / 2) - 1, baseY - height - 1, beamW + 2, height + 1, rimColor);
  px(ctx, cx - Math.floor(armW / 2) - 1, armY - 1, armW + 2, beamW + 2, rimColor);

  px(ctx, cx - Math.floor(beamW / 2), baseY - height, beamW, height, woodColor);
  px(ctx, cx - Math.floor(armW / 2), armY, armW, beamW, woodColor);
}

function drawPixelBanner(ctx: CanvasRenderingContext2D, text: string, y: number, gold = true) {
  ctx.save();
  ctx.font = 'bold 12px Silkscreen, monospace';
  const tw = Math.ceil(ctx.measureText(text).width);
  const boxW = Math.min(PIXEL_W - 36, tw + 30);
  const boxX = Math.round((PIXEL_W - boxW) / 2);
  px(ctx, boxX, y, boxW, 24, '#05060c');
  px(ctx, boxX + 2, y + 2, boxW - 4, 20, gold ? '#9aa4ec' : '#e11d48');
  px(ctx, boxX + 4, y + 4, boxW - 8, 16, '#080914');
  ctx.fillStyle = gold ? '#fef08a' : '#fecdd3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, PIXEL_W / 2, y + 12, PIXEL_W - 54);
  ctx.restore();
}

function drawPixelCinematicCorners(ctx: CanvasRenderingContext2D) {
  const c = '#030408';
  px(ctx, 0, 0, 12, 3, c);
  px(ctx, 0, 3, 6, 3, c);
  px(ctx, 0, 6, 3, 6, c);
  px(ctx, PIXEL_W - 12, 0, 12, 3, c);
  px(ctx, PIXEL_W - 6, 3, 6, 3, c);
  px(ctx, PIXEL_W - 3, 6, 3, 6, c);
  px(ctx, 0, PIXEL_H - 3, 12, 3, c);
  px(ctx, 0, PIXEL_H - 6, 6, 3, c);
  px(ctx, 0, PIXEL_H - 12, 3, 6, c);
  px(ctx, PIXEL_W - 12, PIXEL_H - 3, 12, 3, c);
  px(ctx, PIXEL_W - 6, PIXEL_H - 6, 6, 3, c);
  px(ctx, PIXEL_W - 3, PIXEL_H - 12, 3, 6, c);
}

export function renderChristmasPixelScene(
  ctx: CanvasRenderingContext2D,
  params: SceneRenderParams
) {
  ctx.imageSmoothingEnabled = false;
  const { sceneId, phase, frame, phaseTicks, isSpeaking = false, bannerText } = params;

  px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#050711');

  switch (sceneId) {
    // =====================================================
    // BOAS-VINDAS (Fiel à imagem de referência em 480x270)
    // =====================================================
    case 'welcome': {
      drawBayerSky(ctx, [
        { h: 40, color: '#0c1a40' },
        { h: 42, color: '#152b63' },
        { h: 46, color: '#224287' },
        { h: 48, color: '#3b64ab' },
      ]);
      drawDitherClouds(ctx, frame, '#7596cc', '#44639e', 0, PIXEL_W, 56);
      drawStarfield(ctx, frame, 95, 160);
      drawBethlehemStar(ctx, 378, 54, frame, 1.35);
      drawBethlehemTown(ctx, 168, frame);

      for (let x = 0; x < PIXEL_W; x += 2) {
        const hillY = Math.floor(172 + Math.sin(x * 0.015) * 10 + Math.cos(x * 0.03) * 4);
        px(ctx, x, hillY, 2, PIXEL_H - hillY, '#2e5942');
      }
      px(ctx, 0, 204, PIXEL_W, 66, '#396b48');
      px(ctx, 0, 232, PIXEL_W, 38, '#284d34');
      px(ctx, 240, 214, 240, 38, '#b5925d');
      px(ctx, 260, 224, 220, 26, '#cca76e');

      drawOrganicTree(ctx, 42, 198, 1.32, frame, 1);
      drawWoodenFence(ctx, 0, 224, 206);
      drawWoodenFence(ctx, 412, 480, 228);
      drawGlowingStable(ctx, 326, 164, frame);
      drawSheep(ctx, 444, 238, true, frame, 3);
      drawForegroundGrass(ctx, 268, frame, '#1e3a28', '#3e734e');

      // Foreground 3/4-profile traveler (high-detail 88px sprite scaled cleanly to 1.5x!)
      drawPixelCharacter(ctx, 'visitante_masc', {
        x: 78,
        y: 282,
        scale: 1.52,
        pose: 'idle',
        expression: 'calm',
        frame,
        rimColor: '#fef08a',
      });
      break;
    }

    // =====================================================
    // TELA FINAL — MONTAGEM SEQUENCIAL
    // =====================================================
    case 'thanks': {
      const montageIdx = Math.floor(frame / 115) % 4;
      const montageTicks = frame % 115;
      if (montageIdx === 0) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part1_3', phase: 1, phaseTicks: montageTicks, bannerText: undefined });
      } else if (montageIdx === 1) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_1', phase: 2, phaseTicks: montageTicks, bannerText: undefined });
      } else if (montageIdx === 2) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_5', phase: 0, phaseTicks: montageTicks, bannerText: undefined });
      } else {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_7', phase: 1, phaseTicks: montageTicks, bannerText: undefined });
      }
      break;
    }

    // =====================================================
    // INTRO 1 — A CRIAÇÃO DO UNIVERSO
    // =====================================================
    case 'intro_1': {
      const grow = Math.min(1, phaseTicks / 135);
      drawBayerSky(ctx, [
        { h: 70, color: '#03040c' },
        { h: 70, color: '#070b1c' },
        { h: 70, color: '#0b1029' },
        { h: 60, color: '#050712' },
      ]);

      if (phase === 0) {
        if (phaseTicks > 8) {
          drawStarfield(ctx, frame, Math.min(72, Math.floor((phaseTicks - 8) * 0.6)), 260);
        }
        const radius = Math.floor(14 + grow * 96);
        const cx = 240 + Math.round(Math.sin(frame * 0.02) * 5);
        const cy = 122;

        // Volumetric cosmic dawn rays
        ctx.fillStyle = `rgba(254, 240, 138, ${0.07 + grow * 0.08})`;
        for (let r = 0; r < 6; r++) {
          const ang = r * (Math.PI / 3) + frame * 0.005;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(ang - 0.14) * 260, cy + Math.sin(ang - 0.14) * 260);
          ctx.lineTo(cx + Math.cos(ang + 0.14) * 260, cy + Math.sin(ang + 0.14) * 260);
          ctx.closePath();
          ctx.fill();
        }

        drawPixelDisc(ctx, cx, cy, radius, 'rgba(250, 204, 21, 0.16)');
        drawPixelDisc(ctx, cx, cy, Math.floor(radius * 0.62), 'rgba(254, 249, 195, 0.34)');
        drawPixelDisc(ctx, cx, cy, 10, '#ffffff');
      } else {
        const camX = Math.sin(frame * 0.015) * 14;
        drawDitherClouds(ctx, frame * 0.5, 'rgba(139, 92, 246, 0.28)', 'rgba(236, 72, 153, 0.16)', 0, PIXEL_W, 64);
        drawDitherClouds(ctx, frame * 0.3 + 90, 'rgba(56, 189, 248, 0.22)', 'rgba(99, 102, 241, 0.16)', 0, PIXEL_W, 134);
        drawStarfield(ctx, frame, 140, 255);

        // Spiral Galaxy cluster
        const gx = Math.round(368 - camX * 0.5);
        const gy = 84;
        for (let a = 0; a < 48; a++) {
          const ang = a * 0.36 + frame * 0.014;
          const dist = 3 + a * 1.25;
          px(
            ctx,
            gx + Math.cos(ang) * dist,
            gy + Math.sin(ang) * dist * 0.55,
            a < 14 ? 2 : 1,
            a < 14 ? 2 : 1,
            a < 14 ? '#fef08a' : a < 28 ? '#c084fc' : '#60a5fa'
          );
        }

        // Shaded Ringed Pixel Planet
        const p1x = Math.round(108 - camX * 0.35);
        drawPixelDisc(ctx, p1x, 82, 22, '#0f172a');
        drawPixelDisc(ctx, p1x, 82, 20, '#1d4ed8');
        drawPixelDisc(ctx, p1x - 4, 78, 13, '#38bdf8');
        drawPixelDisc(ctx, p1x - 8, 74, 5, '#bae6fd');
        px(ctx, p1x - 34, 81, 68, 4, '#fde047');

        // Living Planet Earth with continents & clouds
        const ex = Math.round(240 + camX * 0.25);
        drawPixelDisc(ctx, ex, 174, 30, 'rgba(96, 165, 250, 0.22)');
        drawPixelDisc(ctx, ex, 174, 24, '#091124');
        drawPixelDisc(ctx, ex, 174, 22, '#1d4ed8');
        drawPixelDisc(ctx, ex - 6, 170, 9, '#22c55e');
        drawPixelDisc(ctx, ex + 8, 178, 7, '#16a34a');
        px(ctx, ex - 12, 164, 14, 3, '#f8fafc');
        px(ctx, ex + 4, 172, 10, 2, '#f8fafc');

        drawBethlehemStar(ctx, 240, 72, frame, 1.35);
      }
      break;
    }

    // =====================================================
    // INTRO 2 — O JARDIM DO ÉDEN
    // =====================================================
    case 'intro_2': {
      drawBayerSky(ctx, [
        { h: 42, color: '#5899cf' },
        { h: 45, color: '#8abce0' },
        { h: 48, color: '#d7cde3' },
        { h: 36, color: '#f5dfc8' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#e9d8e4', 0, PIXEL_W, 54);
      drawPixelDisc(ctx, 396, 38, 16, '#fef08a');
      drawPixelDisc(ctx, 396, 38, 24, 'rgba(254, 240, 138, 0.18)');

      // Distant misty mountains + waterfall cascading into the Eden river!
      for (let x = 0; x < PIXEL_W; x += 3) {
        const mh = Math.floor(48 + Math.sin(x * 0.017) * 16 + Math.cos(x * 0.03) * 6);
        px(ctx, x, 170 - mh, 3, mh, '#5c7c77');
      }
      // Waterfall column on right cliff
      px(ctx, 326, 122, 18, 48, '#38bdf8');
      for (let wy = 122; wy < 170; wy += 6) {
        const drop = (wy + Math.floor(frame * 0.6)) % 12;
        px(ctx, 329 + (drop % 3), wy, 3, 4, '#e0f2fe');
      }

      // Rolling sunlit garden meadows
      px(ctx, 0, 168, PIXEL_W, 102, '#2d7344');
      px(ctx, 0, 194, PIXEL_W, 76, '#398f54');

      // Winding sparkling river
      for (let y = 170; y < 270; y += 2) {
        const rx = 310 + Math.floor(Math.sin(y * 0.1) * 18);
        const rw = 36 + (y - 170) * 0.9;
        px(ctx, rx, y, rw, 2, '#0284c7');
        if ((y + Math.floor(frame / 7)) % 8 === 0) {
          px(ctx, rx + 8, y, 14, 1, '#bae6fd');
        }
      }

      const treeScale = phase === 0 ? Math.min(1, 0.45 + phaseTicks / 115) : 1;
      drawOrganicTree(ctx, 48, 206, 1.05 * treeScale, frame, 1);
      drawOrganicTree(ctx, 118, 190, 1.12 * treeScale, frame, 2);
      drawOrganicTree(ctx, 434, 200, 1.08 * treeScale, frame, 3);
      // Golden fruit blossoms on Eden tree
      if (treeScale > 0.85) {
        px(ctx, 108, 118, 4, 4, '#f43f5e');
        px(ctx, 126, 112, 4, 4, '#facc15');
        px(ctx, 134, 126, 4, 4, '#f43f5e');
      }

      // Blooming wildflowers
      for (let i = 0; i < 20; i++) {
        const fx = 16 + i * 24;
        const fy = 222 + (i % 3) * 12;
        if (fx < 282 || fx > 395) {
          px(ctx, fx, fy - 2, 1, 5, '#166534');
          px(ctx, fx - 1, fy - 3, 3, 3, i % 2 === 0 ? '#f43f5e' : '#facc15');
        }
      }

      drawSheep(ctx, 396, 232, true, frame, 4);
      const birdX = ((frame * 0.65) % 520) - 20;
      const birdFlap = Math.floor(frame / 14) % 2 === 0 ? -3 : 2;
      px(ctx, birdX, 74, 7, 2, '#ffffff');
      px(ctx, birdX - 3, 74 + birdFlap, 4, 2, '#f8fafc');
      px(ctx, birdX + 4, 74 + birdFlap, 4, 2, '#f8fafc');

      drawForegroundGrass(ctx, 268, frame, '#1b472b', '#419459');

      // Large expressive Adam & Eve (~115px tall!)
      const walkX = phase === 1 ? Math.min(182, 118 + Math.floor(phaseTicks * 0.25)) : 124;
      drawPixelCharacter(ctx, 'adao', {
        x: walkX,
        y: 254,
        scale: 1.32,
        pose: phase === 1 && walkX < 182 ? 'walk' : 'idle',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });
      drawPixelCharacter(ctx, 'eva', {
        x: walkX + 64,
        y: 256,
        scale: 1.28,
        flip: true,
        pose: phase === 1 && walkX < 182 ? 'walk' : 'idle',
        expression: 'happy',
        frame: frame + 8,
        rimColor: '#fef08a',
      });
      break;
    }

    // =====================================================
    // INTRO 3 — O VERBO SE FEZ CARNE (CRUZ + TÚMULO)
    // =====================================================
    case 'intro_3': {
      if (phase === 1) {
        px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#04050b');
        drawStarfield(ctx, frame, 45, 250);
        const pulse = 0.24 + 0.1 * Math.sin(frame * 0.06);
        drawPixelDisc(ctx, 240, 82, 58, `rgba(250, 204, 21, ${pulse})`);
        drawCross(ctx, 240, 128, 76, '#fef08a', '#1c1917');
        if (bannerText) {
          drawPixelBanner(ctx, bannerText, 146, true);
        }
        break;
      }

      drawBayerSky(ctx, [
        { h: 42, color: '#1e1b4b' },
        { h: 48, color: '#4c1d95' },
        { h: 48, color: '#9d174d' },
        { h: 42, color: '#f59e0b' },
      ]);
      drawStarfield(ctx, frame, 44, 112);

      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 142 + Math.abs(x - 240) * 0.12;
        px(ctx, x, yHill, 3, PIXEL_H - yHill, '#1e192b');
      }
      drawCross(ctx, 240, 145, 62, '#fef08a', '#0f0a14');

      px(ctx, 0, 190, PIXEL_W, 80, '#242030');
      drawOrganicTree(ctx, 56, 206, 0.85, frame, 3);
      drawOrganicTree(ctx, 424, 206, 0.9, frame, 6);
      const openAmt = Math.min(1, phaseTicks / 135);
      drawStoneTomb(ctx, 240, 250, openAmt, openAmt * 0.95);
      drawForegroundGrass(ctx, 268, frame, '#14111c', '#2d2740');
      break;
    }

    // =====================================================
    // PARTE 1 CENA 1 — O ANJO VISITA MARIA (CLOSE-UP ESTILO UNTIL THEN)
    // =====================================================
    case 'part1_1': {
      // Textured Nazaré plaster room + timber ceiling beams
      px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#7a6a43');
      px(ctx, 0, 0, 62, PIXEL_H, '#54482c');
      px(ctx, PIXEL_W - 62, 0, 62, PIXEL_H, '#54482c');
      px(ctx, 0, 0, PIXEL_W, 20, '#3d341f');
      px(ctx, 0, 224, PIXEL_W, 46, '#4a3d27');

      // Decorative woven wall cloth & clay jar shelf on left
      px(ctx, 18, 66, 26, 56, '#7c2d12');
      px(ctx, 21, 70, 20, 48, '#b45309');
      px(ctx, 24, 76, 14, 36, '#fde68a');
      px(ctx, PIXEL_W - 46, 86, 30, 5, '#3b2416');
      px(ctx, PIXEL_W - 36, 70, 10, 16, '#9a3412');

      // Large Until Then-style window frame overlooking Nazaré rooftops
      px(ctx, 72, 18, 336, 178, '#473e28');
      px(ctx, 80, 24, 320, 166, '#695c3b');
      drawBayerSky(
        ctx,
        [
          { h: 38, color: '#cbb9d6' },
          { h: 42, color: '#e6c5cf' },
          { h: 48, color: '#f7dec8' },
          { h: 24, color: '#e8d7bd' },
        ],
        86,
        308,
        42
      );
      drawDitherClouds(ctx, frame, '#ffffff', '#e2cde0', 86, 394, 72);

      // Nazaré sunlit stone roofs & cypress trees outside window
      px(ctx, 86, 140, 74, 50, '#829bb0');
      px(ctx, 164, 128, 96, 62, '#96aebf');
      px(ctx, 270, 134, 124, 56, '#7c94a8');
      px(ctx, 188, 114, 46, 18, '#a9becc');
      px(ctx, 314, 108, 10, 26, '#334e3e');
      // Blinds
      px(ctx, 86, 26, 308, 18, '#5c5033');
      px(ctx, 86, 32, 308, 3, '#7d6f49');
      px(ctx, 86, 38, 308, 3, '#423924');

      // Warm diagonal sunbeam & floating golden dust motes
      ctx.fillStyle = 'rgba(254, 243, 199, 0.14)';
      ctx.beginPath();
      ctx.moveTo(180, 44);
      ctx.lineTo(394, 44);
      ctx.lineTo(340, 238);
      ctx.lineTo(90, 238);
      ctx.closePath();
      ctx.fill();
      for (let m = 0; m < 10; m++) {
        const mx = 120 + ((m * 31 + Math.floor(frame * 0.15)) % 240);
        const my = 76 + ((m * 19 + Math.floor(Math.sin(frame * 0.04 + m) * 14)) % 130);
        px(ctx, mx, my, 2, 2, 'rgba(254, 249, 195, 0.65)');
      }

      // Foreground table & ceramic vase with blue lily (directly echoing reference)
      px(ctx, 135, 238, 210, 32, '#697a8c');
      px(ctx, 140, 238, 200, 4, '#9fb1c4');
      px(ctx, 230, 208, 20, 32, '#1f2937');
      px(ctx, 232, 210, 16, 28, '#6b7280');
      px(ctx, 234, 212, 5, 24, '#94a3b8');
      px(ctx, 239, 193, 3, 15, '#3f6212');
      drawPixelDisc(ctx, 240, 188, 6, '#3b5998');

      // Large Angel Gabriel close-up on right (~150px tall!)
      const angelAlpha = phase === 5 ? Math.max(0, 1 - phaseTicks / 85) : 1;
      if (angelAlpha > 0.05) {
        const hoverY = Math.round(Math.sin(frame * 0.05) * 2.5);
        drawPixelDisc(ctx, 358, 168 + hoverY, 72, `rgba(254, 249, 195, ${0.2 * angelAlpha})`);
        ctx.save();
        ctx.globalAlpha = angelAlpha;
        drawPixelCharacter(ctx, 'gabriel', {
          x: 356,
          y: 282 + hoverY,
          scale: 1.72,
          flip: true,
          pose: phase === 1 || phase === 3 ? 'bless' : 'idle',
          expression: 'calm',
          speaking: phase === 1 || phase === 3 ? isSpeaking : false,
          frame,
          rimColor: '#fef9c3',
        });
        ctx.restore();
      }

      // Large Maria close-up on left (~150px tall!)
      drawPixelCharacter(ctx, 'maria', {
        x: 126,
        y: 282,
        scale: 1.72,
        pose: phase >= 4 ? 'kneel' : 'idle',
        expression: phase === 0 ? 'surprised' : 'calm',
        speaking: phase === 2 || phase === 4 ? isSpeaking : false,
        frame,
        rimColor: '#fde68a',
      });
      break;
    }

    // =====================================================
    // PARTE 1 CENA 2 — O ANÚNCIO AOS PASTORES
    // =====================================================
    case 'part1_2': {
      const goldenMode = phase >= 3;
      const dialogueClose = phase === 2;
      drawBayerSky(
        ctx,
        goldenMode
          ? [
              { h: 42, color: '#1e293b' },
              { h: 45, color: '#475569' },
              { h: 48, color: '#d97706' },
              { h: 45, color: '#fef08a' },
            ]
          : [
              { h: 45, color: '#060919' },
              { h: 48, color: '#0e1633' },
              { h: 48, color: '#18254d' },
              { h: 42, color: '#243666' },
            ]
      );
      drawDitherClouds(
        ctx,
        frame,
        goldenMode ? '#fef08a' : '#4a5a8f',
        goldenMode ? '#f59e0b' : '#232e54',
        0,
        PIXEL_W,
        62
      );
      drawStarfield(ctx, frame, 84, 160);
      drawBethlehemStar(ctx, 240, 40, frame, goldenMode ? 1.35 : 0.95);

      // Distant Bethlehem ridge & watchtower silhouette
      drawBethlehemTown(ctx, 166, frame);
      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 172 + Math.sin(x * 0.017) * 9;
        px(ctx, x, yHill, 3, PIXEL_H - yHill, goldenMode ? '#2f452d' : '#162922');
      }
      px(ctx, 0, 194, PIXEL_W, 76, goldenMode ? '#3b5933' : '#1b3326');
      drawOrganicTree(ctx, 36, 202, 0.95, frame, 2);

      // Detailed stone-ringed Campfire + rising sparks
      const fireFlicker = Math.floor(frame / 10) % 2;
      drawPixelDisc(ctx, 196, 236, 34, 'rgba(249, 115, 22, 0.24)');
      px(ctx, 184, 241, 24, 5, '#475569');
      px(ctx, 187, 239, 18, 4, '#5c3c24');
      px(ctx, 190, 225 - fireFlicker * 2, 12, 14 + fireFlicker * 2, '#f97316');
      px(ctx, 193, 229 - fireFlicker, 6, 9, '#fef08a');
      px(ctx, 194 + fireFlicker * 3, 214 - ((frame >> 2) % 10), 2, 2, '#fde047');

      const sheepWalk = Math.sin(frame * 0.018) * 18;
      drawSheep(ctx, 64 + sheepWalk, 244, sheepWalk < 0, frame, 0);
      drawSheep(ctx, 412 + sheepWalk * 0.5, 246, true, frame, 12);
      drawForegroundGrass(ctx, 268, frame, '#10241a', goldenMode ? '#4a6b3e' : '#254a36');

      const shepherdPose = phase === 1 ? 'fear' : phase >= 3 ? 'arms_up' : 'idle';
      const shepherdExpr = phase === 1 ? 'afraid' : phase >= 3 ? 'happy' : 'calm';
      const charScale = dialogueClose ? 1.48 : 1.32;

      drawPixelCharacter(ctx, 'pastor', {
        x: dialogueClose ? 116 : 134,
        y: 256,
        scale: charScale,
        pose: shepherdPose,
        expression: shepherdExpr,
        frame,
        tintVariant: 0,
        rimColor: goldenMode ? '#fef08a' : '#f97316',
      });
      drawPixelCharacter(ctx, 'pastor', {
        x: dialogueClose ? 228 : 252,
        y: 258,
        scale: charScale,
        flip: true,
        pose: shepherdPose,
        expression: shepherdExpr,
        frame: frame + 8,
        tintVariant: 1,
        rimColor: goldenMode ? '#fef08a' : '#f97316',
      });

      if (phase >= 1) {
        const angelHover = Math.round(Math.sin(frame * 0.05) * 2.5);
        const ax = dialogueClose ? 344 : 360;
        const ay = dialogueClose ? 204 : 186;
        drawPixelDisc(ctx, ax, ay - 52 + angelHover, 66, 'rgba(254, 240, 138, 0.26)');
        drawPixelCharacter(ctx, 'gabriel', {
          x: ax,
          y: ay + angelHover,
          scale: dialogueClose ? 1.54 : 1.36,
          flip: true,
          pose: 'bless',
          speaking: phase === 2 ? isSpeaking : false,
          frame,
          rimColor: '#ffffff',
        });
      }

      if (phase >= 3) {
        [78, 166, 424].forEach((ax, idx) => {
          const floatY = Math.round(Math.sin(frame * 0.06 + idx * 2) * 3);
          drawPixelCharacter(ctx, 'gabriel', {
            x: ax,
            y: 126 + (idx % 2) * 12 + floatY,
            scale: 0.92,
            flip: ax > 240,
            pose: 'arms_up',
            frame: frame + idx * 10,
          });
        });
      }

      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 16, true);
      }
      break;
    }

    // =====================================================
    // PARTE 1 CENA 3 — JESUS NASCE EM BELÉM & MANJEDOURA DETALHADA
    // =====================================================
    case 'part1_3': {
      drawBayerSky(ctx, [
        { h: 42, color: '#070b1a' },
        { h: 48, color: '#101a38' },
        { h: 48, color: '#1c2c57' },
      ]);
      drawStarfield(ctx, frame, 68, 135);
      drawBethlehemStar(ctx, 240, 32, frame, 1.25);

      if (phase === 0) {
        drawBethlehemTown(ctx, 180, frame);
        drawCobbleStreet(ctx, 184, '#52505c', '#3b3944', '#676473');
        drawHangingLantern(ctx, 112, 134, frame);
        drawHangingLantern(ctx, 356, 138, frame);

        const marchX = 94 + Math.min(205, Math.floor(phaseTicks * 0.72));
        const walking = marchX < 299;
        drawPixelCharacter(ctx, 'pastor', {
          x: marchX,
          y: 254,
          scale: 1.32,
          pose: walking ? 'walk' : 'idle',
          frame,
          rimColor: '#fde68a',
        });
        drawPixelCharacter(ctx, 'pastor', {
          x: marchX - 66,
          y: 258,
          scale: 1.3,
          pose: walking ? 'walk' : 'idle',
          frame: frame + 6,
          tintVariant: 1,
        });
        break;
      }

      if (phase === 2) {
        drawGalileanVillage(ctx, 184, frame);
        drawCobbleStreet(ctx, 184, '#6b6470', '#48424d', '#857d8a');

        drawPixelCharacter(ctx, 'pastor', {
          x: 112,
          y: 256,
          scale: 1.36,
          pose: 'arms_up',
          expression: 'happy',
          speaking: isSpeaking,
          frame,
        });
        const sh2X = Math.min(184, 110 + Math.floor(phaseTicks * 0.68));
        drawPixelCharacter(ctx, 'pastor', {
          x: sh2X,
          y: 258,
          scale: 1.32,
          pose: sh2X < 184 ? 'walk' : 'arms_up',
          expression: 'happy',
          frame: frame + 8,
          tintVariant: 1,
        });
        drawPixelCharacter(ctx, 'povo', {
          x: 298,
          y: 254,
          scale: 1.32,
          flip: true,
          expression: 'surprised',
          frame,
          tintVariant: 0,
        });
        drawPixelCharacter(ctx, 'povo', {
          x: 368,
          y: 258,
          scale: 1.32,
          flip: true,
          pose: 'arms_up',
          expression: 'happy',
          frame: frame + 6,
          tintVariant: 2,
        });
        break;
      }

      // DETAILED MANGER SCENE (Stone walls, timber rafters, hanging lantern, hay bales, cartwheel, golden Star shaft)
      px(ctx, 0, 188, PIXEL_W, 82, '#2d231d');
      px(ctx, 48, 84, 384, 14, '#5c3c24');
      px(ctx, 34, 96, 412, 9, '#452b18');
      // Diagonal roof rafters
      for (let rx = 74; rx <= 390; rx += 64) {
        px(ctx, rx, 98, 12, 100, '#3b2415');
      }
      px(ctx, 74, 98, 332, 98, '#1d1410');
      // Warm stone rear arch & hay bales
      px(ctx, 174, 134, 132, 62, '#2a201b');
      px(ctx, 102, 174, 36, 22, '#ca8a04');
      px(ctx, 104, 176, 32, 18, '#eab308');
      px(ctx, 344, 174, 36, 22, '#ca8a04');
      px(ctx, 346, 176, 32, 18, '#eab308');
      drawHangingLantern(ctx, 128, 112, frame);
      drawHangingLantern(ctx, 352, 112, frame);

      // Radiant Starlight shaft pouring over the manger
      ctx.fillStyle = 'rgba(254, 240, 138, 0.24)';
      ctx.beginPath();
      ctx.moveTo(240, 34);
      ctx.lineTo(342, 232);
      ctx.lineTo(138, 232);
      ctx.closePath();
      ctx.fill();

      // Detailed Wooden Manger + Baby Jesus
      px(ctx, 206, 204, 68, 26, '#4a2b13');
      px(ctx, 210, 206, 60, 20, '#784824');
      px(ctx, 214, 198, 52, 11, '#eab308');
      px(ctx, 220, 195, 40, 6, '#fef08a');
      drawPixelCharacter(ctx, 'jesus_bebe', { x: 240, y: 204, scale: 1.48, frame });

      drawSheep(ctx, 112, 248, false, frame, 0);
      drawSheep(ctx, 372, 246, true, frame, 8);

      // Large Maria & José kneeling/standing lovingly beside the manger!
      drawPixelCharacter(ctx, 'maria', {
        x: 164,
        y: 256,
        scale: 1.46,
        pose: 'kneel',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });
      drawPixelCharacter(ctx, 'jose', {
        x: 318,
        y: 256,
        scale: 1.46,
        flip: true,
        pose: 'idle',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });

      if (phase >= 1) {
        drawPixelCharacter(ctx, 'pastor', {
          x: 62,
          y: 256,
          scale: 1.28,
          pose: 'kneel',
          expression: 'happy',
          frame,
        });
      }
      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 44, true);
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 1 — MINISTÉRIO, CEGOS CURADOS, PARALÍTICOS/COXOS ANDANDO, ENSINO
    // =====================================================
    case 'part2_1': {
      drawBayerSky(ctx, [
        { h: 42, color: '#5b9cd4' },
        { h: 45, color: '#9ac7eb' },
        { h: 48, color: '#f2dec9' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#e8d7e0', 0, PIXEL_W, 52);

      // Complete Galilean stone street with houses, awnings, jars, arches & cobblestones!
      drawGalileanVillage(ctx, 192, frame);
      drawCobbleStreet(ctx, 192, '#b09678', '#8a7257', '#bfa588');

      if (phase === 1) {
        // BEAT 2: JESUS CURA OS CEGOS (Close-up Action Framing!)
        const blindHealed = phaseTicks >= 46;
        const healingWaveT =
          phaseTicks >= 16 && phaseTicks <= 64 ? (phaseTicks - 16) / 48 : -1;

        drawPixelDisc(
          ctx,
          142,
          196,
          blindHealed ? 58 : 46,
          blindHealed ? 'rgba(254, 240, 138, 0.26)' : 'rgba(254, 240, 138, 0.16)'
        );

        if (healingWaveT >= 0) {
          const waveX = Math.round(176 + healingWaveT * 155);
          drawPixelDisc(ctx, waveX, 192, 24, 'rgba(254, 249, 195, 0.36)');
          drawPixelDisc(ctx, waveX, 192, 12, 'rgba(255, 255, 255, 0.5)');
          for (let s = 0; s < 6; s++) {
            const sx = waveX - 18 + s * 9;
            const sy = 178 + Math.round(Math.sin(frame * 0.2 + s * 1.4) * 11);
            px(ctx, sx, sy, 2, 2, s % 2 === 0 ? '#ffffff' : '#fde047');
          }
        }

        drawPixelCharacter(ctx, 'jesus', {
          x: 126,
          y: 256,
          scale: 1.5,
          pose: phaseTicks >= 14 && phaseTicks < 78 ? 'bless' : 'idle',
          expression: 'calm',
          speaking: isSpeaking,
          frame,
          rimColor: '#fef9c3',
        });

        if (blindHealed) {
          drawPixelDisc(ctx, 254, 196, 32, 'rgba(254, 240, 138, 0.25)');
          drawPixelDisc(ctx, 344, 200, 28, 'rgba(254, 240, 138, 0.22)');
          for (let p = 0; p < 5; p++) {
            const floatP = (phaseTicks - 46 + p * 8) % 28;
            px(ctx, 238 + p * 26, 168 - Math.floor(floatP * 0.6), 2, 2, '#fef08a');
          }
        }

        drawPixelCharacter(ctx, 'cego', {
          x: 254,
          y: 256,
          scale: 1.42,
          flip: true,
          blindfolded: !blindHealed,
          pose: blindHealed ? 'arms_up' : 'idle',
          expression: blindHealed ? 'happy' : 'sad',
          frame,
          rimColor: blindHealed ? '#fef08a' : undefined,
        });

        drawPixelCharacter(ctx, 'cego', {
          x: 344,
          y: 258,
          scale: 1.38,
          flip: true,
          blindfolded: !blindHealed,
          pose: blindHealed ? 'arms_up' : 'idle',
          expression: blindHealed ? 'happy' : 'sad',
          frame: frame + 6,
          tintVariant: 1,
          rimColor: blindHealed ? '#fef08a' : undefined,
        });
      } else if (phase === 2) {
        // BEAT 3: JESUS FAZ OS PARALÍTICOS E COXOS ANDAREM
        const matX = 278;
        const matY = 248;
        px(ctx, matX - 1, matY - 1, 64, 12, '#3d2a12');
        px(ctx, matX, matY, 62, 10, '#b88b4a');
        px(ctx, matX + 2, matY + 2, 58, 2, '#d4aa6a');
        px(ctx, matX + 2, matY + 6, 58, 2, '#8c662e');

        // Abandoned horizontal crutch beside the mat
        px(ctx, 272, 260, 36, 2, '#3d2511');
        px(ctx, 274, 261, 32, 1, '#9c663b');
        px(ctx, 272, 258, 2, 5, '#593618');

        const standing = phaseTicks >= 48;
        const lameWalk = phaseTicks >= 56;
        const healPulseT =
          phaseTicks >= 16 && phaseTicks <= 64 ? (phaseTicks - 16) / 48 : -1;

        drawPixelDisc(ctx, 146, 198, 52, 'rgba(254, 240, 138, 0.22)');
        if (healPulseT >= 0) {
          const beamX = Math.round(176 + healPulseT * 205);
          drawPixelDisc(ctx, beamX, 202, 24, 'rgba(254, 249, 195, 0.36)');
          drawPixelDisc(ctx, beamX, 202, 12, 'rgba(255, 255, 255, 0.48)');
          for (let s = 0; s < 6; s++) {
            px(
              ctx,
              beamX - 16 + s * 8,
              186 + Math.round(Math.cos(frame * 0.2 + s) * 11),
              2,
              2,
              '#fef08a'
            );
          }
        }

        drawPixelCharacter(ctx, 'jesus', {
          x: 130,
          y: 256,
          scale: 1.5,
          pose: phaseTicks >= 12 && phaseTicks < 76 ? 'bless' : 'idle',
          expression: 'calm',
          speaking: isSpeaking,
          frame,
          rimColor: '#fef9c3',
        });

        const walkProgress1 = standing ? Math.min(1, (phaseTicks - 48) / 56) : 0;
        const paraX = Math.round(310 - walkProgress1 * 76);
        if (standing) {
          drawPixelDisc(ctx, paraX, 206, 28, 'rgba(254, 240, 138, 0.22)');
        }
        drawPixelCharacter(ctx, 'coxo', {
          x: paraX,
          y: 256,
          scale: 1.42,
          flip: true,
          pose: !standing ? 'sit_mat' : walkProgress1 < 0.94 ? 'walk' : 'arms_up',
          expression: standing ? 'happy' : 'sad',
          frame,
          rimColor: standing ? '#fef08a' : undefined,
        });

        if (lameWalk) {
          px(ctx, 386, 260, 34, 2, '#3d2511');
          px(ctx, 388, 261, 30, 1, '#9c663b');
          px(ctx, 386, 258, 2, 5, '#593618');
        }
        const walkProgress2 = lameWalk ? Math.min(1, (phaseTicks - 56) / 54) : 0;
        const lameX = Math.round(400 - walkProgress2 * 64);
        drawPixelCharacter(ctx, 'coxo', {
          x: lameX,
          y: 258,
          scale: 1.38,
          flip: true,
          crutch: !lameWalk,
          pose: !lameWalk ? 'idle' : walkProgress2 < 0.94 ? 'walk' : 'arms_up',
          expression: lameWalk ? 'happy' : 'sad',
          frame: frame + 8,
          tintVariant: 1,
          rimColor: lameWalk ? '#fef08a' : undefined,
        });
      } else if (phase === 3) {
        // BEAT 4: ENSINANDO À MULTIDÃO (Close dialogue framing)
        drawPixelCharacter(ctx, 'jesus', {
          x: 158,
          y: 258,
          scale: 1.52,
          pose: 'bless',
          expression: 'calm',
          speaking: isSpeaking,
          frame,
          rimColor: '#fef9c3',
        });
        drawPixelCharacter(ctx, 'pedro', { x: 82, y: 258, scale: 1.36, pose: 'idle', frame });
        [258, 314, 370, 424].forEach((cx, i) => {
          drawPixelCharacter(ctx, 'povo', {
            x: cx,
            y: 254 + (i % 2) * 5,
            scale: 1.32,
            flip: true,
            pose: i % 2 === 0 ? 'idle' : 'arms_up',
            expression: 'happy',
            frame: frame + i * 8,
            tintVariant: i,
          });
        });
      } else {
        // BEAT 1: CAMINHADA COM DISCÍPULOS
        const stepOffset = Math.min(54, Math.floor(phaseTicks * 0.35));
        const walking = stepOffset < 54;
        drawPixelCharacter(ctx, 'jesus', {
          x: 214 + stepOffset,
          y: 256,
          scale: 1.42,
          pose: walking ? 'walk' : 'bless',
          speaking: isSpeaking,
          frame,
          rimColor: '#fef9c3',
        });
        drawPixelCharacter(ctx, 'pedro', {
          x: 144 + stepOffset,
          y: 258,
          scale: 1.34,
          pose: walking ? 'walk' : 'idle',
          frame: frame + 6,
        });
        drawPixelCharacter(ctx, 'discipulo', {
          x: 78 + stepOffset,
          y: 260,
          scale: 1.32,
          pose: walking ? 'walk' : 'idle',
          frame: frame + 12,
          tintVariant: 1,
        });
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 2 — JESUS ANDA SOBRE AS ÁGUAS (MAR DA GALILEIA + BARCO DETALHADO)
    // =====================================================
    case 'part2_2': {
      drawBayerSky(ctx, [
        { h: 48, color: '#060918' },
        { h: 52, color: '#0f172a' },
        { h: 52, color: '#1e293b' },
      ]);
      drawDitherClouds(ctx, frame, '#334155', '#1e293b', 0, PIXEL_W, 48);
      drawStarfield(ctx, frame, 58, 130);
      drawPixelDisc(ctx, 396, 40, 16, '#e2e8f0');

      // Distant moonlit shoreline hills
      for (let x = 0; x < PIXEL_W; x += 4) {
        const h = Math.floor(14 + Math.sin(x * 0.015) * 6);
        px(ctx, x, 148 - h, 4, h, '#121c2e');
      }

      // Animated scrolling waves with seafoam crests
      px(ctx, 0, 148, PIXEL_W, 122, '#0c2747');
      for (let y = 152; y < 270; y += 8) {
        const waveAmp = phase === 2 ? 3 : 10;
        const waveShift = Math.round(Math.sin(frame * 0.08 + y * 0.22) * waveAmp);
        px(ctx, 0, y, PIXEL_W, 4, y % 16 === 0 ? '#1b4975' : '#12385e');
        for (let wx = 18; wx < PIXEL_W; wx += 96) {
          px(ctx, wx + waveShift, y, 28, 2, '#7dd3fc');
          px(ctx, wx + 44 - waveShift, y + 3, 22, 1, '#bae6fd');
        }
      }

      const boatRock = phase === 2 ? 0 : Math.round(Math.sin(frame * 0.07) * 3);
      const boatX = 128;
      const boatY = 218 + boatRock;
      drawDetailedBoat(ctx, boatX, boatY, frame, phase === 2);

      drawPixelCharacter(ctx, 'discipulo', {
        x: boatX - 42,
        y: boatY - 11,
        scale: 1.06,
        expression: phase === 2 ? 'happy' : 'surprised',
        pose: phase === 0 ? 'fear' : 'idle',
        frame,
        tintVariant: 0,
      });
      drawPixelCharacter(ctx, 'discipulo', {
        x: boatX + 4,
        y: boatY - 11,
        scale: 1.06,
        expression: phase === 2 ? 'happy' : 'surprised',
        frame: frame + 8,
        tintVariant: 2,
      });

      if (phase === 2) {
        drawPixelCharacter(ctx, 'jesus', {
          x: boatX + 42,
          y: boatY - 11,
          scale: 1.16,
          flip: true,
          pose: 'bless',
          expression: 'calm',
          frame,
          rimColor: '#fef08a',
        });
        drawPixelCharacter(ctx, 'pedro', {
          x: boatX - 18,
          y: boatY - 11,
          scale: 1.1,
          expression: 'happy',
          frame,
        });
      } else {
        const stepIn = Math.min(54, Math.floor(phaseTicks * 0.45));
        const jx = phase === 0 ? 372 - stepIn : 318;
        drawPixelDisc(ctx, jx, 186, 48, 'rgba(254, 240, 138, 0.24)');
        drawPixelCharacter(ctx, 'jesus', {
          x: jx,
          y: 234,
          scale: 1.38,
          flip: true,
          pose: phase === 1 || stepIn >= 54 ? 'bless' : 'walk',
          expression: 'calm',
          frame,
          rimColor: '#fef9c3',
        });

        if (phase === 1) {
          const pedroWalkT = Math.min(1, phaseTicks / 40);
          const sinkT = Math.max(0, Math.min(1, (phaseTicks - 40) / 40));
          const liftT = Math.max(0, Math.min(1, (phaseTicks - 86) / 36));
          const pedroX = Math.round(192 + pedroWalkT * 58);
          const pedroY = Math.round(234 + (sinkT - liftT) * 12);
          const sinkingNow = sinkT > 0.15 && liftT < 0.7;

          drawPixelCharacter(ctx, 'pedro', {
            x: pedroX,
            y: pedroY,
            scale: 1.28,
            pose: pedroWalkT < 1 ? 'walk' : 'arms_up',
            expression: sinkingNow ? 'afraid' : liftT >= 0.7 ? 'calm' : 'surprised',
            frame,
          });
          const rippleW = 30 + Math.round(Math.sin(frame * 0.15) * 4);
          px(ctx, pedroX - Math.floor(rippleW / 2), 236, rippleW, 3, '#7dd3fc');
          if (sinkingNow) {
            px(ctx, pedroX - 18, 232, 5, 3, '#bae6fd');
            px(ctx, pedroX + 14, 232, 5, 3, '#bae6fd');
          }
        } else {
          drawPixelCharacter(ctx, 'pedro', {
            x: boatX + 42,
            y: boatY - 11,
            scale: 1.1,
            expression: 'surprised',
            frame,
          });
        }
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 3 — JESUS É PRESO NO JARDIM DE GETSÊMANI
    // =====================================================
    case 'part2_3': {
      drawBayerSky(ctx, [
        { h: 54, color: '#050814' },
        { h: 54, color: '#0d152b' },
        { h: 58, color: '#14223d' },
      ]);
      drawStarfield(ctx, frame, 68, 145);
      drawPixelDisc(ctx, 382, 38, 18, '#e2e8f0');
      drawPixelDisc(ctx, 382, 38, 26, 'rgba(226, 232, 240, 0.14)');

      // Garden slopes & gnarled Olive trees
      px(ctx, 0, 178, PIXEL_W, 92, '#16241f');
      px(ctx, 0, 210, PIXEL_W, 60, '#111c18');
      drawOrganicTree(ctx, 54, 206, 1.15, frame, 2);
      drawOrganicTree(ctx, 424, 202, 1.2, frame, 5);
      drawForegroundGrass(ctx, 268, frame, '#0c1411', '#21382f');

      // Floating moonlight fireflies
      for (let f = 0; f < 6; f++) {
        const fx = 90 + f * 62 + Math.round(Math.sin(frame * 0.04 + f) * 10);
        const fy = 152 + Math.round(Math.cos(frame * 0.05 + f * 2) * 14);
        px(ctx, fx, fy, 2, 2, 'rgba(190, 242, 100, 0.65)');
      }

      if (phase === 0) {
        // Close-up emotional framing of Jesus praying on garden stone!
        px(ctx, 184, 232, 68, 20, '#334155');
        px(ctx, 190, 230, 56, 6, '#475569');
        drawPixelDisc(ctx, 224, 202, 64, 'rgba(147, 197, 253, 0.2)');
        drawPixelCharacter(ctx, 'jesus', {
          x: 224,
          y: 262,
          scale: 1.56,
          pose: 'pray',
          expression: 'calm',
          frame,
          rimColor: '#93c5fd',
        });
      } else {
        drawPixelCharacter(ctx, 'pedro', { x: 64, y: 254, scale: 1.26, expression: 'sad', frame });
        drawPixelCharacter(ctx, 'discipulo', {
          x: 118,
          y: 258,
          scale: 1.26,
          expression: 'sad',
          frame: frame + 8,
          tintVariant: 1,
        });
        drawPixelCharacter(ctx, 'jesus', {
          x: 204,
          y: 254,
          scale: 1.38,
          pose: 'idle',
          expression: 'calm',
          frame,
          rimColor: '#93c5fd',
        });
        drawPixelCharacter(ctx, 'judas', {
          x: 270,
          y: 254,
          scale: 1.32,
          flip: true,
          expression: 'solemn',
          frame,
        });
        drawPixelCharacter(ctx, 'soldado', {
          x: 334,
          y: 256,
          scale: 1.32,
          flip: true,
          frame,
          rimColor: '#fb923c',
        });
        drawPixelCharacter(ctx, 'soldado', {
          x: 392,
          y: 258,
          scale: 1.32,
          flip: true,
          frame: frame + 8,
        });
        const torchFlick = Math.floor(frame / 9) % 2;
        drawPixelDisc(ctx, 356, 174, 24, 'rgba(249, 115, 22, 0.22)');
        px(ctx, 353, 172 - torchFlick, 6, 8 + torchFlick, '#f97316');
        px(ctx, 355, 168 - torchFlick, 3, 5, '#fef08a');
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 4 — JESUS DIANTE DE PILATOS (PRETORIUM ROMANO)
    // =====================================================
    case 'part2_4': {
      drawBayerSky(ctx, [
        { h: 36, color: '#3b4f6e' },
        { h: 42, color: '#64748b' },
        { h: 42, color: '#94a3b8' },
      ]);
      // Marble Praetorium colonnade & crimson imperial banners
      px(ctx, 0, 74, PIXEL_W, 118, '#cbd5e1');
      px(ctx, 0, 62, PIXEL_W, 14, '#94a3b8');
      [34, 134, 326, 422].forEach((cx) => {
        px(ctx, cx - 2, 48, 28, 6, '#e2e8f0');
        px(ctx, cx, 54, 24, 138, '#f1f5f9');
        px(ctx, cx + 17, 54, 7, 138, '#94a3b8');
      });
      // Crimson Roman banners
      px(ctx, 84, 78, 22, 48, '#991b1b');
      px(ctx, 86, 82, 18, 36, '#dc2626');
      px(ctx, 90, 90, 10, 10, '#facc15');
      // Stone steps dais
      px(ctx, 20, 180, 232, 18, '#94a3b8');
      px(ctx, 24, 180, 224, 4, '#e2e8f0');
      drawCobbleStreet(ctx, 198, '#64748b', '#475569', '#76879e');

      px(ctx, 56, 152, 40, 28, '#7f1d1d');
      drawPixelCharacter(ctx, 'pilatos', {
        x: 78,
        y: 184,
        scale: 1.28,
        expression: 'solemn',
        speaking: phase === 0 ? isSpeaking : false,
        frame,
      });

      drawPixelCharacter(ctx, 'jesus', {
        x: 162,
        y: 236,
        scale: 1.36,
        expression: 'calm',
        frame,
      });

      drawPixelCharacter(ctx, 'barrabas', {
        x: 226,
        y: 242,
        scale: 1.3,
        flip: true,
        expression: 'solemn',
        frame,
      });

      const crowdJump = phase === 1 ? (frame % 18 < 9 ? -4 : 0) : 0;
      [304, 348, 392, 434].forEach((cx, idx) => {
        drawPixelCharacter(ctx, 'povo', {
          x: cx,
          y: 256 + (idx % 2) * 4 + crowdJump,
          scale: 1.28,
          flip: true,
          pose: phase === 1 ? 'arms_up' : 'idle',
          expression: 'surprised',
          frame: frame + idx * 6,
          tintVariant: idx,
        });
      });

      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 18, false);
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 5 — CALVÁRIO & VÉU DO TEMPLO
    // =====================================================
    case 'part2_5': {
      if (phase === 1) {
        const shakeX = phaseTicks < 56 ? ((frame % 6 < 3 ? -1 : 1) * 3) : 0;
        ctx.save();
        ctx.translate(shakeX, 0);
        px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#14111c');
        // Fluted Sanctuary Pillars & Golden Menorah Lampstands
        px(ctx, 42, 22, 34, 228, '#44403c');
        px(ctx, 404, 22, 34, 228, '#44403c');
        px(ctx, 42, 18, 396, 18, '#78350f');
        px(ctx, 84, 198, 12, 40, '#ca8a04');
        px(ctx, 384, 198, 12, 40, '#ca8a04');
        drawPixelDisc(ctx, 90, 190, 16, 'rgba(250, 204, 21, 0.25)');
        drawPixelDisc(ctx, 390, 190, 16, 'rgba(250, 204, 21, 0.25)');

        const splitGap = Math.min(48, 4 + Math.floor(phaseTicks * 0.48));
        px(ctx, 84, 36, 156 - splitGap, 194, '#7f1d1d');
        px(ctx, 240 + splitGap, 36, 156 - splitGap, 194, '#7f1d1d');
        px(ctx, 232 - splitGap, 36, 6, 194, '#facc15');
        px(ctx, 242 + splitGap, 36, 6, 194, '#facc15');
        ctx.fillStyle = 'rgba(254, 240, 138, 0.38)';
        ctx.fillRect(240 - splitGap, 36, splitGap * 2, 194);
        ctx.restore();
        break;
      }

      drawBayerSky(ctx, [
        { h: 39, color: '#0f0d1a' },
        { h: 45, color: '#1f1933' },
        { h: 48, color: '#3b2442' },
        { h: 48, color: '#5e3447' },
      ]);
      drawDitherClouds(ctx, frame, '#4a3252', '#261a2e', 0, PIXEL_W, 44);

      // Rocky Golgotha ridge & distant Jerusalem walls silhouette
      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 170 + Math.abs(x - 240) * 0.14;
        px(ctx, x, yHill, 3, PIXEL_H - yHill, '#120e1a');
      }
      drawCross(ctx, 136, 188, 54, '#64748b', '#09070d');
      drawCross(ctx, 344, 188, 54, '#64748b', '#09070d');
      drawPixelDisc(ctx, 240, 120, 48, 'rgba(250, 204, 21, 0.14)');
      drawCross(ctx, 240, 176, 92, '#fde047', '#09070d');

      drawPixelCharacter(ctx, 'maria', { x: 86, y: 256, scale: 1.36, expression: 'sad', frame });
      drawPixelCharacter(ctx, 'maria_madalena', {
        x: 144,
        y: 258,
        scale: 1.34,
        expression: 'sad',
        frame: frame + 8,
      });
      drawPixelCharacter(ctx, 'centuriao', {
        x: 378,
        y: 256,
        scale: phase === 2 ? 1.48 : 1.36,
        flip: true,
        expression: 'solemn',
        speaking: phase === 2 ? isSpeaking : false,
        frame,
      });
      break;
    }

    // =====================================================
    // PARTE 2 CENA 6 — TRÊS DIAS NO TÚMULO (TRANSIÇÃO SUAVE DIA/NOITE)
    // =====================================================
    case 'part2_6': {
      const cycle = phase === 1 ? frame * 0.038 : 0;
      const dayFactor = phase === 1 ? 0.5 - 0.5 * Math.cos(cycle) : 0;

      const skyTop = lerpHexColor('#060916', '#2563eb', dayFactor);
      const skyMid = lerpHexColor('#0f172e', '#60a5fa', dayFactor);
      const skyBot = lerpHexColor('#1b2645', '#fde68a', dayFactor);

      drawBayerSky(ctx, [
        { h: 48, color: skyTop },
        { h: 48, color: skyMid },
        { h: 54, color: skyBot },
      ]);

      if (dayFactor < 0.45) {
        drawStarfield(ctx, frame, Math.round(58 * (1 - dayFactor * 2)), 145);
      }
      if (dayFactor < 0.6) {
        const moonY = Math.round(44 + dayFactor * 95);
        const moonX = Math.round(92 + Math.sin(cycle * 0.5) * 38);
        drawPixelDisc(ctx, moonX, moonY, 12, '#e2e8f0');
      }
      if (dayFactor > 0.3) {
        const sunY = Math.round(132 - dayFactor * 88);
        const sunX = Math.round(330 + Math.cos(cycle * 0.5) * 42);
        drawPixelDisc(ctx, sunX, sunY, 16, '#fef08a');
      }

      const groundCol = lerpHexColor('#1a202c', '#2f4534', dayFactor);
      px(ctx, 0, 176, PIXEL_W, 94, groundCol);
      drawOrganicTree(ctx, 56, 198, 0.9, frame, 4);
      drawStoneTomb(ctx, 272, 242, 0, 0);
      drawForegroundGrass(ctx, 268, frame, '#11161f', groundCol);

      drawPixelCharacter(ctx, 'morte', {
        x: 132,
        y: 254,
        scale: 1.36,
        pose: 'idle',
        frame,
      });
      break;
    }

    // =====================================================
    // PARTE 2 CENA 7 — JESUS RESSUSCITA!
    // =====================================================
    case 'part2_7': {
      const openAmt = phase === 0 ? Math.min(1, phaseTicks / 95) : 1;
      drawBayerSky(ctx, [
        { h: 36, color: '#3b82f6' },
        { h: 39, color: '#93c5fd' },
        { h: 45, color: '#fef08a' },
        { h: 48, color: '#fde047' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#fef9c3', 0, PIXEL_W, 52);

      px(ctx, 0, 174, PIXEL_W, 96, '#365336');
      drawOrganicTree(ctx, 424, 198, 0.95, frame, 5);
      drawStoneTomb(ctx, 256, 242, openAmt, 0.95);
      drawForegroundGrass(ctx, 268, frame, '#223b24', '#4d7c4f');

      ctx.fillStyle = 'rgba(254, 249, 195, 0.22)';
      ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);

      const deathX =
        phase === 0
          ? 138 - Math.min(26, Math.floor(phaseTicks * 0.28))
          : Math.max(-65, 112 - Math.floor(phaseTicks * 1.45));

      if (deathX > -60) {
        drawPixelCharacter(ctx, 'morte', {
          x: deathX,
          y: 254,
          scale: 1.34,
          flip: phase >= 1,
          pose: 'fear',
          expression: 'afraid',
          frame,
        });
      }

      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 18, true);
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 8 — MARIA ENCONTRA O TÚMULO VAZIO
    // =====================================================
    case 'part2_8': {
      drawBayerSky(ctx, [
        { h: 42, color: '#5899cf' },
        { h: 45, color: '#9ac7eb' },
        { h: 48, color: '#fde68a' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#fde68a', 0, PIXEL_W, 54);
      px(ctx, 0, 174, PIXEL_W, 96, '#2d6a40');
      drawOrganicTree(ctx, 56, 198, 1.0, frame, 4);
      for (let i = 0; i < 14; i++) {
        const fx = 28 + i * 32;
        px(ctx, fx, 234 + (i % 2) * 8, 3, 3, i % 2 === 0 ? '#f43f5e' : '#fef08a');
      }
      drawForegroundGrass(ctx, 268, frame, '#1b472b', '#419459');

      if (phase === 3) {
        drawCobbleStreet(ctx, 206, '#b08968', '#8a694e', '#c49d7d');
        const runProgress = Math.min(1, phaseTicks / 72);
        const runX = Math.round(78 + runProgress * 226);
        const arrived = runProgress >= 0.96;

        drawPixelCharacter(ctx, 'maria_madalena', {
          x: runX,
          y: 256,
          scale: 1.38,
          pose: arrived ? 'arms_up' : 'run',
          expression: 'happy',
          speaking: arrived ? isSpeaking : false,
          frame,
          rimColor: '#fef08a',
        });

        drawPixelCharacter(ctx, 'pedro', {
          x: 374,
          y: 256,
          scale: 1.34,
          flip: true,
          pose: arrived ? 'arms_up' : 'idle',
          expression: arrived ? 'happy' : 'surprised',
          frame: frame + 4,
          rimColor: '#fef08a',
        });

        drawPixelCharacter(ctx, 'discipulo', {
          x: 424,
          y: 258,
          scale: 1.3,
          flip: true,
          pose: arrived ? 'arms_up' : 'idle',
          expression: arrived ? 'happy' : 'surprised',
          frame: frame + 10,
          tintVariant: 1,
        });
        break;
      }

      drawStoneTomb(ctx, 344, 240, 1, 0.65);

      if (phase === 0) {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 204,
          y: 256,
          scale: 1.48,
          pose: 'kneel',
          expression: 'sad',
          frame,
        });
      } else if (phase === 1) {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 168,
          y: 258,
          scale: 1.48,
          expression: 'surprised',
          frame,
        });
        drawPixelCharacter(ctx, 'gabriel', {
          x: 312,
          y: 256,
          scale: 1.5,
          flip: true,
          pose: 'bless',
          speaking: isSpeaking,
          frame,
          rimColor: '#ffffff',
        });
      } else {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 158,
          y: 258,
          scale: 1.48,
          pose: 'arms_up',
          expression: 'happy',
          frame,
          rimColor: '#fef08a',
        });
        drawPixelDisc(ctx, 278, 198, 56, 'rgba(254, 240, 138, 0.25)');
        drawPixelCharacter(ctx, 'jesus', {
          x: 278,
          y: 258,
          scale: 1.54,
          flip: true,
          pose: 'bless',
          expression: 'happy',
          speaking: isSpeaking,
          frame,
          rimColor: '#fef9c3',
        });
      }
      break;
    }

    default:
      break;
  }

  drawPixelCinematicCorners(ctx);
}
