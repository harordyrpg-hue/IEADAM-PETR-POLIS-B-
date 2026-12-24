import natalBgNoiteSanta from '../assets/images/natal_bg_noite_santa_1798041125487.jpg';
import natalBgManjedoura from '../assets/images/natal_bg_manjedoura_dourada_1798041124876.jpg';
import natalBgFelizNatal from '../assets/images/natal_bg_feliz_natal_1798042197058.jpg';
import natalCultoOficialFrame from '../assets/images/natal_culto_oficial_frame.png';
import {
  buildJpegFile,
  loadImageElement,
  savePreparedImageFiles,
  SavePhotoResult,
} from './confraPhotoRenderer.js';

export type NatalPhotoDesignId =
  | 'culto_oficial'
  | 'noite_santa'
  | 'manjedoura_dourada'
  | 'feliz_natal';

export const NATAL_DESIGN_ORDER: NatalPhotoDesignId[] = [
  'culto_oficial',
  'noite_santa',
  'manjedoura_dourada',
  'feliz_natal',
];
export type NatalPhotoFormat = 'post' | 'story';
export type NatalPhotoFilter = 'original' | 'quente' | 'suave' | 'pb';

export const NATAL_FORMAT_DIMENSIONS: Record<
  NatalPhotoFormat,
  { width: number; height: number; exportWidth: number; label: string; shortLabel: string; ratioLabel: string }
> = {
  post: {
    width: 1080,
    height: 1350,
    exportWidth: 2160,
    label: 'Feed / Post',
    shortLabel: 'Post',
    ratioLabel: '4:5',
  },
  story: {
    width: 1080,
    height: 1920,
    exportWidth: 1620,
    label: 'Story / Status',
    shortLabel: 'Story',
    ratioLabel: '9:16',
  },
};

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
  culto_oficial: {
    id: 'culto_oficial',
    name: 'Culto de Natal (Oficial)',
    subtitle: '',
    verse: 'O Verdadeiro sentido do Natal',
    reference: 'Culto de Natal • Petrópolis B',
    bgSrc: natalCultoOficialFrame,
    accentHex: '#991B1B',
  },
  noite_santa: {
    id: 'noite_santa',
    name: 'Noite de Belém',
    subtitle: '',
    verse: 'Nasceu-vos hoje o Salvador',
    reference: 'Lucas 2:11',
    bgSrc: natalBgNoiteSanta,
    accentHex: '#D4AF37',
  },
  manjedoura_dourada: {
    id: 'manjedoura_dourada',
    name: 'Manjedoura',
    subtitle: '',
    verse: 'Jesus, a Luz do Mundo',
    reference: 'João 8:12',
    bgSrc: natalBgManjedoura,
    accentHex: '#7F1D1D',
  },
  feliz_natal: {
    id: 'feliz_natal',
    name: 'Feliz Natal',
    subtitle: '',
    verse: 'Paz na terra e boa vontade',
    reference: 'Lucas 2:14',
    bgSrc: natalBgFelizNatal,
    accentHex: '#1B4332',
  },
};

