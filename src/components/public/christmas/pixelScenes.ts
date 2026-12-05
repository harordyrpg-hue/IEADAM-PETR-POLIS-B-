import { ChristmasAvatarGender } from '../../../types.js';
import { drawPixelCharacter } from './pixelCharacters.js';

export const PIXEL_W = 320;
export const PIXEL_H = 180;

export interface SceneRenderParams {
  sceneId: string; // 'welcome' | 'intro_1' | ... | 'final_2' | 'thanks'
  phase: number;
  frame: number;
  phaseTicks: number; // ticks since current beat started
  avatarGender: ChristmasAvatarGender;
  viewerName: string;
  isSpeaking?: boolean;
  bannerText?: string;
}

// Deterministic pseudo-random helper for pixel stars & textures
function hash2(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawDitherSky(
  ctx: CanvasRenderingContext2D,
  bands: { h: number; color: string }[],
  ditherColor?: string
) {
  let cy = 0;
  bands.forEach((b, idx) => {
    px(ctx, 0, cy, PIXEL_W, b.h, b.color);
    if (ditherColor && idx < bands.length - 1) {
      for (let x = 0; x < PIXEL_W; x += 2) {
        px(ctx, x + (idx % 2), cy + b.h - 1, 1, 1, bands[idx + 1].color);
      }
    }
    cy += b.h;
  });
}

function drawStarfield(ctx: CanvasRenderingContext2D, frame: number, count = 48, maxY = 120) {
  for (let i = 0; i < count; i++) {
    const sx = Math.floor(hash2(i * 3 + 1) * PIXEL_W);
    const sy = Math.floor(hash2(i * 7 + 2) * maxY);
    const twinkle = Math.floor((frame + i * 11) / 14) % 4;
    if (i % 5 === 0) {
      const col = twinkle === 0 ? '#ffffff' : twinkle === 1 ? '#fef08a' : '#93c5fd';
      px(ctx, sx, sy, 2, 2, col);
    } else {
      const col = twinkle === 0 ? '#e2e8f0' : '#64748b';
      px(ctx, sx, sy, 1, 1, col);
    }
  }
}

function drawBethlehemStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, frame: number, size = 1) {
  const pulse = Math.floor(frame / 10) % 2;
  const rLong = Math.round((9 + pulse * 2) * size);
  const rShort = Math.round((5 + pulse) * size);

  // Soft outer golden halo pixels
  ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
  ctx.fillRect(cx - rLong, cy - rLong, rLong * 2, rLong * 2);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
  ctx.fillRect(cx - rShort, cy - rShort, rShort * 2, rShort * 2);

  // Cross rays
  px(ctx, cx, cy - rLong, 1, rLong * 2 + 1, '#fef08a');
  px(ctx, cx - rLong, cy, rLong * 2 + 1, 1, '#fef08a');
  px(ctx, cx - rShort, cy - rShort, 1, 1, '#fde047');
  px(ctx, cx + rShort, cy - rShort, 1, 1, '#fde047');
  px(ctx, cx - rShort, cy + rShort, 1, 1, '#fde047');
  px(ctx, cx + rShort, cy + rShort, 1, 1, '#fde047');

  // Bright core
  px(ctx, cx - 1, cy - 1, 3, 3, '#ffffff');
}

function drawBethlehemSilhouette(ctx: CanvasRenderingContext2D, baseY: number, frame: number) {
  // Distant hills
  for (let x = 0; x < PIXEL_W; x += 2) {
    const hillH = Math.floor(14 + Math.sin(x * 0.035) * 6 + Math.cos(x * 0.08) * 3);
    px(ctx, x, baseY - hillH, 2, hillH, '#161b33');
  }
  // Clustered stone houses on hillside
  const houses = [
    { x: 26, w: 28, h: 20, dome: true },
    { x: 56, w: 22, h: 16, dome: false },
    { x: 84, w: 32, h: 24, dome: true },
    { x: 122, w: 26, h: 18, dome: false },
    { x: 156, w: 34, h: 25, dome: true },
    { x: 196, w: 24, h: 17, dome: false },
    { x: 226, w: 30, h: 22, dome: true },
    { x: 262, w: 28, h: 18, dome: false },
  ];
  houses.forEach((h, idx) => {
    px(ctx, h.x, baseY - h.h, h.w, h.h, '#1e2440');
    px(ctx, h.x + h.w - 4, baseY - h.h, 4, h.h, '#14182e');
    if (h.dome) {
      px(ctx, h.x + 6, baseY - h.h - 5, h.w - 12, 5, '#252c4d');
      px(ctx, h.x + 9, baseY - h.h - 7, h.w - 18, 2, '#2d365c');
    }
    // Warm flickering lantern window
    const flicker = (Math.floor(frame / 18) + idx) % 3 === 0 ? '#facc15' : '#f59e0b';
    px(ctx, h.x + 6, baseY - h.h + 5, 4, 5, flicker);
    if (h.w > 25) {
      px(ctx, h.x + 15, baseY - h.h + 6, 3, 4, '#fbbf24');
    }
  });
}

function drawPixelTree(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, frame: number, seed = 1) {
  const sway = Math.floor(Math.sin(frame * 0.08 + seed) * 1.2);
  px(ctx, x - 2, y - Math.floor(h * 0.45), 4, Math.floor(h * 0.45), '#5c3c24');
  px(ctx, x - 1, y - Math.floor(h * 0.45), 1, Math.floor(h * 0.45), '#7c5333');
  const canopyY = y - Math.floor(h * 0.45);
  px(ctx, x - 10 + sway, canopyY - 10, 20, 12, '#1e522d');
  px(ctx, x - 8 + sway, canopyY - 15, 16, 10, '#2c733d');
  px(ctx, x - 5 + sway, canopyY - 18, 10, 5, '#429452');
}

