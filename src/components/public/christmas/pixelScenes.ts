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
  const drift = (frame * 0.16) % (maxX - minX + 160);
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
    const twinkle = Math.floor((frame + i * 11) / 14) % 4;
    if (i % 13 === 0) {
      // Tiny diamond sparkle star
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
  const pulse = Math.sin(frame * 0.1) * 1.5;
  const vLen = Math.round((36 + pulse) * scale);
  const hLen = Math.round((24 + pulse) * scale);

  // Soft pixel radial aura
  ctx.fillStyle = 'rgba(254, 240, 138, 0.08)';
  drawPixelDisc(ctx, cx, cy, Math.round(24 * scale), 'rgba(254, 240, 138, 0.09)');
  drawPixelDisc(ctx, cx, cy, Math.round(14 * scale), 'rgba(254, 240, 138, 0.16)');
  drawPixelDisc(ctx, cx, cy, Math.round(7 * scale), 'rgba(254, 249, 195, 0.34)');

  // Tapered vertical & horizontal needles (exact Bethlehem Star silhouette)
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
  // Diagonal spark rays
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
  const sway = Math.round(Math.sin(frame * 0.06 + x) * 1);
  // Slightly curved segmented trunk
  for (let i = 0; i < h; i += 3) {
    const curve = Math.round(Math.sin((i / h) * 1.4) * 3);
    px(ctx, x + curve, y - i, 3, 3, i % 6 === 0 ? '#4a3121' : '#352216');
  }
  const topX = x + 3 + sway;
  const topY = y - h;
  const fronds = [
    [-12, -3],
    [-9, -7],
    [10, -4],
    [8, -7],
    [-2, -9],
  ];
  fronds.forEach(([fx, fy]) => {
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const pxX = topX + Math.round((fx * s) / steps);
      const pxY = topY + Math.round((fy * s) / steps) + Math.floor((s * s) * 0.14);
      px(ctx, pxX - 1, pxY - 1, 3, 2, '#1f422b');
      px(ctx, pxX, pxY - 1, 2, 1, '#397349');
    }
  });
}

function drawOrganicTree(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, frame: number, seed = 1) {
  const sway = Math.round(Math.sin(frame * 0.05 + seed) * 1);
  const trunkH = Math.round(52 * scale);
  const trunkW = Math.max(4, Math.round(8 * scale));

  // Textured trunk + roots with dark outline
  px(ctx, x - Math.floor(trunkW / 2) - 1, y - trunkH, trunkW + 2, trunkH, '#1b110c');
  px(ctx, x - Math.floor(trunkW / 2), y - trunkH, trunkW, trunkH, '#4f311d');
  px(ctx, x - Math.floor(trunkW / 2) + 1, y - trunkH, Math.max(2, Math.floor(trunkW * 0.4)), trunkH, '#70472b');
  px(ctx, x - trunkW - 1, y - 4, trunkW * 2 + 2, 4, '#3a2214');

  // Overlapping rounded pixel canopy clusters (with dark outline + 3 leaf shades!)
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

function drawSheep(ctx: CanvasRenderingContext2D, x: number, y: number, flip: boolean, frame: number, phaseShift = 0) {
  const hop = Math.floor((frame + phaseShift) / 18) % 2 === 0 ? 0 : -1;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + hop));
  ctx.scale(flip ? -1 : 1, 1);

  // Legs with dark outline
  [-8, -3, 3, 8].forEach((lx) => {
    px(ctx, lx - 1, -6, 4, 6, '#1a1521');
    px(ctx, lx, -6, 2, 5, '#332b3d');
  });

  // Woolly outlined body (cluster of overlapping outlined discs!)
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

  // Cute outlined face + drooping ear
  drawPixelDisc(ctx, 11, -13, 5, '#1e1826');
  drawPixelDisc(ctx, 11, -13, 4, '#e2d2c3');
  px(ctx, 7, -14, 3, 4, '#b89f8d'); // ear
  px(ctx, 12, -14, 2, 2, '#1e1826'); // eye
  px(ctx, 14, -12, 2, 2, '#c2998a'); // snout
  ctx.restore();
}

