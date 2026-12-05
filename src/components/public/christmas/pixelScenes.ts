import { ChristmasAvatarGender } from '../../../types.js';
import { drawPixelCharacter } from './pixelCharacters.js';

export const PIXEL_W = 320;
export const PIXEL_H = 180;

export interface SceneRenderParams {
  sceneId: string; // 'welcome' | 'intro_1' | ... | 'final_2' | 'thanks'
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

/**
 * True 4x4 Bayer Matrix Dithered Sky (matches the soft layered indie-pixel skies in Until Then)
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
      const ditherH = Math.min(8, Math.floor(b.h * 0.45));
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
  colorA: string,
  colorB: string,
  minX = 0,
  maxX = PIXEL_W,
  baseY = 44
) {
  const drift = (frame * 0.14) % (maxX - minX + 120);
  const clusters = [
    { ox: 24, y: baseY, w: 66, h: 14 },
    { ox: 120, y: baseY - 12, w: 82, h: 16 },
    { ox: 220, y: baseY + 4, w: 70, h: 12 },
  ];
  clusters.forEach((c) => {
    const cx = minX + ((c.ox + drift) % (maxX - minX + 60)) - 30;
    for (let dy = 0; dy < c.h; dy++) {
      for (let dx = 0; dx < c.w; dx++) {
        const nx = (dx / c.w) * 2 - 1;
        const ny = (dy / c.h) * 2 - 1;
        const dist = nx * nx + ny * ny;
        if (dist < 0.72) {
          const worldX = Math.round(cx + dx);
          if (worldX >= minX && worldX < maxX) {
            const bayer = BAYER_4X4[(c.y + dy) & 3][worldX & 3];
            if (dist < 0.42 || bayer > dist * 14) {
              px(ctx, worldX, c.y + dy, 1, 1, dy < c.h * 0.45 ? colorA : colorB);
            }
          }
        }
      }
    }
  });
}

function drawStarfield(ctx: CanvasRenderingContext2D, frame: number, count = 52, maxY = 120) {
  for (let i = 0; i < count; i++) {
    const sx = Math.floor(hash2(i * 3 + 1) * PIXEL_W);
    const sy = Math.floor(hash2(i * 7 + 2) * maxY);
    const twinkle = Math.floor((frame + i * 11) / 14) % 4;
    if (i % 6 === 0) {
      const col = twinkle === 0 ? '#ffffff' : twinkle === 1 ? '#fef08a' : '#93c5fd';
      px(ctx, sx, sy, 2, 2, col);
    } else {
      const col = twinkle === 0 ? '#f1f5f9' : '#64748b';
      px(ctx, sx, sy, 1, 1, col);
    }
  }
}

function drawBethlehemStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, frame: number, size = 1) {
  const pulse = Math.floor(frame / 10) % 2;
  const rLong = Math.round((11 + pulse * 2) * size);
  const rShort = Math.round((6 + pulse) * size);

  ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
  ctx.fillRect(cx - rLong, cy - rLong, rLong * 2, rLong * 2);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
  ctx.fillRect(cx - rShort, cy - rShort, rShort * 2, rShort * 2);

  px(ctx, cx, cy - rLong, 1, rLong * 2 + 1, '#fef08a');
  px(ctx, cx - rLong, cy, rLong * 2 + 1, 1, '#fef08a');
  px(ctx, cx - rShort, cy - rShort, 1, 1, '#fde047');
  px(ctx, cx + rShort, cy - rShort, 1, 1, '#fde047');
  px(ctx, cx - rShort, cy + rShort, 1, 1, '#fde047');
  px(ctx, cx + rShort, cy + rShort, 1, 1, '#fde047');

  px(ctx, cx - 1, cy - 1, 3, 3, '#ffffff');
}

function drawBethlehemSilhouette(ctx: CanvasRenderingContext2D, baseY: number, frame: number) {
  // Far misty mountain haze (Until Then depth)
  for (let x = 0; x < PIXEL_W; x += 2) {
    const farH = Math.floor(22 + Math.sin(x * 0.022 + 1.2) * 8);
    px(ctx, x, baseY - farH, 2, farH, '#253152');
  }

  // Midground hills
  for (let x = 0; x < PIXEL_W; x += 2) {
    const hillH = Math.floor(14 + Math.sin(x * 0.035) * 6 + Math.cos(x * 0.08) * 3);
    px(ctx, x, baseY - hillH, 2, hillH, '#161d36');
  }

  // Clustered stone houses with domes & warm lantern light
  const houses = [
    { x: 24, w: 30, h: 22, dome: true },
    { x: 56, w: 22, h: 16, dome: false },
    { x: 84, w: 34, h: 26, dome: true },
    { x: 122, w: 26, h: 19, dome: false },
    { x: 156, w: 36, h: 28, dome: true },
    { x: 198, w: 24, h: 18, dome: false },
    { x: 228, w: 32, h: 23, dome: true },
    { x: 264, w: 30, h: 19, dome: false },
  ];
  houses.forEach((h, idx) => {
    px(ctx, h.x, baseY - h.h, h.w, h.h, '#1c2340');
    px(ctx, h.x + h.w - 5, baseY - h.h, 5, h.h, '#12172b');
    px(ctx, h.x, baseY - h.h, h.w, 2, '#34406b'); // subtle top moonlight rim
    if (h.dome) {
      px(ctx, h.x + 6, baseY - h.h - 5, h.w - 12, 5, '#262f52');
      px(ctx, h.x + 9, baseY - h.h - 8, h.w - 18, 3, '#333f6b');
    }
    const flicker = (Math.floor(frame / 18) + idx) % 3 === 0 ? '#fde047' : '#f59e0b';
    px(ctx, h.x + 7, baseY - h.h + 6, 4, 5, flicker);
    if (h.w > 26) {
      px(ctx, h.x + 17, baseY - h.h + 7, 3, 4, '#fbbf24');
    }
  });
}

function drawPixelTree(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, frame: number, seed = 1) {
  const sway = Math.floor(Math.sin(frame * 0.07 + seed) * 1.1);
  const trunkH = Math.floor(h * 0.45);
  px(ctx, x - 3, y - trunkH, 5, trunkH, '#4a2e1b');
  px(ctx, x - 2, y - trunkH, 2, trunkH, '#6e472b');
  const cy = y - trunkH;
  // Layered foliage clusters with highlight + shadow
  px(ctx, x - 14 + sway, cy - 11, 28, 13, '#1a4726');
  px(ctx, x - 12 + sway, cy - 17, 24, 12, '#276937');
  px(ctx, x - 8 + sway, cy - 22, 16, 8, '#3b8c4c');
  px(ctx, x - 4 + sway, cy - 22, 10, 3, '#5cb36a');
}

function drawSheep(ctx: CanvasRenderingContext2D, x: number, y: number, flip: boolean, frame: number, phaseShift = 0) {
  const hop = Math.floor((frame + phaseShift) / 14) % 2 === 0 ? 0 : -1;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + hop));
  ctx.scale(flip ? -1 : 1, 1);
  px(ctx, -5, -4, 2, 4, '#1e293b');
  px(ctx, -1, -4, 2, 4, '#1e293b');
  px(ctx, 2, -4, 2, 4, '#1e293b');
  px(ctx, 5, -4, 2, 4, '#1e293b');
  px(ctx, -7, -10, 14, 7, '#cbd5e1');
  px(ctx, -6, -12, 12, 7, '#f8fafc');
  px(ctx, -4, -13, 8, 2, '#ffffff');
  px(ctx, 5, -10, 5, 5, '#334155');
  px(ctx, 8, -9, 1, 1, '#ffffff');
  ctx.restore();
}

function drawStoneTomb(ctx: CanvasRenderingContext2D, cx: number, groundY: number, openAmount: number, glowAlpha = 0) {
  px(ctx, cx - 42, groundY - 46, 84, 46, '#3b4559');
  px(ctx, cx - 35, groundY - 56, 70, 10, '#4f5d75');
  px(ctx, cx - 24, groundY - 62, 48, 6, '#64748b');
  px(ctx, cx - 20, groundY - 62, 36, 2, '#94a3b8'); // rim light
  px(ctx, cx - 32, groundY - 38, 10, 2, '#283040');
  px(ctx, cx + 22, groundY - 30, 12, 2, '#283040');

  px(ctx, cx - 15, groundY - 34, 30, 34, '#070912');
  px(ctx, cx - 12, groundY - 38, 24, 5, '#070912');

  if (glowAlpha > 0) {
    ctx.fillStyle = `rgba(254, 249, 195, ${Math.min(0.95, glowAlpha)})`;
    ctx.fillRect(cx - 12, groundY - 35, 24, 35);
    ctx.fillStyle = `rgba(250, 204, 21, ${Math.min(0.45, glowAlpha * 0.5)})`;
    ctx.beginPath();
    ctx.moveTo(cx - 12, groundY - 34);
    ctx.lineTo(cx + 12, groundY - 34);
    ctx.lineTo(cx + 68, groundY + 14);
    ctx.lineTo(cx - 68, groundY + 14);
    ctx.closePath();
    ctx.fill();
  }

  const stoneX = Math.round(cx + openAmount * 30);
  px(ctx, stoneX - 15, groundY - 32, 30, 32, '#475569');
  px(ctx, stoneX - 12, groundY - 35, 24, 35, '#64748b');
  px(ctx, stoneX - 11, groundY - 28, 8, 20, '#94a3b8');
  px(ctx, stoneX + 3, groundY - 24, 6, 18, '#334155');
}

function drawCross(ctx: CanvasRenderingContext2D, cx: number, baseY: number, height: number, rimColor = '#facc15', woodColor = '#3f2214') {
  const beamW = Math.max(4, Math.round(height * 0.09));
  const armW = Math.round(height * 0.5);
  const armY = baseY - Math.round(height * 0.74);

  ctx.fillStyle = rimColor;
  ctx.fillRect(cx - Math.floor(beamW / 2) - 1, baseY - height - 1, beamW + 2, height + 1);
  ctx.fillRect(cx - Math.floor(armW / 2) - 1, armY - 1, armW + 2, beamW + 2);

  px(ctx, cx - Math.floor(beamW / 2), baseY - height, beamW, height, woodColor);
  px(ctx, cx - Math.floor(armW / 2), armY, armW, beamW, woodColor);
}

function drawPixelBanner(ctx: CanvasRenderingContext2D, text: string, y: number, gold = true) {
  ctx.save();
  ctx.font = 'bold 9px Silkscreen, monospace';
  const tw = Math.ceil(ctx.measureText(text).width);
  const boxW = Math.min(PIXEL_W - 24, tw + 22);
  const boxX = Math.round((PIXEL_W - boxW) / 2);
  px(ctx, boxX, y, boxW, 18, '#05060c');
  px(ctx, boxX + 1, y + 1, boxW - 2, 16, gold ? '#9aa4ec' : '#e11d48');
  px(ctx, boxX + 2, y + 2, boxW - 4, 14, '#080914');
  ctx.fillStyle = gold ? '#fef08a' : '#fecdd3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, PIXEL_W / 2, y + 9, PIXEL_W - 36);
  ctx.restore();
}

/**
 * Pixel-stepped dark rounded bezel corners matching the indie cutscene framing in Until Then
 */
function drawPixelCinematicCorners(ctx: CanvasRenderingContext2D) {
  const c = '#030408';
  // Top-left
  px(ctx, 0, 0, 8, 2, c);
  px(ctx, 0, 2, 4, 2, c);
  px(ctx, 0, 4, 2, 4, c);
  // Top-right
  px(ctx, PIXEL_W - 8, 0, 8, 2, c);
  px(ctx, PIXEL_W - 4, 2, 4, 2, c);
  px(ctx, PIXEL_W - 2, 4, 2, 4, c);
  // Bottom-left
  px(ctx, 0, PIXEL_H - 2, 8, 2, c);
  px(ctx, 0, PIXEL_H - 4, 4, 2, c);
  px(ctx, 0, PIXEL_H - 8, 2, 4, c);
  // Bottom-right
  px(ctx, PIXEL_W - 8, PIXEL_H - 2, 8, 2, c);
  px(ctx, PIXEL_W - 4, PIXEL_H - 4, 4, 2, c);
  px(ctx, PIXEL_W - 2, PIXEL_H - 8, 2, 4, c);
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
    // BOAS-VINDAS (Fiel à imagem enviada: Estrela de Belém à direita, cidade iluminada, estábulo/manjedoura dourada, ovelha, cerca e personagem à esquerda)
    // =====================================================
    case 'welcome': {
      drawBayerSky(ctx, [
        { h: 28, color: '#07112e' },
        { h: 30, color: '#102254' },
        { h: 32, color: '#1c3775' },
        { h: 32, color: '#33599c' },
      ]);
      drawDitherClouds(ctx, frame, '#6988bd', '#3a578f', 0, PIXEL_W, 40);
      drawStarfield(ctx, frame, 58, 108);

      // Large radiant Star of Bethlehem in upper-right sky
      drawBethlehemStar(ctx, 252, 36, frame, 1.85);
      // Soft golden beam descending toward the manger
      ctx.fillStyle = 'rgba(254, 240, 138, 0.08)';
      ctx.fillRect(249, 44, 6, 78);

      // Misty background ridge & Bethlehem hillside town on right
      drawBethlehemSilhouette(ctx, 118, frame);

      // Rolling green hills & foreground pasture
      for (let x = 0; x < PIXEL_W; x += 3) {
        const mh = Math.floor(114 + Math.sin(x * 0.025) * 6);
        px(ctx, x, mh, 3, 180 - mh, '#284f3c');
      }
      px(ctx, 0, 132, PIXEL_W, 48, '#2b593c');
      px(ctx, 0, 148, PIXEL_W, 32, '#1f422c');

      // Lush cypress/olive tree on left
      drawPixelTree(ctx, 34, 132, 68, frame, 1);

      // Wooden pasture fence
      px(ctx, 0, 146, 138, 2, '#5c3c24');
      px(ctx, 0, 154, 138, 2, '#452b18');
      [18, 46, 76, 106, 132].forEach((fx) => {
        px(ctx, fx, 140, 3, 24, '#6e472b');
      });

      // Warm glowing wooden stable & manger on bottom-right!
      px(ctx, 212, 114, 78, 42, '#24160e'); // dark interior
      px(ctx, 206, 112, 90, 6, '#784824'); // roof beam
      px(ctx, 214, 104, 74, 8, '#a16838'); // pitched thatch roof
      px(ctx, 226, 98, 50, 6, '#c4864b');
      px(ctx, 214, 118, 6, 38, '#5c3c24');
      px(ctx, 282, 118, 6, 38, '#5c3c24');
      // Radiant golden manger glow inside stable
      ctx.fillStyle = 'rgba(254, 240, 138, 0.32)';
      ctx.fillRect(226, 120, 48, 36);
      px(ctx, 234, 142, 32, 12, '#784824');
      px(ctx, 236, 138, 28, 5, '#facc15');
      px(ctx, 240, 136, 20, 3, '#fef08a');

      // Fluffy pixel sheep beside right fence
      px(ctx, 280, 152, 40, 2, '#5c3c24');
      px(ctx, 280, 158, 40, 2, '#452b18');
      px(ctx, 286, 147, 3, 18, '#6e472b');
      px(ctx, 306, 147, 3, 18, '#6e472b');
      drawSheep(ctx, 294, 156, true, frame, 3);

      // Large foreground visitor/character on bottom-left admiring Bethlehem
      drawPixelCharacter(ctx, 'visitante_masc', {
        x: 48,
        y: 192,
        scale: 1.65,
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
      px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#020206');

      if (phase === 0) {
        if (phaseTicks > 8) {
          const stars = Math.min(34, Math.floor((phaseTicks - 8) * 0.65));
          drawStarfield(ctx, frame, stars, 175);
        }
        const radius = Math.floor(6 + grow * 46);
        const cx = 160 + Math.round(Math.sin(frame * 0.03) * 4);
        const cy = 72;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.12)';
        ctx.fillRect(cx - radius, cy - Math.floor(radius * 0.7), radius * 2, Math.floor(radius * 1.4));
        ctx.fillStyle = 'rgba(254, 249, 195, 0.25)';
        ctx.fillRect(cx - Math.floor(radius * 0.55), cy - Math.floor(radius * 0.4), radius, Math.floor(radius * 0.8));
        px(ctx, cx - 3, cy - 3, 6, 6, '#ffffff');
      } else {
        const camX = (frame * 0.35) % 80;
        // Dithered cosmic nebula ribbons
        drawDitherClouds(ctx, frame * 0.4, 'rgba(139, 92, 246, 0.24)', 'rgba(236, 72, 153, 0.16)', 0, PIXEL_W, 42);
        drawDitherClouds(ctx, frame * 0.2 + 80, 'rgba(56, 189, 248, 0.2)', 'rgba(99, 102, 241, 0.14)', 0, PIXEL_W, 84);
        drawStarfield(ctx, frame, 78, 165);

        // Spiral Galaxy cluster
        const gx = Math.round(238 - camX * 0.2);
        const gy = 54;
        for (let a = 0; a < 28; a++) {
          const ang = a * 0.45 + frame * 0.025;
          const dist = 2 + a * 1.15;
          px(
            ctx,
            gx + Math.cos(ang) * dist,
            gy + Math.sin(ang) * dist * 0.55,
            2,
            2,
            a < 9 ? '#fef08a' : '#c084fc'
          );
        }

        // Shaded ringed pixel planet
        const p1x = Math.round(78 - camX * 0.15);
        px(ctx, p1x - 11, 44, 22, 22, '#1d4ed8');
        px(ctx, p1x - 9, 46, 14, 12, '#38bdf8');
        px(ctx, p1x - 7, 47, 6, 5, '#bae6fd');
        px(ctx, p1x - 18, 54, 36, 3, '#fde047');

        const p2x = Math.round(168 - camX * 0.1);
        px(ctx, p2x - 8, 92, 16, 16, '#c2410c');
        px(ctx, p2x - 6, 94, 9, 7, '#fb923c');

        drawBethlehemStar(ctx, 160, 56, frame, 1.7);
      }
      break;
    }

    // =====================================================
    // INTRO 2 — A CRIAÇÃO (JARDIM DO ÉDEN)
    // =====================================================
    case 'intro_2': {
      drawBayerSky(ctx, [
        { h: 28, color: '#5899cf' },
        { h: 30, color: '#8abce0' },
        { h: 32, color: '#d7cde3' },
        { h: 26, color: '#f5dfc8' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#e9d8e4', 0, PIXEL_W, 38);
      px(ctx, 255, 22, 16, 16, '#fef08a');

      // Misty layered distant mountains
      for (let x = 0; x < PIXEL_W; x += 3) {
        const mh = Math.floor(28 + Math.sin(x * 0.025) * 10);
        px(ctx, x, 114 - mh, 3, mh, '#6e8c82');
      }

      // Rolling green hills & Eden meadow
      px(ctx, 0, 114, PIXEL_W, 66, '#2e7545');
      px(ctx, 0, 128, PIXEL_W, 52, '#388c52');

      // Sparkling blue river flowing
      for (let y = 132; y < 180; y += 2) {
        const rx = 192 + Math.floor(Math.sin(y * 0.18) * 14);
        const rw = 28 + (y - 132) * 0.7;
        px(ctx, rx, y, rw, 2, '#0284c7');
        if ((y + Math.floor(frame / 4)) % 6 === 0) {
          px(ctx, rx + 5, y, 8, 1, '#bae6fd');
        }
      }

      const treeScale = phase === 0 ? Math.min(1, 0.4 + phaseTicks / 65) : 1;
      drawPixelTree(ctx, 36, 134, Math.round(46 * treeScale), frame, 1);
      drawPixelTree(ctx, 80, 126, Math.round(52 * treeScale), frame, 2);
      drawPixelTree(ctx, 278, 130, Math.round(48 * treeScale), frame, 3);

      for (let i = 0; i < 14; i++) {
        const fx = 16 + i * 21;
        const fy = 152 + (i % 3) * 7;
        if (fx < 175 || fx > 248) {
          px(ctx, fx, fy, 2, 2, i % 2 === 0 ? '#f43f5e' : '#facc15');
        }
      }

      drawSheep(ctx, 250, 152, true, frame, 4);
      const birdX = (frame * 0.8) % 340 - 10;
      const birdFlap = Math.floor(frame / 8) % 2 === 0 ? -2 : 1;
      px(ctx, birdX, 54, 4, 2, '#ffffff');
      px(ctx, birdX - 2, 54 + birdFlap, 3, 1, '#f8fafc');
      px(ctx, birdX + 3, 54 + birdFlap, 3, 1, '#f8fafc');

      const walkX = phase === 1 ? Math.min(120, 82 + Math.floor(phaseTicks * 0.25)) : 82;
      drawPixelCharacter(ctx, 'adao', {
        x: walkX,
        y: 164,
        scale: 0.98,
        pose: phase === 1 && walkX < 120 ? 'walk' : 'idle',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });
      drawPixelCharacter(ctx, 'eva', {
        x: walkX + 34,
        y: 166,
        scale: 0.96,
        flip: true,
        pose: phase === 1 && walkX < 120 ? 'walk' : 'idle',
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
        const pulse = 0.2 + 0.1 * Math.sin(frame * 0.1);
        ctx.fillStyle = `rgba(250, 204, 21, ${pulse})`;
        ctx.fillRect(142, 20, 36, 64);
        drawCross(ctx, 160, 82, 46, '#fef08a', '#1c1917');
        if (bannerText) {
          drawPixelBanner(ctx, bannerText, 98, true);
        }
        break;
      }

      drawBayerSky(ctx, [
        { h: 28, color: '#1e1b4b' },
        { h: 32, color: '#4c1d95' },
        { h: 32, color: '#9d174d' },
        { h: 28, color: '#f59e0b' },
      ]);
      drawStarfield(ctx, frame, 24, 72);

      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 95 + Math.abs(x - 160) * 0.12;
        px(ctx, x, yHill, 3, 180 - yHill, '#1e192b');
      }
      drawCross(ctx, 160, 96, 38, '#fef08a', '#0f0a14');

      px(ctx, 0, 126, PIXEL_W, 54, '#242030');
      const openAmt = Math.min(1, phaseTicks / 75);
      drawStoneTomb(ctx, 160, 168, openAmt, openAmt * 0.95);
      break;
    }

    // =====================================================
    // PARTE 1 CENA 1 — O ANJO VISITA MARIA (ENQUADRAMENTO UNTIL THEN!)
    // =====================================================
    case 'part1_1': {
      // Exact Until Then interior palette: warm ochre walls, dark shaded side columns, wide slatted window looking onto dithered pastel sky & misty roofs!
      px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#786942');
      // Corner room shading
      px(ctx, 0, 0, 42, PIXEL_H, '#54482c');
      px(ctx, PIXEL_W - 42, 0, 42, PIXEL_H, '#54482c');
      px(ctx, 0, 0, PIXEL_W, 14, '#3d341f');
      // Floor
      px(ctx, 0, 152, PIXEL_W, 28, '#4a3d27');

      // Large Until Then-style window frame
      px(ctx, 48, 12, 224, 120, '#473e28');
      px(ctx, 54, 16, 212, 112, '#695c3b');
      // Window glass sky (lavender -> pink -> cream Bayer dither!)
      drawBayerSky(
        ctx,
        [
          { h: 26, color: '#cbb9d6' },
          { h: 28, color: '#e6c5cf' },
          { h: 32, color: '#f7dec8' },
          { h: 14, color: '#e8d7bd' },
        ],
        58,
        204,
        28
      );
      drawDitherClouds(ctx, frame, '#ffffff', '#e2cde0', 58, 262, 46);

      // Misty blue-grey Nazareth rooftops outside window
      px(ctx, 58, 96, 48, 32, '#829bb0');
      px(ctx, 110, 88, 62, 40, '#96aebf');
      px(ctx, 182, 92, 80, 36, '#7c94a8');
      px(ctx, 126, 78, 28, 12, '#a9becc');
      // Window top blinds/slats
      px(ctx, 58, 18, 204, 12, '#5c5033');
      px(ctx, 58, 22, 204, 2, '#7d6f49');
      px(ctx, 58, 26, 204, 2, '#423924');

      // Foreground table & clay vase/flower just like reference screenshot!
      px(ctx, 90, 160, 140, 20, '#697a8c');
      px(ctx, 94, 160, 132, 3, '#9fb1c4');
      px(ctx, 153, 140, 14, 22, '#6b7280'); // stone vase
      px(ctx, 155, 142, 4, 18, '#94a3b8');
      px(ctx, 159, 130, 2, 10, '#3f6212'); // stem
      px(ctx, 156, 124, 8, 6, '#3b5998'); // blue flower

      // Angel Gabriel (large close-up ~74px tall on right!)
      const angelAlpha = phase === 5 ? Math.max(0, 1 - phaseTicks / 45) : 1;
      if (angelAlpha > 0.05) {
        ctx.fillStyle = `rgba(254, 249, 195, ${0.18 * angelAlpha})`;
        ctx.fillRect(190, 56, 90, 114);
        ctx.save();
        ctx.globalAlpha = angelAlpha;
        drawPixelCharacter(ctx, 'gabriel', {
          x: 242,
          y: 176,
          scale: 1.5,
          flip: true,
          pose: phase === 1 || phase === 3 ? 'bless' : 'idle',
          expression: 'calm',
          speaking: phase === 1 || phase === 3 ? isSpeaking : false,
          frame,
          rimColor: '#fef9c3',
        });
        ctx.restore();
      }

      // Maria (large close-up ~74px tall on left facing Angel, echoing the reference screenshot framing!)
      drawPixelCharacter(ctx, 'maria', {
        x: 84,
        y: 176,
        scale: 1.5,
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
              { h: 28, color: '#1e293b' },
              { h: 30, color: '#475569' },
              { h: 32, color: '#d97706' },
              { h: 30, color: '#fef08a' },
            ]
          : [
              { h: 30, color: '#060919' },
              { h: 32, color: '#0e1633' },
              { h: 32, color: '#18254d' },
              { h: 28, color: '#243666' },
            ]
      );
      drawDitherClouds(
        ctx,
        frame,
        goldenMode ? '#fef08a' : '#4a5a8f',
        goldenMode ? '#f59e0b' : '#232e54',
        0,
        PIXEL_W,
        44
      );
      drawStarfield(ctx, frame, 52, 106);
      drawBethlehemStar(ctx, 160, 26, frame, goldenMode ? 1.65 : 1.15);

      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 114 + Math.sin(x * 0.025) * 6;
        px(ctx, x, yHill, 3, 180 - yHill, goldenMode ? '#2f452d' : '#162922');
      }
      px(ctx, 0, 128, PIXEL_W, 52, goldenMode ? '#3b5933' : '#1b3326');

      // Campfire
      const fireFlicker = Math.floor(frame / 6) % 2;
      px(ctx, 124, 158, 12, 3, '#5c3c24');
      px(ctx, 126, 149 - fireFlicker, 8, 9 + fireFlicker, '#f97316');
      px(ctx, 128, 152 - fireFlicker, 4, 5, '#fef08a');

      const sheepWalk = Math.sin(frame * 0.03) * 14;
      drawSheep(ctx, 44 + sheepWalk, 158, sheepWalk < 0, frame, 0);
      drawSheep(ctx, 265 + sheepWalk * 0.5, 160, true, frame, 12);

      const shepherdPose = phase === 1 ? 'fear' : phase >= 3 ? 'arms_up' : 'idle';
      const shepherdExpr = phase === 1 ? 'afraid' : phase >= 3 ? 'happy' : 'calm';
      drawPixelCharacter(ctx, 'pastor', {
        x: 92,
        y: 162,
        scale: 1.0,
        pose: shepherdPose,
        expression: shepherdExpr,
        frame,
        tintVariant: 0,
        rimColor: goldenMode ? '#fef08a' : '#f97316',
      });
      drawPixelCharacter(ctx, 'pastor', {
        x: 164,
        y: 164,
        scale: 1.0,
        flip: true,
        pose: shepherdPose,
        expression: shepherdExpr,
        frame: frame + 4,
        tintVariant: 1,
        rimColor: goldenMode ? '#fef08a' : '#f97316',
      });

      if (phase >= 1) {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
        ctx.fillRect(195, 42, 78, 86);
        drawPixelCharacter(ctx, 'gabriel', {
          x: 234,
          y: 122,
          scale: 1.05,
          flip: true,
          pose: 'bless',
          speaking: phase === 2 ? isSpeaking : false,
          frame,
          rimColor: '#ffffff',
        });
      }

      if (phase >= 3) {
        [58, 108, 278].forEach((ax, idx) => {
          drawPixelCharacter(ctx, 'gabriel', {
            x: ax,
            y: 86 + (idx % 2) * 8,
            scale: 0.68,
            flip: ax > 160,
            pose: 'arms_up',
            frame: frame + idx * 7,
          });
        });
      }

      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 12, true);
      }
      break;
    }

    // =====================================================
    // PARTE 1 CENA 3 — JESUS NASCE EM BELÉM
    // =====================================================
    case 'part1_3': {
      drawBayerSky(ctx, [
        { h: 28, color: '#070b1a' },
        { h: 32, color: '#101a38' },
        { h: 32, color: '#1c2c57' },
      ]);
      drawStarfield(ctx, frame, 45, 90);
      drawBethlehemStar(ctx, 160, 22, frame, 1.5);

      if (phase === 0) {
        drawBethlehemSilhouette(ctx, 125, frame);
        px(ctx, 0, 125, PIXEL_W, 55, '#3f3d47');
        for (let x = 0; x < PIXEL_W; x += 14) {
          px(ctx, x, 138, 10, 4, '#52505c');
          px(ctx, x + 6, 154, 10, 4, '#52505c');
        }
        const marchX = 68 + Math.min(130, Math.floor(phaseTicks * 0.9));
        drawPixelCharacter(ctx, 'pastor', {
          x: marchX,
          y: 162,
          scale: 1.0,
          pose: 'walk',
          frame,
          rimColor: '#fde68a',
        });
        drawPixelCharacter(ctx, 'pastor', {
          x: marchX - 36,
          y: 166,
          scale: 1.0,
          pose: 'walk',
          frame: frame + 4,
          tintVariant: 1,
        });
        break;
      }

      if (phase === 2) {
        drawBethlehemSilhouette(ctx, 120, frame);
        px(ctx, 0, 120, PIXEL_W, 60, '#403d47');
        drawPixelCharacter(ctx, 'pastor', {
          x: 88,
          y: 164,
          scale: 1.05,
          pose: 'arms_up',
          expression: 'happy',
          speaking: true,
          frame,
        });
        drawPixelCharacter(ctx, 'pastor', {
          x: 128,
          y: 166,
          scale: 1.0,
          pose: 'walk',
          expression: 'happy',
          frame: frame + 5,
          tintVariant: 1,
        });
        drawPixelCharacter(ctx, 'povo', {
          x: 196,
          y: 164,
          scale: 1.0,
          flip: true,
          expression: 'surprised',
          frame,
          tintVariant: 0,
        });
        drawPixelCharacter(ctx, 'povo', {
          x: 234,
          y: 166,
          scale: 1.0,
          flip: true,
          pose: 'arms_up',
          expression: 'happy',
          frame: frame + 3,
          tintVariant: 2,
        });
        break;
      }

      // Humble wooden stable & glowing Manger
      px(ctx, 0, 128, PIXEL_W, 52, '#29211c');
      px(ctx, 44, 52, 232, 8, '#5c3c24');
      px(ctx, 34, 60, 252, 6, '#452b18');
      px(ctx, 54, 66, 10, 86, '#4a2f1c');
      px(ctx, 256, 66, 10, 86, '#4a2f1c');
      px(ctx, 64, 66, 192, 68, '#1c1410');

      ctx.fillStyle = 'rgba(254, 240, 138, 0.2)';
      ctx.beginPath();
      ctx.moveTo(160, 24);
      ctx.lineTo(212, 152);
      ctx.lineTo(108, 152);
      ctx.closePath();
      ctx.fill();

      px(ctx, 140, 138, 40, 16, '#784824');
      px(ctx, 144, 134, 32, 6, '#eab308');
      drawPixelCharacter(ctx, 'jesus_bebe', { x: 160, y: 138, scale: 1.15, frame });

      drawSheep(ctx, 74, 160, false, frame, 0);
      drawSheep(ctx, 244, 158, true, frame, 8);

      drawPixelCharacter(ctx, 'maria', {
        x: 112,
        y: 160,
        scale: 1.12,
        pose: 'kneel',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });
      drawPixelCharacter(ctx, 'jose', {
        x: 206,
        y: 160,
        scale: 1.12,
        flip: true,
        pose: 'idle',
        expression: 'happy',
        frame,
        rimColor: '#fef08a',
      });

      if (phase >= 1) {
        drawPixelCharacter(ctx, 'pastor', {
          x: 40,
          y: 164,
          scale: 0.95,
          pose: 'kneel',
          expression: 'happy',
          frame,
        });
      }
      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 30, true);
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 1 — JESUS INICIA SEU MINISTÉRIO
    // =====================================================
    case 'part2_1': {
      drawBayerSky(ctx, [
        { h: 28, color: '#5b9cd4' },
        { h: 30, color: '#9ac7eb' },
        { h: 32, color: '#f2dec9' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#e8d7e0', 0, PIXEL_W, 38);
      px(ctx, 20, 74, 62, 54, '#cfc5b4');
      px(ctx, 96, 66, 78, 62, '#bfb49f');
      px(ctx, 224, 72, 68, 56, '#cfc5b4');
      px(ctx, 0, 126, PIXEL_W, 54, '#a68c6f');

      if (phase === 1) {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
        ctx.fillRect(98, 92, 58, 72);
        drawPixelCharacter(ctx, 'jesus', {
          x: 120,
          y: 162,
          scale: 1.12,
          pose: 'bless',
          expression: 'calm',
          frame,
          rimColor: '#fef9c3',
        });
        drawPixelCharacter(ctx, 'cego', {
          x: 164,
          y: 162,
          scale: 1.05,
          flip: true,
          expression: 'happy',
          pose: 'arms_up',
          frame,
        });
        drawPixelCharacter(ctx, 'coxo', {
          x: 224,
          y: 164,
          scale: 1.05,
          flip: true,
          pose: 'walk',
          expression: 'happy',
          frame,
        });
      } else if (phase === 2) {
        drawPixelCharacter(ctx, 'jesus', {
          x: 108,
          y: 162,
          scale: 1.15,
          pose: 'bless',
          expression: 'calm',
          speaking: isSpeaking,
          frame,
          rimColor: '#fef9c3',
        });
        drawPixelCharacter(ctx, 'pedro', { x: 64, y: 164, scale: 1.0, pose: 'idle', frame });
        [170, 204, 238, 272].forEach((cx, i) => {
          drawPixelCharacter(ctx, 'povo', {
            x: cx,
            y: 162 + (i % 2) * 4,
            scale: 1.0,
            flip: true,
            pose: i % 2 === 0 ? 'idle' : 'arms_up',
            expression: 'happy',
            frame: frame + i * 5,
            tintVariant: i,
          });
        });
      } else {
        const stepOffset = Math.min(35, Math.floor(phaseTicks * 0.35));
        drawPixelCharacter(ctx, 'jesus', {
          x: 138 + stepOffset,
          y: 162,
          scale: 1.12,
          pose: 'walk',
          frame,
          rimColor: '#fef9c3',
        });
        drawPixelCharacter(ctx, 'pedro', {
          x: 96 + stepOffset,
          y: 164,
          scale: 1.0,
          pose: 'walk',
          frame: frame + 4,
        });
        drawPixelCharacter(ctx, 'discipulo', {
          x: 58 + stepOffset,
          y: 166,
          scale: 1.0,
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
        { h: 32, color: '#060918' },
        { h: 34, color: '#0f172a' },
        { h: 34, color: '#1e293b' },
      ]);
      drawStarfield(ctx, frame, 36, 92);

      px(ctx, 0, 100, PIXEL_W, 80, '#0f3057');
      for (let y = 104; y < 180; y += 6) {
        const waveShift = Math.round(Math.sin(frame * 0.14 + y * 0.25) * (phase === 2 ? 2 : 6));
        px(ctx, 0, y, PIXEL_W, 3, y % 12 === 0 ? '#1e4e79' : '#143c64');
        px(ctx, 30 + waveShift, y, 22, 1, '#7dd3fc');
        px(ctx, 180 - waveShift, y + 2, 26, 1, '#93c5fd');
      }

      const boatRock = phase === 2 ? 0 : Math.round(Math.sin(frame * 0.12) * 2);
      const boatX = 88;
      const boatY = 142 + boatRock;
      px(ctx, boatX - 44, boatY - 9, 88, 16, '#78350f');
      px(ctx, boatX - 36, boatY + 7, 72, 5, '#451a03');
      px(ctx, boatX - 2, boatY - 56, 3, 47, '#5c3c24');

      drawPixelCharacter(ctx, 'discipulo', {
        x: boatX - 24,
        y: boatY - 7,
        scale: 0.78,
        expression: phase === 2 ? 'happy' : 'surprised',
        pose: phase === 0 ? 'fear' : 'idle',
        frame,
        tintVariant: 0,
      });
      drawPixelCharacter(ctx, 'discipulo', {
        x: boatX + 2,
        y: boatY - 7,
        scale: 0.78,
        expression: phase === 2 ? 'happy' : 'surprised',
        frame: frame + 6,
        tintVariant: 2,
      });

      if (phase === 2) {
        drawPixelCharacter(ctx, 'jesus', {
          x: boatX + 26,
          y: boatY - 7,
          scale: 0.88,
          flip: true,
          pose: 'bless',
          expression: 'calm',
          frame,
          rimColor: '#fef08a',
        });
        drawPixelCharacter(ctx, 'pedro', {
          x: boatX - 10,
          y: boatY - 7,
          scale: 0.82,
          expression: 'happy',
          frame,
        });
      } else {
        const jx = phase === 0 ? 242 - Math.min(35, Math.floor(phaseTicks * 0.4)) : 204;
        ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
        ctx.fillRect(jx - 22, 92, 44, 60);
        drawPixelCharacter(ctx, 'jesus', {
          x: jx,
          y: 148,
          scale: 1.05,
          flip: true,
          pose: phase === 1 ? 'bless' : 'walk',
          expression: 'calm',
          frame,
          rimColor: '#fef9c3',
        });

        if (phase === 1) {
          const sinkY = 152 + Math.round(Math.sin(frame * 0.2) * 2);
          drawPixelCharacter(ctx, 'pedro', {
            x: 158,
            y: sinkY,
            scale: 0.92,
            pose: 'arms_up',
            expression: 'afraid',
            frame,
          });
          px(ctx, 144, 148, 28, 3, '#38bdf8');
        } else {
          drawPixelCharacter(ctx, 'pedro', {
            x: boatX + 26,
            y: boatY - 7,
            scale: 0.82,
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
        { h: 36, color: '#050814' },
        { h: 36, color: '#0d152b' },
        { h: 38, color: '#14223d' },
      ]);
      drawStarfield(ctx, frame, 42, 95);
      px(ctx, 250, 22, 14, 14, '#e2e8f0');
      px(ctx, 0, 120, PIXEL_W, 60, '#16241f');
      drawPixelTree(ctx, 40, 136, 48, frame, 2);
      drawPixelTree(ctx, 278, 134, 50, frame, 5);

      if (phase === 0) {
        ctx.fillStyle = 'rgba(147, 197, 253, 0.14)';
        ctx.fillRect(114, 98, 52, 68);
        drawPixelCharacter(ctx, 'jesus', {
          x: 140,
          y: 162,
          scale: 1.15,
          pose: 'pray',
          expression: 'calm',
          frame,
          rimColor: '#93c5fd',
        });
      } else {
        drawPixelCharacter(ctx, 'pedro', {
          x: 46,
          y: 160,
          scale: 0.95,
          expression: 'sad',
          frame,
        });
        drawPixelCharacter(ctx, 'discipulo', {
          x: 78,
          y: 162,
          scale: 0.95,
          expression: 'sad',
          frame: frame + 4,
          tintVariant: 1,
        });
        drawPixelCharacter(ctx, 'jesus', {
          x: 136,
          y: 160,
          scale: 1.08,
          pose: 'idle',
          expression: 'calm',
          frame,
          rimColor: '#93c5fd',
        });
        drawPixelCharacter(ctx, 'judas', {
          x: 178,
          y: 160,
          scale: 1.0,
          flip: true,
          expression: 'solemn',
          frame,
        });
        drawPixelCharacter(ctx, 'soldado', {
          x: 218,
          y: 162,
          scale: 1.0,
          flip: true,
          frame,
          rimColor: '#fb923c',
        });
        drawPixelCharacter(ctx, 'soldado', {
          x: 252,
          y: 164,
          scale: 1.0,
          flip: true,
          frame: frame + 4,
        });
        px(ctx, 228, 118, 4, 5, '#f97316');
        px(ctx, 229, 115, 2, 3, '#fef08a');
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 4 — JESUS DIANTE DE PILATOS
    // =====================================================
    case 'part2_4': {
      drawBayerSky(ctx, [
        { h: 24, color: '#3b4f6e' },
        { h: 28, color: '#64748b' },
        { h: 28, color: '#94a3b8' },
      ]);
      px(ctx, 0, 54, PIXEL_W, 74, '#cbd5e1');
      [30, 96, 214, 276].forEach((cx) => {
        px(ctx, cx, 36, 14, 92, '#f1f5f9');
        px(ctx, cx + 10, 36, 4, 92, '#94a3b8');
      });
      px(ctx, 18, 122, 146, 12, '#94a3b8');
      px(ctx, 0, 134, PIXEL_W, 46, '#64748b');

      px(ctx, 40, 106, 24, 16, '#7f1d1d');
      drawPixelCharacter(ctx, 'pilatos', {
        x: 54,
        y: 124,
        scale: 0.96,
        expression: 'solemn',
        frame,
      });

      drawPixelCharacter(ctx, 'jesus', {
        x: 114,
        y: 146,
        scale: 1.05,
        expression: 'calm',
        frame,
      });

      drawPixelCharacter(ctx, 'barrabas', {
        x: 154,
        y: 150,
        scale: 0.98,
        flip: true,
        expression: 'solemn',
        frame,
      });

      const crowdJump = phase === 1 ? (frame % 10 < 5 ? -2 : 0) : 0;
      [204, 232, 260, 288].forEach((cx, idx) => {
        drawPixelCharacter(ctx, 'povo', {
          x: cx,
          y: 162 + (idx % 2) * 3 + crowdJump,
          scale: 0.96,
          flip: true,
          pose: phase === 1 ? 'arms_up' : 'idle',
          expression: 'surprised',
          frame: frame + idx * 3,
          tintVariant: idx,
        });
      });

      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 12, false);
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 5 — A CRUCIFICAÇÃO (RESPEITOSA)
    // =====================================================
    case 'part2_5': {
      if (phase === 1) {
        const shakeX = phaseTicks < 35 ? ((frame % 4 < 2 ? -1 : 1) * 2) : 0;
        ctx.save();
        ctx.translate(shakeX, 0);
        px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#14111c');
        px(ctx, 32, 16, 20, 150, '#44403c');
        px(ctx, 268, 16, 20, 150, '#44403c');
        px(ctx, 32, 14, 256, 12, '#78350f');

        const splitGap = Math.min(28, 2 + Math.floor(phaseTicks * 0.55));
        px(ctx, 56, 26, 104 - splitGap, 126, '#7f1d1d');
        px(ctx, 160 + splitGap, 26, 104 - splitGap, 126, '#7f1d1d');
        px(ctx, 154 - splitGap, 26, 4, 126, '#facc15');
        px(ctx, 162 + splitGap, 26, 4, 126, '#facc15');
        ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
        ctx.fillRect(160 - splitGap, 26, splitGap * 2, 126);
        ctx.restore();
        break;
      }

      drawBayerSky(ctx, [
        { h: 26, color: '#0f0d1a' },
        { h: 30, color: '#1f1933' },
        { h: 32, color: '#3b2442' },
        { h: 32, color: '#5e3447' },
      ]);

      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 114 + Math.abs(x - 160) * 0.14;
        px(ctx, x, yHill, 3, 180 - yHill, '#120e1a');
      }

      drawCross(ctx, 160, 118, 56, '#fde047', '#09070d');

      drawPixelCharacter(ctx, 'maria', {
        x: 62,
        y: 162,
        scale: 1.0,
        expression: 'sad',
        frame,
      });
      drawPixelCharacter(ctx, 'maria_madalena', {
        x: 94,
        y: 164,
        scale: 0.98,
        expression: 'sad',
        frame: frame + 4,
      });

      drawPixelCharacter(ctx, 'centuriao', {
        x: 248,
        y: 162,
        scale: 1.05,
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
              { h: 32, color: '#060916' },
              { h: 32, color: '#0f172e' },
              { h: 36, color: '#1b2645' },
            ]
          : [
              { h: 32, color: '#2563eb' },
              { h: 32, color: '#60a5fa' },
              { h: 36, color: '#fde68a' },
            ]
      );

      if (isNight) {
        drawStarfield(ctx, frame, 36, 95);
        px(ctx, 60 + Math.sin(cycle) * 35, 34, 10, 10, '#e2e8f0');
      } else {
        px(ctx, 220 + Math.cos(cycle) * 35, 32, 14, 14, '#fef08a');
      }

      px(ctx, 0, 118, PIXEL_W, 62, isNight ? '#1a202c' : '#2f4534');
      drawStoneTomb(ctx, 174, 158, 0, 0);

      drawPixelCharacter(ctx, 'morte', {
        x: 92,
        y: 162,
        scale: 1.05,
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
        { h: 24, color: '#3b82f6' },
        { h: 26, color: '#93c5fd' },
        { h: 30, color: '#fef08a' },
        { h: 32, color: '#fde047' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#fef9c3', 0, PIXEL_W, 34);

      px(ctx, 0, 116, PIXEL_W, 64, '#365336');
      drawStoneTomb(ctx, 166, 158, openAmt, 0.95);

      ctx.fillStyle = 'rgba(254, 249, 195, 0.22)';
      ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);

      const deathX = Math.max(-45, 92 - Math.floor(phaseTicks * 1.45));
      if (deathX > -40) {
        drawPixelCharacter(ctx, 'morte', {
          x: deathX,
          y: 162,
          scale: 1.0,
          flip: true,
          pose: 'fear',
          frame,
        });
      }

      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 12, true);
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 8 — MARIA ENCONTRA O TÚMULO VAZIO
    // =====================================================
    case 'part2_8': {
      drawBayerSky(ctx, [
        { h: 28, color: '#5899cf' },
        { h: 30, color: '#9ac7eb' },
        { h: 32, color: '#fde68a' },
      ]);
      drawDitherClouds(ctx, frame, '#ffffff', '#fde68a', 0, PIXEL_W, 38);
      px(ctx, 0, 116, PIXEL_W, 64, '#2d6a40');
      drawPixelTree(ctx, 36, 130, 44, frame, 4);

      if (phase === 3) {
        px(ctx, 0, 136, PIXEL_W, 30, '#b08968');
        const runX = 95 + ((frame * 1.6) % 140);
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: runX,
          y: 164,
          scale: 1.1,
          pose: 'run',
          expression: 'happy',
          frame,
          rimColor: '#fef08a',
        });
        break;
      }

      drawStoneTomb(ctx, 224, 156, 1, 0.65);

      if (phase === 0) {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 136,
          y: 162,
          scale: 1.1,
          pose: 'kneel',
          expression: 'sad',
          frame,
        });
      } else if (phase === 1) {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 120,
          y: 162,
          scale: 1.08,
          expression: 'surprised',
          frame,
        });
        drawPixelCharacter(ctx, 'gabriel', {
          x: 204,
          y: 160,
          scale: 1.1,
          flip: true,
          pose: 'bless',
          speaking: isSpeaking,
          frame,
          rimColor: '#ffffff',
        });
      } else {
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 112,
          y: 162,
          scale: 1.1,
          pose: 'arms_up',
          expression: 'happy',
          frame,
          rimColor: '#fef08a',
        });
        ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
        ctx.fillRect(156, 98, 52, 68);
        drawPixelCharacter(ctx, 'jesus', {
          x: 182,
          y: 162,
          scale: 1.15,
          flip: true,
          pose: 'bless',
          expression: 'happy',
          frame,
          rimColor: '#fef9c3',
        });
      }
      break;
    }

    // =====================================================
    // FINAL 1 & FINAL 2 — O VERDADEIRO SENTIDO DO NATAL
    // =====================================================
    case 'final_1': {
      const montageIdx = Math.floor(frame / 42) % 4;
      if (montageIdx === 0) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part1_3', phase: 1, bannerText: undefined });
      } else if (montageIdx === 1) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_1', phase: 2, bannerText: undefined });
      } else if (montageIdx === 2) {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_5', phase: 0, bannerText: undefined });
      } else {
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_7', phase: 1, bannerText: undefined });
      }
      ctx.fillStyle = 'rgba(254, 240, 138, 0.08)';
      ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);
      break;
    }

