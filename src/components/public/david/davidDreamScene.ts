import { drawPixelCharacter } from '../christmas/pixelCharacters.js';

export const DAVID_PIXEL_W = 480;
export const DAVID_PIXEL_H = 270;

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

function drawBayerSky(ctx: CanvasRenderingContext2D, bands: { h: number; color: string }[]) {
  let cy = 0;
  bands.forEach((b, idx) => {
    px(ctx, 0, cy, DAVID_PIXEL_W, b.h, b.color);
    if (idx < bands.length - 1) {
      const nextColor = bands[idx + 1].color;
      const ditherH = Math.min(12, Math.floor(b.h * 0.48));
      const ditherStart = cy + b.h - ditherH;
      for (let dy = 0; dy < ditherH; dy++) {
        const threshold = ((dy + 0.5) / ditherH) * 16;
        for (let x = 0; x < DAVID_PIXEL_W; x++) {
          const bayerVal = BAYER_4X4[(ditherStart + dy) & 3][x & 3];
          if (bayerVal < threshold) {
            px(ctx, x, ditherStart + dy, 1, 1, nextColor);
          }
        }
      }
    }
    cy += b.h;
  });
}

function drawStarfield(ctx: CanvasRenderingContext2D, frame: number) {
  for (let i = 0; i < 64; i++) {
    const sx = Math.floor(hash2(i * 5 + 3) * DAVID_PIXEL_W);
    const sy = Math.floor(hash2(i * 9 + 1) * 124);
    const twinkle = Math.floor((frame + i * 19) / 24) % 4;
    if (i % 11 === 0) {
      const col = twinkle === 0 ? '#ffffff' : '#a7f3d0';
      px(ctx, sx, sy - 2, 1, 5, col);
      px(ctx, sx - 2, sy, 5, 1, col);
      px(ctx, sx, sy, 1, 1, '#ffffff');
    } else {
      px(ctx, sx, sy, i % 4 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1, twinkle === 0 ? '#f8fafc' : '#64748b');
    }
  }
}

function drawHeavenlyClouds(ctx: CanvasRenderingContext2D, frame: number, lightningBoost: number) {
  const drift = Math.sin(frame * 0.014) * 8;
  const topCol = lightningBoost > 0.3 ? '#e0f2fe' : '#cbd5e1';
  const botCol = lightningBoost > 0.3 ? '#7dd3fc' : '#64748b';
  const rimCol = '#ffffff';

  const banks = [
    { cx: 92 + drift * 0.6, cy: 96, rx: 56, ry: 14 },
    { cx: 152 + drift * 0.4, cy: 106, rx: 48, ry: 12 },
    { cx: 328 - drift * 0.4, cy: 106, rx: 48, ry: 12 },
    { cx: 388 - drift * 0.6, cy: 96, rx: 56, ry: 14 },
    { cx: 240, cy: 104, rx: 86, ry: 15 },
  ];

  banks.forEach((b) => {
    for (let dy = -b.ry; dy <= b.ry; dy++) {
      for (let dx = -b.rx; dx <= b.rx; dx++) {
        const nx = dx / b.rx;
        const ny = dy / b.ry;
        const dist = nx * nx + ny * ny;
        if (dist < 0.85) {
          const wx = Math.round(b.cx + dx);
          const wy = Math.round(b.cy + dy);
          if (wx >= 0 && wx < DAVID_PIXEL_W && wy >= 0 && wy < DAVID_PIXEL_H) {
            const bayer = BAYER_4X4[wy & 3][wx & 3];
            if (dist < 0.48 || bayer > dist * 13) {
              const col = dy < -b.ry * 0.42 ? rimCol : dy < 2 ? topCol : botCol;
              px(ctx, wx, wy, 1, 1, col);
            }
          }
        }
      }
    }
  });
}

