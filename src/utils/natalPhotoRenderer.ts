import natalBgNoiteSanta from '../assets/images/natal_bg_noite_santa_1798041125487.jpg';
import natalBgManjedoura from '../assets/images/natal_bg_manjedoura_dourada_1798041124876.jpg';
import { isAppleMobileDevice, loadImageElement, SavePhotoResult } from './confraPhotoRenderer.js';

export type NatalPhotoDesignId = 'noite_santa' | 'manjedoura_dourada';
export type NatalPhotoFilter = 'original' | 'quente' | 'suave' | 'pb';

export interface NatalPhotoTransform {
  zoom: number; // 1.0 to 3.5
  offsetX: number; // normalized pan relative to half extra span or aperture width (-1..1)
  offsetY: number; // normalized pan relative to half extra span or aperture height (-1..1)
  rotation: 0 | 90 | 180 | 270;
  flipX: boolean;
  filter: NatalPhotoFilter;
  fitMode: 'cover' | 'contain';
  customSubtitle: string;
}

export const DEFAULT_NATAL_TRANSFORM: NatalPhotoTransform = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  flipX: false,
  filter: 'original',
  fitMode: 'cover',
  customSubtitle: '',
};

export interface NatalDesignMeta {
  id: NatalPhotoDesignId;
  name: string;
  subtitle: string;
  verse: string;
  reference: string;
  bgSrc: string;
  accentHex: string;
}

export const NATAL_DESIGNS: Record<NatalPhotoDesignId, NatalDesignMeta> = {
  noite_santa: {
    id: 'noite_santa',
    name: 'Noite Santa',
    subtitle: 'Estrela de Belém',
    verse: 'Nasceu-vos hoje o Salvador',
    reference: 'Lucas 2:11',
    bgSrc: natalBgNoiteSanta,
    accentHex: '#D4AF37',
  },
  manjedoura_dourada: {
    id: 'manjedoura_dourada',
    name: 'Manjedoura Dourada',
    subtitle: 'Luz do Mundo',
    verse: 'Jesus, a Luz do Mundo',
    reference: 'João 8:12',
    bgSrc: natalBgManjedoura,
    accentHex: '#7F1D1D',
  },
};

export const NATAL_BASE_WIDTH = 1080;
export const NATAL_BASE_HEIGHT = 1350;

// Shared aperture geometry so interactive editor & final high-res render match pixel-for-pixel
export const NATAL_POLAROID_LAYOUT = {
  cardW: 800,
  cardH: 912,
  padSide: 42,
  padTop: 42,
  photoW: 716,
  photoH: 632,
  noiteCenterY: 676,
  noiteTiltDeg: -1.2,
  manjedouraCenterY: 618,
  manjedouraTiltDeg: 1.1,
} as const;

const FILTER_CSS_MAP: Record<NatalPhotoFilter, string> = {
  original: 'none',
  quente: 'contrast(1.04) saturate(1.14) sepia(0.14) brightness(1.02)',
  suave: 'contrast(0.95) saturate(0.92) brightness(1.06)',
  pb: 'grayscale(1) contrast(1.12) brightness(1.03)',
};

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function getCachedImage(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing) return existing;
  const promise = loadImageElement(src).catch((err) => {
    imageCache.delete(src);
    throw err;
  });
  imageCache.set(src, promise);
  return promise;
}

function waitForFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) {
    return Promise.resolve();
  }
  return document.fonts.ready.then(() => undefined).catch(() => undefined);
}

function drawRoundedRect(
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

function drawBethlehemStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const isCardinal = i % 2 === 0;
    const isVertical = i === 0 || i === 4;
    const r = isCardinal ? (isVertical ? outerR * 1.25 : outerR * 0.95) : innerR;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
    const midAngle = angle + Math.PI / 8;
    ctx.lineTo(Math.cos(midAngle) * (innerR * 0.42), Math.sin(midAngle) * (innerR * 0.42));
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMinimalCross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, size * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.58);
  ctx.lineTo(cx, cy + size * 0.58);
  ctx.moveTo(cx - size * 0.36, cy - size * 0.14);
  ctx.lineTo(cx + size * 0.36, cy - size * 0.14);
  ctx.stroke();
  ctx.restore();
}

function drawBackgroundCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  targetW: number,
  targetH: number
) {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) return;

  const targetRatio = targetW / targetH;
  const srcRatio = sw / sh;
  let sx = 0;
  let sy = 0;
  let cw = sw;
  let ch = sh;

  if (srcRatio > targetRatio) {
    cw = sh * targetRatio;
    sx = (sw - cw) / 2;
  } else {
    ch = sw / targetRatio;
    sy = (sh - ch) / 2;
  }

  ctx.drawImage(img, sx, sy, cw, ch, 0, 0, targetW, targetH);
}