function drawSheep(ctx: CanvasRenderingContext2D, x: number, y: number, flip: boolean, frame: number, phaseShift = 0) {
  const hop = Math.floor((frame + phaseShift) / 14) % 2 === 0 ? 0 : -1;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + hop));
  ctx.scale(flip ? -1 : 1, 1);
  // Legs
  px(ctx, -4, -3, 1, 3, '#1e293b');
  px(ctx, -1, -3, 1, 3, '#1e293b');
  px(ctx, 2, -3, 1, 3, '#1e293b');
  px(ctx, 4, -3, 1, 3, '#1e293b');
  // Fluffy wool
  px(ctx, -5, -8, 10, 5, '#e2e8f0');
  px(ctx, -4, -9, 8, 5, '#ffffff');
  // Head
  px(ctx, 4, -7, 4, 4, '#334155');
  px(ctx, 6, -6, 1, 1, '#ffffff');
  ctx.restore();
}

function drawStoneTomb(ctx: CanvasRenderingContext2D, cx: number, groundY: number, openAmount: number, glowAlpha = 0) {
  // Stone mound
  px(ctx, cx - 34, groundY - 40, 68, 40, '#475569');
  px(ctx, cx - 28, groundY - 48, 56, 8, '#64748b');
  px(ctx, cx - 20, groundY - 52, 40, 5, '#475569');
  // Rock cracks & dither
  px(ctx, cx - 26, groundY - 32, 8, 2, '#334155');
  px(ctx, cx + 18, groundY - 26, 10, 2, '#334155');

  // Tomb entrance doorway
  px(ctx, cx - 12, groundY - 28, 24, 28, '#090b14');
  px(ctx, cx - 10, groundY - 31, 20, 4, '#090b14');

  // Resurrection golden light pouring from doorway
  if (glowAlpha > 0) {
    ctx.fillStyle = `rgba(254, 249, 195, ${Math.min(0.95, glowAlpha)})`;
    ctx.fillRect(cx - 10, groundY - 29, 20, 29);
    ctx.fillStyle = `rgba(250, 204, 21, ${Math.min(0.45, glowAlpha * 0.5)})`;
    ctx.beginPath();
    ctx.moveTo(cx - 10, groundY - 28);
    ctx.lineTo(cx + 10, groundY - 28);
    ctx.lineTo(cx + 55, groundY + 12);
    ctx.lineTo(cx - 55, groundY + 12);
    ctx.closePath();
    ctx.fill();
  }

  // Heavy rolling boulder stone
  const stoneX = Math.round(cx + openAmount * 26);
  px(ctx, stoneX - 13, groundY - 26, 26, 26, '#64748b');
  px(ctx, stoneX - 10, groundY - 29, 20, 29, '#94a3b8');
  px(ctx, stoneX - 10, groundY - 22, 6, 16, '#cbd5e1');
  px(ctx, stoneX + 2, groundY - 18, 6, 14, '#475569');
}

function drawCross(ctx: CanvasRenderingContext2D, cx: number, baseY: number, height: number, rimColor = '#facc15', woodColor = '#3f2214') {
  const beamW = Math.max(3, Math.round(height * 0.08));
  const armW = Math.round(height * 0.48);
  const armY = baseY - Math.round(height * 0.74);

  // Subtle rim glow behind cross
  ctx.fillStyle = rimColor;
  ctx.fillRect(cx - Math.floor(beamW / 2) - 1, baseY - height - 1, beamW + 2, height + 1);
  ctx.fillRect(cx - Math.floor(armW / 2) - 1, armY - 1, armW + 2, beamW + 2);

  // Wooden beam
  px(ctx, cx - Math.floor(beamW / 2), baseY - height, beamW, height, woodColor);
  px(ctx, cx - Math.floor(armW / 2), armY, armW, beamW, woodColor);
}

function drawPixelBanner(ctx: CanvasRenderingContext2D, text: string, y: number, gold = true) {
  ctx.save();
  ctx.font = 'bold 9px Silkscreen, monospace';
  const tw = Math.ceil(ctx.measureText(text).width);
  const boxW = Math.min(PIXEL_W - 24, tw + 20);
  const boxX = Math.round((PIXEL_W - boxW) / 2);
  px(ctx, boxX, y, boxW, 18, '#06070d');
  px(ctx, boxX + 1, y + 1, boxW - 2, 16, gold ? '#9aa4ec' : '#e11d48');
  px(ctx, boxX + 2, y + 2, boxW - 4, 14, '#090b16');
  ctx.fillStyle = gold ? '#fef08a' : '#fecdd3';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, PIXEL_W / 2, y + 9, PIXEL_W - 36);
  ctx.restore();
}