function drawEmeraldRainbow(ctx: CanvasRenderingContext2D, cx: number, cy: number, frame: number) {
  // Radiant emerald-like rainbow around the Throne of God (Apocalipse 4:3)
  drawPixelDisc(ctx, cx, cy - 12, 74, 'rgba(16, 185, 129, 0.14)');
  drawPixelDisc(ctx, cx, cy - 12, 54, 'rgba(110, 231, 183, 0.16)');

  const bands = [
    { r: 78, col: '#047857' },
    { r: 74, col: '#059669' },
    { r: 70, col: '#10b981' },
    { r: 66, col: '#34d399' },
    { r: 62, col: '#6ee7b7' },
    { r: 58, col: '#a7f3d0' },
  ];

  for (let angleDeg = 185; angleDeg <= 355; angleDeg += 1.2) {
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    bands.forEach((b) => {
      const bx = cx + cos * b.r;
      const by = cy + sin * (b.r * 0.82);
      px(ctx, bx, by, 3, 3, b.col);
    });
  }

  // Animated emerald crystal shimmer along the arch
  for (let s = 0; s < 8; s++) {
    const t = ((frame * 0.02 + s * 0.125) % 1) * Math.PI;
    const sx = cx - Math.cos(t) * 68;
    const sy = cy - Math.sin(t) * (68 * 0.82);
    px(ctx, sx, sy, 2, 2, '#ffffff');
  }
}

function drawThroneOfGod(ctx: CanvasRenderingContext2D, cx: number, baseY: number, frame: number) {
  const pulse = Math.sin(frame * 0.06) * 3;
  // Soft descending heavenly glory shaft reaching the central tree & garden
  ctx.fillStyle = 'rgba(167, 243, 208, 0.09)';
  ctx.beginPath();
  ctx.moveTo(cx - 26, baseY);
  ctx.lineTo(cx + 26, baseY);
  ctx.lineTo(cx + 88, 246);
  ctx.lineTo(cx - 88, 246);
  ctx.closePath();
  ctx.fill();

  drawPixelDisc(ctx, cx, baseY - 22, 34 + pulse, 'rgba(254, 249, 195, 0.25)');
  drawPixelDisc(ctx, cx, baseY - 22, 20 + pulse * 0.5, 'rgba(255, 255, 255, 0.42)');

  // Stepped white-gold heavenly dais
  px(ctx, cx - 28, baseY - 4, 56, 6, '#171c2e');
  px(ctx, cx - 26, baseY - 3, 52, 4, '#cbd5e1');
  px(ctx, cx - 22, baseY - 7, 44, 4, '#f8fafc');
  px(ctx, cx - 18, baseY - 10, 36, 3, '#fde047');

  // High ornate gold-and-ivory backrest
  px(ctx, cx - 15, baseY - 40, 30, 31, '#1c1917');
  px(ctx, cx - 14, baseY - 39, 28, 29, '#f59e0b');
  px(ctx, cx - 11, baseY - 36, 22, 26, '#fef08a');
  px(ctx, cx - 8, baseY - 33, 16, 20, '#ffffff');

  // Crowned top arch + pillars
  px(ctx, cx - 9, baseY - 45, 18, 6, '#fde047');
  px(ctx, cx - 5, baseY - 48, 10, 4, '#ffffff');
  px(ctx, cx - 17, baseY - 25, 5, 16, '#d97706');
  px(ctx, cx + 12, baseY - 25, 5, 16, '#d97706');

  // Seat cushion & Majesty Light core
  px(ctx, cx - 13, baseY - 16, 26, 7, '#047857');
  px(ctx, cx - 11, baseY - 16, 22, 3, '#34d399');
  drawPixelDisc(ctx, cx, baseY - 24, 6 + (pulse > 0 ? 1 : 0), '#ffffff');
}

function drawCelestialLightning(ctx: CanvasRenderingContext2D, cx: number, baseY: number, frame: number): number {
  const cycle = frame % 96;
  const flashLeft = cycle >= 10 && cycle <= 18;
  const flashRight = cycle >= 54 && cycle <= 62;
  if (!flashLeft && !flashRight) return 0;

  const drawBolt = (pts: [number, number][]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
      for (let s = 0; s <= steps; s++) {
        const bx = x1 + ((x2 - x1) * s) / steps;
        const by = y1 + ((y2 - y1) * s) / steps;
        px(ctx, bx - 1, by - 1, 4, 4, '#34d399');
        px(ctx, bx, by, 2, 2, '#ffffff');
      }
    }
  };

  if (flashLeft) {
    drawBolt([
      [cx - 26, baseY - 6],
      [cx - 42, baseY + 6],
      [cx - 34, baseY + 12],
      [cx - 58, baseY + 26],
      [cx - 48, baseY + 32],
      [cx - 70, baseY + 46],
    ]);
    drawPixelDisc(ctx, cx - 44, baseY + 14, 18, 'rgba(167, 243, 208, 0.25)');
  }
  if (flashRight) {
    drawBolt([
      [cx + 28, baseY - 6],
      [cx + 46, baseY + 7],
      [cx + 38, baseY + 13],
      [cx + 62, baseY + 25],
      [cx + 52, baseY + 32],
      [cx + 72, baseY + 46],
    ]);
    drawPixelDisc(ctx, cx + 46, baseY + 14, 18, 'rgba(167, 243, 208, 0.25)');
  }
  return 0.7;
}

