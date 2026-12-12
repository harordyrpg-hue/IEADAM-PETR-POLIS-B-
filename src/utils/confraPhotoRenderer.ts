import { ConfraPhotoDesignId } from '../types.js';
import confraMoldeGeracaoFire from '../assets/images/confra_molde_geracao_fire_2026.png';

export const INSTAGRAM_FEED_SIZE = 1080;
export const INSTAGRAM_PORTRAIT_HEIGHT = 1350;

// ==========================================
// 8-BIT PIXEL ART MATRICES FOR CANVAS RENDERING
// ==========================================
const PALETTE: Record<string, string> = {
  O: '#FF6B1A', // Vivid Fire Orange
  D: '#EA580C', // Deep Orange
  Y: '#FACC15', // Pixel Yellow
  A: '#FBBF24', // Amber
  L: '#FEF08A', // Bright Yellow Core
  W: '#FFFFFF', // Pure White
  K: '#0F172A', // Deep Slate Black
  S: '#1E293B', // Dark Slate
  C: '#06B6D4', // Cyan
  B: '#0891B2', // Deep Cyan
  I: '#67E8F9', // Ice Cyan
  R: '#F43F5E', // Coral / Red Heart
  P: '#FDA4AF', // Soft Pink Highlight
  E: '#34D399', // Emerald Pixel
};

const SPRITE_FLAME = [
  '.....OO.....',
  '....OOOO....',
  '....OOOOO...',
  '..OOOOOOOO..',
  '..OOAAAAOO..',
  '.OOOAAAAOOO.',
  '.OOAAALLAAO.',
  '.OOAALLLLAA.',
  '.OOAALLLLAA.',
  '.DDAAALLAAD.',
  '..DDAAAADD..',
  '...DDDDDD...',
];

const SPRITE_SMILEY = [
  '...YYYYYY...',
  '.YYYYYYYYYY.',
  '.YYYYYYYYYY.',
  'KKKKKKKKKKKK',
  'KKKKYKKYKKKK',
  'KIKKYKKYIKKK',
  '.YYYYYYYYYY.',
  '.YYKYYYYKYY.',
  '.YYYKKKKYYY.',
  '..YYYYYYYY..',
  '...YYYYYY...',
];

const SPRITE_FIRE_EMOJI_EYES = [
  '...YYYYYY...',
  '.YYYYYYYYYY.',
  'YYYYYYYYYYYY',
  'YYOOYYYYOOYY',
  'YOYLYYYOYLYY',
  'YYYYYYYYYYYY',
  'YYKYYYYYYKYY',
  'YYKKKKKKKKYY',
  '.YYKRRRRKYY.',
  '..YYYYYYYY..',
  '...YYYYYY...',
];

const SPRITE_SUNGLASSES = [
  '.KKKKKKKKKKKKKKKKKKKK.',
  'KKKKKKKKKKKKKKKKKKKKKK',
  '.KKKKKKK..II..KKKKKKK.',
  '.KKIIKKK..CC..KKIIKKK.',
  '.KKKIIKK......KKKIIKK.',
  '..KKKKK........KKKKK..',
];

const SPRITE_HEART = [
  '.RRR..RRR.',
  'RPRRRRRRRR',
  'RRRRRRRRRR',
  'RRRRRRRRRR',
  '.RRRRRRRR.',
  '..RRRRRR..',
  '...RRRR...',
  '....RR....',
];

const SPRITE_STAR = [
  '....YY....',
  '....YY....',
  '..YYYYYY..',
  'YYYYLLYYYY',
  '.YYYYYYYY.',
  '..YYYYYY..',
  '.YY....YY.',
  'Y........Y',
];

const SPRITE_CAMERA = [
  '....KKKK....',
  '.OO.KIIK....',
  'KKKKKKKKKKKK',
  'KCCCCCCCCCCK',
  'KSSSKKKKSSYK',
  'KSSKIIIKSSSK',
  'KSSKIKIKSSSK',
  'KSSKIIIKSSSK',
  'KSSSKKKKSSSK',
  'KKKKKKKKKKKK',
];

const SPRITE_BOLT = [
  '...AAAA.',
  '..AAAA..',
  '.AAAL...',
  'AAAAALAA',
  '...AAAO.',
  '..AAOO..',
  '.AOO....',
];

