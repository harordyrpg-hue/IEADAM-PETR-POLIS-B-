/**
 * High-definition 60 FPS atmospheric VFX overlay for "Sonho do David".
 * Renders smooth volumetric light rays, animated emerald rainbow shimmer,
 * branching celestial lightning flashes, gliding birds, and floating light motes
 * cleanly over the full-bleed fantasy RPG illustration (zero pixel art).
 */

interface MoteSeed {
  xFrac: number;
  yFrac: number;
  radius: number;
  speedY: number;
  driftPhase: number;
  emerald: boolean;
}

const MOTES: MoteSeed[] = Array.from({ length: 34 }, (_, idx) => {
  const s1 = Math.sin(idx * 91.7 + 13.3) * 43758.5453;
  const s2 = Math.sin(idx * 47.2 + 71.9) * 28461.1927;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  return {
    xFrac: 0.08 + r1 * 0.84,
    yFrac: 0.25 + r2 * 0.68,
    radius: 1.2 + (idx % 4) * 0.75,
    speedY: 0.00025 + (idx % 5) * 0.00012,
    driftPhase: idx * 0.9,
    emerald: idx % 2 === 0,
  };
});

interface BirdSeed {
  offset: number;
  yFrac: number;
  speed: number;
  scale: number;
  phase: number;
}

const BIRDS: BirdSeed[] = [
  { offset: 0.08, yFrac: 0.43, speed: 0.00095, scale: 1.0, phase: 0.2 },
  { offset: 0.42, yFrac: 0.47, speed: 0.0008, scale: 0.82, phase: 1.9 },
  { offset: 0.72, yFrac: 0.41, speed: 0.0011, scale: 0.9, phase: 3.4 },
  { offset: 0.24, yFrac: 0.51, speed: 0.00072, scale: 0.74, phase: 4.8 },
];

function drawSmoothLightningBranch(
  ctx: CanvasRenderingContext2D,
  points: [number, number][],
  alpha: number
) {
  if (points.length < 2 || alpha <= 0.01) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer emerald celestial glow
  ctx.strokeStyle = `rgba(52, 211, 153, ${0.42 * alpha})`;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.stroke();

  // Bright mint-white plasma core
  ctx.strokeStyle = `rgba(236, 253, 245, ${0.92 * alpha})`;
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.restore();
}

function drawSmoothBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  wingAngle: number,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = `rgba(248, 250, 252, ${alpha})`;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';

  const flap = Math.sin(wingAngle) * 5.2;
  ctx.beginPath();
  ctx.moveTo(-9, -flap);
  ctx.quadraticCurveTo(-4.5, -flap - 3.5, 0, 0);
  ctx.quadraticCurveTo(4.5, -flap - 3.5, 9, -flap);
  ctx.stroke();
  ctx.restore();
}

