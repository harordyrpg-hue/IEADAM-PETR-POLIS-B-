import { drawPixelCharacter } from '../christmas/pixelCharacters.js';

export const DAVID_PIXEL_W = 480;
export const DAVID_PIXEL_H = 270;

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const SPRITE_CACHE = new Map<string, HTMLCanvasElement>();

export function computeDavidPixelDimensions(
  viewW: number,
  viewH: number
): { width: number; height: number; isPortrait: boolean } {
  const safeW = Math.max(viewW, 1);
  const safeH = Math.max(viewH, 1);
  const isPortrait = safeH > safeW;

  if (isPortrait) {
    const width = 300;
    const height = Math.max(420, Math.min(620, Math.round(width * (safeH / safeW))));
    return { width, height, isPortrait: true };
  }

  const height = 270;
  const width = Math.max(440, Math.min(580, Math.round(height * (safeW / safeH))));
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

function fillEllipse(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string
) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
  c.fill();
}

function fillPoly(c: CanvasRenderingContext2D, pts: [number, number][], color: string) {
  if (pts.length < 3) return;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    c.lineTo(pts[i][0], pts[i][1]);
  }
  c.closePath();
  c.fill();
}

/**
 * Rasterizes smooth polygons/ellipses onto an offscreen canvas with the exact same
 * alpha threshold + crisp 1px dark pixel outline (#17101c) used in "A História de Jesus".
 */
function rasterizeOutlinedSprite(
  cacheKey: string,
  w: number,
  h: number,
  drawFn: (c: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const hit = SPRITE_CACHE.get(cacheKey);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  if (!c) return canvas;

  drawFn(c);

  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  const solid = new Uint8Array(w * h);

  for (let i = 0; i < w * h; i++) {
    if (d[i * 4 + 3] >= 112) {
      d[i * 4 + 3] = 255;
      solid[i] = 1;
    } else {
      d[i * 4 + 3] = 0;
    }
  }

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (solid[idx] === 0) {
        if (solid[idx - 1] || solid[idx + 1] || solid[idx - w] || solid[idx + w]) {
          const p4 = idx * 4;
          d[p4] = 23;
          d[p4 + 1] = 16;
          d[p4 + 2] = 28;
          d[p4 + 3] = 255;
        }
      }
    }
  }

  c.putImageData(img, 0, 0);
  if (SPRITE_CACHE.size > 160) {
    const first = SPRITE_CACHE.keys().next().value;
    if (first) SPRITE_CACHE.delete(first);
  }
  SPRITE_CACHE.set(cacheKey, canvas);
  return canvas;
}

function getThroneSprite(): HTMLCanvasElement {
  return rasterizeOutlinedSprite('throne_god_v2', 88, 92, (c) => {
    // Stepped white marble & gold heavenly dais
    fillPoly(c, [[10, 82], [78, 82], [82, 88], [6, 88]], '#94a3b8');
    fillPoly(c, [[14, 76], [74, 76], [78, 82], [10, 82]], '#e2e8f0');
    fillPoly(c, [[19, 71], [69, 71], [73, 76], [15, 76]], '#ffffff');
    fillPoly(c, [[22, 68], [66, 68], [68, 71], [20, 71]], '#facc15');

    // Ornate carved golden backrest arch
    fillPoly(
      c,
      [
        [24, 68],
        [24, 24],
        [34, 12],
        [44, 7],
        [54, 12],
        [64, 24],
        [64, 68],
      ],
      '#b45309'
    );
    fillPoly(
      c,
      [
        [26, 68],
        [26, 26],
        [35, 15],
        [44, 10],
        [53, 15],
        [62, 26],
        [62, 68],
      ],
      '#f59e0b'
    );
    fillPoly(
      c,
      [
        [30, 62],
        [30, 29],
        [37, 20],
        [44, 16],
        [51, 20],
        [58, 29],
        [58, 62],
      ],
      '#fef08a'
    );
    fillPoly(
      c,
      [
        [34, 58],
        [34, 32],
        [44, 22],
        [54, 32],
        [54, 58],
      ],
      '#ffffff'
    );

    // Emerald crown jewel & gold trim
    fillPoly(c, [[44, 11], [48, 15], [44, 19], [40, 15]], '#10b981');
    fillEllipse(c, 44, 14, 1.5, 1.5, '#a7f3d0');

    // Side golden pillars & armrests
    fillPoly(c, [[19, 44], [27, 44], [27, 68], [19, 68]], '#d97706');
    fillPoly(c, [[21, 45], [25, 45], [25, 67], [21, 67]], '#fde047');
    fillPoly(c, [[61, 44], [69, 44], [69, 68], [61, 68]], '#d97706');
    fillPoly(c, [[63, 45], [67, 45], [67, 67], [63, 67]], '#fde047');

    // Emerald royal seat cushion
    fillPoly(c, [[27, 56], [61, 56], [62, 65], [26, 65]], '#065f46');
    fillPoly(c, [[28, 56], [60, 56], [60, 60], [28, 60]], '#34d399');
  });
}

