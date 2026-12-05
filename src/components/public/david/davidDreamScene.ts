/**
 * Cinematic 60 FPS live animation layer for "Sonho do David" (semi-realistic gamer splash art).
 * Adds volumetric sweeping god-rays, pulsing Throne halo, branching emerald lightning flashes,
 * rainbow crystal glints, soaring valley birds, waterfall mist shimmer, and drifting light motes.
 */

interface DriftingMote {
  xFrac: number;
  yFrac: number;
  radius: number;
  speedX: number;
  speedY: number;
  phase: number;
  emerald: boolean;
}

const DRIFTING_MOTES: DriftingMote[] = Array.from({ length: 34 }, (_, idx) => {
  const s1 = Math.sin(idx * 91.7 + 13.3) * 43758.5453;
  const s2 = Math.sin(idx * 47.2 + 71.9) * 28461.1927;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  return {
    xFrac: 0.06 + r1 * 0.88,
    yFrac: 0.36 + r2 * 0.56,
    radius: 1.5 + (idx % 4) * 0.85,
    speedX: ((idx % 3) - 1) * 0.008 + 0.004,
    speedY: -(0.012 + (idx % 5) * 0.005),
    phase: idx * 0.85,
    emerald: idx % 2 === 0,
  };
});

interface ValleyBird {
  offset: number;
  yFrac: number;
  speed: number;
  scale: number;
  phase: number;
}

const VALLEY_BIRDS: ValleyBird[] = [
  { offset: 0.14, yFrac: 0.48, speed: 0.032, scale: 0.9, phase: 0.4 },
  { offset: 0.48, yFrac: 0.53, speed: 0.025, scale: 0.72, phase: 2.1 },
  { offset: 0.78, yFrac: 0.46, speed: 0.036, scale: 0.8, phase: 3.7 },
];