/**
 * Draws the user's photo inside the clipped Polaroid aperture applying
 * zoom, pan (offsetX/offsetY), rotation (0/90/180/270), horizontal flip, fitMode, and lighting filter.
 */
export function drawTransformedUserPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  transform: NatalPhotoTransform,
  backdropColor = '#141210'
) {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (!natW || !natH) return;

  const isRotatedQuarter = transform.rotation === 90 || transform.rotation === 270;
  const effW = isRotatedQuarter ? natH : natW;
  const effH = isRotatedQuarter ? natW : natH;

  const coverScale = Math.max(w / effW, h / effH);
  const containScale = Math.min(w / effW, h / effH);
  const baseScale = transform.fitMode === 'contain' ? containScale : coverScale;
  const zoom = Math.max(0.5, Math.min(4, transform.zoom || 1));
  const finalScale = baseScale * zoom;

  const drawnW = effW * finalScale;
  const drawnH = effH * finalScale;

  // Allow free comfortable dragging normalized to aperture size so user can position faces anywhere
  const maxPanX = Math.max(w * 0.45, (drawnW - w) / 2 + w * 0.08);
  const maxPanY = Math.max(h * 0.45, (drawnH - h) / 2 + h * 0.08);
  const tx = Math.max(-maxPanX, Math.min(maxPanX, (transform.offsetX || 0) * maxPanX));
  const ty = Math.max(-maxPanY, Math.min(maxPanY, (transform.offsetY || 0) * maxPanY));

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Fill aperture backdrop (visible in 'contain' mode or if dragged past an edge)
  ctx.fillStyle = backdropColor;
  ctx.fillRect(x, y, w, h);

  // Subtle ambient blurred fill behind photo when in contain mode
  if (transform.fitMode === 'contain') {
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.filter = 'blur(18px)';
    const bgScale = coverScale * 1.1;
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((transform.rotation * Math.PI) / 180);
    if (transform.flipX) ctx.scale(-1, 1);
    ctx.drawImage(img, (-natW * bgScale) / 2, (-natH * bgScale) / 2, natW * bgScale, natH * bgScale);
    ctx.restore();
  }

  ctx.translate(x + w / 2 + tx, y + h / 2 + ty);
  ctx.rotate((transform.rotation * Math.PI) / 180);
  if (transform.flipX) ctx.scale(-1, 1);
  ctx.filter = FILTER_CSS_MAP[transform.filter] || 'none';
  ctx.drawImage(
    img,
    (-natW * finalScale) / 2,
    (-natH * finalScale) / 2,
    natW * finalScale,
    natH * finalScale
  );

  ctx.restore();
}

function drawPolaroidTape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  angleDeg: number,
  fill: string,
  stroke: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.fillStyle = fill;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawPolaroidCaption(
  ctx: CanvasRenderingContext2D,
  design: NatalPhotoDesignId,
  cardH: number,
  photoBottomY: number,
  customSubtitle: string
) {
  const isNoite = design === 'noite_santa';
  const stripTop = photoBottomY;
  const stripH = cardH - (NATAL_POLAROID_LAYOUT.padTop + NATAL_POLAROID_LAYOUT.photoH);
  const centerY = stripTop + stripH / 2;

  const gold = isNoite ? '#9E7722' : '#8B6826';
  const mainInk = isNoite ? '#13213C' : '#6B1D1D';
  const subInk = isNoite ? '#4A5568' : '#57483B';
  const meta = NATAL_DESIGNS[design];
  const cleanCustom = (customSubtitle || '').trim().slice(0, 42);

  // Subtle decorative divider line with center Bethlehem star or cross
  const lineY = stripTop + 34;
  ctx.save();
  ctx.strokeStyle = isNoite ? 'rgba(158, 119, 34, 0.42)' : 'rgba(127, 29, 29, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-250, lineY);
  ctx.lineTo(-32, lineY);
  ctx.moveTo(32, lineY);
  ctx.lineTo(250, lineY);
  ctx.stroke();

  if (isNoite) {
    drawBethlehemStar(ctx, 0, lineY, 13, 5, gold);
  } else {
    drawMinimalCross(ctx, 0, lineY, 18, mainInk);
  }
  ctx.restore();

  // Main Christian Christmas Headline
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '700 48px "Cinzel", "Fraunces", Georgia, serif';
  ctx.fillStyle = mainInk;
  ctx.fillText('NATAL IEADAM', 0, centerY - 12);

  // Church location + year
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = gold;
  ctx.fillText('PETRÓPOLIS B  ·  2026', 0, centerY + 32);

  // Verse or optional personal family caption
  ctx.font = 'italic 600 21px "Fraunces", Georgia, serif';
  ctx.fillStyle = subInk;
  if (cleanCustom) {
    ctx.fillText(cleanCustom, 0, centerY + 72);
  } else {
    ctx.fillText(`“${meta.verse}” — ${meta.reference}`, 0, centerY + 72);
  }
  ctx.restore();
}

