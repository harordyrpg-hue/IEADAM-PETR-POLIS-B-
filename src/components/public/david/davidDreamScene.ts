import { drawPixelCharacter } from '../christmas/pixelCharacters.js';

export const DAVID_PIXEL_W = 480;
export const DAVID_PIXEL_H = 270;

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function computeDavidPixelDimensions(
  viewW: number,
  viewH: number
): { width: number; height: number; isPortrait: boolean } {
  const safeW = Math.max(viewW, 1);
  const safeH = Math.max(viewH, 1);
  const isPortrait = safeH > safeW;

  if (isPortrait) {
    const width = 240;
    const height = Math.max(320, Math.min(540, Math.round(width * (safeH / safeW))));
    return { width, height, isPortrait: true };
  }

  const height = 270;
  const width = Math.max(400, Math.min(600, Math.round(height * (safeW / safeH))));
  return { width, height, isPortrait: false };
}

function hash2(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  ctx.fillStyle = color;
  const rr = Math.round(r);
  const rSq = rr * rr;
  for (let dy = -rr; dy <= rr; dy++) {
    const span = Math.floor(Math.sqrt(Math.max(0, rSq - dy * dy)));
    ctx.fillRect(Math.round(cx - span), Math.round(cy + dy), span * 2 + 1, 1);
  }
}