function drawFlyingAngel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flip: boolean,
  scale: number,
  frame: number
) {
  const flap = Math.floor(frame / 10) % 2;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale((flip ? -1 : 1) * scale, scale);

  drawPixelDisc(ctx, 0, -4, 16, 'rgba(254, 249, 195, 0.18)');

  // Outstretched flapping feathered wings
  const wy = flap === 0 ? -10 : -2;
  px(ctx, -16, wy - 4, 14, 7, '#e2e8f0');
  px(ctx, -14, wy - 6, 11, 5, '#ffffff');
  px(ctx, 2, wy - 4, 13, 6, '#e2e8f0');
  px(ctx, 3, wy - 6, 10, 4, '#ffffff');

  // Flowing white & gold robe
  px(ctx, -5, -4, 10, 12, '#1e1b2e');
  px(ctx, -4, -3, 8, 10, '#ffffff');
  px(ctx, -3, 1, 6, 5, '#fef08a');
  px(ctx, -7, 5, 14, 4, '#f8fafc');

  // Head & Golden Halo
  px(ctx, -4, -12, 8, 8, '#1e1b2e');
  px(ctx, -3, -11, 6, 6, '#ffe2c7');
  px(ctx, -3, -12, 6, 3, '#fde047');
  px(ctx, -4, -16, 8, 2, '#facc15');
  ctx.restore();
}