function getFlyingAngelSprite(wingPhase: number): HTMLCanvasElement {
  return rasterizeOutlinedSprite(`angel_fly_${wingPhase}`, 76, 64, (c) => {
    const wy = wingPhase === 0 ? -7 : wingPhase === 1 ? 0 : 7;

    // Sweeping feathered back wing
    fillPoly(
      c,
      [
        [34, 30],
        [10, 12 + wy],
        [4, 22 + wy],
        [12, 30 + wy * 0.6],
        [28, 35],
      ],
      '#cbd5e1'
    );
    fillPoly(
      c,
      [
        [32, 30],
        [13, 15 + wy],
        [8, 22 + wy],
        [24, 32],
      ],
      '#ffffff'
    );

    // Sweeping feathered far wing
    fillPoly(
      c,
      [
        [44, 28],
        [66, 12 + wy],
        [70, 22 + wy],
        [56, 31 + wy * 0.6],
        [44, 34],
      ],
      '#e2e8f0'
    );
    fillPoly(
      c,
      [
        [45, 29],
        [63, 15 + wy],
        [66, 21 + wy],
        [49, 31],
      ],
      '#ffffff'
    );

    // Flowing sunlit white robe & golden sash
    fillPoly(
      c,
      [
        [33, 24],
        [44, 24],
        [48, 49],
        [26, 52],
      ],
      '#e2e8f0'
    );
    fillPoly(
      c,
      [
        [35, 25],
        [44, 25],
        [46, 48],
        [30, 49],
      ],
      '#ffffff'
    );
    fillPoly(
      c,
      [
        [34, 33],
        [44, 34],
        [42, 46],
        [33, 45],
      ],
      '#fde047'
    );

    // Outstretched arms
    fillPoly(c, [[42, 26], [53, 22], [54, 26], [43, 30]], '#ffffff');
    fillEllipse(c, 55, 24, 2.5, 2.2, '#ffe2c7');

    // Warm expressive face, golden locks & halo
    fillEllipse(c, 39, 18, 6.2, 6.5, '#ffe2c7');
    fillPoly(c, [[32, 16], [36, 11], [44, 12], [44, 17], [37, 17], [33, 23]], '#facc15');
    fillEllipse(c, 37, 13.5, 4, 1.8, '#fef08a');
    c.fillStyle = '#17101c';
    c.fillRect(41, 17, 2, 2);
  });
}