function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  grid: string[],
  x: number,
  y: number,
  pxSize: number,
  shadow = false
) {
  ctx.save();
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      const color = PALETTE[ch];
      if (!color) continue;
      if (shadow) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.fillRect(
          Math.round(x + c * pxSize + pxSize * 0.55),
          Math.round(y + r * pxSize + pxSize * 0.55),
          pxSize,
          pxSize
        );
      }
      ctx.fillStyle = color;
      ctx.fillRect(
        Math.round(x + c * pxSize),
        Math.round(y + r * pxSize),
        pxSize,
        pxSize
      );
    }
  }
  ctx.restore();
}

function drawPixelFontLoadedCheck(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return Promise.resolve();
  }
  return document.fonts.ready.then(() => undefined).catch(() => undefined);
}

export async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src) && typeof window !== 'undefined' && !src.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível carregar a imagem selecionada.'));
    img.src = src;
  });
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) return;

  const targetRatio = dw / dh;
  const srcRatio = sw / sh;

  let sx = 0;
  let sy = 0;
  let cropW = sw;
  let cropH = sh;

  if (srcRatio > targetRatio) {
    cropW = sh * targetRatio;
    sx = (sw - cropW) / 2;
  } else {
    cropH = sw / targetRatio;
    // Slight upper-bias for portraits so faces aren't cut off
    sy = Math.max(0, (sh - cropH) * 0.25);
  }

  ctx.drawImage(img, sx, sy, cropW, cropH, dx, dy, dw, dh);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPixelWaterTiles(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  // Top pool ledge tiles
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(x, y, w, 14);
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(x, y + 8, w, 6);
  ctx.fillStyle = '#94A3B8';
  for (let tx = x; tx < x + w; tx += 48) {
    ctx.fillRect(tx, y, 4, 14);
  }

  // Water base
  ctx.fillStyle = '#0891B2';
  ctx.fillRect(x, y + 14, w, h - 14);
  ctx.fillStyle = '#06B6D4';
  ctx.fillRect(x, y + 22, w, h - 22);

  // Pixel shimmer waves
  ctx.fillStyle = '#67E8F9';
  for (let wx = x + 28; wx < x + w - 40; wx += 140) {
    ctx.fillRect(wx, y + 28, 44, 6);
    ctx.fillRect(wx + 64, y + 44, 32, 6);
  }
  ctx.restore();
}