export function renderChristmasPixelScene(
  ctx: CanvasRenderingContext2D,
  params: SceneRenderParams
) {
  ctx.imageSmoothingEnabled = false;
  const { sceneId, phase, frame, phaseTicks, avatarGender, isSpeaking = false, bannerText } = params;
  const playerChar = avatarGender === 'feminino' ? 'visitante_fem' : 'visitante_masc';

  // Clear stage
  px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#050711');

  switch (sceneId) {
    // =====================================================
    // BOAS-VINDAS & AGRADECIMENTOS
    // =====================================================
    case 'welcome':
    case 'thanks': {
      drawDitherSky(
        ctx,
        [
          { h: 36, color: '#070b1a' },
          { h: 36, color: '#0f1733' },
          { h: 38, color: '#1b274d' },
          { h: 34, color: sceneId === 'thanks' ? '#3b2d4a' : '#263563' },
        ],
        '#ffffff'
      );
      drawStarfield(ctx, frame, 58, 118);
      // Warm horizon light for finale
      if (sceneId === 'thanks') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
        ctx.fillRect(0, 112, PIXEL_W, 30);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
        ctx.fillRect(50, 126, 220, 14);
      }
      drawBethlehemStar(ctx, 212, 34, frame, 1.25);
      drawBethlehemSilhouette(ctx, 146, frame);
      // Foreground hillside ledge
      px(ctx, 0, 144, PIXEL_W, 36, '#141a29');
      px(ctx, 0, 144, PIXEL_W, 3, '#273452');
      // Soft lantern on left
      px(ctx, 42, 124, 2, 20, '#334155');
      px(ctx, 40, 120, 6, 5, '#fbbf24');
      // Visitor character admiring Bethlehem
      drawPixelCharacter(ctx, playerChar, {
        x: sceneId === 'thanks' ? 160 : 78,
        y: 152,
        scale: 1.25,
        pose: sceneId === 'thanks' ? 'arms_up' : 'idle',
        expression: 'happy',
        frame,
      });
      break;
    }

    // =====================================================
    // INTRO 1 — O PRINCÍPIO
    // =====================================================
    case 'intro_1': {
      // Phase 0: Darkness -> spark -> expanding light of God
      const grow = Math.min(1, phaseTicks / 75);
      px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#020206');

      if (phase === 0) {
        if (phaseTicks > 8) {
          const stars = Math.min(28, Math.floor((phaseTicks - 8) * 0.6));
          drawStarfield(ctx, frame, stars, 175);
        }
        const radius = Math.floor(4 + grow * 42);
        const cx = 160 + Math.round(Math.sin(frame * 0.03) * 6);
        const cy = 78;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.12)';
        ctx.fillRect(cx - radius, cy - Math.floor(radius * 0.7), radius * 2, Math.floor(radius * 1.4));
        ctx.fillStyle = 'rgba(254, 249, 195, 0.25)';
        ctx.fillRect(cx - Math.floor(radius * 0.55), cy - Math.floor(radius * 0.4), radius, Math.floor(radius * 0.8));
        px(ctx, cx - 3, cy - 3, 6, 6, '#ffffff');
      } else {
        // Full cosmic creation with pan, nebulae, spiral galaxy & planets
        const camX = (frame * 0.35) % 80;
        // Nebula dither clouds
        ctx.fillStyle = 'rgba(99, 102, 241, 0.16)';
        ctx.fillRect(20, 20, 130, 56);
        ctx.fillStyle = 'rgba(236, 72, 153, 0.13)';
        ctx.fillRect(140, 40, 140, 62);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.fillRect(60, 65, 160, 48);

        drawStarfield(ctx, frame, 75, 165);

        // Spiral Galaxy cluster
        const gx = Math.round(235 - camX * 0.2);
        const gy = 52;
        for (let a = 0; a < 24; a++) {
          const ang = a * 0.45 + frame * 0.025;
          const dist = 2 + a * 1.1;
          px(
            ctx,
            gx + Math.cos(ang) * dist,
            gy + Math.sin(ang) * dist * 0.55,
            2,
            2,
            a < 8 ? '#fef08a' : '#c084fc'
          );
        }

        // Planets emerging
        const p1x = Math.round(78 - camX * 0.15);
        px(ctx, p1x - 10, 44, 20, 20, '#2563eb');
        px(ctx, p1x - 8, 46, 12, 10, '#38bdf8');
        px(ctx, p1x - 16, 53, 32, 3, '#fde047'); // golden ring

        const p2x = Math.round(168 - camX * 0.1);
        px(ctx, p2x - 7, 94, 14, 14, '#ea580c');
        px(ctx, p2x - 5, 96, 8, 6, '#fb923c');

        // Central Light Presence of God
        drawBethlehemStar(ctx, 160, 56, frame, 1.7);
      }
      break;
    }

    // =====================================================
    // INTRO 2 — A CRIAÇÃO (JARDIM DO ÉDEN)
    // =====================================================
    case 'intro_2': {
      drawDitherSky(
        ctx,
        [
          { h: 28, color: '#38bdf8' },
          { h: 30, color: '#7dd3fc' },
          { h: 32, color: '#bae6fd' },
          { h: 22, color: '#fef9c3' },
        ],
        '#ffffff'
      );
      // Warm sun & pixel clouds
      px(ctx, 255, 22, 16, 16, '#fef08a');
      const cloudShift = (frame * 0.25) % 360;
      px(ctx, (cloudShift + 20) % 340 - 20, 28, 28, 7, '#ffffff');
      px(ctx, (cloudShift + 170) % 340 - 20, 20, 34, 8, '#ffffff');

      // Lush distant mountains
      for (let x = 0; x < PIXEL_W; x += 4) {
        const mh = Math.floor(26 + Math.sin(x * 0.03) * 12);
        px(ctx, x, 114 - mh, 4, mh, '#3b6e5c');
      }

      // Rolling green hills & Eden meadow
      px(ctx, 0, 114, PIXEL_W, 66, '#2d7a47');
      px(ctx, 0, 126, PIXEL_W, 54, '#369454');

      // Sparkling blue river flowing
      for (let y = 132; y < 180; y += 2) {
        const rx = 185 + Math.floor(Math.sin(y * 0.18) * 14);
        const rw = 26 + (y - 132) * 0.7;
        px(ctx, rx, y, rw, 2, '#0284c7');
        if ((y + Math.floor(frame / 4)) % 6 === 0) {
          px(ctx, rx + 5, y, 8, 1, '#7dd3fc');
        }
      }

      // Trees growing on phase 0 -> full canopy on phase 1
      const treeScale = phase === 0 ? Math.min(1, 0.35 + phaseTicks / 65) : 1;
      drawPixelTree(ctx, 36, 134, Math.round(38 * treeScale), frame, 1);
      drawPixelTree(ctx, 78, 126, Math.round(44 * treeScale), frame, 2);
      drawPixelTree(ctx, 278, 128, Math.round(42 * treeScale), frame, 3);

      // Colorful Eden flowers
      for (let i = 0; i < 14; i++) {
        const fx = 16 + i * 21;
        const fy = 148 + (i % 3) * 8;
        if (fx < 175 || fx > 245) {
          px(ctx, fx, fy, 2, 2, i % 2 === 0 ? '#f43f5e' : '#facc15');
        }
      }

      // Animals (sheep + white dove in sky)
      drawSheep(ctx, 245, 146, true, frame, 4);
      const birdX = (frame * 0.8) % 340 - 10;
      const birdFlap = Math.floor(frame / 8) % 2 === 0 ? -2 : 1;
      px(ctx, birdX, 54, 4, 2, '#ffffff');
      px(ctx, birdX - 2, 54 + birdFlap, 3, 1, '#f8fafc');
      px(ctx, birdX + 3, 54 + birdFlap, 3, 1, '#f8fafc');

      // Adão e Eva caminhando no Jardim do Éden
      const walkX = phase === 1 ? Math.min(122, 85 + Math.floor(phaseTicks * 0.25)) : 85;
      drawPixelCharacter(ctx, 'adao', {
        x: walkX,
        y: 158,
        scale: 1.15,
        pose: phase === 1 && walkX < 122 ? 'walk' : 'idle',
        expression: 'happy',
        frame,
      });
      drawPixelCharacter(ctx, 'eva', {
        x: walkX + 26,
        y: 160,
        scale: 1.12,
        flip: true,
        pose: phase === 1 && walkX < 122 ? 'walk' : 'idle',
        expression: 'happy',
        frame: frame + 5,
      });
      break;
    }

    // =====================================================
    // INTRO 3 — O VERBO SE FEZ CARNE (CRUZ + TÚMULO)
    // =====================================================
    case 'intro_3': {
      if (phase === 1) {
        // Screen darkens dramatically with glowing cross outline for "Mas para entender essa história..."
        px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#04050b');
        const pulse = 0.2 + 0.1 * Math.sin(frame * 0.1);
        ctx.fillStyle = `rgba(250, 204, 21, ${pulse})`;
        ctx.fillRect(142, 22, 36, 62);
        drawCross(ctx, 160, 80, 44, '#fef08a', '#1c1917');
        if (bannerText) {
          drawPixelBanner(ctx, bannerText, 98, true);
        }
        break;
      }

      drawDitherSky(
        ctx,
        [
          { h: 28, color: '#1e1b4b' },
          { h: 32, color: '#4c1d95' },
          { h: 32, color: '#9d174d' },
          { h: 28, color: '#f59e0b' },
        ],
        '#ffffff'
      );
      drawStarfield(ctx, frame, 24, 72);

      // Upper hill with cross
      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 95 + Math.abs(x - 160) * 0.12;
        px(ctx, x, yHill, 3, 180 - yHill, '#1e192b');
      }
      drawCross(ctx, 160, 96, 36, '#fef08a', '#0f0a14');

      // Lower stone tomb slowly rolling open with intense light inside
      px(ctx, 0, 126, PIXEL_W, 54, '#292536');
      const openAmt = Math.min(1, phaseTicks / 75);
      drawStoneTomb(ctx, 160, 166, openAmt, openAmt * 0.95);
      break;
    }

    // =====================================================
    // PARTE 1 CENA 1 — O ANJO VISITA MARIA (CASA EM NAZARÉ)
    // =====================================================
    case 'part1_1': {
      // Cozy wooden interior with sunlit Nazareth window — echoing reference image!
      px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#5c4636');
      px(ctx, 0, 0, PIXEL_W, 14, '#3e2d22');
      // Adobe/plaster wall
      px(ctx, 16, 16, 288, 120, '#8c7258');
      px(ctx, 16, 130, 288, 50, '#4a3628'); // Stone/wood floor

      // Wide central window overlooking Nazareth rooftops (matching reference image composition!)
      px(ctx, 74, 24, 172, 92, '#3b2b20');
      px(ctx, 78, 28, 164, 84, '#93c5fd');
      px(ctx, 78, 64, 164, 48, '#fde68a');
      // Rooftops outside window
      px(ctx, 84, 84, 34, 28, '#cbd5e1');
      px(ctx, 124, 78, 42, 34, '#94a3b8');
      px(ctx, 174, 88, 56, 24, '#cbd5e1');
      // Window bars
      px(ctx, 78, 34, 164, 3, '#4b382a');

      // Clay water jar & wooden table
      px(ctx, 132, 118, 54, 6, '#5c3c24');
      px(ctx, 136, 124, 4, 20, '#3e2717');
      px(ctx, 178, 124, 4, 20, '#3e2717');
      px(ctx, 155, 108, 8, 10, '#b45309');
      px(ctx, 156, 106, 6, 2, '#d97706');

      // Angel Gabriel presence (radiant light glow on right side, fades softly in phase 5)
      const angelAlpha = phase === 5 ? Math.max(0, 1 - phaseTicks / 45) : 1;
      if (angelAlpha > 0.05) {
        ctx.fillStyle = `rgba(254, 249, 195, ${0.22 * angelAlpha})`;
        ctx.fillRect(190, 48, 72, 108);
        ctx.save();
        ctx.globalAlpha = angelAlpha;
        drawPixelCharacter(ctx, 'gabriel', {
          x: 224,
          y: 146,
          scale: 1.45,
          flip: true,
          pose: phase === 1 || phase === 3 ? 'bless' : 'idle',
          expression: 'calm',
          speaking: phase === 1 || phase === 3 ? isSpeaking : false,
          frame,
        });
        ctx.restore();
      }

      // Maria consistently positioned on left/center
      const mariaPose = phase >= 4 ? 'kneel' : 'idle';
      const mariaExpr = phase === 0 ? 'surprised' : phase >= 4 ? 'calm' : 'calm';
      drawPixelCharacter(ctx, 'maria', {
        x: 102,
        y: 150,
        scale: 1.45,
        pose: mariaPose,
        expression: mariaExpr,
        speaking: phase === 2 || phase === 4 ? isSpeaking : false,
        frame,
      });
      break;
    }

    // =====================================================
    // PARTE 1 CENA 2 — O ANÚNCIO AOS PASTORES
    // =====================================================
    case 'part1_2': {
      const goldenMode = phase >= 3;
      drawDitherSky(
        ctx,
        goldenMode
          ? [
              { h: 28, color: '#1e293b' },
              { h: 30, color: '#475569' },
              { h: 32, color: '#d97706' },
              { h: 28, color: '#fef08a' },
            ]
          : [
              { h: 30, color: '#060919' },
              { h: 32, color: '#0e1633' },
              { h: 32, color: '#16224a' },
              { h: 26, color: '#1e305e' },
            ],
        '#ffffff'
      );
      drawStarfield(ctx, frame, 52, 106);
      drawBethlehemStar(ctx, 160, 26, frame, goldenMode ? 1.65 : 1.15);

      // Night hills & grass field
      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 114 + Math.sin(x * 0.025) * 6;
        px(ctx, x, yHill, 3, 180 - yHill, goldenMode ? '#2f452d' : '#162922');
      }
      px(ctx, 0, 128, PIXEL_W, 52, goldenMode ? '#3b5933' : '#1b3326');

      // Campfire
      const fireFlicker = Math.floor(frame / 6) % 2;
      px(ctx, 120, 152, 10, 3, '#5c3c24');
      px(ctx, 122, 145 - fireFlicker, 6, 7 + fireFlicker, '#f97316');
      px(ctx, 124, 147 - fireFlicker, 2, 4, '#fef08a');

      // Animated walking sheep
      const sheepWalk = Math.sin(frame * 0.03) * 14;
      drawSheep(ctx, 48 + sheepWalk, 152, sheepWalk < 0, frame, 0);
      drawSheep(ctx, 74 - sheepWalk * 0.6, 160, true, frame, 7);
      drawSheep(ctx, 255 + sheepWalk * 0.5, 156, false, frame, 12);

      // Shepherds watching
      const shepherdPose = phase === 1 ? 'fear' : phase >= 3 ? 'arms_up' : 'idle';
      const shepherdExpr = phase === 1 ? 'afraid' : phase >= 3 ? 'happy' : 'calm';
      drawPixelCharacter(ctx, 'pastor', {
        x: 96,
        y: 155,
        scale: 1.15,
        pose: shepherdPose,
        expression: shepherdExpr,
        frame,
        tintVariant: 0,
      });
      drawPixelCharacter(ctx, 'pastor', {
        x: 152,
        y: 156,
        scale: 1.15,
        flip: true,
        pose: shepherdPose,
        expression: shepherdExpr,
        frame: frame + 4,
        tintVariant: 1,
      });

      // Angel of the Lord (phase >= 1)
      if (phase >= 1) {
        ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
        ctx.fillRect(190, 32, 82, 86);
        drawPixelCharacter(ctx, 'gabriel', {
          x: 230,
          y: 108,
          scale: 1.2,
          flip: true,
          pose: 'bless',
          speaking: phase === 2 ? isSpeaking : false,
          frame,
        });
      }

      // Multitude of heavenly host (phase >= 3)
      if (phase >= 3) {
        [60, 108, 272].forEach((ax, idx) => {
          drawPixelCharacter(ctx, 'gabriel', {
            x: ax,
            y: 78 + (idx % 2) * 8,
            scale: 0.85,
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
      drawDitherSky(
        ctx,
        [
          { h: 28, color: '#070b1a' },
          { h: 30, color: '#101a38' },
          { h: 30, color: '#1c2c57' },
        ],
        '#ffffff'
      );
      drawStarfield(ctx, frame, 45, 90);
      drawBethlehemStar(ctx, 160, 24, frame, 1.5);

      if (phase === 0) {
        // Bethlehem cobblestone streets at night with shepherds hurrying right
        drawBethlehemSilhouette(ctx, 125, frame);
        px(ctx, 0, 125, PIXEL_W, 55, '#3f3d47');
        for (let x = 0; x < PIXEL_W; x += 14) {
          px(ctx, x, 135, 10, 4, '#52505c');
          px(ctx, x + 6, 150, 10, 4, '#52505c');
        }
        const marchX = 65 + Math.min(130, Math.floor(phaseTicks * 0.9));
        drawPixelCharacter(ctx, 'pastor', { x: marchX, y: 152, scale: 1.15, pose: 'walk', frame });
        drawPixelCharacter(ctx, 'pastor', {
          x: marchX - 30,
          y: 156,
          scale: 1.15,
          pose: 'walk',
          frame: frame + 4,
          tintVariant: 1,
        });
        break;
      }

      if (phase === 2) {
        // Shepherds joyfully announcing to amazed Bethlehem townspeople
        drawBethlehemSilhouette(ctx, 120, frame);
        px(ctx, 0, 120, PIXEL_W, 60, '#403d47');
        drawPixelCharacter(ctx, 'pastor', {
          x: 92,
          y: 154,
          scale: 1.2,
          pose: 'arms_up',
          expression: 'happy',
          speaking: true,
          frame,
        });
        drawPixelCharacter(ctx, 'pastor', {
          x: 126,
          y: 156,
          scale: 1.2,
          pose: 'walk',
          expression: 'happy',
          frame: frame + 5,
          tintVariant: 1,
        });
        drawPixelCharacter(ctx, 'povo', {
          x: 196,
          y: 154,
          scale: 1.15,
          flip: true,
          expression: 'surprised',
          frame,
          tintVariant: 0,
        });
        drawPixelCharacter(ctx, 'povo', {
          x: 230,
          y: 156,
          scale: 1.15,
          flip: true,
          pose: 'arms_up',
          expression: 'happy',
          frame: frame + 3,
          tintVariant: 2,
        });
        break;
      }

      // Humble wooden stable & glowing Manger
      px(ctx, 0, 126, PIXEL_W, 54, '#29211c');
      // Stable wooden roof & posts
      px(ctx, 48, 58, 224, 8, '#5c3c24');
      px(ctx, 38, 66, 244, 6, '#452b18');
      px(ctx, 56, 72, 10, 74, '#4a2f1c');
      px(ctx, 254, 72, 10, 74, '#4a2f1c');
      px(ctx, 66, 72, 188, 64, '#1f1713');

      // Warm beam from star above onto Baby Jesus
      ctx.fillStyle = 'rgba(254, 240, 138, 0.2)';
      ctx.beginPath();
      ctx.moveTo(160, 26);
      ctx.lineTo(205, 146);
      ctx.lineTo(115, 146);
      ctx.closePath();
      ctx.fill();

      // Manger crib
      px(ctx, 144, 132, 32, 14, '#784824');
      px(ctx, 148, 128, 24, 5, '#eab308'); // straw
      drawPixelCharacter(ctx, 'jesus_bebe', { x: 160, y: 132, scale: 1.25, frame });

      // Animals nearby
      drawSheep(ctx, 84, 150, false, frame, 0);
      drawSheep(ctx, 232, 148, true, frame, 8);

      // Maria & José
      drawPixelCharacter(ctx, 'maria', {
        x: 122,
        y: 148,
        scale: 1.25,
        pose: 'kneel',
        expression: 'happy',
        frame,
      });
      drawPixelCharacter(ctx, 'jose', {
        x: 196,
        y: 148,
        scale: 1.25,
        flip: true,
        pose: 'idle',
        expression: 'happy',
        frame,
      });

      if (phase >= 1) {
        drawPixelCharacter(ctx, 'pastor', {
          x: 42,
          y: 152,
          scale: 1.1,
          pose: 'kneel',
          expression: 'happy',
          frame,
        });
      }
      if (bannerText) {
        drawPixelBanner(ctx, bannerText, 38, true);
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 1 — JESUS INICIA SEU MINISTÉRIO
    // =====================================================
    case 'part2_1': {
      drawDitherSky(
        ctx,
        [
          { h: 30, color: '#38bdf8' },
          { h: 32, color: '#7dd3fc' },
          { h: 34, color: '#fef08a' },
        ],
        '#ffffff'
      );
      // Limestone Galilee town backdrop
      px(ctx, 20, 74, 62, 54, '#d6cfc2');
      px(ctx, 96, 66, 78, 62, '#c7bea9');
      px(ctx, 224, 72, 68, 56, '#d6cfc2');
      px(ctx, 0, 126, PIXEL_W, 54, '#a89074'); // sunlit plaza

      if (phase === 1) {
        // Healing blind man & helping lame man walk!
        ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
        ctx.fillRect(102, 86, 56, 68);
        drawPixelCharacter(ctx, 'jesus', {
          x: 124,
          y: 150,
          scale: 1.3,
          pose: 'bless',
          expression: 'calm',
          frame,
        });
        drawPixelCharacter(ctx, 'cego', {
          x: 156,
          y: 150,
          scale: 1.2,
          flip: true,
          expression: 'happy',
          pose: 'arms_up',
          frame,
        });
        drawPixelCharacter(ctx, 'coxo', {
          x: 214,
          y: 152,
          scale: 1.2,
          flip: true,
          pose: 'walk',
          expression: 'happy',
          frame,
        });
      } else if (phase === 2) {
        // Teaching a crowd with disciples
        drawPixelCharacter(ctx, 'jesus', {
          x: 108,
          y: 148,
          scale: 1.32,
          pose: 'bless',
          expression: 'calm',
          speaking: isSpeaking,
          frame,
        });
        drawPixelCharacter(ctx, 'pedro', { x: 74, y: 150, scale: 1.15, pose: 'idle', frame });
        [168, 198, 228, 258].forEach((cx, i) => {
          drawPixelCharacter(ctx, 'povo', {
            x: cx,
            y: 152 + (i % 2) * 3,
            scale: 1.15,
            flip: true,
            pose: i % 2 === 0 ? 'idle' : 'arms_up',
            expression: 'happy',
            frame: frame + i * 5,
            tintVariant: i,
          });
        });
      } else {
        // Walking through towns with disciples
        const stepOffset = Math.min(35, Math.floor(phaseTicks * 0.35));
        drawPixelCharacter(ctx, 'jesus', {
          x: 132 + stepOffset,
          y: 150,
          scale: 1.3,
          pose: 'walk',
          frame,
        });
        drawPixelCharacter(ctx, 'pedro', {
          x: 98 + stepOffset,
          y: 152,
          scale: 1.15,
          pose: 'walk',
          frame: frame + 4,
        });
        drawPixelCharacter(ctx, 'discipulo', {
          x: 68 + stepOffset,
          y: 154,
          scale: 1.15,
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
      drawDitherSky(
        ctx,
        [
          { h: 32, color: '#060918' },
          { h: 34, color: '#0f172a' },
          { h: 34, color: '#1e293b' },
        ],
        '#ffffff'
      );
      drawStarfield(ctx, frame, 36, 92);

      // Rolling stormy/calming sea waves
      px(ctx, 0, 100, PIXEL_W, 80, '#0f3057');
      for (let y = 104; y < 180; y += 6) {
        const waveShift = Math.round(Math.sin(frame * 0.14 + y * 0.25) * (phase === 2 ? 2 : 6));
        px(ctx, 0, y, PIXEL_W, 3, y % 12 === 0 ? '#1e4e79' : '#143c64');
        px(ctx, 30 + waveShift, y, 22, 1, '#7dd3fc');
        px(ctx, 180 - waveShift, y + 2, 26, 1, '#93c5fd');
      }

      // Wooden boat on left
      const boatRock = phase === 2 ? 0 : Math.round(Math.sin(frame * 0.12) * 2);
      const boatX = 88;
      const boatY = 132 + boatRock;
      px(ctx, boatX - 38, boatY - 8, 76, 14, '#78350f');
      px(ctx, boatX - 32, boatY + 6, 64, 5, '#451a03');
      px(ctx, boatX - 2, boatY - 46, 3, 38, '#5c3c24'); // mast

      // Disciples inside boat
      drawPixelCharacter(ctx, 'discipulo', {
        x: boatX - 18,
        y: boatY - 6,
        scale: 1.0,
        expression: phase === 2 ? 'happy' : 'surprised',
        pose: phase === 0 ? 'fear' : 'idle',
        frame,
        tintVariant: 0,
      });
      drawPixelCharacter(ctx, 'discipulo', {
        x: boatX + 4,
        y: boatY - 6,
        scale: 1.0,
        expression: phase === 2 ? 'happy' : 'surprised',
        frame: frame + 6,
        tintVariant: 2,
      });

      if (phase === 2) {
        // Calm end: Jesus & Pedro back inside the boat!
        drawPixelCharacter(ctx, 'jesus', {
          x: boatX + 20,
          y: boatY - 6,
          scale: 1.1,
          flip: true,
          pose: 'bless',
          expression: 'calm',
          frame,
        });
        drawPixelCharacter(ctx, 'pedro', {
          x: boatX - 4,
          y: boatY - 6,
          scale: 1.05,
          expression: 'happy',
          frame,
        });
      } else {
        // Jesus radiant walking on the water (right side)
        const jx = phase === 0 ? 236 - Math.min(35, Math.floor(phaseTicks * 0.4)) : 196;
        ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
        ctx.fillRect(jx - 16, 98, 32, 42);
        drawPixelCharacter(ctx, 'jesus', {
          x: jx,
          y: 136,
          scale: 1.2,
          flip: true,
          pose: phase === 1 ? 'bless' : 'walk',
          expression: 'calm',
          frame,
        });

        if (phase === 1) {
          // Pedro sinking slightly & reaching for Jesus' hand
          const sinkY = 141 + Math.round(Math.sin(frame * 0.2) * 2);
          drawPixelCharacter(ctx, 'pedro', {
            x: 158,
            y: sinkY,
            scale: 1.1,
            pose: 'arms_up',
            expression: 'afraid',
            frame,
          });
          px(ctx, 148, 138, 22, 3, '#38bdf8'); // water splashing around feet
        } else {
          drawPixelCharacter(ctx, 'pedro', {
            x: boatX + 22,
            y: boatY - 6,
            scale: 1.05,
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
      drawDitherSky(
        ctx,
        [
          { h: 36, color: '#050814' },
          { h: 36, color: '#0d152b' },
          { h: 38, color: '#14223d' },
        ],
        '#ffffff'
      );
      drawStarfield(ctx, frame, 42, 95);
      px(ctx, 250, 22, 14, 14, '#e2e8f0'); // pale moon
      px(ctx, 0, 120, PIXEL_W, 60, '#16241f');
      // Olive trees
      drawPixelTree(ctx, 42, 134, 42, frame, 2);
      drawPixelTree(ctx, 276, 132, 44, frame, 5);

      if (phase === 0) {
        // Jesus praying serenely
        ctx.fillStyle = 'rgba(147, 197, 253, 0.14)';
        ctx.fillRect(118, 92, 44, 58);
        drawPixelCharacter(ctx, 'jesus', {
          x: 140,
          y: 146,
          scale: 1.25,
          pose: 'pray',
          expression: 'calm',
          frame,
        });
      } else {
        // Judas + soldiers with torches approaching Jesus; disciples sorrowful on left
        drawPixelCharacter(ctx, 'pedro', {
          x: 56,
          y: 148,
          scale: 1.15,
          expression: 'sad',
          frame,
        });
        drawPixelCharacter(ctx, 'discipulo', {
          x: 82,
          y: 150,
          scale: 1.15,
          expression: 'sad',
          frame: frame + 4,
          tintVariant: 1,
        });
        drawPixelCharacter(ctx, 'jesus', {
          x: 140,
          y: 148,
          scale: 1.28,
          pose: 'idle',
          expression: 'calm',
          frame,
        });
        drawPixelCharacter(ctx, 'judas', {
          x: 176,
          y: 148,
          scale: 1.2,
          flip: true,
          expression: 'solemn',
          frame,
        });
        drawPixelCharacter(ctx, 'soldado', {
          x: 214,
          y: 150,
          scale: 1.2,
          flip: true,
          frame,
        });
        drawPixelCharacter(ctx, 'soldado', {
          x: 244,
          y: 152,
          scale: 1.2,
          flip: true,
          frame: frame + 4,
        });
        // Warm torch glow
        px(ctx, 224, 114, 4, 5, '#f97316');
        px(ctx, 225, 112, 2, 3, '#fef08a');
      }
      break;
    }

    // =====================================================
    // PARTE 2 CENA 4 — JESUS DIANTE DE PILATOS
    // =====================================================
    case 'part2_4': {
      drawDitherSky(
        ctx,
        [
          { h: 24, color: '#3b4f6e' },
          { h: 28, color: '#64748b' },
          { h: 28, color: '#94a3b8' },
        ],
        '#ffffff'
      );
      // Roman portico marble columns
      px(ctx, 0, 54, PIXEL_W, 74, '#cbd5e1');
      [34, 98, 212, 274].forEach((cx) => {
        px(ctx, cx, 36, 14, 92, '#f1f5f9');
        px(ctx, cx + 10, 36, 4, 92, '#94a3b8');
      });
      // Steps & plaza floor
      px(ctx, 18, 120, 140, 10, '#94a3b8');
      px(ctx, 0, 130, PIXEL_W, 50, '#64748b');

      // Pilatos seated/standing at judgment seat on left
      px(ctx, 42, 104, 24, 16, '#7f1d1d');
      drawPixelCharacter(ctx, 'pilatos', {
        x: 56,
        y: 120,
        scale: 1.2,
        expression: 'solemn',
        frame,
      });

      // Jesus presented calmly in center
      drawPixelCharacter(ctx, 'jesus', {
        x: 118,
        y: 132,
        scale: 1.25,
        expression: 'calm',
        frame,
      });

      // Barrabás beside
      drawPixelCharacter(ctx, 'barrabas', {
        x: 152,
        y: 136,
        scale: 1.18,
        flip: true,
        expression: 'solemn',
        frame,
      });

      // Crowd demanding condemnation
      const crowdJump = phase === 1 ? (frame % 10 < 5 ? -2 : 0) : 0;
      [204, 232, 260, 286].forEach((cx, idx) => {
        drawPixelCharacter(ctx, 'povo', {
          x: cx,
          y: 150 + (idx % 2) * 3 + crowdJump,
          scale: 1.15,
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
        // Earthquake tremor + Temple Veil tearing cleanly from top to bottom!
        const shakeX = phaseTicks < 35 ? ((frame % 4 < 2 ? -1 : 1) * 2) : 0;
        ctx.save();
        ctx.translate(shakeX, 0);
        px(ctx, 0, 0, PIXEL_W, PIXEL_H, '#14111c');
        // Temple pillars
        px(ctx, 32, 16, 20, 150, '#44403c');
        px(ctx, 268, 16, 20, 150, '#44403c');
        px(ctx, 32, 14, 256, 12, '#78350f');

        // Crimson-gold veil splitting open at center
        const splitGap = Math.min(28, 2 + Math.floor(phaseTicks * 0.55));
        px(ctx, 56, 26, 104 - splitGap, 126, '#7f1d1d');
        px(ctx, 160 + splitGap, 26, 104 - splitGap, 126, '#7f1d1d');
        // Gold embroidery strips
        px(ctx, 154 - splitGap, 26, 4, 126, '#facc15');
        px(ctx, 162 + splitGap, 26, 4, 126, '#facc15');
        // Golden light revealed behind torn veil!
        ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
        ctx.fillRect(160 - splitGap, 26, splitGap * 2, 126);
        ctx.restore();
        break;
      }

      // Calvary Hill darkened sky (respectful silhouette, NO gore)
      drawDitherSky(
        ctx,
        [
          { h: 26, color: '#0f0d1a' },
          { h: 30, color: '#1f1933' },
          { h: 32, color: '#3b2442' },
          { h: 32, color: '#5e3447' },
        ],
        '#ffffff'
      );

      // Calvary silhouette hill
      for (let x = 0; x < PIXEL_W; x += 3) {
        const yHill = 114 + Math.abs(x - 160) * 0.14;
        px(ctx, x, yHill, 3, 180 - yHill, '#120e1a');
      }

      // Central Cross in solemn silhouette with soft golden rim
      drawCross(ctx, 160, 118, 56, '#fde047', '#09070d');

      // Maria & followers watching from afar on left
      drawPixelCharacter(ctx, 'maria', {
        x: 68,
        y: 146,
        scale: 1.15,
        expression: 'sad',
        frame,
      });
      drawPixelCharacter(ctx, 'maria_madalena', {
        x: 92,
        y: 148,
        scale: 1.12,
        expression: 'sad',
        frame: frame + 4,
      });

      // Roman centurion looking up in reverence (especially in phase 2)
      drawPixelCharacter(ctx, 'centuriao', {
        x: 242,
        y: 148,
        scale: 1.2,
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
      // Time lapse between day & night in phase 1
      const cycle = phase === 1 ? (frame * 0.045) % (Math.PI * 2) : 0.2;
      const isNight = phase === 0 || Math.cos(cycle) > 0;
      drawDitherSky(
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
            ],
        '#ffffff'
      );

      if (isNight) {
        drawStarfield(ctx, frame, 36, 95);
        px(ctx, 60 + Math.sin(cycle) * 35, 34, 10, 10, '#e2e8f0');
      } else {
        px(ctx, 220 + Math.cos(cycle) * 35, 32, 14, 14, '#fef08a');
      }

      px(ctx, 0, 118, PIXEL_W, 62, isNight ? '#1a202c' : '#2f4534');
      // Sealed stone tomb
      drawStoneTomb(ctx, 168, 152, 0, 0);

      // Symbolic shadowy Death figure standing solemnly beside the tomb
      drawPixelCharacter(ctx, 'morte', {
        x: 96,
        y: 154,
        scale: 1.25,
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
      // Golden glorious dawn sky
      drawDitherSky(
        ctx,
        [
          { h: 24, color: '#3b82f6' },
          { h: 26, color: '#93c5fd' },
          { h: 30, color: '#fef08a' },
          { h: 32, color: '#fde047' },
        ],
        '#ffffff'
      );

      px(ctx, 0, 116, PIXEL_W, 64, '#365336');
      drawStoneTomb(ctx, 160, 152, openAmt, 0.95);

      // Golden rays sweeping screen
      ctx.fillStyle = 'rgba(254, 249, 195, 0.25)';
      ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);

      // Death figure surprised and fleeing to left!
      const deathX = Math.max(-35, 92 - Math.floor(phaseTicks * 1.45));
      if (deathX > -32) {
        drawPixelCharacter(ctx, 'morte', {
          x: deathX,
          y: 154,
          scale: 1.2,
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
      drawDitherSky(
        ctx,
        [
          { h: 28, color: '#38bdf8' },
          { h: 30, color: '#93c5fd' },
          { h: 32, color: '#fde68a' },
        ],
        '#ffffff'
      );
      px(ctx, 0, 116, PIXEL_W, 64, '#2d6a40');
      drawPixelTree(ctx, 36, 128, 38, frame, 4);

      if (phase === 3) {
        // Final joyful beat: Maria Madalena running along sunlit road to tell the disciples!
        px(ctx, 0, 134, PIXEL_W, 30, '#b08968'); // sunlit road
        const runX = 95 + ((frame * 1.6) % 140);
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: runX,
          y: 152,
          scale: 1.3,
          pose: 'run',
          expression: 'happy',
          frame,
        });
        break;
      }

      drawStoneTomb(ctx, 215, 150, 1, 0.65);

      if (phase === 0) {
        // Maria weeping near open tomb
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 138,
          y: 152,
          scale: 1.28,
          pose: 'kneel',
          expression: 'sad',
          frame,
        });
      } else if (phase === 1) {
        // Angel comforting Maria
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 130,
          y: 152,
          scale: 1.25,
          expression: 'surprised',
          frame,
        });
        drawPixelCharacter(ctx, 'gabriel', {
          x: 204,
          y: 148,
          scale: 1.28,
          flip: true,
          pose: 'bless',
          speaking: isSpeaking,
          frame,
        });
      } else {
        // Jesus appears to Maria Madalena!
        drawPixelCharacter(ctx, 'maria_madalena', {
          x: 120,
          y: 152,
          scale: 1.28,
          pose: 'arms_up',
          expression: 'happy',
          frame,
        });
        ctx.fillStyle = 'rgba(254, 240, 138, 0.25)';
        ctx.fillRect(156, 98, 44, 58);
        drawPixelCharacter(ctx, 'jesus', {
          x: 178,
          y: 150,
          scale: 1.32,
          flip: true,
          pose: 'bless',
          expression: 'happy',
          frame,
        });
      }
      break;
    }

    // =====================================================
    // FINAL 1 & FINAL 2 — O VERDADEIRO SENTIDO DO NATAL
    // =====================================================
    case 'final_1': {
      // Emotional montage cycling through memories
      const montageIdx = Math.floor(frame / 42) % 4;
      if (montageIdx === 0) {
        // Manger memory
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part1_3', phase: 1, bannerText: undefined });
      } else if (montageIdx === 1) {
        // Teaching & Miracles memory
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_1', phase: 2, bannerText: undefined });
      } else if (montageIdx === 2) {
        // Cross memory
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_5', phase: 0, bannerText: undefined });
      } else {
        // Empty Tomb Dawn memory
        renderChristmasPixelScene(ctx, { ...params, sceneId: 'part2_7', phase: 1, bannerText: undefined });
      }
      // Warm nostalgic vignette wash
      ctx.fillStyle = 'rgba(254, 240, 138, 0.1)';
      ctx.fillRect(0, 0, PIXEL_W, PIXEL_H);
      break;
    }

    case 'final_2': {
      if (phase === 0) {
        // Dark screen -> radiant central light + "ESTE PROPÓSITO FOI VOCÊ."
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
        // Slow pull-back over Bethlehem at night with bright Christmas Star + "FELIZ NATAL!"
        drawDitherSky(
          ctx,
          [
            { h: 36, color: '#050814' },
            { h: 36, color: '#0b142d' },
            { h: 38, color: '#14224a' },
            { h: 34, color: '#1d3266' },
          ],
          '#ffffff'
        );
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
}
