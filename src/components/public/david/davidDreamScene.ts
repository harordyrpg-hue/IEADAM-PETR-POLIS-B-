/**
 * Subtle cinema-grade atmospheric effects for "Sonho do David" stylized RPG key art.
 * Avoids artificial vector birds or big glowing orbs; instead adds gentle celestial
 * lightning cloud glints, subtle Throne light-beam breathing, and fine wind-borne motes.
 */

interface WindMote {
  xFrac: number;
  yFrac: number;
  size: number;
  speedX: number;
  speedY: number;
  phase: number;
  gold: boolean;
}

const WIND_MOTES: WindMote[] = Array.from({ length: 24 }, (_, idx) => {
  const s1 = Math.sin(idx * 83.1 + 19.7) * 43758.5453;
  const s2 = Math.sin(idx * 41.9 + 67.3) * 28461.1927;
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  return {
    xFrac: r1,
    yFrac: 0.25 + r2 * 0.65,
    size: 1.4 + (idx % 3) * 0.7,
    speedX: 0.008 + (idx % 4) * 0.004,
    speedY: -0.006 - (idx % 3) * 0.003,
    phase: idx * 1.15,
    gold: idx % 3 !== 0,
  };
});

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

  const throneX = width * 0.5;
  const throneY = height * (isPortrait ? 0.23 : 0.22);

  // 1. Gentle Throne light-beam breath over the valley
  const beamPulse = 0.5 + 0.5 * Math.sin(timeSec * 1.25);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const shaftGrad = ctx.createRadialGradient(
    throneX,
    throneY,
    8,
    throneX,
    throneY,
    Math.min(width, height) * 0.36
  );
  shaftGrad.addColorStop(0, `rgba(254, 249, 195, ${0.09 + beamPulse * 0.05})`);
  shaftGrad.addColorStop(0.5, `rgba(52, 211, 153, ${0.05 + beamPulse * 0.03})`);
  shaftGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = shaftGrad;
  ctx.fillRect(0, 0, width, height * 0.65);

  // 2. Subtle atmospheric lightning shimmer in upper storm clouds
  const cycle = timeSec % 7.5;
  if (cycle >= 1.2 && cycle <= 1.55) {
    const flash = Math.sin(((cycle - 1.2) / 0.35) * Math.PI);
    const leftFlash = ctx.createRadialGradient(
      width * (isPortrait ? 0.2 : 0.28),
      height * 0.14,
      2,
      width * (isPortrait ? 0.2 : 0.28),
      height * 0.14,
      width * 0.24
    );
    leftFlash.addColorStop(0, `rgba(167, 243, 208, ${0.22 * flash})`);
    leftFlash.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = leftFlash;
    ctx.fillRect(0, 0, width, height * 0.45);
  }
  if (cycle >= 4.4 && cycle <= 4.78) {
    const flash = Math.sin(((cycle - 4.4) / 0.38) * Math.PI);
    const rightFlash = ctx.createRadialGradient(
      width * (isPortrait ? 0.8 : 0.72),
      height * 0.14,
      2,
      width * (isPortrait ? 0.8 : 0.72),
      height * 0.14,
      width * 0.24
    );
    rightFlash.addColorStop(0, `rgba(167, 243, 208, ${0.22 * flash})`);
    rightFlash.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = rightFlash;
    ctx.fillRect(0, 0, width, height * 0.45);
  }

  // 3. Fine crisp wind-borne valley embers / light motes (delicate, non-plastic)
  WIND_MOTES.forEach((m) => {
    const px = ((m.xFrac + timeSec * m.speedX) % 1) * width;
    const py = ((m.yFrac + timeSec * m.speedY + 10) % 0.75 + 0.15) * height;
    const twinkle = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + m.phase));
    ctx.fillStyle = m.gold
      ? `rgba(253, 230, 138, ${twinkle})`
      : `rgba(167, 243, 208, ${twinkle})`;
    ctx.beginPath();
    ctx.arc(px, py, m.size, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}