function drawWatermark(ctx: CanvasRenderingContext2D, size: number, lightPill = false) {
  ctx.save();
  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  const label = 'By PTB Mídia';
  const x = size - 26;
  const y = size - 20;

  if (lightPill) {
    const metrics = ctx.measureText(label);
    const padX = 12;
    const boxW = metrics.width + padX * 2;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    drawRoundedRectPath(ctx, x - boxW + padX, y - 26, boxW, 30, 8);
    ctx.fill();
  } else {
    ctx.shadowColor = 'rgba(15, 23, 42, 0.85)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 2;
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fillText(label, x, y);
  ctx.restore();
}

/**
 * DESIGN 1 — CONFRA FIRE Status / Foto de Perfil (#SomosFire2026)
 * Estilo CONFRA FIRE vibrante com fogo e emojis em pixel ao redor da foto em destaque
 */
function renderDesign1(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const S = INSTAGRAM_FEED_SIZE;

  // 1. Energetic Cyan -> Sky -> Sunset outer backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, S, S);
  bgGrad.addColorStop(0, '#0891B2');
  bgGrad.addColorStop(0.5, '#06B6D4');
  bgGrad.addColorStop(1, '#FF6B1A');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, S, S);

  // Pixel arcade checkerboard / grid pattern along frame edges
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let gx = 0; gx < S; gx += 36) {
    for (let gy = 0; gy < S; gy += 36) {
      if ((gx / 36 + gy / 36) % 2 === 0) {
        ctx.fillRect(gx, gy, 36, 36);
      }
    }
  }

  // Pixel corner square accents (gamer 8-bit frame)
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(22, 22, S - 44, S - 44);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(30, 30, S - 60, S - 60);

  // 2. Main Photo Window (large clear view for Status & Profile Picture!)
  const px = 42;
  const py = 42;
  const pw = S - 84;
  const ph = S - 84;

  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();
  drawImageCover(ctx, img, px, py, pw, ph);

  // Clean bottom scrim so bottom hashtag & icons pop cleanly
  const bottomScrim = ctx.createLinearGradient(0, py + ph - 290, 0, py + ph);
  bottomScrim.addColorStop(0, 'rgba(15, 23, 42, 0)');
  bottomScrim.addColorStop(0.45, 'rgba(15, 23, 42, 0.58)');
  bottomScrim.addColorStop(1, 'rgba(15, 23, 42, 0.92)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(px, py + ph - 290, pw, 290);

  // Subtle top corner vignette for badge legibility
  const topScrim = ctx.createLinearGradient(0, py, 0, py + 150);
  topScrim.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  topScrim.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(px, py, pw, 150);
  ctx.restore();

  // Inner crisp cyan pixel border inside frame
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 6;
  ctx.strokeRect(px + 3, py + 3, pw - 6, ph - 6);

  // 3. Top Left: CONFRA FIRE Arcade Header Tag
  ctx.save();
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(68, 68, 392, 68);
  ctx.fillStyle = '#FFF7ED';
  ctx.fillRect(62, 62, 392, 68);
  ctx.strokeStyle = '#FF6B1A';
  ctx.lineWidth = 4;
  ctx.strokeRect(62, 62, 392, 68);

  drawPixelSprite(ctx, SPRITE_FLAME, 76, 72, 4, false);
  ctx.font = '700 32px "Silkscreen", "JetBrains Mono", monospace';
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CONFRA FIRE', 136, 97);
  drawPixelSprite(ctx, SPRITE_FLAME, 396, 72, 4, false);
  ctx.restore();

  // 4. Top Right: Pixel Emojis & Gamer Cluster
  drawPixelSprite(ctx, SPRITE_SMILEY, S - 160, 62, 6, true);
  drawPixelSprite(ctx, SPRITE_STAR, S - 226, 74, 5, true);
  drawPixelSprite(ctx, SPRITE_BOLT, S - 118, 146, 5, true);

  // Left mid-lower floating pixel icons (safe away from face center)
  drawPixelSprite(ctx, SPRITE_CAMERA, 64, S - 365, 5, true);
  drawPixelSprite(ctx, SPRITE_HEART, 74, S - 295, 5, true);

  // Right mid-lower floating pixel icons
  drawPixelSprite(ctx, SPRITE_SUNGLASSES, S - 196, S - 350, 5, true);
  drawPixelSprite(ctx, SPRITE_FIRE_EMOJI_EYES, S - 146, S - 295, 5, true);

  // 5. Bottom #SomosFire2026 Hero Pixel Strip
  const bannerY = S - 196;
  // Arcade orange shadow bar
  ctx.fillStyle = '#FF6B1A';
  ctx.fillRect(78, bannerY + 8, S - 156, 86);
  // Dark slate crisp bar
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(70, bannerY, S - 156, 86);
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 4;
  ctx.strokeRect(70, bannerY, S - 156, 86);

  // Pixel fire & pixel emojis flanking hashtag
  drawPixelSprite(ctx, SPRITE_FLAME, 94, bannerY + 13, 5, false);
  drawPixelSprite(ctx, SPRITE_SMILEY, 166, bannerY + 16, 5, false);

  ctx.save();
  ctx.font = '700 44px "Silkscreen", "JetBrains Mono", monospace';
  ctx.fillStyle = '#FEF08A';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('#SomosFire2026', S / 2 + 4, bannerY + 46);
  ctx.restore();

  drawPixelSprite(ctx, SPRITE_FIRE_EMOJI_EYES, S - 234, bannerY + 16, 5, false);
  drawPixelSprite(ctx, SPRITE_FLAME, S - 160, bannerY + 13, 5, false);

  // Subtle bottom church subtitle inside dark band
  ctx.save();
  ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#67E8F9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GERAÇÃO FIRE · IEADAM PETRÓPOLIS B', S / 2, S - 76);
  ctx.restore();

  // 6. Mandatory Watermark in bottom-right corner
  drawWatermark(ctx, S, true);
}

/**
 * DESIGN 2 — CONFRA FIRE Polaroid (#SomosFire2026)
 * Moldura Polaroid estilizada sobre fundo Pixel Gamer/Piscina com fogo, emojis e #SomosFire2026
 */