export const NATAL_CULTO_OFICIAL_APERTURE = {
  x: 168,
  y: 271,
  w: 731,
  h: 699,
} as const;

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
  const isFeliz = design === 'feliz_natal';
  const stripTop = photoBottomY;
  const stripH = cardH - (NATAL_POLAROID_LAYOUT.padTop + NATAL_POLAROID_LAYOUT.photoH);
  const centerY = stripTop + stripH / 2;

  const gold = isNoite ? '#9E7722' : isFeliz ? '#9C7A2B' : '#8B6826';
  const mainInk = isNoite ? '#13213C' : isFeliz ? '#15382B' : '#6B1D1D';
  const subInk = isNoite ? '#4A5568' : isFeliz ? '#3F5249' : '#57483B';
  const meta = NATAL_DESIGNS[design];
  const cleanCustom = (customSubtitle || '').trim().slice(0, 42);

  // Subtle decorative divider line with center Bethlehem star or cross
  const lineY = stripTop + 34;
  ctx.save();
  ctx.strokeStyle = isNoite
    ? 'rgba(158, 119, 34, 0.42)'
    : isFeliz
    ? 'rgba(156, 122, 43, 0.42)'
    : 'rgba(127, 29, 29, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-250, lineY);
  ctx.lineTo(-32, lineY);
  ctx.moveTo(32, lineY);
  ctx.lineTo(250, lineY);
  ctx.stroke();

  if (isNoite || isFeliz) {
    drawBethlehemStar(ctx, 0, lineY, isFeliz ? 11 : 13, isFeliz ? 4.5 : 5, gold);
  } else {
    drawMinimalCross(ctx, 0, lineY, 18, mainInk);
  }
  ctx.restore();

  // Main Headline
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (isFeliz) {
    ctx.font = '700 54px "Fraunces", "Cinzel", Georgia, serif';
    ctx.fillStyle = mainInk;
    ctx.fillText('Feliz Natal', 0, centerY - 14);

    ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = gold;
    ctx.fillText('IEADAM PETRÓPOLIS B  ·  2026', 0, centerY + 32);

    ctx.font = 'italic 600 20px "Fraunces", Georgia, serif';
    ctx.fillStyle = subInk;
    ctx.fillText(
      cleanCustom || `“${meta.verse}” — ${meta.reference}`,
      0,
      centerY + 72
    );
  } else {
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

function drawNatalPlaceholderAperture(
  ctx: CanvasRenderingContext2D,
  design: NatalPhotoDesignId,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const isNoite = design === 'noite_santa';
  const isFeliz = design === 'feliz_natal';
  const isCultoOficial = design === 'culto_oficial';

  const bgTop = isNoite
    ? '#1A2B4C'
    : isFeliz
    ? '#1C4635'
    : isCultoOficial
    ? '#7F1010'
    : '#F8F1E3';
  const bgBot = isNoite
    ? '#0D1729'
    : isFeliz
    ? '#0E291E'
    : isCultoOficial
    ? '#3D0505'
    : '#EAE0CD';
  const accent = isNoite
    ? '#E4C46E'
    : isFeliz
    ? '#DFBE6F'
    : isCultoOficial
    ? '#E6BE6C'
    : '#8B6826';
  const ink = isNoite || isFeliz || isCultoOficial ? '#F7F1E1' : '#5B1A1A';
  const subInk = isNoite
    ? 'rgba(235, 226, 200, 0.78)'
    : isFeliz
    ? 'rgba(234, 228, 208, 0.78)'
    : isCultoOficial
    ? 'rgba(248, 232, 220, 0.80)'
    : 'rgba(91, 58, 34, 0.72)';
  const dashColor = isNoite
    ? 'rgba(228, 196, 110, 0.44)'
    : isFeliz
    ? 'rgba(223, 190, 111, 0.42)'
    : isCultoOficial
    ? 'rgba(230, 190, 108, 0.48)'
    : 'rgba(139, 104, 38, 0.42)';
  const badgeBg = isNoite
    ? 'rgba(228, 196, 110, 0.14)'
    : isFeliz
    ? 'rgba(223, 190, 111, 0.14)'
    : isCultoOficial
    ? 'rgba(230, 190, 108, 0.15)'
    : 'rgba(139, 104, 38, 0.11)';

  ctx.save();
  // Soft gradient canvas backdrop
  const grad = ctx.createRadialGradient(
    x + w / 2,
    y + h * 0.42,
    40,
    x + w / 2,
    y + h / 2,
    Math.max(w, h) * 0.72
  );
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle dashed photo slot border
  const inset = 34;
  ctx.strokeStyle = dashColor;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 10]);
  drawRoundedRect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, 14);
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp subtle corner brackets
  const bl = 28;
  const bi = 22;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x + bi, y + bi + bl);
  ctx.lineTo(x + bi, y + bi);
  ctx.lineTo(x + bi + bl, y + bi);
  // Top-right
  ctx.moveTo(x + w - bi - bl, y + bi);
  ctx.lineTo(x + w - bi, y + bi);
  ctx.lineTo(x + w - bi, y + bi + bl);
  // Bottom-left
  ctx.moveTo(x + bi, y + h - bi - bl);
  ctx.lineTo(x + bi, y + h - bi);
  ctx.lineTo(x + bi + bl, y + h - bi);
  // Bottom-right
  ctx.moveTo(x + w - bi - bl, y + h - bi);
  ctx.lineTo(x + w - bi, y + h - bi);
  ctx.lineTo(x + w - bi, y + h - bi - bl);
  ctx.stroke();

  const cx = x + w / 2;
  const cy = y + h / 2;

  // Soft tinted circular camera emblem
  ctx.fillStyle = badgeBg;
  ctx.beginPath();
  ctx.arc(cx, cy - 66, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dashColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Minimalist vector camera icon
  ctx.save();
  ctx.translate(cx, cy - 66);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawRoundedRect(ctx, -30, -17, 60, 42, 9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-12, -17);
  ctx.lineTo(-7, -26);
  ctx.lineTo(7, -26);
  ctx.lineTo(12, -17);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 4, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(19, -8, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Small decorative star above label
  drawBethlehemStar(ctx, cx, cy + 16, 8, 3, accent);

  // Clear "Sua foto aqui" headline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 46px "Fraunces", "Cinzel", Georgia, serif';
  ctx.fillStyle = ink;
  ctx.fillText('Sua foto aqui', cx, cy + 68);

  // Quiet helper cue
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = subInk;
  ctx.fillText('Tire ou envie uma foto', cx, cy + 114);

  ctx.restore();
}

function renderNatalScene(
  ctx: CanvasRenderingContext2D,
  userImg: HTMLImageElement | null,
  bgImg: HTMLImageElement,
  design: NatalPhotoDesignId,
  transform: NatalPhotoTransform,
  showGrid = false,
  format: NatalPhotoFormat = 'post'
) {
  const { width: W, height: H } = NATAL_FORMAT_DIMENSIONS[format];
  const isStory = format === 'story';

  // Official team artwork overlay mode ("O Verdadeiro sentido do Natal")
  // Renders the user's photo UNDER the transparent cutout PNG so the 3D golden crown
  // cleanly overlaps the top-left corner of the photo.
  if (design === 'culto_oficial') {
    const ap = NATAL_CULTO_OFICIAL_APERTURE;
    const frameY = isStory ? Math.round((H - NATAL_BASE_HEIGHT) / 2) : 0;

    if (isStory) {
      // Rich crimson studio backdrop matching the official artwork edges
      const baseGrad = ctx.createLinearGradient(0, 0, W, H);
      baseGrad.addColorStop(0, '#5A0101');
      baseGrad.addColorStop(0.35, '#8A0202');
      baseGrad.addColorStop(0.65, '#B20202');
      baseGrad.addColorStop(1, '#680101');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle glowing center highlight behind the Polaroid
      const glow = ctx.createRadialGradient(W * 0.6, H * 0.5, 140, W * 0.5, H * 0.5, H * 0.55);
      glow.addColorStop(0, 'rgba(210, 20, 20, 0.35)');
      glow.addColorStop(1, 'rgba(40, 0, 0, 0.45)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // Match exact top/bottom edge bands so the 1080x1350 frame transitions softly
      const topBlend = ctx.createLinearGradient(0, frameY - 90, 0, frameY + 20);
      topBlend.addColorStop(0, 'rgba(92, 1, 1, 0)');
      topBlend.addColorStop(1, 'rgba(92, 1, 1, 0.65)');
      ctx.fillStyle = topBlend;
      ctx.fillRect(0, frameY - 90, W, 110);

      const botBlend = ctx.createLinearGradient(0, frameY + NATAL_BASE_HEIGHT - 20, 0, frameY + NATAL_BASE_HEIGHT + 90);
      botBlend.addColorStop(0, 'rgba(130, 1, 1, 0.65)');
      botBlend.addColorStop(1, 'rgba(104, 1, 1, 0)');
      ctx.fillStyle = botBlend;
      ctx.fillRect(0, frameY + NATAL_BASE_HEIGHT - 20, W, 110);
    }

    // 1. User photo (or "Sua foto aqui" placeholder) placed inside the exact window
    const photoX = ap.x;
    const photoY = frameY + ap.y;
    if (userImg) {
      drawTransformedUserPhoto(
        ctx,
        userImg,
        photoX,
        photoY,
        ap.w,
        ap.h,
        transform,
        '#2B0606'
      );
    } else {
      drawNatalPlaceholderAperture(ctx, design, photoX, photoY, ap.w, ap.h);
    }

    // 2. Team's official frame overlay ON TOP (keeps crown overlap & exact typography)
    ctx.drawImage(bgImg, 0, frameY, NATAL_BASE_WIDTH, NATAL_BASE_HEIGHT);

    // Optional soft fade edges on Story so the top/bottom of the artwork melt into the red bg
    if (isStory) {
      const topEdge = ctx.createLinearGradient(0, frameY, 0, frameY + 46);
      topEdge.addColorStop(0, 'rgba(92, 1, 1, 0.82)');
      topEdge.addColorStop(1, 'rgba(92, 1, 1, 0)');
      ctx.fillStyle = topEdge;
      ctx.fillRect(0, frameY, W, 46);

      const botEdge = ctx.createLinearGradient(0, frameY + NATAL_BASE_HEIGHT - 46, 0, frameY + NATAL_BASE_HEIGHT);
      botEdge.addColorStop(0, 'rgba(128, 1, 1, 0)');
      botEdge.addColorStop(1, 'rgba(116, 1, 1, 0.82)');
      ctx.fillStyle = botEdge;
      ctx.fillRect(0, frameY + NATAL_BASE_HEIGHT - 46, W, 46);
    }

    // Rule-of-thirds crop guide (only shown during editing)
    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      for (let i = 1; i <= 2; i++) {
        const gx = photoX + (ap.w * i) / 3;
        const gy = photoY + (ap.h * i) / 3;
        ctx.beginPath();
        ctx.moveTo(gx, photoY);
        ctx.lineTo(gx, photoY + ap.h);
        ctx.moveTo(photoX, gy);
        ctx.lineTo(photoX + ap.w, gy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Optional user-typed subtitle below the artwork if provided
    const customSub = (transform.customSubtitle || '').trim();
    if (customSub) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255, 245, 232, 0.94)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 10;
      const subY = isStory ? frameY + NATAL_BASE_HEIGHT + 72 : NATAL_BASE_HEIGHT - 28;
      ctx.fillText(customSub.slice(0, 42), W / 2, subY);
      ctx.restore();
    }

    return;
  }

  const L = NATAL_POLAROID_LAYOUT;
  const isNoite = design === 'noite_santa';
  const isFeliz = design === 'feliz_natal';
  const isDarkBg = isNoite || isFeliz;

  // 1. Illustrated Nativity / Christmas Background
  drawBackgroundCover(ctx, bgImg, W, H);

  // Gentle vignette on dark backgrounds so the bright ivory Polaroid glows crisply
  if (isDarkBg) {
    const shade = ctx.createRadialGradient(W / 2, H / 2, 180, W / 2, H / 2, Math.max(W, H) * 0.62);
    shade.addColorStop(0, isFeliz ? 'rgba(6, 22, 16, 0.04)' : 'rgba(6, 12, 28, 0.06)');
    shade.addColorStop(1, isFeliz ? 'rgba(4, 14, 10, 0.42)' : 'rgba(4, 8, 20, 0.42)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Top Header Kicker inside the art frame
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 26px "Cinzel", Georgia, serif';
  if (isNoite) {
    ctx.fillStyle = 'rgba(245, 224, 155, 0.94)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 10;
    ctx.fillText('NATAL 2026', W / 2, isStory ? 330 : 178);
    if (isStory) {
      ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(248, 244, 232, 0.85)';
      ctx.fillText('IEADAM PETRÓPOLIS B', W / 2, 368);
    }
  } else if (isFeliz) {
    ctx.fillStyle = 'rgba(232, 208, 138, 0.96)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 8;
    ctx.fillText('FELIZ NATAL', W / 2, isStory ? 260 : 108);
    ctx.font = '600 19px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244, 238, 222, 0.84)';
    ctx.fillText('NATAL 2026  ·  IEADAM PETRÓPOLIS B', W / 2, isStory ? 302 : 144);
  } else {
    ctx.fillStyle = '#6B1D1D';
    ctx.fillText('NATAL 2026', W / 2, isStory ? 185 : 92);
    ctx.font = 'italic 600 22px "Fraunces", Georgia, serif';
    ctx.fillStyle = '#7A5A20';
    ctx.fillText('“Glória a Deus nas alturas” · Lucas 2:14', W / 2, isStory ? 228 : 126);
  }
  ctx.restore();

  // 3. Polaroid Card (proportional slightly larger presence on vertical Story)
  const cardScale = isStory ? 1.08 : 1;
  const centerY = isStory
    ? isNoite
      ? H * 0.505
      : isFeliz
      ? H * 0.51
      : H * 0.475
    : isNoite
    ? L.noiteCenterY
    : isFeliz
    ? 670
    : L.manjedouraCenterY;
  const tiltDeg = isNoite ? L.noiteTiltDeg : isFeliz ? 0 : L.manjedouraTiltDeg;
  const left = -L.cardW / 2;
  const top = -L.cardH / 2;

  ctx.save();
  ctx.translate(W / 2, centerY);
  ctx.scale(cardScale, cardScale);
  ctx.rotate((tiltDeg * Math.PI) / 180);

  // Soft realistic paper shadow
  ctx.save();
  ctx.shadowColor = isDarkBg ? 'rgba(2, 8, 6, 0.58)' : 'rgba(58, 38, 18, 0.28)';
  ctx.shadowBlur = isDarkBg ? 56 : 42;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = isDarkBg ? 22 : 16;
  ctx.fillStyle = isNoite ? '#FFFDF8' : isFeliz ? '#FFFDF9' : '#FFFBF2';
  drawRoundedRect(ctx, left, top, L.cardW, L.cardH, 8);
  ctx.fill();
  ctx.restore();

  // Crisp subtle paper rim
  ctx.strokeStyle = isNoite
    ? 'rgba(212, 175, 55, 0.55)'
    : isFeliz
    ? 'rgba(212, 175, 55, 0.48)'
    : 'rgba(139, 104, 38, 0.42)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, left, top, L.cardW, L.cardH, 8);
  ctx.stroke();

  // Decorative inner hairline around the entire Polaroid card
  ctx.strokeStyle = isNoite
    ? 'rgba(158, 119, 34, 0.30)'
    : isFeliz
    ? 'rgba(27, 67, 50, 0.24)'
    : 'rgba(127, 29, 29, 0.20)';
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
  } else if (isFeliz) {
    drawPolaroidTape(
      ctx,
      0,
      top - 6,
      168,
      34,
      -1,
      'rgba(188, 152, 68, 0.72)',
      'rgba(142, 110, 38, 0.52)'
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
  if (userImg) {
    drawTransformedUserPhoto(
      ctx,
      userImg,
      photoX,
      photoY,
      L.photoW,
      L.photoH,
      transform,
      isNoite ? '#0B1326' : isFeliz ? '#0E241C' : '#EFE7D8'
    );
  } else {
    drawNatalPlaceholderAperture(ctx, design, photoX, photoY, L.photoW, L.photoH);
  }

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
  ctx.strokeStyle = isNoite
    ? 'rgba(19, 33, 60, 0.18)'
    : isFeliz
    ? 'rgba(21, 56, 43, 0.22)'
    : 'rgba(107, 29, 29, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(photoX, photoY, L.photoW, L.photoH);

  // Small golden star accent on top corner of the Polaroid photo
  drawBethlehemStar(
    ctx,
    photoX + L.photoW - 18,
    photoY + 20,
    isNoite ? 18 : 15,
    isNoite ? 6 : 5,
    isNoite ? 'rgba(252, 224, 134, 0.92)' : 'rgba(212, 175, 55, 0.90)'
  );

  // Caption Strip at bottom of Polaroid
  drawPolaroidCaption(ctx, design, L.cardH, photoY + L.photoH, transform.customSubtitle);

  ctx.restore();

  // 4. Bottom Subtle Footer Verse Line
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (isNoite) {
    ctx.font = 'italic 600 22px "Fraunces", Georgia, serif';
    ctx.fillStyle = 'rgba(247, 238, 212, 0.88)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 10;
    ctx.fillText('“Emanuel — Deus conosco” · Mateus 1:23', W / 2, isStory ? H - 290 : H - 156);
  } else if (isFeliz) {
    ctx.font = 'italic 600 21px "Fraunces", Georgia, serif';
    ctx.fillStyle = 'rgba(235, 224, 192, 0.84)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 8;
    ctx.fillText('Boas festas e um abençoado 2027', W / 2, isStory ? H - 250 : H - 122);
  }
  ctx.restore();

  // 5. Discreet corner credit
  drawNatalCornerWatermark(ctx, W, H, isDarkBg);
}

/**
 * Renders the full Christian Christmas Polaroid frame directly onto an existing canvas
 * (supports both Post 4:5 and Story/Status 9:16).
 */
export async function drawNatalPolaroidPreview(
  canvas: HTMLCanvasElement,
  userImg: HTMLImageElement,
  design: NatalPhotoDesignId,
  transform: NatalPhotoTransform,
  showGrid = false,
  format: NatalPhotoFormat = 'post'
): Promise<void> {
  const bgImg = await getCachedImage(NATAL_DESIGNS[design].bgSrc);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { width, height } = NATAL_FORMAT_DIMENSIONS[format];
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  renderNatalScene(ctx, userImg, bgImg, design, transform, showGrid, format);
}

/**
 * Exports a crisp high-resolution JPEG Data URL (Post: 2160×2700, Story/Status: 1620×2880).
 */
export async function renderNatalPhotoHighRes(
  imageSrc: string,
  design: NatalPhotoDesignId,
  transform: NatalPhotoTransform,
  outputWidth?: number,
  format: NatalPhotoFormat = 'post'
): Promise<string> {
  await waitForFonts();
  const [userImg, bgImg] = await Promise.all([
    loadImageElement(imageSrc),
    getCachedImage(NATAL_DESIGNS[design].bgSrc),
  ]);

  const spec = NATAL_FORMAT_DIMENSIONS[format];
  const targetW = Math.max(spec.width, outputWidth ?? spec.exportWidth);
  const targetH = Math.round((targetW * spec.height) / spec.width);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a Canvas 2D.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = targetW / spec.width;
  ctx.save();
  ctx.scale(scale, scale);
  renderNatalScene(ctx, userImg, bgImg, design, transform, false, format);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.96);
}

export async function renderNatalModelPreviewDataUrl(
  design: NatalPhotoDesignId,
  outputWidth = 720,
  format: NatalPhotoFormat = 'post'
): Promise<string> {
  await waitForFonts();
  const bgImg = await getCachedImage(NATAL_DESIGNS[design].bgSrc);
  const spec = NATAL_FORMAT_DIMENSIONS[format];
  const targetW = Math.max(480, outputWidth);
  const targetH = Math.round((targetW * spec.height) / spec.width);

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a Canvas 2D.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = targetW / spec.width;
  ctx.save();
  ctx.scale(scale, scale);
  renderNatalScene(ctx, null, bgImg, design, DEFAULT_NATAL_TRANSFORM, false, format);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.92);
}

export async function preloadNatalAssets(): Promise<void> {
  await Promise.all(
    NATAL_DESIGN_ORDER.map((id) => getCachedImage(NATAL_DESIGNS[id].bgSrc).catch(() => {}))
  );
}

export async function buildNatalPhotoFile(
  dataUrl: string,
  filenameBase = 'natal_ieadam_petropolis_b_2026'
): Promise<File> {
  return await buildJpegFile(dataUrl, filenameBase);
}

export async function saveNatalPhotoToDevice(
  dataUrl: string,
  filenameBase = 'natal_ieadam_petropolis_b_2026'
): Promise<SavePhotoResult> {
  const file = await buildJpegFile(dataUrl, filenameBase);
  return await savePreparedImageFiles([file]);
}