function drawBethlehemTown(ctx: CanvasRenderingContext2D, baseY: number, frame: number) {
  // Far misty mountain ridge
  for (let x = 0; x < PIXEL_W; x += 2) {
    const farH = Math.floor(38 + Math.sin(x * 0.016 + 0.9) * 14 + Math.cos(x * 0.04) * 5);
    px(ctx, x, baseY - farH, 2, farH, '#2c416b');
  }
  // Midground indigo ridge
  for (let x = 0; x < PIXEL_W; x += 2) {
    const midH = Math.floor(24 + Math.sin(x * 0.025) * 10);
    px(ctx, x, baseY - midH, 2, midH, '#213052');
  }

  // Tiered sandstone houses with parapets, domes, palm trees & warm lit windows (matching reference village!)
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
    // Lower foreground village row
    { x: 264, y: baseY + 12, w: 36, h: 28, wall: '#6c7c96', shade: '#4a576b', dome: false },
    { x: 304, y: baseY + 10, w: 44, h: 32, wall: '#7888a3', shade: '#526075', dome: false },
    { x: 354, y: baseY + 12, w: 40, h: 30, wall: '#64748f', shade: '#445066', dome: false },
    { x: 402, y: baseY + 14, w: 48, h: 34, wall: '#72829c', shade: '#4d5a70', dome: true },
    { x: 448, y: baseY + 12, w: 32, h: 30, wall: '#5b6c87', shade: '#3d495e', dome: false },
  ];

  houses.forEach((h, idx) => {
    // Dark outline around stone building
    px(ctx, h.x - 1, h.y - h.h - 1, h.w + 2, h.h + 2, '#171c2e');
    px(ctx, h.x, h.y - h.h, h.w, h.h, h.wall);
    px(ctx, h.x + h.w - 8, h.y - h.h, 8, h.h, h.shade);
    // Roof parapet rim
    px(ctx, h.x - 1, h.y - h.h, h.w + 2, 3, '#8f9eb8');
    if (h.dome) {
      drawPixelDisc(ctx, h.x + Math.floor(h.w * 0.42), h.y - h.h - 1, Math.floor(h.w * 0.24) + 1, '#171c2e');
      drawPixelDisc(ctx, h.x + Math.floor(h.w * 0.42), h.y - h.h - 1, Math.floor(h.w * 0.24), '#3d4d6b');
    }
    const flicker = (Math.floor(frame / 20) + idx) % 3 === 0 ? '#fef08a' : '#fbbf24';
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
  // Soft golden floor light spill on sandy ground
  drawPixelDisc(ctx, sx + 48, sy + 52, 58, 'rgba(254, 240, 138, 0.14)');
  drawPixelDisc(ctx, sx + 48, sy + 48, 36, 'rgba(250, 204, 21, 0.24)');

  // Dark interior recess
  px(ctx, sx + 8, sy + 16, 80, 48, '#26170f');
  drawPixelDisc(ctx, sx + 48, sy + 42, 32, 'rgba(254, 240, 138, 0.28)');
  drawPixelDisc(ctx, sx + 48, sy + 44, 18, 'rgba(254, 249, 195, 0.42)');

  // Pitched thatch & timber roof with dark pixel outlines
  for (let row = 0; row < 20; row++) {
    const rw = 20 + row * 4.4;
    const rx = sx + 48 - rw / 2;
    const ry = sy - 4 + row;
    px(ctx, rx - 1, ry, rw + 2, 1, '#1c110a');
    px(ctx, rx, ry, rw, 1, row % 3 === 0 ? '#a8713e' : '#c2874e');
  }
  // Eave beam
  px(ctx, sx - 2, sy + 14, 100, 5, '#1c110a');
  px(ctx, sx, sy + 15, 96, 3, '#7a4b25');

  // Timber support posts with diagonal braces
  [sx + 8, sx + 82].forEach((postX) => {
    px(ctx, postX - 1, sy + 17, 8, 48, '#1c110a');
    px(ctx, postX, sy + 17, 6, 47, '#5c381c');
    px(ctx, postX + 1, sy + 17, 2, 47, '#80502a');
  });

  // Wooden trough manger with glowing golden hay!
  px(ctx, sx + 28, sy + 48, 40, 14, '#1c110a');
  px(ctx, sx + 30, sy + 49, 36, 11, '#784824');
  px(ctx, sx + 32, sy + 50, 32, 3, '#9c6234');
  // Cross legs
  px(ctx, sx + 32, sy + 59, 4, 6, '#4a2b13');
  px(ctx, sx + 60, sy + 59, 4, 6, '#4a2b13');
  // Individual golden hay pixels
  const shimmer = Math.floor(frame / 12) % 2;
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

  // Outlined rocky hillside tomb mound
  drawPixelDisc(ctx, cx, groundY - 12, 56, '#181c29');
  drawPixelDisc(ctx, cx, groundY - 12, 54, '#3e495e');
  drawPixelDisc(ctx, cx - 8, groundY - 18, 42, '#526078');
  drawPixelDisc(ctx, cx - 12, groundY - 24, 28, '#697994');

  // Dark arched doorway
  drawPixelDisc(ctx, cx, groundY - 22, 22, '#070912');
  px(ctx, cx - 22, groundY - 22, 44, 22, '#070912');

  if (glowAlpha > 0) {
    const innerCol = `rgba(254, 249, 195, ${Math.min(0.95, glowAlpha)})`;
    drawPixelDisc(ctx, cx, groundY - 18, 18, innerCol);
    px(ctx, cx - 18, groundY - 18, 36, 18, innerCol);
  }
  ctx.restore();

  if (glowAlpha > 0) {
    ctx.fillStyle = `rgba(250, 204, 21, ${Math.min(0.42, glowAlpha * 0.45)})`;
    ctx.beginPath();
    ctx.moveTo(cx - 18, groundY - 22);
    ctx.lineTo(cx + 18, groundY - 22);
    ctx.lineTo(cx + 96, groundY + 26);
    ctx.lineTo(cx - 96, groundY + 26);
    ctx.closePath();
    ctx.fill();
  }

  // Rolling circular carved millstone
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, PIXEL_W, groundY + 2);
  ctx.clip();
  const stoneX = Math.round(cx + openAmount * 46);
  drawPixelDisc(ctx, stoneX, groundY - 20, 22, '#181c29');
  drawPixelDisc(ctx, stoneX, groundY - 20, 20, '#64748b');
  drawPixelDisc(ctx, stoneX - 4, groundY - 24, 14, '#94a3b8');
  drawPixelDisc(ctx, stoneX + 5, groundY - 15, 9, '#475569');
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

      // Radiant Star of Bethlehem in upper-right sky
      drawBethlehemStar(ctx, 378, 54, frame, 1.35);

      // Distant hills & warm illuminated Bethlehem hillside town on right
      drawBethlehemTown(ctx, 168, frame);

      // Rolling sunlit-moonlit green hills
      for (let x = 0; x < PIXEL_W; x += 2) {
        const hillY = Math.floor(172 + Math.sin(x * 0.015) * 10 + Math.cos(x * 0.03) * 4);
        px(ctx, x, hillY, 2, PIXEL_H - hillY, '#2e5942');
      }
      // Foreground pasture & warm dirt path around stable
      px(ctx, 0, 204, PIXEL_W, 66, '#396b48');
      px(ctx, 0, 232, PIXEL_W, 38, '#284d34');
      px(ctx, 240, 214, 240, 38, '#b5925d');
      px(ctx, 260, 224, 220, 26, '#cca76e');

      // Lush organic olive/cypress tree on left
      drawOrganicTree(ctx, 42, 198, 1.32, frame, 1);

      // Wooden fence left & right
      drawWoodenFence(ctx, 0, 224, 206);
      drawWoodenFence(ctx, 412, 480, 228);

      // Glowing Wooden Stable & Manger on bottom-right
      drawGlowingStable(ctx, 326, 164, frame);

      // Woolly pixel sheep beside right fence
      drawSheep(ctx, 444, 238, true, frame, 3);

      // Large foreground 3/4-profile traveler admiring Bethlehem on bottom-left
      drawPixelCharacter(ctx, 'visitante_masc', {
        x: 78,
        y: 282,
        scale: 2.15,
        pose: 'idle',
        expression: 'calm',
        frame,
        rimColor: '#fef08a',
      });
      break;
    }

    // =====================================================
    // TELA FINAL — MONTAGEM SEQUENCIAL (NASCIMENTO -> MILAGRES -> CRUZ -> TÚMULO VAZIO)
    // =====================================================
    case 'thanks': {
      const montageIdx = Math.floor(frame / 55) % 4;
      if (montageIdx === 0) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part1_3', phase: 1, bannerText: undefined });
      } else if (montageIdx === 1) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_1', phase: 2, bannerText: undefined });
      } else if (montageIdx === 2) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_5', phase: 0, bannerText: undefined });
      } else {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_7', phase: 1, bannerText: undefined });
      }
      break;
    }

    // =====================================================
    // INTRO 1 — O PRINCÍPIO
    // =====================================================
    case 'intro_1': {
      const grow = Math.min(1, phaseTicks / 75);
      px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#020308');

      if (phase === 0) {
        if (phaseTicks > 6) {
          drawStarfield(ctx, frame, Math.min(58, Math.floor((phaseTicks - 6) * 0.9)), 260);
        }
        const radius = Math.floor(10 + grow * 76);
        const cx = 240 + Math.round(Math.sin(frame * 0.03) * 5);
        const cy = 112;
        drawPixelDisc(ctx, cx, cy, radius, 'rgba(250, 204, 21, 0.14)');
        drawPixelDisc(ctx, cx, cy, Math.floor(radius * 0.56), 'rgba(254, 249, 195, 0.30)');
        drawPixelDisc(ctx, cx, cy, 8, '#ffffff');
      } else {
        const camX = (frame * 0.4) % 90;
        drawDitherClouds(ctx, frame * 0.4, 'rgba(139, 92, 246, 0.25)', 'rgba(236, 72, 153, 0.15)', 0, PIXEL_W, 64);
        drawDitherClouds(ctx, frame * 0.2 + 90, 'rgba(56, 189, 248, 0.20)', 'rgba(99, 102, 241, 0.14)', 0, PIXEL_W, 130);
        drawStarfield(ctx, frame, 120, 250);

        // Spiral Galaxy cluster
        const gx = Math.round(355 - camX * 0.25);
        const gy = 82;
        for (let a = 0; a < 36; a++) {
          const ang = a * 0.42 + frame * 0.025;
          const dist = 3 + a * 1.45;
          px(
            ctx,
            gx + Math.cos(ang) * dist,
            gy + Math.sin(ang) * dist * 0.55,
            2,
            2,
            a < 12 ? '#fef08a' : '#c084fc'
          );
        }

        // Shaded Ringed Pixel Planet
        const p1x = Math.round(115 - camX * 0.18);
        drawPixelDisc(ctx, p1x, 82, 20, '#0f172a');
        drawPixelDisc(ctx, p1x, 82, 18, '#1d4ed8');
        drawPixelDisc(ctx, p1x - 4, 78, 12, '#38bdf8');
        drawPixelDisc(ctx, p1x - 7, 74, 5, '#bae6fd');
        px(ctx, p1x - 30, 81, 60, 4, '#fde047');

        // Crimson Moon
        const p2x = Math.round(256 - camX * 0.12);
        drawPixelDisc(ctx, p2x, 158, 13, '#0f172a');
        drawPixelDisc(ctx, p2x, 158, 12, '#c2410c');
        drawPixelDisc(ctx, p2x - 3, 155, 6, '#fb923c');

        drawBethlehemStar(ctx, 240, 84, frame, 1.35);
      }
      break;
    }

    // =====================================================
    // INTRO 2 — JARDIM DO ÉDEN
    // =====================================================
    case 'intro_2': {
      drawBayerSky(ctx, [
        { h: 42, color: '#5899cf' },
        { h: 45, color: '#8abce0' },
        { h: 48, color: '#d7cde3' },
        { h: 36, color: '#f5dfc8' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#e9d8e4', 0, PIXEL_W, 56);
      drawPixelDisc(ctx, 385, 38, 14, '#fef08a');

      for (let x = 0; x < PIXEL_W; x += 3) {
        const mh = Math.floor(42 + Math.sin(x * 0.018) * 14);
        px(ctx, x, 170 - mh, 3, mh, '#6b8c82');
      }

      px(ctx, 0, 170, PIXEL_W, 100, '#2e7545');
      px(ctx, 0, 192, PIXEL_W, 78, '#388c52');

      // Winding sparkling river
      for (let y = 196; y < 270; y += 2) {
        const rx = 295 + Math.floor(Math.sin(y * 0.12) * 20);
        const rw = 42 + (y - 196) * 1.0;
        px(ctx, rx, y, rw, 2, '#0284c7');
        if ((y + Math.floor(frame / 4)) % 8 === 0) {
          px(ctx, rx + 8, y, 12, 1, '#bae6fd');
        }
      }

      const treeScale = phase === 0 ? Math.min(1, 0.45 + phaseTicks / 65) : 1;
      drawOrganicTree(ctx, 56, 206, 0.95 * treeScale, frame, 1);
      drawOrganicTree(ctx, 124, 194, 1.05 * treeScale, frame, 2);
      drawOrganicTree(ctx, 418, 200, 1.0 * treeScale, frame, 3);

      // Wildflowers
      for (let i = 0; i < 18; i++) {
        const fx = 22 + i * 26;
        const fy = 226 + (i % 3) * 11;
        if (fx < 268 || fx > 375) {
          px(ctx, fx, fy, 3, 3, i % 2 === 0 ? '#f43f5e' : '#facc15');
        }
      }

      drawSheep(ctx, 378, 228, true, frame, 4);
      const birdX = ((frame * 1.1) % 520) - 20;
      const birdFlap = Math.floor(frame / 8) % 2 === 0 ? -3 : 2;
      px(ctx, birdX, 78, 6, 2, '#ffffff');
      px(ctx, birdX - 3, 78 + birdFlap, 4, 2, '#f8fafc');
      px(ctx, birdX + 4, 78 + birdFlap, 4, 2, '#f8fafc');

      const walkX = phase === 1 ? Math.min(185, 125 + Math.floor(phaseTicks * 0.4)) : 125;
      drawPixelCharacter(ctx, 'adao', {
        x: walkX,
        y: 244,
        scale: 1.38,
        pose: phase === 1 && walkX < 185 ? 'walk' : 'idle',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });
      drawPixelCharacter(ctx, 'eva', {
        x: walkX + 52,
        y: 248,
        scale: 1.35,
        flip: true,
        pose: phase === 1 && walkX < 185 ? 'walk' : 'idle',
        expression: 'happy',
        frame: frame + 5,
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
        const pulse = 0.22 + 0.1 * Math.sin(frame * 0.1);
        drawPixelDisc(ctx, 240, 82, 48, `rgba(250, 204, 21, ${pulse})`);
        drawCross(ctx, 240, 126, 72, '#fef08a', '#1c1917');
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
      drawStarfield(ctx, frame, 40, 110);

      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 142 + Math.abs(x - 240) * 0.12;
        px(ctx, x, yHill, 3, PIXEL_H - yHill, '#1e192b');
      }
      drawCross(ctx, 240, 145, 58, '#fef08a', '#0f0a14');

      px(ctx, 0, 190, PIXEL_W, 80, '#242030');
      const openAmt = Math.min(1, phaseTicks / 75);
      drawStoneTomb(ctx, 240, 246, openAmt, openAmt * 0.95);
      break;
    }

    // =====================================================
    // PARTE 1 CENA 1 — O ANJO VISITA MARIA (ESTILO UNTIL THEN)
    // =====================================================
    case 'part1_1': {
      px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#786942');
      px(ctx, 0, 0, 62, PIXEL_H, '#54482c');
      px(ctx, PIXEL_W - 62, 0, 62, PIXEL_H, '#54482c');
      px(ctx, 0, 0, PIXEL_W, 20, '#3d341f');
      px(ctx, 0, 228, PIXEL_W, 42, '#4a3d27');

      // Large Until Then-style window frame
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

      // Misty blue-grey rooftops outside window
      px(ctx, 86, 142, 72, 48, '#829bb0');
      px(ctx, 164, 132, 92, 58, '#96aebf');
      px(ctx, 272, 138, 122, 52, '#7c94a8');
      px(ctx, 188, 118, 42, 18, '#a9becc');
      // Blinds
      px(ctx, 86, 26, 308, 18, '#5c5033');
      px(ctx, 86, 32, 308, 3, '#7d6f49');
      px(ctx, 86, 38, 308, 3, '#423924');

      // Foreground table & flower vase
      px(ctx, 135, 240, 210, 30, '#697a8c');
      px(ctx, 140, 240, 200, 4, '#9fb1c4');
      px(ctx, 230, 210, 20, 32, '#1f2937');
      px(ctx, 232, 212, 16, 28, '#6b7280');
      px(ctx, 234, 214, 5, 24, '#94a3b8');
      px(ctx, 239, 195, 3, 15, '#3f6212');
      drawPixelDisc(ctx, 240, 190, 6, '#3b5998');

      // Large Angel Gabriel on right
      const angelAlpha = phase === 5 ? Math.max(0, 1 - phaseTicks / 45) : 1;
      if (angelAlpha > 0.05) {
        drawPixelDisc(ctx, 362, 165, 64, `rgba(254, 249, 195, ${0.18 * angelAlpha})`);
        ctx.save();
        ctx.globalAlpha = angelAlpha;
        drawPixelCharacter(ctx, 'gabriel', {
          x: 360,
          y: 266,
          scale: 2.05,
          flip: true,
          pose: phase === 1 || phase === 3 ? 'bless' : 'idle',
          expression: 'calm',
          speaking: phase === 1 || phase === 3 ? isSpeaking : false,
          frame,
          rimColor: '#fef9c3',
        });
        ctx.restore();
      }

      // Large Maria on left
      drawPixelCharacter(ctx, 'maria', {
        x: 124,
        y: 266,
        scale: 2.05,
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
        66
      );
      drawStarfield(ctx, frame, 78, 160);
      drawBethlehemStar(ctx, 240, 42, frame, goldenMode ? 1.3 : 0.95);

      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 170 + Math.sin(x * 0.017) * 9;
        px(ctx, x, yHill, 3, PIXEL_H - yHill, goldenMode ? '#2f452d' : '#162922');
      }
      px(ctx, 0, 192, PIXEL_W, 78, goldenMode ? '#3b5933' : '#1b3326');

      // Campfire
      const fireFlicker = Math.floor(frame / 6) % 2;
      drawPixelDisc(ctx, 195, 232, 26, 'rgba(249, 115, 22, 0.20)');
      px(ctx, 186, 237, 18, 4, '#5c3c24');
      px(ctx, 189, 224 - fireFlicker * 2, 12, 13 + fireFlicker * 2, '#f97316');
      px(ctx, 192, 228 - fireFlicker, 6, 8, '#fef08a');

      const sheepWalk = Math.sin(frame * 0.03) * 18;
      drawSheep(ctx, 66 + sheepWalk, 238, sheepWalk < 0, frame, 0);
      drawSheep(ctx, 398 + sheepWalk * 0.5, 240, true, frame, 12);

      const shepherdPose = phase === 1 ? 'fear' : phase >= 3 ? 'arms_up' : 'idle';
      const shepherdExpr = phase === 1 ? 'afraid' : phase >= 3 ? 'happy' : 'calm';
      drawPixelCharacter(ctx, 'pastor', {
        x: 138,
        y: 244,
        scale: 1.42,
        pose: shepherdPose,
        expression: shepherdExpr,
        frame,
        tintVariant: 0,
        rimColor: goldenMode ? '#fef08a' : '#f97316',
      });
      drawPixelCharacter(ctx, 'pastor', {
        x: 248,
        y: 246,
        scale: 1.42,
        flip: true,
        pose: shepherdPose,
        expression: shepherdExpr,
        frame: frame + 4,
        tintVariant: 1,
        rimColor: goldenMode ? '#fef08a' : '#f97316',
      });

      if (phase >= 1) {
        drawPixelDisc(ctx, 352, 135, 58, 'rgba(254, 240, 138, 0.24)');
        drawPixelCharacter(ctx, 'gabriel', {
          x: 352,
          y: 184,
          scale: 1.5,
          flip: true,
          pose: 'bless',
          speaking: phase === 2 ? isSpeaking : false,
          frame,
          rimColor: '#ffffff',
        });
      }

      if (phase >= 3) {
        [88, 162, 418].forEach((ax, idx) => {
          drawPixelCharacter(ctx, 'gabriel', {
            x: ax,
            y: 128 + (idx % 2) * 12,
            scale: 0.98,
            flip: ax > 240,
            pose: 'arms_up',
            frame: frame + idx * 7,
          });
        });
      }

      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 16, true);
      }
      break;
    }

    // =====================================================
    // PARTE 1 CENA 3 — JESUS NASCE EM BELÉM
    // =====================================================
    case 'part1_3': {
      drawBayerSky(ctx, [
        { h: 42, color: '#070b1a' },
        { h: 48, color: '#101a38' },
        { h: 48, color: '#1c2c57' },
      ]);
      drawStarfield(ctx, frame, 68, 135);
      drawBethlehemStar(ctx, 240, 34, frame, 1.25);

      if (phase === 0) {
        drawBethlehemTown(ctx, 185, frame);
        px(ctx, 0, 186, PIXEL_W, 84, '#3f3d47');
        for (let x = 0; x < PIXEL_W; x += 22) {
          px(ctx, x, 206, 15, 6, '#52505c');
          px(ctx, x + 9, 230, 15, 6, '#52505c');
        }
        const marchX = 98 + Math.min(195, Math.floor(phaseTicks * 1.25));
        drawPixelCharacter(ctx, 'pastor', {
          x: marchX,
          y: 244,
          scale: 1.4,
          pose: 'walk',
          frame,
          rimColor: '#fde68a',
        });
        drawPixelCharacter(ctx, 'pastor', {
          x: marchX - 54,
          y: 248,
          scale: 1.4,
          pose: 'walk',
          frame: frame + 4,
          tintVariant: 1,
        });
        break;
      }

      if (phase === 2) {
        drawBethlehemTown(ctx, 180, frame);
        px(ctx, 0, 180, PIXEL_W, 90, '#403d47');
        drawPixelCharacter(ctx, 'pastor', {
          x: 132,
          y: 246,
          scale: 1.45,
          pose: 'arms_up',
          expression: 'happy',
          speaking: true,
          frame,
        });
        drawPixelCharacter(ctx, 'pastor', {
          x: 192,
          y: 248,
          scale: 1.4,
          pose: 'walk',
          expression: 'happy',
          frame: frame + 5,
          tintVariant: 1,
        });
        drawPixelCharacter(ctx, 'povo', {
          x: 294,
          y: 246,
          scale: 1.4,
          flip: true,
          expression: 'surprised',
          frame,
          tintVariant: 0,
        });
        drawPixelCharacter(ctx, 'povo', {
          x: 350,
          y: 248,
          scale: 1.4,
          flip: true,
          pose: 'arms_up',
          expression: 'happy',
          frame: frame + 3,
          tintVariant: 2,
        });
        break;
      }

      // Detailed glowing Stable interior + Manger + Maria + José + Pastores
      px(ctx, 0, 192, PIXEL_W, 78, '#29211c');
      px(ctx, 64, 78, 352, 12, '#5c3c24');
      px(ctx, 48, 90, 384, 9, '#452b18');
      px(ctx, 80, 99, 15, 130, '#4a2f1c');
      px(ctx, 384, 99, 15, 130, '#4a2f1c');
      px(ctx, 95, 99, 289, 102, '#1c1410');

      ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
      ctx.beginPath();
      ctx.moveTo(240, 36);
      ctx.lineTo(324, 228);
      ctx.lineTo(156, 228);
      ctx.closePath();
      ctx.fill();

      px(ctx, 210, 206, 60, 24, '#784824');
      px(ctx, 216, 200, 48, 9, '#eab308');
      drawPixelCharacter(ctx, 'jesus_bebe', { x: 240, y: 206, scale: 1.5, frame });

      drawSheep(ctx, 110, 240, false, frame, 0);
      drawSheep(ctx, 366, 238, true, frame, 8);

      drawPixelCharacter(ctx, 'maria', {
        x: 168,
        y: 242,
        scale: 1.55,
        pose: 'kneel',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });
      drawPixelCharacter(ctx, 'jose', {
        x: 310,
        y: 242,
        scale: 1.55,
        flip: true,
        pose: 'idle',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });

      if (phase >= 1) {
        drawPixelCharacter(ctx, 'pastor', {
          x: 62,
          y: 246,
          scale: 1.35,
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
    // PARTE 2 CENA 1 — JESUS INICIA SEU MINISTÉRIO
    // =====================================================
    case 'part2_1': {
      drawBayerSky(ctx, [
        { h: 42, color: '#5b9cd4' },
        { h: 45, color: '#9ac7eb' },
        { h: 48, color: '#f2dec9' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#e8d7e0', 0, PIXEL_W, 56);
      drawPixelPalmTree(ctx, 412, 188, 42, frame);

      // Sunlit Galilean sandstone buildings with archways & awnings
      const galHouses = [
        { x: 28, y: 108, w: 96, h: 82, c: '#dfd3be', s: '#b5a68e' },
        { x: 142, y: 96, w: 120, h: 94, c: '#d1c3ab', s: '#a89980' },
        { x: 334, y: 104, w: 108, h: 86, c: '#dfd3be', s: '#b5a68e' },
      ];
      galHouses.forEach((h) => {
        px(ctx, h.x - 1, h.y - 1, h.w + 2, h.h + 2, '#423629');
        px(ctx, h.x, h.y, h.w, h.h, h.c);
        px(ctx, h.x + h.w - 14, h.y, 14, h.h, h.s);
        px(ctx, h.x + 18, h.y + 42, 22, 48, '#5c4632');
        drawPixelDisc(ctx, h.x + 29, h.y + 42, 11, '#5c4632');
      });
      drawOrganicTree(ctx, 296, 192, 0.85, frame, 2);

      // Textured stone street
      px(ctx, 0, 190, PIXEL_W, 80, '#b09678');
      px(ctx, 0, 222, PIXEL_W, 48, '#947c60');

      if (phase === 1) {
        drawPixelDisc(ctx, 195, 196, 56, 'rgba(254, 240, 138, 0.22)');
        drawPixelCharacter(ctx, 'jesus', {
          x: 180,
          y: 244,
          scale: 1.55,
          pose: 'bless',
          expression: 'calm',
          frame,
          rimColor: '#fef9c3',
        });
        drawPixelCharacter(ctx, 'cego', {
          x: 248,
          y: 244,
          scale: 1.45,
          flip: true,
          expression: 'happy',
          pose: 'arms_up',
          frame,
        });
        drawPixelCharacter(ctx, 'coxo', {
          x: 338,
          y: 246,
          scale: 1.45,
          flip: true,
          pose: 'walk',
          expression: 'happy',
          frame,
        });
      } else if (phase === 2) {
        drawPixelCharacter(ctx, 'jesus', {
          x: 162,
          y: 244,
          scale: 1.6,
          pose: 'bless',
          expression: 'calm',
          speaking: isSpeaking,
          frame,
          rimColor: '#fef9c3',
        });
        drawPixelCharacter(ctx, 'pedro', { x: 96, y: 246, scale: 1.42, pose: 'idle', frame });
        [256, 308, 360, 412].forEach((cx, i) => {
          drawPixelCharacter(ctx, 'povo', {
            x: cx,
            y: 242 + (i % 2) * 6,
            scale: 1.4,
            flip: true,
            pose: i % 2 === 0 ? 'idle' : 'arms_up',
            expression: 'happy',
            frame: frame + i * 5,
            tintVariant: i,
          });
        });
      } else {
        const stepOffset = Math.min(54, Math.floor(phaseTicks * 0.5));
        drawPixelCharacter(ctx, 'jesus', {
          x: 206 + stepOffset,
          y: 244,
          scale: 1.55,
          pose: 'walk',
          frame,
          rimColor: '#fef9c3',
        });
        drawPixelCharacter(ctx, 'pedro', {
          x: 144 + stepOffset,
          y: 246,
          scale: 1.42,
          pose: 'walk',
          frame: frame + 4,
        });
        drawPixelCharacter(ctx, 'discipulo', {
          x: 86 + stepOffset,
          y: 248,
          scale: 1.42,
          pose: 'walk',
          frame: frame + 8,
          tintVariant: 1,
        });
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 2 — JESUS ANDA SOBRE AS ÁGUAS
    // =====================================================
    case 'part2_2': {
      drawBayerSky(ctx, [
        { h: 48, color: '#060918' },
        { h: 52, color: '#0f172a' },
        { h: 52, color: '#1e293b' },
      ]);
      drawStarfield(ctx, frame, 58, 140);
      drawPixelDisc(ctx, 390, 42, 16, '#e2e8f0');

      px(ctx, 0, 150, PIXEL_W, 120, '#0f3057');
      for (let y = 156; y < 270; y += 8) {
        const waveShift = Math.round(Math.sin(frame * 0.14 + y * 0.2) * (phase === 2 ? 3 : 9));
        px(ctx, 0, y, PIXEL_W, 4, y % 16 === 0 ? '#1e4e79' : '#143c64');
        px(ctx, 44 + waveShift, y, 36, 2, '#7dd3fc');
        px(ctx, 270 - waveShift, y + 3, 42, 2, '#93c5fd');
      }

      const boatRock = phase === 2 ? 0 : Math.round(Math.sin(frame * 0.12) * 3);
      const boatX = 132;
      const boatY = 212 + boatRock;
      // Detailed Wooden Boat with mast & billowing sail
      px(ctx, boatX - 66, boatY - 14, 132, 24, '#78350f');
      px(ctx, boatX - 54, boatY + 10, 108, 8, '#451a03');
      px(ctx, boatX - 3, boatY - 86, 5, 72, '#5c3c24');
      px(ctx, boatX + 2, boatY - 82, 34, 46, '#e2e8f0');

      drawPixelCharacter(ctx, 'discipulo', {
        x: boatX - 36,
        y: boatY - 10,
        scale: 1.15,
        expression: phase === 2 ? 'happy' : 'surprised',
        pose: phase === 0 ? 'fear' : 'idle',
        frame,
        tintVariant: 0,
      });
      drawPixelCharacter(ctx, 'discipulo', {
        x: boatX + 4,
        y: boatY - 10,
        scale: 1.15,
        expression: phase === 2 ? 'happy' : 'surprised',
        frame: frame + 6,
        tintVariant: 2,
      });

      if (phase === 2) {
        drawPixelCharacter(ctx, 'jesus', {
          x: boatX + 38,
          y: boatY - 10,
          scale: 1.28,
          flip: true,
          pose: 'bless',
          expression: 'calm',
          frame,
          rimColor: '#fef08a',
        });
        drawPixelCharacter(ctx, 'pedro', {
          x: boatX - 16,
          y: boatY - 10,
          scale: 1.2,
          expression: 'happy',
          frame,
        });
      } else {
        const jx = phase === 0 ? 364 - Math.min(54, Math.floor(phaseTicks * 0.6)) : 306;
        drawPixelDisc(ctx, jx, 182, 42, 'rgba(254, 240, 138, 0.22)');
        drawPixelCharacter(ctx, 'jesus', {
          x: jx,
          y: 222,
          scale: 1.5,
          flip: true,
          pose: phase === 1 ? 'bless' : 'walk',
          expression: 'calm',
          frame,
          rimColor: '#fef9c3',
        });

        if (phase === 1) {
          const sinkY = 228 + Math.round(Math.sin(frame * 0.2) * 3);
          drawPixelCharacter(ctx, 'pedro', {
            x: 238,
            y: sinkY,
            scale: 1.35,
            pose: 'arms_up',
            expression: 'afraid',
            frame,
          });
          px(ctx, 214, 222, 46, 4, '#38bdf8');
        } else {
          drawPixelCharacter(ctx, 'pedro', {
            x: boatX + 38,
            y: boatY - 10,
            scale: 1.2,
            expression: 'surprised',
            frame,
          });
        }
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 3 — JESUS É PRESO (GETSÊMANI)
    // =====================================================
    case 'part2_3': {
      drawBayerSky(ctx, [
        { h: 54, color: '#050814' },
        { h: 54, color: '#0d152b' },
        { h: 58, color: '#14223d' },
      ]);
      drawStarfield(ctx, frame, 64, 145);
      drawPixelDisc(ctx, 378, 38, 18, '#e2e8f0');
      px(ctx, 0, 180, PIXEL_W, 90, '#16241f');
      drawOrganicTree(ctx, 62, 204, 1.05, frame, 2);
      drawOrganicTree(ctx, 418, 200, 1.1, frame, 5);

      if (phase === 0) {
        drawPixelDisc(ctx, 210, 198, 52, 'rgba(147, 197, 253, 0.16)');
        drawPixelCharacter(ctx, 'jesus', {
          x: 210,
          y: 244,
          scale: 1.6,
          pose: 'pray',
          expression: 'calm',
          frame,
          rimColor: '#93c5fd',
        });
      } else {
        drawPixelCharacter(ctx, 'pedro', { x: 68, y: 240, scale: 1.38, expression: 'sad', frame });
        drawPixelCharacter(ctx, 'discipulo', {
          x: 118,
          y: 244,
          scale: 1.38,
          expression: 'sad',
          frame: frame + 4,
          tintVariant: 1,
        });
        drawPixelCharacter(ctx, 'jesus', {
          x: 204,
          y: 240,
          scale: 1.52,
          pose: 'idle',
          expression: 'calm',
          frame,
          rimColor: '#93c5fd',
        });
        drawPixelCharacter(ctx, 'judas', {
          x: 266,
          y: 240,
          scale: 1.42,
          flip: true,
          expression: 'solemn',
          frame,
        });
        drawPixelCharacter(ctx, 'soldado', {
          x: 326,
          y: 244,
          scale: 1.42,
          flip: true,
          frame,
          rimColor: '#fb923c',
        });
        drawPixelCharacter(ctx, 'soldado', {
          x: 378,
          y: 246,
          scale: 1.42,
          flip: true,
          frame: frame + 4,
        });
        px(ctx, 342, 176, 6, 8, '#f97316');
        px(ctx, 344, 172, 3, 5, '#fef08a');
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 4 — JESUS DIANTE DE PILATOS
    // =====================================================
    case 'part2_4': {
      drawBayerSky(ctx, [
        { h: 36, color: '#3b4f6e' },
        { h: 42, color: '#64748b' },
        { h: 42, color: '#94a3b8' },
      ]);
      px(ctx, 0, 80, PIXEL_W, 112, '#cbd5e1');
      [44, 144, 320, 414].forEach((cx) => {
        px(ctx, cx, 54, 22, 138, '#f1f5f9');
        px(ctx, cx + 16, 54, 6, 138, '#94a3b8');
      });
      px(ctx, 26, 182, 220, 18, '#94a3b8');
      px(ctx, 0, 200, PIXEL_W, 70, '#64748b');

      px(ctx, 60, 158, 36, 24, '#7f1d1d');
      drawPixelCharacter(ctx, 'pilatos', {
        x: 82,
        y: 186,
        scale: 1.38,
        expression: 'solemn',
        frame,
      });

      drawPixelCharacter(ctx, 'jesus', {
        x: 170,
        y: 220,
        scale: 1.48,
        expression: 'calm',
        frame,
      });

      drawPixelCharacter(ctx, 'barrabas', {
        x: 230,
        y: 226,
        scale: 1.4,
        flip: true,
        expression: 'solemn',
        frame,
      });

      const crowdJump = phase === 1 ? (frame % 10 < 5 ? -3 : 0) : 0;
      [304, 346, 388, 430].forEach((cx, idx) => {
        drawPixelCharacter(ctx, 'povo', {
          x: cx,
          y: 244 + (idx % 2) * 4 + crowdJump,
          scale: 1.38,
          flip: true,
          pose: phase === 1 ? 'arms_up' : 'idle',
          expression: 'surprised',
          frame: frame + idx * 3,
          tintVariant: idx,
        });
      });

      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 18, false);
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 5 — A CRUCIFICAÇÃO
    // =====================================================
    case 'part2_5': {
      if (phase === 1) {
        const shakeX = phaseTicks < 35 ? ((frame % 4 < 2 ? -1 : 1) * 3) : 0;
        ctx.save();
        ctx.translate(shakeX, 0);
        px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#14111c');
        px(ctx, 48, 24, 30, 224, '#44403c');
        px(ctx, 402, 24, 30, 224, '#44403c');
        px(ctx, 48, 21, 384, 18, '#78350f');

        const splitGap = Math.min(42, 4 + Math.floor(phaseTicks * 0.8));
        px(ctx, 84, 39, 156 - splitGap, 189, '#7f1d1d');
        px(ctx, 240 + splitGap, 39, 156 - splitGap, 189, '#7f1d1d');
        px(ctx, 232 - splitGap, 39, 6, 189, '#facc15');
        px(ctx, 242 + splitGap, 39, 6, 189, '#facc15');
        ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
        ctx.fillRect(240 - splitGap, 39, splitGap * 2, 189);
        ctx.restore();
        break;
      }

      drawBayerSky(ctx, [
        { h: 39, color: '#0f0d1a' },
        { h: 45, color: '#1f1933' },
        { h: 48, color: '#3b2442' },
        { h: 48, color: '#5e3447' },
      ]);

      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 172 + Math.abs(x - 240) * 0.14;
        px(ctx, x, yHill, 3, PIXEL_H - yHill, '#120e1a');
      }

      drawCross(ctx, 240, 176, 86, '#fde047', '#09070d');

      drawPixelCharacter(ctx, 'maria', { x: 92, y: 244, scale: 1.44, expression: 'sad', frame });
      drawPixelCharacter(ctx, 'maria_madalena', {
        x: 140,
        y: 246,
        scale: 1.42,
        expression: 'sad',
        frame: frame + 4,
      });
      drawPixelCharacter(ctx, 'centuriao', {
        x: 372,
        y: 244,
        scale: 1.48,
        flip: true,
        expression: 'solemn',
        speaking: phase === 2 ? isSpeaking : false,
        frame,
      });
      break;
    }

    // =====================================================
    // PARTE 2 CENA 6 — TRÊS DIAS SE PASSARAM
    // =====================================================
    case 'part2_6': {
      const cycle = phase === 1 ? (frame * 0.045) % (Math.PI * 2) : 0.2;
      const isNight = phase === 0 || Math.cos(cycle) > 0;
      drawBayerSky(
        ctx,
        isNight
          ? [
              { h: 48, color: '#060916' },
              { h: 48, color: '#0f172e' },
              { h: 54, color: '#1b2645' },
            ]
          : [
              { h: 48, color: '#2563eb' },
              { h: 48, color: '#60a5fa' },
              { h: 54, color: '#fde68a' },
            ]
      );

      if (isNight) {
        drawStarfield(ctx, frame, 58, 145);
        drawPixelDisc(ctx, 90 + Math.sin(cycle) * 48, 48, 12, '#e2e8f0');
      } else {
        drawPixelDisc(ctx, 330 + Math.cos(cycle) * 48, 48, 16, '#fef08a');
      }

      px(ctx, 0, 176, PIXEL_W, 94, isNight ? '#1a202c' : '#2f4534');
      drawStoneTomb(ctx, 260, 238, 0, 0);

      drawPixelCharacter(ctx, 'morte', {
        x: 138,
        y: 244,
        scale: 1.48,
        pose: 'idle',
        frame,
      });
      break;
    }

    // =====================================================
    // PARTE 2 CENA 7 — JESUS RESSUSCITA!
    // =====================================================
    case 'part2_7': {
      const openAmt = phase === 0 ? Math.min(1, phaseTicks / 65) : 1;
      drawBayerSky(ctx, [
        { h: 36, color: '#3b82f6' },
        { h: 39, color: '#93c5fd' },
        { h: 45, color: '#fef08a' },
        { h: 48, color: '#fde047' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#fef9c3', 0, PIXEL_W, 52);

      px(ctx, 0, 174, PIXEL_W, 96, '#365336');
      drawStoneTomb(ctx, 248, 238, openAmt, 0.95);

      ctx.fillStyle = 'rgba(254, 249, 195, 0.22)';
      ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);

      const deathX = Math.max(-60, 138 - Math.floor(phaseTicks * 2.1));
      if (deathX > -55) {
        drawPixelCharacter(ctx, 'morte', {
          x: deathX,
          y: 244,
          scale: 1.42,
          flip: true,
          pose: 'fear',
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
      drawDitherClouds(ctx, frame, '#ffffff', '#fde68a', 0, PIXEL_W, 56);
      px(ctx, 0, 174, PIXEL_W, 96, '#2d6a40');
      drawOrganicTree(ctx, 56, 196, 0.95, frame, 4);

      if (phase === 3) {
        px(ctx, 0, 204, PIXEL_W, 46, '#b08968');
        const runX = 140 + ((frame * 2.3) % 210);
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: runX,
          y: 246,
          scale: 1.55,
          pose: 'run',
          expression: 'happy',
          frame,
          rimColor: '#fef08a',
        });
        break;
      }

      drawStoneTomb(ctx, 336, 236, 1, 0.65);

      if (phase === 0) {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 204,
          y: 244,
          scale: 1.55,
          pose: 'kneel',
          expression: 'sad',
          frame,
        });
      } else if (phase === 1) {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 180,
          y: 244,
          scale: 1.52,
          expression: 'surprised',
          frame,
        });
        drawPixelCharacter(ctx, 'gabriel', {
          x: 306,
          y: 242,
          scale: 1.55,
          flip: true,
          pose: 'bless',
          speaking: isSpeaking,
          frame,
          rimColor: '#ffffff',
        });
      } else {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 168,
          y: 244,
          scale: 1.55,
          pose: 'arms_up',
          expression: 'happy',
          frame,
          rimColor: '#fef08a',
        });
        drawPixelDisc(ctx, 272, 198, 52, 'rgba(254, 240, 138, 0.25)');
        drawPixelCharacter(ctx, 'jesus', {
          x: 272,
          y: 244,
          scale: 1.6,
          flip: true,
          pose: 'bless',
          expression: 'happy',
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