function renderDesign2Polaroid(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const S = INSTAGRAM_FEED_SIZE;

  // 1. Bright sunny CONFRA FIRE pixel sky backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, S);
  bgGrad.addColorStop(0, '#FFF7ED');
  bgGrad.addColorStop(0.42, '#ECFEFF');
  bgGrad.addColorStop(1, '#BAE6FD');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, S, S);

  // Crisp pixel grid overlay
  ctx.save();
  ctx.strokeStyle = 'rgba(6, 182, 212, 0.20)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= S; i += 36) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(S, i);
    ctx.stroke();
  }
  ctx.restore();

  // Pool water tile border at bottom
  drawPixelWaterTiles(ctx, 0, S - 92, S, 92);

  // Decorative background pixel sprites around the Polaroid
  drawPixelSprite(ctx, SPRITE_FLAME, 46, 56, 7, true);
  drawPixelSprite(ctx, SPRITE_STAR, 164, 48, 5, true);
  drawPixelSprite(ctx, SPRITE_CAMERA, S - 166, 52, 7, true);
  drawPixelSprite(ctx, SPRITE_BOLT, S - 82, 160, 6, true);
  drawPixelSprite(ctx, SPRITE_HEART, 42, 460, 6, true);
  drawPixelSprite(ctx, SPRITE_SMILEY, 38, S - 245, 7, true);
  drawPixelSprite(ctx, SPRITE_FIRE_EMOJI_EYES, S - 134, 470, 7, true);
  drawPixelSprite(ctx, SPRITE_FLAME, S - 122, S - 250, 7, true);

  // Top center micro pixel banner
  ctx.save();
  ctx.font = '700 22px "Silkscreen", "JetBrains Mono", monospace';
  ctx.fillStyle = '#0891B2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CONFRA FIRE · EDIÇÃO 2026', S / 2, 44);
  ctx.restore();

  // 2. Classic White Polaroid Card (slight tilt, sharp arcade shadow)
  const cardW = 792;
  const cardH = 886;
  const centerX = S / 2;
  const centerY = S / 2 - 12;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((-2.2 * Math.PI) / 180);

  const left = -cardW / 2;
  const top = -cardH / 2;

  // Hard pixel offset shadow behind Polaroid
  ctx.fillStyle = '#FF6B1A';
  ctx.fillRect(left + 18, top + 18, cardW, cardH);
  ctx.fillStyle = '#0891B2';
  ctx.fillRect(left + 10, top + 10, cardW, cardH);

  // Crisp White Polaroid Paper
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(left, top, cardW, cardH);
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 5;
  ctx.strokeRect(left, top, cardW, cardH);

  // Pixel Tape strips holding top of Polaroid
  ctx.fillStyle = 'rgba(34, 211, 238, 0.78)';
  ctx.fillRect(left + 56, top - 18, 128, 34);
  ctx.strokeStyle = '#0891B2';
  ctx.lineWidth = 3;
  ctx.strokeRect(left + 56, top - 18, 128, 34);

  ctx.fillStyle = 'rgba(255, 107, 26, 0.85)';
  ctx.fillRect(left + cardW - 184, top - 18, 128, 34);
  ctx.strokeStyle = '#C2410C';
  ctx.lineWidth = 3;
  ctx.strokeRect(left + cardW - 184, top - 18, 128, 34);

  // Photo Aperture inside Polaroid
  const padSide = 44;
  const padTop = 44;
  const photoW = cardW - padSide * 2;
  const photoH = 656;
  const photoX = left + padSide;
  const photoY = top + padTop;

  ctx.save();
  ctx.beginPath();
  ctx.rect(photoX, photoY, photoW, photoH);
  ctx.clip();
  drawImageCover(ctx, img, photoX, photoY, photoW, photoH);
  ctx.restore();

  // Crisp dark pixel inner edge around Polaroid photo
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4;
  ctx.strokeRect(photoX, photoY, photoW, photoH);

  // Cool sunglasses + star sticker peeking on top-right corner of photo inside Polaroid
  drawPixelSprite(ctx, SPRITE_SUNGLASSES, photoX + photoW - 134, photoY + 14, 5, true);
  drawPixelSprite(ctx, SPRITE_FLAME, photoX + 14, photoY + photoH - 68, 5, true);

  // Bottom White Polaroid Strip Caption (#SomosFire2026 + Pixel Fire & Emojis)
  const stripCenterY = photoY + photoH + (cardH - padTop - photoH) / 2;

  drawPixelSprite(ctx, SPRITE_FLAME, left + 52, stripCenterY - 46, 5, false);
  drawPixelSprite(ctx, SPRITE_FIRE_EMOJI_EYES, left + 122, stripCenterY - 42, 5, false);

  ctx.font = '700 42px "Silkscreen", "JetBrains Mono", monospace';
  ctx.fillStyle = '#EA580C';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('#SomosFire2026', 0, stripCenterY - 12);

  drawPixelSprite(ctx, SPRITE_SMILEY, left + cardW - 180, stripCenterY - 42, 5, false);
  drawPixelSprite(ctx, SPRITE_FLAME, left + cardW - 112, stripCenterY - 46, 5, false);

  ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#0F172A';
  ctx.fillText('CONFRA FIRE · IEADAM PETRÓPOLIS B', 0, stripCenterY + 38);

  // Subtle orange pixel divider dots under hashtag
  ctx.fillStyle = '#06B6D4';
  for (let dx = -120; dx <= 120; dx += 20) {
    ctx.fillRect(dx - 3, stripCenterY + 14, 6, 6);
  }

  ctx.restore();

  // 3. Mandatory Watermark in bottom-right corner
  drawWatermark(ctx, S, true);
}