function getLionSprite(blink: boolean, tailUp: boolean): HTMLCanvasElement {
  return rasterizeOutlinedSprite(`lion_tame_${blink ? 1 : 0}_${tailUp ? 1 : 0}`, 96, 60, (c) => {
    const tailY = tailUp ? -5 : 2;
    // Curved tail with dark fur tuft
    fillPoly(
      c,
      [
        [22, 38],
        [10, 36 + tailY * 0.4],
        [7, 29 + tailY],
        [12, 28 + tailY],
        [14, 34 + tailY * 0.4],
        [25, 35],
      ],
      '#d97706'
    );
    fillEllipse(c, 9, 27 + tailY, 4.5, 4.5, '#78350f');

    // Sculpted resting tawny haunches & noble back
    fillEllipse(c, 34, 38, 17, 12, '#d97706');
    fillEllipse(c, 48, 37, 15, 13, '#f59e0b');
    fillEllipse(c, 46, 33, 11, 7, '#fbbf24');

    // Calm extended front legs & soft golden paws
    fillPoly(c, [[52, 42], [80, 44], [81, 51], [51, 50]], '#f59e0b');
    fillEllipse(c, 81, 48, 5, 3.5, '#fde68a');
    fillEllipse(c, 33, 47, 7, 3.5, '#b45309');

    // Rich multi-layered chestnut & amber Mane
    fillEllipse(c, 61, 27, 16, 16.5, '#78350f');
    fillPoly(
      c,
      [
        [46, 22],
        [54, 10],
        [66, 9],
        [75, 18],
        [76, 34],
        [64, 43],
        [49, 41],
      ],
      '#92400e'
    );
    fillEllipse(c, 63, 25, 13, 13, '#b45309');

    // Gentle noble Lion Face inside Mane
    fillEllipse(c, 67, 27, 9.8, 9.5, '#f59e0b');
    fillEllipse(c, 71, 30, 6.2, 5.2, '#fcd34d');
    // Rounded ears
    fillEllipse(c, 57, 16, 3.5, 3.5, '#d97706');
    fillEllipse(c, 71, 16, 3.5, 3.5, '#f59e0b');

    // Expressive peaceful eyes
    if (blink) {
      c.fillStyle = '#29150c';
      c.fillRect(64, 24, 4, 1.5);
      c.fillRect(71, 24, 4, 1.5);
    } else {
      c.fillStyle = '#17101c';
      c.fillRect(64, 23, 3, 3);
      c.fillRect(71, 23, 3, 3);
      c.fillStyle = '#ffffff';
      c.fillRect(64, 23, 1.5, 1.5);
      c.fillRect(71, 23, 1.5, 1.5);
    }
    // Triangle nose & calm smile
    fillPoly(c, [[70, 28], [75, 28], [72.5, 31]], '#451a03');
    c.fillStyle = '#78350f';
    c.fillRect(69, 32, 6, 1.5);
  });
}

function getLambSprite(resting: boolean): HTMLCanvasElement {
  return rasterizeOutlinedSprite(`lamb_${resting ? 'rest' : 'stand'}`, 48, 44, (c) => {
    if (!resting) {
      [14, 19, 25, 30].forEach((lx) => {
        fillPoly(c, [[lx, 26], [lx + 3.2, 26], [lx + 3, 38], [lx, 38]], '#4a3a4d');
      });
    }

    const baseY = resting ? 28 : 22;
    const puffs = [
      { ox: 14, oy: baseY, r: 7 },
      { ox: 22, oy: baseY - 3, r: 8.5 },
      { ox: 29, oy: baseY, r: 7 },
      { ox: 18, oy: baseY + 3, r: 6.5 },
      { ox: 26, oy: baseY + 3, r: 6.5 },
    ];
    puffs.forEach((p) => fillEllipse(c, p.ox, p.oy, p.r, p.r, '#e2e8f0'));
    puffs.forEach((p) => fillEllipse(c, p.ox, p.oy - 2, p.r - 2, p.r - 2, '#ffffff'));

    // Cute outlined head & floppy ear
    const hy = resting ? 24 : 18;
    fillEllipse(c, 35, hy, 6.2, 6, '#f4e1d2');
    fillEllipse(c, 29.5, hy + 1, 2.5, 4.2, '#ccb09d');
    c.fillStyle = '#17101c';
    c.fillRect(36, hy - 2, 2.2, 2.4);
    c.fillStyle = '#ffffff';
    c.fillRect(36, hy - 2, 1, 1);
    c.fillStyle = '#e11d48';
    c.fillRect(39, hy + 1, 2, 1.5);
  });
}