export function renderDavidDreamVfxOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  isPortrait: boolean
) {
  if (width <= 0 || height <= 0) return;

  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const throneX = width * 0.5;
  const throneY = height * (isPortrait ? 0.22 : 0.27);

  // 1. Subtle breathing emerald-gold Throne aura & volumetric god-rays
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 1.4);
  const auraRadius = Math.min(width, height) * (isPortrait ? 0.38 : 0.42);
  const throneGlow = ctx.createRadialGradient(
    throneX,
    throneY,
    auraRadius * 0.05,
    throneX,
    throneY,
    auraRadius
  );
  throneGlow.addColorStop(0, `rgba(254, 249, 195, ${0.18 + pulse * 0.08})`);
  throneGlow.addColorStop(0.45, `rgba(52, 211, 153, ${0.12 + pulse * 0.06})`);
  throneGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = throneGlow;
  ctx.fillRect(0, 0, width, height);

  // Volumetric descending rays onto the middle tree
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = -2; i <= 2; i++) {
    const sway = Math.sin(timeSec * 0.7 + i * 1.1) * width * 0.015;
    const spreadBottom = width * (isPortrait ? 0.22 : 0.17);
    const beamAlpha = 0.045 + 0.025 * Math.sin(timeSec * 1.1 + i * 0.9);
    const beamGrad = ctx.createLinearGradient(throneX, throneY, throneX, height * 0.76);
    beamGrad.addColorStop(0, `rgba(167, 243, 208, ${beamAlpha})`);
    beamGrad.addColorStop(0.6, `rgba(253, 230, 138, ${beamAlpha * 0.65})`);
    beamGrad.addColorStop(1, 'rgba(167, 243, 208, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(throneX + i * 10 - 6, throneY);
    ctx.lineTo(throneX + i * 10 + 6, throneY);
    ctx.lineTo(throneX + i * spreadBottom * 0.55 + sway + 22, height * 0.76);
    ctx.lineTo(throneX + i * spreadBottom * 0.55 + sway - 22, height * 0.76);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 2. Emerald rainbow crystal shimmer particles gliding along the arch
  const archRadius = Math.min(width, height) * (isPortrait ? 0.31 : 0.26);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let s = 0; s < 10; s++) {
    const progress = ((timeSec * 0.075 + s * 0.1) % 1) * Math.PI;
    const sx = throneX - Math.cos(progress) * archRadius;
    const sy = throneY - Math.sin(progress) * archRadius * 0.85;
    const sparkleAlpha = Math.sin(progress) * (0.45 + 0.35 * Math.sin(timeSec * 3.5 + s));
    if (sparkleAlpha > 0.05) {
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 8);
      sg.addColorStop(0, `rgba(255, 255, 255, ${sparkleAlpha})`);
      sg.addColorStop(0.45, `rgba(110, 231, 183, ${sparkleAlpha * 0.7})`);
      sg.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // 3. Synchronized subtle celestial lightning flickers beside the Throne clouds
  const cycle = timeSec % 6.4;
  if (cycle >= 0.9 && cycle <= 1.32) {
    const flash = Math.sin(((cycle - 0.9) / 0.42) * Math.PI);
    const lx = width * (isPortrait ? 0.19 : 0.26);
    const ly = height * (isPortrait ? 0.12 : 0.14);
    drawSmoothLightningBranch(
      ctx,
      [
        [lx, ly],
        [lx - width * 0.04, ly + height * 0.06],
        [lx + width * 0.01, ly + height * 0.08],
        [lx - width * 0.05, ly + height * 0.15],
        [lx - width * 0.02, ly + height * 0.19],
      ],
      flash * 0.85
    );
    ctx.fillStyle = `rgba(167, 243, 208, ${0.09 * flash})`;
    ctx.fillRect(0, 0, width, height * 0.5);
  }
  if (cycle >= 3.8 && cycle <= 4.24) {
    const flash = Math.sin(((cycle - 3.8) / 0.44) * Math.PI);
    const rx = width * (isPortrait ? 0.81 : 0.74);
    const ry = height * (isPortrait ? 0.13 : 0.15);
    drawSmoothLightningBranch(
      ctx,
      [
        [rx, ry],
        [rx + width * 0.04, ry + height * 0.055],
        [rx - width * 0.015, ry + height * 0.085],
        [rx + width * 0.045, ry + height * 0.145],
        [rx + width * 0.015, ry + height * 0.185],
      ],
      flash * 0.85
    );
    ctx.fillStyle = `rgba(167, 243, 208, ${0.09 * flash})`;
    ctx.fillRect(0, 0, width, height * 0.5);
  }

  // 4. Smoothly gliding distant birds over the valley
  BIRDS.forEach((b) => {
    const bx = ((b.offset + timeSec * b.speed * 42) % 1.16) * width - width * 0.08;
    const by =
      height * (isPortrait ? b.yFrac : b.yFrac + 0.04) +
      Math.sin(timeSec * 1.4 + b.phase) * 9;
    drawSmoothBird(ctx, bx, by, b.scale, timeSec * 5.8 + b.phase, 0.78);
  });

  // 5. Floating paradise golden & emerald light motes drifting upward
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  MOTES.forEach((m) => {
    const myFrac = (m.yFrac - timeSec * m.speedY * 22 + 10) % 0.78 + 0.16;
    const mx =
      m.xFrac * width + Math.sin(timeSec * 0.9 + m.driftPhase) * (isPortrait ? 14 : 22);
    const my = myFrac * height;
    const fade = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.1 + m.driftPhase));
    const rad = m.radius * 3.4;

    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, rad);
    if (m.emerald) {
      mg.addColorStop(0, `rgba(236, 253, 245, ${fade})`);
      mg.addColorStop(0.4, `rgba(52, 211, 153, ${fade * 0.72})`);
      mg.addColorStop(1, 'rgba(16, 185, 129, 0)');
    } else {
      mg.addColorStop(0, `rgba(255, 255, 255, ${fade})`);
      mg.addColorStop(0.4, `rgba(253, 224, 71, ${fade * 0.72})`);
      mg.addColorStop(1, 'rgba(245, 158, 11, 0)');
    }
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, rad, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}