/**
 * DESIGN 3 — Molde Oficial Geração Fire (#SomosFire · Edição 2026)
 * Molde 4:5 com recorte transparente na área da foto, preservando a chama e óculos pixel sobrepostos
 */
function renderDesign3GeracaoFire(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  frameImg: HTMLImageElement,
  targetW: number,
  targetH: number
) {
  const scale = targetW / INSTAGRAM_FEED_SIZE;

  ctx.fillStyle = '#090705';
  ctx.fillRect(0, 0, targetW, targetH);

  // Inner transparent window at base 1080x1350 is x: 167..898, y: 272..971 (2px bleed behind opaque borders)
  const photoX = 165 * scale;
  const photoY = 270 * scale;
  const photoW = 736 * scale;
  const photoH = 704 * scale;

  ctx.save();
  ctx.beginPath();
  ctx.rect(photoX, photoY, photoW, photoH);
  ctx.clip();
  drawImageCover(ctx, img, photoX, photoY, photoW, photoH);
  ctx.restore();

  ctx.drawImage(frameImg, 0, 0, targetW, targetH);
}

/**
 * Generates an Instagram Feed Data URL.
 * Design 3 defaults to ultra-crisp 2160x2700 high-quality JPEG so phones recognize it as a standard high-res camera photo.
 */
export async function renderConfraPhotoDesign(
  imageSrc: string,
  design: ConfraPhotoDesignId = 'design3',
  outputSize = 2160
): Promise<string> {
  if (design !== 'design3') {
    await drawPixelFontLoadedCheck();
  }
  const img = await loadImageElement(imageSrc);

  if (design === 'design3') {
    const frameImg = await loadImageElement(confraMoldeGeracaoFire);
    const targetW = Math.max(INSTAGRAM_FEED_SIZE, outputSize);
    const targetH = Math.round((targetW * INSTAGRAM_PORTRAIT_HEIGHT) / INSTAGRAM_FEED_SIZE);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Navegador sem suporte a Canvas 2D.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    renderDesign3GeracaoFire(ctx, img, frameImg, targetW, targetH);
    return canvas.toDataURL('image/jpeg', 0.97);
  }

  const canvas = document.createElement('canvas');
  canvas.width = INSTAGRAM_FEED_SIZE;
  canvas.height = INSTAGRAM_FEED_SIZE;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a Canvas 2D.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (design === 'design1') {
    renderDesign1(ctx, img);
  } else {
    renderDesign2Polaroid(ctx, img);
  }

  if (outputSize !== INSTAGRAM_FEED_SIZE) {
    const scaled = document.createElement('canvas');
    scaled.width = outputSize;
    scaled.height = outputSize;
    const sCtx = scaled.getContext('2d');
    if (sCtx) {
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      sCtx.drawImage(canvas, 0, 0, outputSize, outputSize);
      return scaled.toDataURL('image/jpeg', 0.96);
    }
  }

  return canvas.toDataURL('image/jpeg', 0.96);
}