function getCentralTreeSprite(): HTMLCanvasElement {
  return rasterizeOutlinedSprite('central_paradise_tree_v2', 136, 134, (c) => {
    // Sculpted ancient roots & shaded trunk
    fillPoly(
      c,
      [
        [56, 128],
        [44, 129],
        [58, 114],
        [59, 64],
        [77, 64],
        [78, 114],
        [92, 129],
        [80, 128],
        [68, 121],
      ],
      '#59361f'
    );
    fillPoly(
      c,
      [
        [61, 124],
        [62, 64],
        [69, 64],
        [68, 122],
      ],
      '#7c4c2c'
    );
    fillPoly(
      c,
      [
        [68, 72],
        [46, 54],
        [51, 50],
        [68, 63],
        [86, 50],
        [90, 54],
        [72, 72],
      ],
      '#59361f'
    );

    // Rich layered canopy clusters with sunlight highlights
    const canopy = [
      { cx: 36, cy: 58, rx: 24, ry: 20 },
      { cx: 100, cy: 56, rx: 24, ry: 20 },
      { cx: 48, cy: 36, rx: 26, ry: 22 },
      { cx: 88, cy: 35, rx: 25, ry: 22 },
      { cx: 68, cy: 24, rx: 28, ry: 21 },
      { cx: 68, cy: 48, rx: 32, ry: 22 },
    ];
    canopy.forEach((b) => fillEllipse(c, b.cx, b.cy, b.rx, b.ry, '#164225'));
    canopy.forEach((b) => fillEllipse(c, b.cx - 2, b.cy - 4, b.rx * 0.82, b.ry * 0.78, '#26693a'));
    canopy.forEach((b) => fillEllipse(c, b.cx - 3, b.cy - 8, b.rx * 0.5, b.ry * 0.45, '#4aa35a'));

    // Top heavenly emerald glow & colorful songbirds perched on branches
    fillEllipse(c, 68, 12, 18, 6, '#6ee7b7');
    fillEllipse(c, 34, 52, 4, 2.5, '#0ea5e9');
    fillEllipse(c, 37, 50, 2.5, 2, '#fef08a');
    fillEllipse(c, 98, 42, 4, 2.5, '#f43f5e');
    fillEllipse(c, 101, 40, 2.5, 2, '#fef08a');
  });
}

function getBirdSprite(flapIndex: number, color: string): HTMLCanvasElement {
  return rasterizeOutlinedSprite(`bird_${flapIndex}_${color}`, 22, 18, (c) => {
    const wy = flapIndex === 0 ? 4 : flapIndex === 1 ? 8 : 13;
    fillEllipse(c, 11, 9, 4.5, 2.5, color);
    fillPoly(c, [[9, 9], [4, wy], [13, 8]], color);
    fillPoly(c, [[12, 9], [18, wy], [14, 8]], '#f8fafc');
    c.fillStyle = '#facc15';
    c.fillRect(15, 8, 3, 1.5);
  });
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
  const count = Math.round((width * maxY) / 880);
  for (let i = 0; i < count; i++) {
    const sx = Math.floor(hash2(i * 5 + 3) * width);
    const sy = Math.floor(hash2(i * 9 + 1) * maxY);
    const twinkle = Math.floor((frame + i * 19) / 24) % 4;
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
  drawPixelDisc(ctx, cx, cy - 10, outerR - 14, 'rgba(110, 231, 183, 0.16)');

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
      const by = cy + sin * (r * 0.86);
      px(ctx, bx, by, 3, 3, b.col);
    });
  }

  for (let s = 0; s < 8; s++) {
    const t = ((frame * 0.018 + s * 0.125) % 1) * Math.PI;
    const r = outerR - 9;
    const sx = cx - Math.cos(t) * r;
    const sy = cy - Math.sin(t) * (r * 0.86);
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
  const drift = Math.sin(frame * 0.015) * 6;
  const topCol = lightningBoost > 0.3 ? '#e0f2fe' : '#dbeafe';
  const midCol = lightningBoost > 0.3 ? '#7dd3fc' : '#94a3b8';
  const botCol = '#475569';

  const banks = [
    { cx: throneCx - width * 0.3 + drift * 0.6, cy: throneBaseY + 5, rx: 52, ry: 14 },
    { cx: throneCx - width * 0.15 + drift * 0.4, cy: throneBaseY + 12, rx: 46, ry: 12 },
    { cx: throneCx + width * 0.15 - drift * 0.4, cy: throneBaseY + 12, rx: 48, ry: 12 },
    { cx: throneCx + width * 0.3 - drift * 0.6, cy: throneBaseY + 5, rx: 52, ry: 14 },
    { cx: throneCx, cy: throneBaseY + 10, rx: 82, ry: 15 },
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
                dy < -b.ry * 0.45
                  ? '#ffffff'
                  : dy < 0
                  ? topCol
                  : dy < b.ry * 0.45
                  ? midCol
                  : botCol;
              px(ctx, wx, wy, 1, 1, col);
            }
          }
        }
      }
    }
  });
}