    case 'final_2': {
      if (phase === 0) {
        px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#030308');
        const bloom = Math.min(1, phaseTicks / 40);
        const r = Math.round(12 + bloom * 56);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
        ctx.fillRect(160 - r, 58 - Math.round(r * 0.6), r * 2, Math.round(r * 1.2));
        drawBethlehemStar(ctx, 160, 56, frame, 1.8);
        if (bannerText) {
          drawPixelBanner(ctx, bannerText, 90, true);
        }
      } else {
        drawBayerSky(ctx, [
          { h: 36, color: '#050814' },
          { h: 36, color: '#0b142d' },
          { h: 38, color: '#14224a' },
          { h: 34, color: '#1d3266' },
        ]);
        drawDitherClouds(ctx, frame, '#6972a3', '#3f4975', 0, PIXEL_W, 56);
        drawStarfield(ctx, frame, 64, 114);
        drawBethlehemStar(ctx, 160, 34, frame, 1.9);
        drawBethlehemSilhouette(ctx, 148, frame);
        px(ctx, 0, 146, PIXEL_W, 34, '#111626');
        if (bannerText) {
          drawPixelBanner(ctx, bannerText, 72, true);
        }
      }
      break;
    }

    default:
      break;
  }

  // Stepped rounded CRT/cutscene corners exactly like Until Then reference image
  drawPixelCinematicCorners(ctx);
}