export function isAppleMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

async function dataUrlToJpegBlob(dataUrl: string): Promise<Blob> {
  if (dataUrl.startsWith('data:image/jpeg;base64,')) {
    const base64 = dataUrl.slice('data:image/jpeg;base64,'.length);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: 'image/jpeg' });
  }
  const img = await loadImageElement(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const res = await fetch(dataUrl);
    return await res.blob();
  }
  ctx.fillStyle = '#090705';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao preparar foto.'))),
      'image/jpeg',
      0.97
    );
  });
}

export type SavePhotoResult = 'shared' | 'downloaded' | 'ios_hold_fallback' | 'cancelled';

/**
 * Saves the photo as a real high-quality JPEG image:
 * - On iPhone/iPad: opens native Share Sheet with JPEG File so "Salvar Imagem" saves straight to Fotos (not Arquivos).
 *   If Share API with files is blocked (in-app browser), returns 'ios_hold_fallback' so the UI shows a hold-to-save view.
 * - On Android / Desktop: downloads a clean .jpg Blob so it lands straight in Galeria / Imagens.
 */
export async function saveConfraPhotoToGallery(
  dataUrl: string,
  filenameBase = 'confra_fire_2026_foto'
): Promise<SavePhotoResult> {
  const safeBase = filenameBase.replace(/\.(png|jpg|jpeg)$/i, '');
  const jpegName = `${safeBase}.jpg`;
  const blob = await dataUrlToJpegBlob(dataUrl);

  if (isAppleMobileDevice()) {
    try {
      const file = new File([blob], jpegName, { type: 'image/jpeg' });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: 'Confra Fire 2026 · Geração Fire',
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'cancelled';
      }
    }
    return 'ios_hold_fallback';
  }

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = jpegName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
  return 'downloaded';
}

export async function saveMultipleConfraPhotosToGallery(
  items: { dataUrl: string; filenameBase: string }[]
): Promise<SavePhotoResult> {
  if (items.length === 0) return 'cancelled';
  if (items.length === 1) {
    return await saveConfraPhotoToGallery(items[0].dataUrl, items[0].filenameBase);
  }

  const files: File[] = [];
  const blobs: { blob: Blob; name: string }[] = [];
  for (const item of items) {
    const safeBase = item.filenameBase.replace(/\.(png|jpg|jpeg)$/i, '');
    const name = `${safeBase}.jpg`;
    const blob = await dataUrlToJpegBlob(item.dataUrl);
    blobs.push({ blob, name });
    files.push(new File([blob], name, { type: 'image/jpeg' }));
  }

  if (isAppleMobileDevice()) {
    try {
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files }))) {
        await nav.share({
          files,
          title: 'Confra Fire 2026 · Fotos',
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'cancelled';
      }
    }
    return 'ios_hold_fallback';
  }

  for (let i = 0; i < blobs.length; i++) {
    const { blob, name } = blobs[i];
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = name;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    if (i < blobs.length - 1) {
      await new Promise((r) => setTimeout(r, 220));
    }
  }
  return 'downloaded';
}

/**
 * Normalizes & compresses customer photos for Loja Fire orders (<= ~600 KB JPEG, max 1440px),
 * ensuring crisp print quality for Polaroid & Wall Frames while fitting safely inside Firestore documents.
 */
export async function compressOrderPhotoForUpload(sourceUrl: string): Promise<string> {
  const img = await loadImageElement(sourceUrl);
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) {
    throw new Error('Imagem inválida.');
  }

  const maxDim = 1440;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a Canvas 2D.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, dw, dh);
  ctx.drawImage(img, 0, 0, dw, dh);

  for (const quality of [0.88, 0.78, 0.68]) {
    const out = canvas.toDataURL('image/jpeg', quality);
    if (out.length <= 720000) {
      return out;
    }
  }

  // Fallback downscale to 1080px if still large
  const smallerScale = Math.min(1, 1080 / Math.max(dw, dh));
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = Math.round(dw * smallerScale);
  smallCanvas.height = Math.round(dh * smallerScale);
  const sCtx = smallCanvas.getContext('2d');
  if (sCtx) {
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
    return smallCanvas.toDataURL('image/jpeg', 0.76);
  }

  return canvas.toDataURL('image/jpeg', 0.68);
}

export function triggerPngDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