function drawCelestialLightning(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  spreadX: number,
  frame: number
): number {
  const cycle = frame % 92;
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
      [cx - spreadX * 0.44, baseY - 18],
      [cx - spreadX * 0.65, baseY - 2],
      [cx - spreadX * 0.52, baseY + 6],
      [cx - spreadX * 0.78, baseY + 22],
      [cx - spreadX * 0.64, baseY + 28],
      [cx - spreadX * 0.85, baseY + 42],
    ]);
    drawPixelDisc(ctx, cx - spreadX * 0.62, baseY + 8, 20, 'rgba(167, 243, 208, 0.26)');
  }
  if (flashRight) {
    drawBolt([
      [cx + spreadX * 0.44, baseY - 18],
      [cx + spreadX * 0.65, baseY - 2],
      [cx + spreadX * 0.52, baseY + 6],
      [cx + spreadX * 0.78, baseY + 22],
      [cx + spreadX * 0.64, baseY + 28],
      [cx + spreadX * 0.85, baseY + 42],
    ]);
    drawPixelDisc(ctx, cx + spreadX * 0.62, baseY + 8, 20, 'rgba(167, 243, 208, 0.26)');
  }
  return 0.75;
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

  // Clean proportional vertical anchors
  const skyEnd = isPortrait ? Math.round(height * 0.42) : Math.round(height * 0.55);
  const throneBaseY = isPortrait ? Math.round(skyEnd * 0.72) : Math.round(skyEnd * 0.68);
  const gardenBaseY = isPortrait ? Math.round(height * 0.72) : Math.round(height * 0.88);
  const fgCharY = isPortrait ? Math.round(height * 0.84) : Math.round(height * 0.96);

  // 1. Bayer Dithered Starry Sky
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

  // 2. Emerald Rainbow, Lightning & Clouds
  const rainbowR = isPortrait ? 72 : 76;
  drawEmeraldRainbow(ctx, cx, throneBaseY + 2, rainbowR, frame);
  const lightningBoost = drawCelestialLightning(
    ctx,
    cx,
    throneBaseY,
    isPortrait ? 86 : 102,
    frame
  );
  drawHeavenlyClouds(ctx, width, cx, throneBaseY, frame, lightningBoost);

  // Soft volumetric heavenly light cone shining down onto the central tree
  ctx.fillStyle = 'rgba(167, 243, 208, 0.08)';
  ctx.beginPath();
  ctx.moveTo(cx - 26, throneBaseY);
  ctx.lineTo(cx + 26, throneBaseY);
  ctx.lineTo(cx + 88, gardenBaseY);
  ctx.lineTo(cx - 88, gardenBaseY);
  ctx.closePath();
  ctx.fill();

  // 3. Detailed Outlined Throne of God + Glow
  const glowPulse = Math.sin(frame * 0.06) * 3;
  drawPixelDisc(ctx, cx, throneBaseY - 26, 36 + glowPulse, 'rgba(254, 249, 195, 0.24)');
  drawPixelDisc(ctx, cx, throneBaseY - 26, 20 + glowPulse * 0.5, 'rgba(255, 255, 255, 0.4)');
  const throneSprite = getThroneSprite();
  const throneScale = isPortrait ? 0.82 : 0.72;
  const tW = Math.round(throneSprite.width * throneScale);
  const tH = Math.round(throneSprite.height * throneScale);
  ctx.drawImage(throneSprite, Math.round(cx - tW / 2), Math.round(throneBaseY - tH + 8), tW, tH);

  // 4. Radiant Haloed Lamb standing immediately to the RIGHT of the Throne
  const lambStandSprite = getLambSprite(false);
  const lScale = isPortrait ? 0.78 : 0.74;
  const lW = Math.round(lambStandSprite.width * lScale);
  const lH = Math.round(lambStandSprite.height * lScale);
  const lambBob = Math.round(Math.sin(frame * 0.05) * 1.5);
  const throneLambX = cx + (isPortrait ? 46 : 48);
  const throneLambY = throneBaseY - lH + 6 + lambBob;
  drawPixelDisc(ctx, throneLambX, throneLambY + lH * 0.45, 19, 'rgba(254, 249, 195, 0.38)');
  ctx.save();
  ctx.translate(throneLambX, throneLambY);
  ctx.scale(-1, 1);
  ctx.drawImage(lambStandSprite, Math.round(-lW / 2), 0, lW, lH);
  ctx.restore();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(throneLambX - 7, throneLambY + 1, 5.5, 1.8, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 5. Four Detailed Outlined Winged Angels flying around the Throne
  const wingPhase = Math.floor(frame / 10) % 3;
  const angelSprite = getFlyingAngelSprite(wingPhase);
  const orbA = Math.sin(frame * 0.036) * 5;
  const orbB = Math.cos(frame * 0.04) * 4;
  const angels = [
    { x: cx - (isPortrait ? 92 : 108), y: throneBaseY - 32 + orbA, s: 0.76, flip: false },
    { x: cx - (isPortrait ? 64 : 74), y: throneBaseY - 62 - orbB, s: 0.58, flip: false },
    { x: cx + (isPortrait ? 94 : 110), y: throneBaseY - 32 - orbA, s: 0.76, flip: true },
    { x: cx + (isPortrait ? 66 : 76), y: throneBaseY - 62 + orbB, s: 0.58, flip: true },
  ];
  angels.forEach((a) => {
    const aw = Math.round(angelSprite.width * a.s);
    const ah = Math.round(angelSprite.height * a.s);
    ctx.save();
    ctx.translate(Math.round(a.x), Math.round(a.y));
    if (a.flip) ctx.scale(-1, 1);
    ctx.drawImage(angelSprite, Math.round(-aw / 2), Math.round(-ah / 2), aw, ah);
    ctx.restore();
  });

  // 6. Distant Sanctuary Hills, Crystal Stream & Framing Garden Trees
  const horizonY = skyEnd + (isPortrait ? 12 : 8);
  for (let x = 0; x < width; x += 2) {
    const hillY = Math.floor(horizonY + Math.sin(x * 0.016) * 7 + Math.cos(x * 0.035) * 3);
    px(ctx, x, hillY, 2, height - hillY, '#1d4a34');
  }
  px(ctx, 0, horizonY + 18, width, height - (horizonY + 18), '#2c6b42');
  px(ctx, 0, gardenBaseY - 28, width, height - (gardenBaseY - 28), '#36804b');

  // Crystal stream winding behind central tree
  const streamStart = horizonY + 10;
  const streamEnd = gardenBaseY - 20;
  for (let sy = streamStart; sy < streamEnd; sy += 2) {
    const rx = cx + 32 + Math.floor(Math.sin(sy * 0.14) * 14);
    const rw = 20 + (sy - streamStart) * 0.45;
    px(ctx, rx, sy, rw, 2, '#0284c7');
    if ((sy + Math.floor(frame / 7)) % 8 === 0) {
      px(ctx, rx + 4, sy, 9, 1, '#a7f3d0');
    }
  }

  // Side framing garden trees
  px(ctx, 14, horizonY - 22, 6, 44, '#3b2213');
  drawPixelDisc(ctx, 17, horizonY - 26, 17, '#164225');
  drawPixelDisc(ctx, 17, horizonY - 30, 12, '#26693a');
  px(ctx, width - 20, horizonY - 22, 6, 44, '#3b2213');
  drawPixelDisc(ctx, width - 17, horizonY - 26, 17, '#164225');
  drawPixelDisc(ctx, width - 17, horizonY - 30, 12, '#26693a');

  // 7. Central Paradise Tree + Flying Outlined Songbirds + Resting Lamb + Tame Lion
  const treeSprite = getCentralTreeSprite();
  const treeScale = isPortrait ? 0.92 : 0.88;
  const trW = Math.round(treeSprite.width * treeScale);
  const trH = Math.round(treeSprite.height * treeScale);
  ctx.drawImage(
    treeSprite,
    Math.round(cx - trW / 2),
    Math.round(gardenBaseY - trH + 8),
    trW,
    trH
  );

  // Flying outlined songbirds gliding across the sky/valley
  const birdColors = ['#ffffff', '#fef08a', '#bae6fd', '#fca5a5'];
  birdColors.forEach((bCol, idx) => {
    const bFlap = Math.floor((frame + idx * 5) / 8) % 3;
    const bSprite = getBirdSprite(bFlap, bCol);
    const bx = Math.round(((idx * 0.24 * width + frame * (0.4 + idx * 0.08)) % (width + 32)) - 16);
    const by = Math.round(skyEnd - 6 + (idx % 2) * 18 + Math.sin(frame * 0.05 + idx * 2) * 4);
    ctx.drawImage(bSprite, bx, by);
  });

  // Resting Fluffy Lamb underneath the tree
  const lambRestSprite = getLambSprite(true);
  const lrW = Math.round(lambRestSprite.width * (isPortrait ? 0.8 : 0.78));
  const lrH = Math.round(lambRestSprite.height * (isPortrait ? 0.8 : 0.78));
  const lambRestX = cx + (isPortrait ? 18 : 24);
  const lambRestY = gardenBaseY - lrH + 10;
  ctx.save();
  ctx.translate(lambRestX, lambRestY);
  ctx.scale(-1, 1);
  ctx.drawImage(lambRestSprite, Math.round(-lrW / 2), 0, lrW, lrH);
  ctx.restore();

  // Noble Outlined Tame Lion resting beside the tree
  const blink = frame % 160 > 154;
  const tailUp = Math.floor(frame / 28) % 2 === 0;
  const lionSprite = getLionSprite(blink, tailUp);
  const lionScale = isPortrait ? 0.78 : 0.76;
  const liW = Math.round(lionSprite.width * lionScale);
  const liH = Math.round(lionSprite.height * lionScale);
  ctx.drawImage(
    lionSprite,
    Math.round(cx - (isPortrait ? 32 : 42) - liW / 2),
    Math.round(gardenBaseY - liH + 10),
    liW,
    liH
  );

  // Wildflowers & swaying grass + floating paradise motes
  for (let gx = 4; gx < width; gx += 14) {
    const sway = Math.round(Math.sin(frame * 0.04 + gx * 0.1) * 1.5);
    const gy = fgCharY - 6;
    px(ctx, gx, gy, 2, 7, '#163822');
    px(ctx, gx + sway, gy - 4, 2, 5, '#3b824f');
  }
  for (let i = 0; i < 14; i++) {
    const fx = Math.round(width * 0.2 + (i / 13) * (width * 0.6));
    const fy = gardenBaseY - 14 + (i % 3) * 8;
    px(ctx, fx, fy - 2, 1, 5, '#166534');
    px(ctx, fx - 1, fy - 3, 3, 3, i % 3 === 0 ? '#f43f5e' : i % 3 === 1 ? '#facc15' : '#6ee7b7');
  }
  for (let m = 0; m < 10; m++) {
    const mx = Math.round(
      width * 0.16 + ((m * 33 + Math.floor(frame * 0.14)) % Math.round(width * 0.68))
    );
    const my = Math.round(
      skyEnd +
        20 +
        ((m * 19 + Math.floor(Math.sin(frame * 0.04 + m) * 14)) % Math.max(40, gardenBaseY - skyEnd))
    );
    px(
      ctx,
      mx,
      my,
      2,
      2,
      m % 2 === 0 ? 'rgba(167, 243, 208, 0.78)' : 'rgba(254, 240, 138, 0.78)'
    );
  }

  // Dark foreground stone cliff under Eduardo & Pedro in Portrait so Story Box sits cleanly
  if (isPortrait) {
    px(ctx, 0, fgCharY - 4, width, height - (fgCharY - 4), '#0b141a');
    px(ctx, 0, fgCharY - 6, width, 4, '#1b382a');
    px(ctx, 0, fgCharY + 14, width, height - (fgCharY + 14), '#060811');
  }

  // 8. Eduardo (Left, White, Dark Hair, Modern Casual Clothes) & Pedro (Right, Moreno, Dark Hair, Modern Casual Clothes)
  const charScale = isPortrait ? 1.05 : 1.32;
  const charOffsetX = isPortrait ? 46 : 68;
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