function drawBranchingLightning(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  alpha: number
) {
  if (pts.length < 2 || alpha <= 0.01) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft outer emerald halo
  ctx.strokeStyle = `rgba(52, 211, 153, ${0.46 * alpha})`;
  ctx.lineWidth = 8.5;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();

  // Intense bright mint-white bolt core
  ctx.strokeStyle = `rgba(236, 253, 245, ${0.95 * alpha})`;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

function drawSoftValleyBird(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  wingPhase: number,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = `rgba(241, 245, 249, ${alpha})`;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';

  const flap = Math.sin(wingPhase) * 4.5;
  ctx.beginPath();
  ctx.moveTo(-8, -flap);
  ctx.quadraticCurveTo(-4, -flap - 3, 0, 0);
  ctx.quadraticCurveTo(4, -flap - 3, 8, -flap);
  ctx.stroke();
  ctx.restore();
}

export function renderDavidDreamCinematicVfx(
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
  const throneY = height * (isPortrait ? 0.19 : 0.21);

  // 1. Pulsing Throne Glory Glow + Volumetric God-Rays onto the Garden Tree
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 1.45);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const auraRadius = Math.min(width, height) * (isPortrait ? 0.42 : 0.44);
  const throneGlow = ctx.createRadialGradient(
    throneX,
    throneY,
    auraRadius * 0.04,
    throneX,
    throneY,
    auraRadius
  );
  throneGlow.addColorStop(0, `rgba(254, 249, 195, ${0.2 + pulse * 0.1})`);
  throneGlow.addColorStop(0.45, `rgba(52, 211, 153, ${0.12 + pulse * 0.06})`);
  throneGlow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = throneGlow;
  ctx.fillRect(0, 0, width, height);

  // Sweeping sunbeams streaming down from behind the Throne
  for (let i = -2; i <= 2; i++) {
    const sway = Math.sin(timeSec * 0.65 + i * 1.15) * width * 0.022;
    const spreadBottom = width * (isPortrait ? 0.24 : 0.18);
    const beamAlpha = 0.055 + 0.03 * Math.sin(timeSec * 1.15 + i * 0.85);
    const beamGrad = ctx.createLinearGradient(throneX, throneY, throneX, height * 0.72);
    beamGrad.addColorStop(0, `rgba(167, 243, 208, ${beamAlpha})`);
    beamGrad.addColorStop(0.6, `rgba(253, 230, 138, ${beamAlpha * 0.6})`);
    beamGrad.addColorStop(1, 'rgba(167, 243, 208, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(throneX + i * 9 - 5, throneY);
    ctx.lineTo(throneX + i * 9 + 5, throneY);
    ctx.lineTo(throneX + i * spreadBottom * 0.55 + sway + 24, height * 0.72);
    ctx.lineTo(throneX + i * spreadBottom * 0.55 + sway - 24, height * 0.72);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Emerald Rainbow Shimmer Glints traveling smoothly along the arch
  const archR = Math.min(width, height) * (isPortrait ? 0.34 : 0.26);
  for (let s = 0; s < 10; s++) {
    const prog = ((timeSec * 0.08 + s * 0.1) % 1) * Math.PI;
    const sx = throneX - Math.cos(prog) * archR;
    const sy = throneY - Math.sin(prog) * archR * 0.88;
    const sparkleAlpha = Math.sin(prog) * (0.4 + 0.4 * Math.sin(timeSec * 3.4 + s));
    if (sparkleAlpha > 0.05) {
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 9);
      sg.addColorStop(0, `rgba(255, 255, 255, ${sparkleAlpha})`);
      sg.addColorStop(0.45, `rgba(110, 231, 183, ${sparkleAlpha * 0.75})`);
      sg.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Real-Time Branching Celestial Lightning Flashes in Storm Clouds
  const cycle = timeSec % 5.6;
  if (cycle >= 0.8 && cycle <= 1.25) {
    const flash = Math.sin(((cycle - 0.8) / 0.45) * Math.PI);
    const lx = width * (isPortrait ? 0.16 : 0.24);
    const ly = height * 0.08;
    drawBranchingLightning(
      ctx,
      [
        [lx, ly],
        [lx - width * 0.045, ly + height * 0.07],
        [lx + width * 0.015, ly + height * 0.1],
        [lx - width * 0.05, ly + height * 0.18],
        [lx - width * 0.015, ly + height * 0.23],
      ],
      flash * 0.88
    );
    ctx.fillStyle = `rgba(167, 243, 208, ${0.11 * flash})`;
    ctx.fillRect(0, 0, width, height * 0.46);
  }
  if (cycle >= 3.2 && cycle <= 3.68) {
    const flash = Math.sin(((cycle - 3.2) / 0.48) * Math.PI);
    const rx = width * (isPortrait ? 0.84 : 0.76);
    const ry = height * 0.09;
    drawBranchingLightning(
      ctx,
      [
        [rx, ry],
        [rx + width * 0.045, ry + height * 0.065],
        [rx - width * 0.015, ry + height * 0.095],
        [rx + width * 0.05, ry + height * 0.175],
        [rx + width * 0.015, ry + height * 0.22],
      ],
      flash * 0.88
    );
    ctx.fillStyle = `rgba(167, 243, 208, ${0.11 * flash})`;
    ctx.fillRect(0, 0, width, height * 0.46);
  }

  // 4. Orbiting Angelic Light Wisps softly circling the Throne
  for (let a = 0; a < 4; a++) {
    const angle = timeSec * (0.55 + a * 0.08) + a * (Math.PI / 2);
    const ox = throneX + Math.cos(angle) * (width * (isPortrait ? 0.28 : 0.18));
    const oy = throneY + Math.sin(angle) * (height * (isPortrait ? 0.08 : 0.09));
    const ag = ctx.createRadialGradient(ox, oy, 0, ox, oy, 11);
    ag.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    ag.addColorStop(0.45, 'rgba(253, 224, 71, 0.4)');
    ag.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.arc(ox, oy, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 5. Distant Soaring Birds across the Sanctuary Valley Mist
  VALLEY_BIRDS.forEach((b) => {
    const bx = ((b.offset + timeSec * b.speed) % 1.16) * width - width * 0.08;
    const by =
      height * (isPortrait ? b.yFrac : b.yFrac + 0.03) +
      Math.sin(timeSec * 1.5 + b.phase) * 8;
    drawSoftValleyBird(ctx, bx, by, b.scale, timeSec * 6.2 + b.phase, 0.72);
  });

  // 6. Floating Garden Fireflies / Sunlit Light Motes
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  DRIFTING_MOTES.forEach((m) => {
    const px = ((m.xFrac + timeSec * m.speedX + 10) % 1) * width;
    const py = ((m.yFrac + timeSec * m.speedY + 10) % 0.64 + 0.28) * height;
    const fade = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + m.phase));
    const rad = m.radius * 3.2;

    const mg = ctx.createRadialGradient(px, py, 0, px, py, rad);
    if (m.emerald) {
      mg.addColorStop(0, `rgba(236, 253, 245, ${fade})`);
      mg.addColorStop(0.4, `rgba(52, 211, 153, ${fade * 0.7})`);
      mg.addColorStop(1, 'rgba(16, 185, 129, 0)');
    } else {
      mg.addColorStop(0, `rgba(255, 255, 255, ${fade})`);
      mg.addColorStop(0.4, `rgba(253, 224, 71, ${fade * 0.7})`);
      mg.addColorStop(1, 'rgba(245, 158, 11, 0)');
    }
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}