function drawBayerSky(
  ctx: CanvasRenderingContext2D,
  width: number,
  bands: { h: number; color: string }[]
) {
  let cy = 0;
  bands.forEach((b, idx) => {
    px(ctx, 0, cy, width, b.h, b.color);
    if (idx < bands.length - 1) {
      const nextColor = bands[idx + 1].color;
      const ditherH = Math.min(12, Math.floor(b.h * 0.48));
      const ditherStart = cy + b.h - ditherH;
      for (let dy = 0; dy < ditherH; dy++) {
        const threshold = ((dy + 0.5) / ditherH) * 16;
        for (let x = 0; x < width; x++) {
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

function drawStarfield(
  ctx: CanvasRenderingContext2D,
  width: number,
  maxY: number,
  frame: number
) {
  const count = Math.round((width * maxY) / 920);
  for (let i = 0; i < count; i++) {
    const sx = Math.floor(hash2(i * 5 + 3) * width);
    const sy = Math.floor(hash2(i * 9 + 1) * maxY);
    const twinkle = Math.floor((frame + i * 19) / 22) % 4;
    if (i % 12 === 0) {
      const col = twinkle === 0 ? '#ffffff' : '#a7f3d0';
      px(ctx, sx, sy - 2, 1, 5, col);
      px(ctx, sx - 2, sy, 5, 1, col);
      px(ctx, sx, sy, 1, 1, '#ffffff');
    } else if (i % 5 === 0) {
      px(ctx, sx, sy, 2, 2, twinkle === 0 ? '#fef08a' : '#93c5fd');
    } else {
      px(ctx, sx, sy, 1, 1, twinkle === 0 ? '#f8fafc' : '#64748b');
    }
  }
}

function drawEmeraldRainbow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  frame: number
) {
  drawPixelDisc(ctx, cx, cy - 10, outerR + 6, 'rgba(16, 185, 129, 0.14)');
  drawPixelDisc(ctx, cx, cy - 10, outerR - 14, 'rgba(110, 231, 183, 0.17)');

  const bands = [
    { offset: 0, col: '#065f46' },
    { offset: 3, col: '#047857' },
    { offset: 6, col: '#059669' },
    { offset: 9, col: '#10b981' },
    { offset: 12, col: '#34d399' },
    { offset: 15, col: '#6ee7b7' },
    { offset: 18, col: '#a7f3d0' },
  ];

  for (let angleDeg = 182; angleDeg <= 358; angleDeg += 1.0) {
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    bands.forEach((b) => {
      const r = outerR - b.offset;
      const bx = cx + cos * r;
      const by = cy + sin * (r * 0.85);
      px(ctx, bx, by, 3, 3, b.col);
    });
  }

  // Animated emerald prism sparkles gliding along the arch
  for (let s = 0; s < 9; s++) {
    const t = ((frame * 0.018 + s * 0.111) % 1) * Math.PI;
    const r = outerR - 9;
    const sx = cx - Math.cos(t) * r;
    const sy = cy - Math.sin(t) * (r * 0.85);
    px(ctx, sx, sy, 2, 2, '#ffffff');
  }
}

function drawHeavenlyClouds(
  ctx: CanvasRenderingContext2D,
  width: number,
  throneCx: number,
  throneBaseY: number,
  frame: number,
  lightningBoost: number
) {
  const drift = Math.sin(frame * 0.016) * 6;
  const topCol = lightningBoost > 0.3 ? '#e0f2fe' : '#dbeafe';
  const midCol = lightningBoost > 0.3 ? '#7dd3fc' : '#94a3b8';
  const botCol = '#475569';
  const rimCol = '#ffffff';

  const banks = [
    { cx: throneCx - width * 0.31 + drift * 0.6, cy: throneBaseY + 5, rx: 46, ry: 13 },
    { cx: throneCx - width * 0.16 + drift * 0.4, cy: throneBaseY + 12, rx: 42, ry: 11 },
    { cx: throneCx + width * 0.16 - drift * 0.4, cy: throneBaseY + 12, rx: 44, ry: 11 },
    { cx: throneCx + width * 0.31 - drift * 0.6, cy: throneBaseY + 5, rx: 46, ry: 13 },
    { cx: throneCx, cy: throneBaseY + 10, rx: 72, ry: 14 },
  ];

  banks.forEach((b) => {
    for (let dy = -b.ry; dy <= b.ry; dy++) {
      for (let dx = -b.rx; dx <= b.rx; dx++) {
        const nx = dx / b.rx;
        const ny = dy / b.ry;
        const dist = nx * nx + ny * ny;
        if (dist < 0.88) {
          const wx = Math.round(b.cx + dx);
          const wy = Math.round(b.cy + dy);
          if (wx >= 0 && wx < width && wy >= 0) {
            const bayer = BAYER_4X4[wy & 3][wx & 3];
            if (dist < 0.5 || bayer > dist * 13) {
              const col =
                dy < -b.ry * 0.45 ? rimCol : dy < 0 ? topCol : dy < b.ry * 0.45 ? midCol : botCol;
              px(ctx, wx, wy, 1, 1, col);
            }
          }
        }
      }
    }
  });
}

function drawThroneOfGod(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  gardenTargetY: number,
  frame: number
) {
  const pulse = Math.sin(frame * 0.065) * 3;

  // Volumetric stepped heavenly light cone shining down to the middle tree
  ctx.fillStyle = 'rgba(167, 243, 208, 0.08)';
  ctx.beginPath();
  ctx.moveTo(cx - 24, baseY);
  ctx.lineTo(cx + 24, baseY);
  ctx.lineTo(cx + 76, gardenTargetY);
  ctx.lineTo(cx - 76, gardenTargetY);
  ctx.closePath();
  ctx.fill();

  drawPixelDisc(ctx, cx, baseY - 24, 34 + pulse, 'rgba(254, 249, 195, 0.24)');
  drawPixelDisc(ctx, cx, baseY - 24, 20 + pulse * 0.5, 'rgba(255, 255, 255, 0.42)');

  // Ornate stepped marble & gold platform
  px(ctx, cx - 28, baseY - 4, 56, 6, '#171c2e');
  px(ctx, cx - 26, baseY - 3, 52, 4, '#cbd5e1');
  px(ctx, cx - 22, baseY - 7, 44, 4, '#f8fafc');
  px(ctx, cx - 18, baseY - 10, 36, 3, '#fde047');

  // Detailed golden Throne with dark pixel contour
  px(ctx, cx - 16, baseY - 42, 32, 33, '#17101c');
  px(ctx, cx - 14, baseY - 40, 28, 30, '#d97706');
  px(ctx, cx - 13, baseY - 39, 26, 28, '#facc15');
  px(ctx, cx - 10, baseY - 36, 20, 24, '#fef08a');
  px(ctx, cx - 7, baseY - 33, 14, 18, '#ffffff');

  // Emerald jewel & crown apex
  px(ctx, cx - 10, baseY - 46, 20, 6, '#17101c');
  px(ctx, cx - 9, baseY - 45, 18, 4, '#fde047');
  px(ctx, cx - 4, baseY - 49, 8, 5, '#ffffff');
  px(ctx, cx - 2, baseY - 44, 4, 4, '#10b981');

  // Side armrests & emerald royal cushion
  px(ctx, cx - 18, baseY - 25, 5, 16, '#b45309');
  px(ctx, cx + 13, baseY - 25, 5, 16, '#b45309');
  px(ctx, cx - 17, baseY - 24, 3, 14, '#fde047');
  px(ctx, cx + 14, baseY - 24, 3, 14, '#fde047');
  px(ctx, cx - 13, baseY - 16, 26, 7, '#065f46');
  px(ctx, cx - 11, baseY - 16, 22, 3, '#34d399');

  // Radiant glory orb at seat heart
  drawPixelDisc(ctx, cx, baseY - 24, 6 + (pulse > 0 ? 1 : 0), '#ffffff');
}

function drawCelestialLightning(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  spreadX: number,
  frame: number
): number {
  const cycle = frame % 90;
  const flashLeft = cycle >= 8 && cycle <= 16;
  const flashRight = cycle >= 48 && cycle <= 56;
  if (!flashLeft && !flashRight) return 0;

  const drawBolt = (pts: [number, number][]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
      for (let s = 0; s <= steps; s++) {
        const bx = x1 + ((x2 - x1) * s) / steps;
        const by = y1 + ((y2 - y1) * s) / steps;
        px(ctx, bx - 1, by - 1, 4, 4, '#10b981');
        px(ctx, bx, by, 2, 2, '#ecfdf5');
      }
    }
  };

  if (flashLeft) {
    drawBolt([
      [cx - spreadX * 0.45, baseY - 16],
      [cx - spreadX * 0.65, baseY - 2],
      [cx - spreadX * 0.52, baseY + 6],
      [cx - spreadX * 0.78, baseY + 22],
      [cx - spreadX * 0.64, baseY + 28],
      [cx - spreadX * 0.85, baseY + 42],
    ]);
    drawPixelDisc(ctx, cx - spreadX * 0.62, baseY + 8, 18, 'rgba(167, 243, 208, 0.28)');
  }
  if (flashRight) {
    drawBolt([
      [cx + spreadX * 0.45, baseY - 16],
      [cx + spreadX * 0.65, baseY - 2],
      [cx + spreadX * 0.52, baseY + 6],
      [cx + spreadX * 0.78, baseY + 22],
      [cx + spreadX * 0.64, baseY + 28],
      [cx + spreadX * 0.85, baseY + 42],
    ]);
    drawPixelDisc(ctx, cx + spreadX * 0.62, baseY + 8, 18, 'rgba(167, 243, 208, 0.28)');
  }
  return 0.75;
}

function drawRpgAngel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flip: boolean,
  scale: number,
  frame: number
) {
  const flap = Math.floor(frame / 10) % 3;
  const wingLift = flap === 0 ? -9 : flap === 1 ? -4 : 1;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale((flip ? -1 : 1) * scale, scale);

  drawPixelDisc(ctx, 0, -5, 17, 'rgba(254, 249, 195, 0.2)');

  // Outlined Feathered Wings
  px(ctx, -19, wingLift - 5, 16, 8, '#17101c');
  px(ctx, -18, wingLift - 4, 14, 6, '#cbd5e1');
  px(ctx, -16, wingLift - 6, 12, 4, '#ffffff');
  px(ctx, 3, wingLift - 5, 15, 7, '#17101c');
  px(ctx, 4, wingLift - 4, 13, 5, '#cbd5e1');
  px(ctx, 5, wingLift - 6, 11, 3, '#ffffff');

  // Flowing RPG Robe & Gold Sash
  px(ctx, -6, -5, 12, 16, '#17101c');
  px(ctx, -5, -4, 10, 14, '#f8fafc');
  px(ctx, -3, -1, 6, 8, '#fef08a');
  px(ctx, -8, 6, 16, 5, '#ffffff');

  // Head, Hair & Golden Halo
  px(ctx, -5, -14, 10, 9, '#17101c');
  px(ctx, -4, -13, 8, 7, '#ffe2c7');
  px(ctx, -4, -14, 8, 3, '#fde047');
  px(ctx, 1, -10, 1, 2, '#17101c');
  px(ctx, -5, -18, 10, 2, '#facc15');
  ctx.restore();
}

function drawRpgLamb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flip: boolean,
  scale: number,
  frame: number,
  withHalo: boolean,
  resting: boolean
) {
  const breathe = Math.floor(frame / 28) % 2 === 1 ? -1 : 0;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale((flip ? -1 : 1) * scale, scale);

  if (withHalo) {
    drawPixelDisc(ctx, 0, -10, 21, 'rgba(254, 249, 195, 0.38)');
    drawPixelDisc(ctx, 0, -10, 14, 'rgba(255, 255, 255, 0.32)');
  }

  ctx.fillStyle = withHalo ? 'rgba(254, 240, 138, 0.28)' : 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  if (!resting) {
    [-6, -2, 3, 7].forEach((lx) => {
      px(ctx, lx - 1, -7, 3, 7, '#17101c');
      px(ctx, lx, -7, 2, 6, '#3b2e3d');
    });
  }

  const puffs = [
    { ox: -7, oy: (resting ? -6 : -11) + breathe * 0.5, r: 5.5 },
    { ox: 0, oy: (resting ? -9 : -13) + breathe * 0.5, r: 6.5 },
    { ox: 6, oy: (resting ? -6 : -11) + breathe * 0.5, r: 5.5 },
    { ox: -2, oy: resting ? -4 : -8, r: 5.5 },
    { ox: 4, oy: resting ? -4 : -8, r: 5.5 },
  ];
  puffs.forEach((p) => drawPixelDisc(ctx, p.ox, p.oy, p.r + 1.2, '#17101c'));
  puffs.forEach((p) => drawPixelDisc(ctx, p.ox, p.oy, p.r, '#e2e8f0'));
  puffs.forEach((p) =>
    drawPixelDisc(ctx, p.ox, p.oy - 1.5, Math.max(2, p.r - 1.8), '#ffffff')
  );

  // Expressive face & floppy ear
  const fy = (resting ? -7 : -12) + breathe * 0.5;
  drawPixelDisc(ctx, 10, fy, 5.2, '#17101c');
  drawPixelDisc(ctx, 10, fy, 4.1, '#f4e1d2');
  px(ctx, 5, fy - 1, 3, 4, '#c7ab97');
  px(ctx, 11, fy - 1, 2, 2, '#17101c');
  px(ctx, 13, fy + 1, 2, 1, '#e11d48');

  if (withHalo) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(9, fy - 8, 6, 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRpgTameLion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  frame: number
) {
  const breathe = Math.floor(frame / 30) % 2 === 1 ? -1 : 0;
  const tailWag = Math.round(Math.sin(frame * 0.05) * 3);
  const blink = frame % 160 > 154;

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Swishing tail
  px(ctx, -25, -12 + tailWag * 0.3, 9, 4, '#17101c');
  px(ctx, -24, -11 + tailWag * 0.3, 7, 2, '#d97706');
  px(ctx, -29, -14 + tailWag, 6, 6, '#17101c');
  px(ctx, -28, -13 + tailWag, 4, 4, '#78350f');

  // Resting tawny body
  drawPixelDisc(ctx, -6, -9, 11.5, '#17101c');
  drawPixelDisc(ctx, 5, -10, 10.5, '#17101c');
  drawPixelDisc(ctx, -6, -9, 10, '#d97706');
  drawPixelDisc(ctx, 5, -10, 9.2, '#f59e0b');
  drawPixelDisc(ctx, 4, -13, 6.2, '#fbbf24');

  // Calm extended paws
  px(ctx, 6, -4, 17, 5, '#17101c');
  px(ctx, 7, -3, 15, 3, '#f59e0b');
  px(ctx, 19, -3, 3, 3, '#fde68a');

  // Rich sculpted amber-chestnut Mane
  const my = -19 + breathe;
  const mx = 11;
  drawPixelDisc(ctx, mx, my, 13.5, '#17101c');
  drawPixelDisc(ctx, mx - 2, my + 2, 11.8, '#451a03');
  drawPixelDisc(ctx, mx, my, 11.2, '#78350f');
  drawPixelDisc(ctx, mx + 2, my - 2, 8.6, '#b45309');

  // Calm Face inside Mane
  drawPixelDisc(ctx, mx + 3, my + 1, 7.2, '#f59e0b');
  drawPixelDisc(ctx, mx + 4, my + 3, 4.8, '#fcd34d');
  px(ctx, mx - 4, my - 10, 4, 4, '#b45309');
  px(ctx, mx + 5, my - 10, 4, 4, '#d97706');
  if (blink) {
    px(ctx, mx + 2, my - 1, 3, 1, '#29150c');
    px(ctx, mx + 7, my - 1, 3, 1, '#29150c');
  } else {
    px(ctx, mx + 2, my - 2, 2, 2, '#17101c');
    px(ctx, mx + 7, my - 2, 2, 2, '#17101c');
    px(ctx, mx + 2, my - 2, 1, 1, '#ffffff');
  }
  px(ctx, mx + 5, my + 1, 3, 2, '#451a03');
  px(ctx, mx + 4, my + 4, 4, 1, '#78350f');

  ctx.restore();
}

function drawRpgCentralTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  frame: number
) {
  const sway = Math.round(Math.sin(frame * 0.03) * 1);

  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);

  // Gnarled roots & rich shaded trunk
  px(ctx, -8, -68, 16, 68, '#17101c');
  px(ctx, -7, -68, 14, 68, '#59361f');
  px(ctx, -5, -68, 5, 68, '#7c4c2c');
  px(ctx, -16, -6, 32, 6, '#3b2213');

  const canopyY = -84;
  const clusters = [
    { ox: -28, oy: 12, r: 23 },
    { ox: 26, oy: 10, r: 22 },
    { ox: -18, oy: -12, r: 22 },
    { ox: 17, oy: -14, r: 21 },
    { ox: 0, oy: -28, r: 24 },
    { ox: 0, oy: 2, r: 27 },
  ];

  clusters.forEach((c) => drawPixelDisc(ctx, c.ox + sway, canopyY + c.oy, c.r + 1.8, '#0b1e12'));
  clusters.forEach((c) => drawPixelDisc(ctx, c.ox + sway, canopyY + c.oy, c.r, '#1b4728'));
  clusters.forEach((c) =>
    drawPixelDisc(ctx, c.ox - 2 + sway, canopyY + c.oy - 3, c.r * 0.78, '#2d6e3e')
  );
  clusters.forEach((c) =>
    drawPixelDisc(ctx, c.ox - 3 + sway, canopyY + c.oy - 6, c.r * 0.45, '#4aa35a')
  );

  // Heavenly emerald light rim on top leaves
  drawPixelDisc(ctx, sway, canopyY - 40, 13, 'rgba(167, 243, 208, 0.28)');
  px(ctx, -15 + sway, canopyY - 44, 30, 2, '#6ee7b7');

  // Colorful songbirds perched in branches
  const hop = Math.floor(frame / 28) % 2;
  px(ctx, -27 + sway, canopyY + 4 - hop, 6, 3, '#0ea5e9');
  px(ctx, -22 + sway, canopyY + 3 - hop, 3, 2, '#fef08a');
  px(ctx, 21 + sway, canopyY - 12, 6, 3, '#f43f5e');
  px(ctx, 26 + sway, canopyY - 13, 3, 2, '#fef08a');

  ctx.restore();
}

function drawRpgFlyingBirds(
  ctx: CanvasRenderingContext2D,
  width: number,
  minY: number,
  frame: number
) {
  const birds = [
    { startX: 0.12, y: minY + 18, speed: 0.45, col: '#ffffff' },
    { startX: 0.36, y: minY + 8, speed: 0.38, col: '#fef08a' },
    { startX: 0.62, y: minY + 22, speed: 0.52, col: '#bae6fd' },
    { startX: 0.85, y: minY + 12, speed: 0.41, col: '#ffffff' },
  ];
  birds.forEach((b, idx) => {
    const bx = ((b.startX * width + frame * b.speed) % (width + 40)) - 20;
    const by = b.y + Math.round(Math.sin(frame * 0.05 + idx * 2) * 4);
    const flap = Math.floor((frame + idx * 5) / 10) % 2 === 0 ? -3 : 2;
    px(ctx, bx - 1, by - 1, 7, 3, '#17101c');
    px(ctx, bx, by, 5, 2, b.col);
    px(ctx, bx - 3, by + flap, 4, 2, b.col);
    px(ctx, bx + 4, by + flap, 4, 2, b.col);
  });
}

export function renderDavidDreamRpgScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: number
) {
  ctx.imageSmoothingEnabled = false;
  const isPortrait = height > width;
  const cx = Math.round(width / 2);

  // Proportional vertical anchors for Portrait (mobile full-screen) vs Landscape (desktop)
  const skyEnd = isPortrait ? Math.round(height * 0.42) : Math.round(height * 0.55);
  const throneBaseY = isPortrait ? Math.round(skyEnd * 0.66) : Math.round(skyEnd * 0.64);
  const gardenBaseY = isPortrait ? Math.round(height * 0.78) : Math.round(height * 0.9);
  const fgCharY = isPortrait ? Math.round(height * 0.84) : Math.round(height * 0.96);

  // 1. Dithered Heavenly Sky & Twinkling Stars
  const b1 = Math.round(skyEnd * 0.25);
  const b2 = Math.round(skyEnd * 0.28);
  const b3 = Math.round(skyEnd * 0.25);
  const b4 = Math.max(20, skyEnd - b1 - b2 - b3);
  drawBayerSky(ctx, width, [
    { h: b1, color: '#050a24' },
    { h: b2, color: '#0e1d4f' },
    { h: b3, color: '#1b3778' },
    { h: b4, color: '#2f5ba3' },
  ]);
  drawStarfield(ctx, width, Math.round(skyEnd * 0.85), frame);

  // 2. Emerald Rainbow, Lightning, Clouds & Throne of God
  const rainbowR = isPortrait ? 58 : 74;
  drawEmeraldRainbow(ctx, cx, throneBaseY + 2, rainbowR, frame);
  const lightningBoost = drawCelestialLightning(
    ctx,
    cx,
    throneBaseY,
    isPortrait ? 70 : 96,
    frame
  );
  drawHeavenlyClouds(ctx, width, cx, throneBaseY, frame, lightningBoost);
  drawThroneOfGod(ctx, cx, throneBaseY, gardenBaseY, frame);

  // 3. Radiant Haloed Lamb standing immediately to the RIGHT of the Throne
  const lambBob = Math.round(Math.sin(frame * 0.05) * 1.5);
  drawRpgLamb(
    ctx,
    cx + (isPortrait ? 38 : 42),
    throneBaseY - 7 + lambBob,
    true,
    isPortrait ? 0.92 : 1,
    frame,
    true,
    false
  );

  // 4. Four Winged Angels flying in orbit around the Throne
  const orbA = Math.sin(frame * 0.036) * 5;
  const orbB = Math.cos(frame * 0.04) * 4;
  const spreadOuter = isPortrait ? 74 : 96;
  const spreadInner = isPortrait ? 52 : 68;
  drawRpgAngel(ctx, cx - spreadOuter, throneBaseY - 26 + orbA, false, 0.85, frame);
  drawRpgAngel(ctx, cx - spreadInner, throneBaseY - 52 - orbB, false, 0.68, frame + 5);
  drawRpgAngel(ctx, cx + spreadOuter, throneBaseY - 26 - orbA, true, 0.85, frame + 3);
  drawRpgAngel(ctx, cx + spreadInner, throneBaseY - 52 + orbB, true, 0.68, frame + 8);

  // 5. Rolling Paradise Garden, Crystal Stream & Framing Trees
  const horizonY = skyEnd + (isPortrait ? 14 : 10);
  for (let x = 0; x < width; x += 2) {
    const hillY = Math.floor(horizonY + Math.sin(x * 0.018) * 7 + Math.cos(x * 0.04) * 3);
    px(ctx, x, hillY, 2, height - hillY, '#1d4732');
  }
  px(ctx, 0, horizonY + 18, width, height - (horizonY + 18), '#2a633f');
  px(ctx, 0, gardenBaseY - 28, width, height - (gardenBaseY - 28), '#357849');

  // Crystal stream winding cleanly behind the central tree
  const streamStart = horizonY + 10;
  const streamEnd = gardenBaseY - 22;
  for (let sy = streamStart; sy < streamEnd; sy += 2) {
    const rx = cx + 28 + Math.floor(Math.sin(sy * 0.14) * 14);
    const rw = 18 + (sy - streamStart) * 0.45;
    px(ctx, rx, sy, rw, 2, '#0284c7');
    if ((sy + Math.floor(frame / 7)) % 8 === 0) {
      px(ctx, rx + 4, sy, 8, 1, '#a7f3d0');
    }
  }

  // Side framing garden trees
  px(ctx, 12, horizonY - 24, 5, 42, '#3b2213');
  drawPixelDisc(ctx, 14, horizonY - 28, 15, '#173b24');
  drawPixelDisc(ctx, 14, horizonY - 31, 11, '#28613a');
  px(ctx, width - 17, horizonY - 22, 5, 40, '#3b2213');
  drawPixelDisc(ctx, width - 14, horizonY - 26, 15, '#173b24');
  drawPixelDisc(ctx, width - 14, horizonY - 29, 11, '#28613a');

  // 6. Central Tree + Flying Birds + Resting Lamb Underneath + Tame Lion
  const treeScale = isPortrait ? 0.86 : 1;
  drawRpgCentralTree(ctx, cx, gardenBaseY - 12, treeScale, frame);
  drawRpgFlyingBirds(ctx, width, skyEnd - 12, frame);
  drawRpgLamb(
    ctx,
    cx + (isPortrait ? 14 : 18),
    gardenBaseY - 2,
    true,
    isPortrait ? 0.88 : 1,
    frame,
    false,
    true
  );
  drawRpgTameLion(
    ctx,
    cx - (isPortrait ? 28 : 42),
    gardenBaseY + 2,
    isPortrait ? 0.84 : 1,
    frame
  );

  // Foreground wild flowers & swaying grass
  for (let gx = 4; gx < width; gx += 14) {
    const sway = Math.round(Math.sin(frame * 0.04 + gx * 0.1) * 1.5);
    const gy = fgCharY - 6;
    px(ctx, gx, gy, 2, 7, '#163822');
    px(ctx, gx + sway, gy - 4, 2, 5, '#3b824f');
  }
  for (let i = 0; i < 12; i++) {
    const fx = Math.round(width * 0.22 + (i / 11) * (width * 0.56));
    const fy = gardenBaseY - 16 + (i % 3) * 8;
    px(ctx, fx, fy - 2, 1, 5, '#166534');
    px(ctx, fx - 1, fy - 3, 3, 3, i % 3 === 0 ? '#f43f5e' : i % 3 === 1 ? '#facc15' : '#6ee7b7');
  }

  // Floating RPG paradise fireflies / motes
  for (let m = 0; m < 10; m++) {
    const mx = Math.round(width * 0.18 + ((m * 31 + Math.floor(frame * 0.14)) % Math.round(width * 0.64)));
    const my = Math.round(skyEnd + 20 + ((m * 19 + Math.floor(Math.sin(frame * 0.04 + m) * 14)) % Math.max(40, gardenBaseY - skyEnd)));
    px(
      ctx,
      mx,
      my,
      2,
      2,
      m % 2 === 0 ? 'rgba(167, 243, 208, 0.78)' : 'rgba(254, 240, 138, 0.78)'
    );
  }

  // Dark mossy RPG foreground cliff base under Eduardo & Pedro (clean frame for Story Box at bottom)
  if (isPortrait) {
    px(ctx, 0, fgCharY - 4, width, height - (fgCharY - 4), '#0b141a');
    px(ctx, 0, fgCharY - 6, width, 4, '#1b382a');
    px(ctx, 0, fgCharY + 12, width, height - (fgCharY + 12), '#060811');
  }

  // 7. Eduardo (Left, White, Dark Hair) & Pedro (Right, Moreno, Dark Hair)
  const charScale = isPortrait ? 0.9 : 1.32;
  const charOffsetX = isPortrait ? 38 : 66;
  drawPixelCharacter(ctx, 'eduardo', {
    x: charOffsetX,
    y: fgCharY,
    scale: charScale,
    flip: false,
    pose: 'idle',
    expression: 'happy',
    frame,
    rimColor: '#a7f3d0',
  });

  drawPixelCharacter(ctx, 'pedro_david', {
    x: width - charOffsetX,
    y: fgCharY,
    scale: charScale,
    flip: true,
    pose: 'idle',
    expression: 'happy',
    frame: frame + 12,
    rimColor: '#a7f3d0',
  });
}