function drawPixelLamb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flip: boolean,
  frame: number,
  withHalo = false,
  resting = false
) {
  const hop = resting ? 0 : Math.floor(frame / 32) % 2 === 0 ? 0 : -1;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + hop));
  ctx.scale(flip ? -1 : 1, 1);

  if (withHalo) {
    drawPixelDisc(ctx, 0, -10, 19, 'rgba(254, 249, 195, 0.36)');
    drawPixelDisc(ctx, 0, -10, 13, 'rgba(255, 255, 255, 0.34)');
  }

  // Soft shadow on ground/cloud
  ctx.fillStyle = withHalo ? 'rgba(254, 240, 138, 0.28)' : 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (!resting) {
    [-6, -2, 3, 7].forEach((lx) => {
      px(ctx, lx - 1, -6, 3, 6, '#1a1521');
      px(ctx, lx, -6, 2, 5, '#3b2e3d');
    });
  }

  const puffs = [
    { ox: -6, oy: resting ? -6 : -10, r: 5 },
    { ox: 0, oy: resting ? -8 : -12, r: 6 },
    { ox: 6, oy: resting ? -6 : -10, r: 5 },
    { ox: -2, oy: resting ? -4 : -8, r: 5 },
    { ox: 4, oy: resting ? -4 : -8, r: 5 },
  ];
  puffs.forEach((p) => drawPixelDisc(ctx, p.ox, p.oy, p.r + 1, '#1e1826'));
  puffs.forEach((p) => drawPixelDisc(ctx, p.ox, p.oy, p.r, '#e2e8f0'));
  puffs.forEach((p) => drawPixelDisc(ctx, p.ox, p.oy - 1.5, Math.max(2, p.r - 1.5), '#ffffff'));

  // Cute outlined face + ear
  const fy = resting ? -7 : -11;
  drawPixelDisc(ctx, 9, fy, 4.8, '#1e1826');
  drawPixelDisc(ctx, 9, fy, 3.8, '#f2ded0');
  px(ctx, 5, fy - 1, 3, 4, '#c7ab97');
  px(ctx, 10, fy - 1, 2, 2, '#1e1826');
  px(ctx, 12, fy + 1, 2, 1, '#d4a394');

  if (withHalo) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(9, fy - 7, 5, 1.7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTameLion(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number) {
  const breathe = Math.floor(frame / 30) % 2 === 1 ? -1 : 0;
  const tailWag = Math.round(Math.sin(frame * 0.05) * 3);
  const blink = frame % 160 > 154;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Swishing tail & dark tuft
  px(ctx, -23, -12 + tailWag * 0.3, 8, 3, '#1c110a');
  px(ctx, -22, -11 + tailWag * 0.3, 7, 2, '#d97706');
  px(ctx, -27, -14 + tailWag, 5, 5, '#451a03');
  px(ctx, -26, -13 + tailWag, 3, 3, '#78350f');

  // Resting/seated tawny Lion body with dark pixel outline
  drawPixelDisc(ctx, -6, -9, 11, '#1c110a');
  drawPixelDisc(ctx, 4, -10, 10, '#1c110a');
  drawPixelDisc(ctx, -6, -9, 9.5, '#d97706');
  drawPixelDisc(ctx, 4, -10, 9, '#f59e0b');
  drawPixelDisc(ctx, 3, -13, 6, '#fbbf24');

  // Calm extended front paws
  px(ctx, 6, -4, 15, 5, '#1c110a');
  px(ctx, 7, -3, 13, 3, '#f59e0b');
  px(ctx, 17, -3, 3, 3, '#fde68a');

  // Thick sculpted amber-chestnut Mane (swaying 1px softly with breath)
  const my = -18 + breathe;
  const mx = 10;
  drawPixelDisc(ctx, mx, my, 12.5, '#1c110a');
  drawPixelDisc(ctx, mx - 2, my + 2, 11, '#451a03');
  drawPixelDisc(ctx, mx, my, 10.5, '#78350f');
  drawPixelDisc(ctx, mx + 2, my - 2, 8, '#9a3412');

  // Gentle Lion Face inside mane
  drawPixelDisc(ctx, mx + 3, my + 1, 7, '#f59e0b');
  drawPixelDisc(ctx, mx + 4, my + 3, 4.5, '#fcd34d');
  // Rounded ears
  px(ctx, mx - 4, my - 10, 4, 4, '#b45309');
  px(ctx, mx + 5, my - 10, 4, 4, '#d97706');
  // Gentle calm/happy eyes
  if (blink) {
    px(ctx, mx + 2, my - 1, 3, 1, '#29150c');
    px(ctx, mx + 7, my - 1, 3, 1, '#29150c');
  } else {
    px(ctx, mx + 2, my - 2, 2, 2, '#1c110a');
    px(ctx, mx + 7, my - 2, 2, 2, '#1c110a');
    px(ctx, mx + 2, my - 2, 1, 1, '#ffffff');
  }
  // Soft triangle nose & peaceful smile
  px(ctx, mx + 5, my + 1, 3, 2, '#451a03');
  px(ctx, mx + 4, my + 4, 4, 1, '#78350f');

  ctx.restore();
}

function drawGardenTree(ctx: CanvasRenderingContext2D, x: number, y: number, frame: number) {
  const sway = Math.round(Math.sin(frame * 0.03) * 1);
  // Gnarled ancient tree trunk with roots & highlights
  px(ctx, x - 7, y - 64, 14, 64, '#1b110c');
  px(ctx, x - 6, y - 64, 12, 64, '#59361f');
  px(ctx, x - 4, y - 64, 4, 64, '#7c4c2c');
  px(ctx, x - 14, y - 6, 28, 6, '#3b2213');

  const canopyY = y - 80;
  const clusters = [
    { ox: -24, oy: 12, r: 22 },
    { ox: 22, oy: 10, r: 21 },
    { ox: -16, oy: -10, r: 21 },
    { ox: 15, oy: -12, r: 20 },
    { ox: 0, oy: -25, r: 22 },
    { ox: 0, oy: 2, r: 25 },
  ];

  clusters.forEach((c) => drawPixelDisc(ctx, x + c.ox + sway, canopyY + c.oy, c.r + 1.5, '#102416'));
  clusters.forEach((c) => drawPixelDisc(ctx, x + c.ox + sway, canopyY + c.oy, c.r, '#1b4728'));
  clusters.forEach((c) => drawPixelDisc(ctx, x + c.ox - 2 + sway, canopyY + c.oy - 3, c.r * 0.78, '#2d6e3e'));
  clusters.forEach((c) => drawPixelDisc(ctx, x + c.ox - 3 + sway, canopyY + c.oy - 6, c.r * 0.45, '#4aa35a'));

  // Golden rim glow on top leaves from Heaven's Throne directly above
  drawPixelDisc(ctx, x + sway, canopyY - 36, 12, 'rgba(167, 243, 208, 0.25)');
  px(ctx, x - 14 + sway, canopyY - 40, 28, 2, '#6ee7b7');

  // Two tiny colorful songbirds perched on branches
  const hop1 = Math.floor(frame / 28) % 2;
  px(ctx, x - 24 + sway, canopyY + 4 - hop1, 5, 3, '#38bdf8');
  px(ctx, x - 20 + sway, canopyY + 3 - hop1, 3, 2, '#fef08a');
  px(ctx, x + 19 + sway, canopyY - 12, 5, 3, '#f43f5e');
  px(ctx, x + 23 + sway, canopyY - 13, 3, 2, '#fef08a');
}

function drawFlyingBirds(ctx: CanvasRenderingContext2D, frame: number) {
  const birds = [
    { startX: 40, y: 128, speed: 0.48, col: '#ffffff' },
    { startX: 190, y: 118, speed: 0.42, col: '#fef9c3' },
    { startX: 310, y: 132, speed: 0.55, col: '#e0f2fe' },
    { startX: 410, y: 122, speed: 0.38, col: '#ffffff' },
  ];
  birds.forEach((b, idx) => {
    const bx = ((b.startX + frame * b.speed) % (DAVID_PIXEL_W + 40)) - 20;
    const by = b.y + Math.round(Math.sin(frame * 0.05 + idx * 2) * 4);
    const flap = Math.floor((frame + idx * 5) / 10) % 2 === 0 ? -3 : 2;
    px(ctx, bx, by, 6, 2, '#1e293b');
    px(ctx, bx, by, 5, 2, b.col);
    px(ctx, bx - 3, by + flap, 4, 2, b.col);
    px(ctx, bx + 4, by + flap, 4, 2, b.col);
  });
}

function drawForegroundFlora(ctx: CanvasRenderingContext2D, frame: number) {
  for (let gx = 4; gx < DAVID_PIXEL_W; gx += 16) {
    const sway = Math.round(Math.sin(frame * 0.04 + gx * 0.1) * 1.5);
    px(ctx, gx, 263, 2, 7, '#163822');
    px(ctx, gx + sway, 259, 2, 5, '#3b824f');
    px(ctx, gx + 5, 264, 2, 6, '#163822');
    px(ctx, gx + 6 + sway, 261, 1, 4, '#52a868');
  }
  for (let i = 0; i < 16; i++) {
    const fx = 24 + i * 29;
    const fy = 228 + (i % 3) * 11;
    if (fx > 110 && fx < 370) {
      px(ctx, fx, fy - 2, 1, 5, '#166534');
      px(ctx, fx - 1, fy - 3, 3, 3, i % 3 === 0 ? '#f43f5e' : i % 3 === 1 ? '#facc15' : '#6ee7b7');
    }
  }
  // Floating paradise light motes
  for (let m = 0; m < 10; m++) {
    const mx = 108 + ((m * 37 + Math.floor(frame * 0.12)) % 264);
    const my = 148 + ((m * 23 + Math.floor(Math.sin(frame * 0.04 + m) * 16)) % 98);
    px(ctx, mx, my, 2, 2, m % 2 === 0 ? 'rgba(167, 243, 208, 0.72)' : 'rgba(254, 240, 138, 0.72)');
  }
}

function drawPixelCinematicCorners(ctx: CanvasRenderingContext2D) {
  const c = '#030408';
  px(ctx, 0, 0, 12, 3, c);
  px(ctx, 0, 3, 6, 3, c);
  px(ctx, 0, 6, 3, 6, c);
  px(ctx, DAVID_PIXEL_W - 12, 0, 12, 3, c);
  px(ctx, DAVID_PIXEL_W - 6, 3, 6, 3, c);
  px(ctx, DAVID_PIXEL_W - 3, 6, 3, 6, c);
  px(ctx, 0, DAVID_PIXEL_H - 3, 12, 3, c);
  px(ctx, 0, DAVID_PIXEL_H - 6, 6, 3, c);
  px(ctx, 0, DAVID_PIXEL_H - 12, 3, 6, c);
  px(ctx, DAVID_PIXEL_W - 12, DAVID_PIXEL_H - 3, 12, 3, c);
  px(ctx, DAVID_PIXEL_W - 6, DAVID_PIXEL_H - 6, 6, 3, c);
  px(ctx, DAVID_PIXEL_W - 3, DAVID_PIXEL_H - 12, 3, 6, c);
}

export function renderDavidDreamPixelScene(ctx: CanvasRenderingContext2D, frame: number) {
  ctx.imageSmoothingEnabled = false;

  // 1. Celestial Bayer-dithered Sky & Stars
  drawBayerSky(ctx, [
    { h: 36, color: '#060c26' },
    { h: 42, color: '#0e1b4a' },
    { h: 44, color: '#1b3575' },
    { h: 46, color: '#315ba3' },
  ]);
  drawStarfield(ctx, frame);

  // 2. Emerald Rainbow & Throne of God in Heaven Above
  const throneCx = 240;
  const throneBaseY = 92;
  drawEmeraldRainbow(ctx, throneCx, throneBaseY + 2, frame);
  const lightningBoost = drawCelestialLightning(ctx, throneCx, throneBaseY, frame);
  drawHeavenlyClouds(ctx, frame, lightningBoost);
  drawThroneOfGod(ctx, throneCx, throneBaseY, frame);

  // 3. The Lamb standing upright on a glowing cloud immediately to the RIGHT of the Throne!
  const throneLambBob = Math.round(Math.sin(frame * 0.05) * 1.5);
  drawPixelLamb(ctx, throneCx + 38, throneBaseY - 7 + throneLambBob, true, frame, true, false);

  // 4. Four Winged Angels orbiting / flying gracefully around the Throne!
  const orbA = Math.sin(frame * 0.035) * 6;
  const orbB = Math.cos(frame * 0.04) * 5;
  drawFlyingAngel(ctx, throneCx - 90, 62 + orbA, false, 0.92, frame);
  drawFlyingAngel(ctx, throneCx - 62, 38 - orbB, false, 0.74, frame + 6);
  drawFlyingAngel(ctx, throneCx + 92, 62 - orbA, true, 0.92, frame + 4);
  drawFlyingAngel(ctx, throneCx + 66, 38 + orbB, true, 0.74, frame + 10);

  // 5. Rolling Paradise Garden Horizon & Crystal Stream
  for (let x = 0; x < DAVID_PIXEL_W; x += 2) {
    const hillY = Math.floor(164 + Math.sin(x * 0.014) * 8 + Math.cos(x * 0.03) * 3);
    px(ctx, x, hillY, 2, DAVID_PIXEL_H - hillY, '#23523a');
  }
  px(ctx, 0, 184, DAVID_PIXEL_W, 86, '#2e6b43');
  px(ctx, 0, 214, DAVID_PIXEL_W, 56, '#39824f');

  // Distant sparkling crystal stream winding behind central tree
  for (let sy = 178; sy < 214; sy += 2) {
    const rx = 278 + Math.floor(Math.sin(sy * 0.12) * 20);
    const rw = 26 + (sy - 178) * 0.7;
    px(ctx, rx, sy, rw, 2, '#0284c7');
    if ((sy + Math.floor(frame / 7)) % 8 === 0) {
      px(ctx, rx + 5, sy, 10, 1, '#a7f3d0');
    }
  }

  // Side framing paradise trees for lush depth
  px(ctx, 18, 128, 6, 56, '#3b2213');
  drawPixelDisc(ctx, 20, 122, 18, '#173b24');
  drawPixelDisc(ctx, 20, 118, 13, '#28613a');
  px(ctx, 456, 130, 6, 54, '#3b2213');
  drawPixelDisc(ctx, 459, 124, 18, '#173b24');
  drawPixelDisc(ctx, 459, 120, 13, '#28613a');

  // 6. Central Tree in the Middle + Lamb resting underneath + Tame Lion + Flying Songbirds
  drawGardenTree(ctx, 240, 232, frame);
  drawFlyingBirds(ctx, frame);
  drawPixelLamb(ctx, 240, 244, false, frame, false, true);
  drawTameLion(ctx, 174, 246, frame);
  drawForegroundFlora(ctx, frame);

  // 7. Eduardo (Left, White, Dark Hair) & Pedro (Right, Moreno, Dark Hair) observing peacefully
  drawPixelCharacter(ctx, 'eduardo', {
    x: 72,
    y: 266,
    scale: 1.44,
    flip: false,
    pose: 'idle',
    expression: 'happy',
    frame,
    rimColor: '#a7f3d0',
  });

  drawPixelCharacter(ctx, 'pedro_david', {
    x: 408,
    y: 266,
    scale: 1.44,
    flip: true,
    pose: 'idle',
    expression: 'happy',
    frame: frame + 10,
    rimColor: '#a7f3d0',
  });

  drawPixelCinematicCorners(ctx);
}