function drawNatalCornerWatermark(ctx: CanvasRenderingContext2D, w: number, h: number, lightText: boolean) {
  ctx.save();
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = lightText ? 'rgba(248, 244, 232, 0.78)' : 'rgba(65, 48, 32, 0.65)';
  ctx.fillText('PT-B Mídia', w - 34, h - 26);
  ctx.restore();
}

function renderNatalScene(
  ctx: CanvasRenderingContext2D,
  userImg: HTMLImageElement,
  bgImg: HTMLImageElement,
  design: NatalPhotoDesignId,
  transform: NatalPhotoTransform,
  showGrid = false
) {
  const W = NATAL_BASE_WIDTH;
  const H = NATAL_BASE_HEIGHT;
  const L = NATAL_POLAROID_LAYOUT;
  const isNoite = design === 'noite_santa';

  // 1. Illustrated Nativity Background
  drawBackgroundCover(ctx, bgImg, W, H);

  // Gentle vignette on Noite Santa so the bright ivory Polaroid glows crisply
  if (isNoite) {
    const shade = ctx.createRadialGradient(W / 2, H / 2, 180, W / 2, H / 2, 820);
    shade.addColorStop(0, 'rgba(6, 12, 28, 0.06)');
    shade.addColorStop(1, 'rgba(4, 8, 20, 0.42)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Top Header Kicker inside the art frame
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  if (isNoite) {
    ctx.fillStyle = 'rgba(245, 224, 155, 0.92)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 10;
    ctx.fillText('CELEBRAÇÃO DO NASCIMENTO DE JESUS', W / 2, 178);
  } else {
    ctx.fillStyle = '#6B1D1D';
    ctx.fillText('CELEBRAÇÃO DO NASCIMENTO DE JESUS', W / 2, 92);
    ctx.font = 'italic 600 22px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#7A5A20';
    ctx.fillText('“Glória a Deus nas alturas” · Lucas 2:14', W / 2, 126);
  }
  ctx.restore();

  // 3. Polaroid Card
  const centerY = isNoite ? L.noiteCenterY : L.manjedouraCenterY;
  const tiltDeg = isNoite ? L.noiteTiltDeg : L.manjedouraTiltDeg;
  const left = -L.cardW / 2;
  const top = -L.cardH / 2;

  ctx.save();
  ctx.translate(W / 2, centerY);
  ctx.rotate((tiltDeg * Math.PI) / 180);

  // Soft realistic paper shadow
  ctx.save();
  ctx.shadowColor = isNoite ? 'rgba(2, 6, 18, 0.62)' : 'rgba(58, 38, 18, 0.28)';
  ctx.shadowBlur = isNoite ? 56 : 42;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = isNoite ? 22 : 16;
  ctx.fillStyle = isNoite ? '#FFFDF8' : '#FFFBF2';
  drawRoundedRect(ctx, left, top, L.cardW, L.cardH, 8);
  ctx.fill();
  ctx.restore();

  // Crisp subtle paper rim
  ctx.strokeStyle = isNoite ? 'rgba(212, 175, 55, 0.55)' : 'rgba(139, 104, 38, 0.42)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, left, top, L.cardW, L.cardH, 8);
  ctx.stroke();

  // Decorative inner gold hairline around the entire Polaroid card
  ctx.strokeStyle = isNoite ? 'rgba(158, 119, 34, 0.30)' : 'rgba(127, 29, 29, 0.20)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(left + 14, top + 14, L.cardW - 28, L.cardH - 28);

  // Washi Tape Strips holding the Polaroid
  if (isNoite) {
    drawPolaroidTape(
      ctx,
      left + 104,
      top - 4,
      152,
      36,
      -5,
      'rgba(212, 175, 55, 0.68)',
      'rgba(180, 140, 35, 0.55)'
    );
    drawPolaroidTape(
      ctx,
      left + L.cardW - 104,
      top - 4,
      152,
      36,
      6,
      'rgba(212, 175, 55, 0.62)',
      'rgba(180, 140, 35, 0.50)'
    );
  } else {
    drawPolaroidTape(
      ctx,
      left + 104,
      top - 4,
      152,
      36,
      4,
      'rgba(127, 29, 29, 0.72)',
      'rgba(90, 18, 18, 0.48)'
    );
    drawPolaroidTape(
      ctx,
      left + L.cardW - 104,
      top - 4,
      152,
      36,
      -5,
      'rgba(180, 140, 62, 0.65)',
      'rgba(130, 96, 36, 0.48)'
    );
  }

  // Photo Aperture inside the Polaroid
  const photoX = left + L.padSide;
  const photoY = top + L.padTop;
  drawTransformedUserPhoto(
    ctx,
    userImg,
    photoX,
    photoY,
    L.photoW,
    L.photoH,
    transform,
    isNoite ? '#0B1326' : '#EFE7D8'
  );

  // Rule-of-thirds crop guide (only shown while editing, never in downloaded image)
  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    for (let i = 1; i <= 2; i++) {
      const gx = photoX + (L.photoW * i) / 3;
      const gy = photoY + (L.photoH * i) / 3;
      ctx.beginPath();
      ctx.moveTo(gx, photoY);
      ctx.lineTo(gx, photoY + L.photoH);
      ctx.moveTo(photoX, gy);
      ctx.lineTo(photoX + L.photoW, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Fine frame border around photo aperture
  ctx.strokeStyle = isNoite ? 'rgba(19, 33, 60, 0.18)' : 'rgba(107, 29, 29, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(photoX, photoY, L.photoW, L.photoH);

  // Small golden stars accent on top corner of the Polaroid photo
  drawBethlehemStar(
    ctx,
    photoX + L.photoW - 18,
    photoY + 20,
    isNoite ? 18 : 16,
    isNoite ? 6 : 5,
    isNoite ? 'rgba(252, 224, 134, 0.92)' : 'rgba(212, 175, 55, 0.90)'
  );

  // Caption Strip at bottom of Polaroid
  drawPolaroidCaption(ctx, design, L.cardH, photoY + L.photoH, transform.customSubtitle);

  ctx.restore();

  // 4. Bottom Subtle Footer Line (above Bethlehem hills / beside manger)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isNoite) {
    ctx.font = 'italic 600 22px "Fraunces", Georgia, serif';
    ctx.fillStyle = 'rgba(247, 238, 212, 0.88)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 10;
    ctx.fillText('“Emanuel — Deus conosco” · Mateus 1:23', W / 2, H - 156);
  }
  ctx.restore();

  // 5. Discreet corner credit
  drawNatalCornerWatermark(ctx, W, H, isNoite);
}

/**
 * Renders the full Christian Christmas Polaroid frame directly onto an existing canvas
 * (used for live 60fps interactive preview + crop/pan editor).
 */
export async function drawNatalPolaroidPreview(
  canvas: HTMLCanvasElement,
  userImg: HTMLImageElement,
  design: NatalPhotoDesignId,
  transform: NatalPhotoTransform,
  showGrid = false
): Promise<void> {
  const bgImg = await getCachedImage(NATAL_DESIGNS[design].bgSrc);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (canvas.width !== NATAL_BASE_WIDTH || canvas.height !== NATAL_BASE_HEIGHT) {
    canvas.width = NATAL_BASE_WIDTH;
    canvas.height = NATAL_BASE_HEIGHT;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  renderNatalScene(ctx, userImg, bgImg, design, transform, showGrid);
}

/**
 * Exports a crisp high-resolution JPEG Data URL (default 2160 × 2700 — 2× Instagram portrait quality).
 */
export async function renderNatalPhotoHighRes(
  imageSrc: string,
  design: NatalPhotoDesignId,
  transform: NatalPhotoTransform,
  outputWidth = 2160
): Promise<string> {
  await waitForFonts();
  const [userImg, bgImg] = await Promise.all([
    loadImageElement(imageSrc),
    getCachedImage(NATAL_DESIGNS[design].bgSrc),
  ]);

  const targetW = Math.max(NATAL_BASE_WIDTH, outputWidth);
  const targetH = Math.round((targetW * NATAL_BASE_HEIGHT) / NATAL_BASE_WIDTH);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a Canvas 2D.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = targetW / NATAL_BASE_WIDTH;
  ctx.save();
  ctx.scale(scale, scale);
  renderNatalScene(ctx, userImg, bgImg, design, transform, false);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.96);
}

export async function preloadNatalAssets(): Promise<void> {
  await Promise.all([
    getCachedImage(NATAL_DESIGNS.noite_santa.bgSrc).catch(() => {}),
    getCachedImage(NATAL_DESIGNS.manjedoura_dourada.bgSrc).catch(() => {}),
  ]);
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
  const res = await fetch(dataUrl);
  return await res.blob();
}

export async function saveNatalPhotoToDevice(
  dataUrl: string,
  filenameBase = 'natal_ieadam_petropolis_b_2026'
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
          title: 'Natal IEADAM Petrópolis B 2026',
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
