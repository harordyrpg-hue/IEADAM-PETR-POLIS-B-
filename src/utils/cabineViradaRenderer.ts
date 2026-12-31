import { loadImageElement } from './confraPhotoRenderer.js';

export type CabineFormat = 'quadro' | 'fita';
export type CabineFilter = 'natural' | 'bw' | 'golden' | 'retro';
export type CabineRotation = 0 | 90 | 180 | 270;

export interface CabinePhotoEdit {
  /** Normalized horizontal pan (-1 to +1 of available overflow) */
  panX: number;
  /** Normalized vertical pan (-1 to +1 of available overflow) */
  panY: number;
  /** Zoom multiplier (1.0 to 3.0) */
  zoom: number;
  /** Clockwise rotation in 90-degree increments */
  rotation: CabineRotation;
  /** Brightness adjustment (-50 to +50) */
  brightness: number;
  /** Contrast adjustment (-50 to +50) */
  contrast: number;
  /** Preset filter */
  filter: CabineFilter;
}

export const DEFAULT_PHOTO_EDIT: CabinePhotoEdit = {
  panX: 0,
  panY: 0,
  zoom: 1,
  rotation: 0,
  brightness: 0,
  contrast: 0,
  filter: 'natural',
};

export const CABINE_FILTER_OPTIONS: { id: CabineFilter; label: string }[] = [
  { id: 'natural', label: 'Natural' },
  { id: 'bw', label: 'P&B' },
  { id: 'golden', label: 'Dourado' },
  { id: 'retro', label: 'Retrô' },
];

export const CABINE_VERSE_TEXT = 'nos ajudou o Senhor';
export const CABINE_VERSE_LEAD = 'ATÉ AQUI';
export const CABINE_VERSE_REF = '1 Samuel 7:12';
export const CABINE_CHURCH_NAME = 'IEADAM Petrópolis B';
export const CABINE_FILENAME_QUADRO = 'cabine_da_virada_2027_quadro';
export const CABINE_FILENAME_FITA = 'cabine_da_virada_2027_fita';

// Exact 10x15 cm (2:3 ratio) print-ready dimensions at ~305 DPI
export const QUADRO_OUTPUT_WIDTH = 1200;
export const QUADRO_OUTPUT_HEIGHT = 1800;

// Exact 5x15 cm (1:3 ratio) — 2 copies side by side = exact 1200x1800 (10x15 cm)
export const FITA_OUTPUT_WIDTH = 600;
export const FITA_OUTPUT_HEIGHT = 1800;

// Shared cell geometries (exported so Studio preview aspect ratio matches output 100%)
export const QUADRO_LAYOUT = {
  width: QUADRO_OUTPUT_WIDTH,
  height: QUADRO_OUTPUT_HEIGHT,
  padX: 64,
  padTop: 64,
  gap: 24,
  cellWidth: 524,
  cellHeight: 680,
  footerTop: 1448,
} as const;

export const FITA_LAYOUT = {
  width: FITA_OUTPUT_WIDTH,
  height: FITA_OUTPUT_HEIGHT,
  padX: 48,
  padTop: 52,
  gap: 22,
  cellWidth: 504,
  cellHeight: 359,
  footerTop: 1554,
} as const;

const GOLD_PRIMARY = '#B38326';
const INK_WARM = '#5C4A2E';
const INK_MUTED = '#7A6C56';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getCellAspectRatio(format: CabineFormat): number {
  if (format === 'fita') {
    return FITA_LAYOUT.cellWidth / FITA_LAYOUT.cellHeight;
  }
  return QUADRO_LAYOUT.cellWidth / QUADRO_LAYOUT.cellHeight;
}

export function getCellGeometry(format: CabineFormat) {
  return format === 'fita' ? FITA_LAYOUT : QUADRO_LAYOUT;
}

/**
 * Pure math for placing a rotated source image inside a target rectangle
 * with cover scaling (zero stretching), zoom, and normalized pan.
 */
export function computeCoverPlacement(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  zoom: number,
  panX: number,
  panY: number,
  rotation: CabineRotation
) {
  const rotated = rotation === 90 || rotation === 270;
  const effW = rotated ? srcH : srcW;
  const effH = rotated ? srcW : srcH;

  const baseScale = Math.max(targetW / effW, targetH / effH);
  const safeZoom = clamp(zoom || 1, 1, 3);
  const scale = baseScale * safeZoom;

  const renderedW = effW * scale;
  const renderedH = effH * scale;

  const maxShiftX = Math.max(0, (renderedW - targetW) / 2);
  const maxShiftY = Math.max(0, (renderedH - targetH) / 2);

  // Subtle upper bias only when user hasn't manually panned vertically (keeps faces nicely framed)
  const offsetX = clamp(panX, -1, 1) * maxShiftX;
  const offsetY = clamp(panY, -1, 1) * maxShiftY;

  return {
    scale,
    drawW: srcW * scale,
    drawH: srcH * scale,
    offsetX,
    offsetY,
    maxShiftX,
    maxShiftY,
  };
}

/**
 * Pixel-level brightness, contrast, and preset filters.
 * Avoids ctx.filter for 100% identical rendering on iPhone Safari, Android Chrome, and Desktop.
 */
function applyPixelAdjustments(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  edit: CabinePhotoEdit
) {
  const hasFilter = edit.filter !== 'natural';
  const hasBrightness = edit.brightness !== 0;
  const hasContrast = edit.contrast !== 0;
  if (!hasFilter && !hasBrightness && !hasContrast) return;

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Brightness shift (-50..+50 -> roughly -75..+75 channel shift)
  const brightShift = clamp(edit.brightness, -50, 50) * 1.45;

  // Classic photographic contrast curve (-50..+50 -> smooth multiplier)
  const cVal = clamp(edit.contrast, -50, 50) * 1.8;
  const contrastFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));

  const filter = edit.filter;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (hasBrightness) {
      r += brightShift;
      g += brightShift;
      b += brightShift;
    }

    if (hasContrast) {
      r = contrastFactor * (r - 128) + 128;
      g = contrastFactor * (g - 128) + 128;
      b = contrastFactor * (b - 128) + 128;
    }

    if (filter === 'bw') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Gentle rich monochrome contrast
      const adj = (lum - 128) * 1.08 + 128;
      r = adj;
      g = adj;
      b = adj;
    } else if (filter === 'golden') {
      r = r * 1.08 + 10;
      g = g * 1.02 + 4;
      b = b * 0.85 - 7;
    } else if (filter === 'retro') {
      const tr = r * 0.92 + g * 0.14 + b * 0.04;
      const tg = r * 0.1 + g * 0.86 + b * 0.06;
      const tb = r * 0.06 + g * 0.12 + b * 0.76;
      // Soft lifted Polaroid shadows + gentle vintage warmth
      r = tr * 0.94 + 18;
      g = tg * 0.94 + 14;
      b = tb * 0.92 + 12;
    }

    data[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }

  ctx.putImageData(imageData, 0, 0);
}

/**
 * Draws an edited photo into a target rectangle on `ctx`.
 * Used identically for both the live Estúdio canvas and final high-res Polaroid export.
 */
export function drawEditedPhotoCell(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  edit: CabinePhotoEdit,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh || dw <= 0 || dh <= 0) return;

  const iw = Math.max(1, Math.round(dw));
  const ih = Math.max(1, Math.round(dh));

  const offscreen = document.createElement('canvas');
  offscreen.width = iw;
  offscreen.height = ih;
  const oCtx = offscreen.getContext('2d');
  if (!oCtx) return;

  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.fillStyle = '#E8DFD2';
  oCtx.fillRect(0, 0, iw, ih);

  const placement = computeCoverPlacement(
    sw,
    sh,
    iw,
    ih,
    edit.zoom,
    edit.panX,
    edit.panY,
    edit.rotation
  );

  oCtx.save();
  oCtx.translate(iw / 2 + placement.offsetX, ih / 2 + placement.offsetY);
  oCtx.rotate((edit.rotation * Math.PI) / 180);
  oCtx.drawImage(
    img,
    -placement.drawW / 2,
    -placement.drawH / 2,
    placement.drawW,
    placement.drawH
  );
  oCtx.restore();

  applyPixelAdjustments(oCtx, iw, ih, edit);

  ctx.drawImage(offscreen, dx, dy, dw, dh);
}

async function ensureFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      Promise.allSettled([
        document.fonts.load('italic 500 120px "Lora"'),
        document.fonts.load('italic 400 72px "Lora"'),
        document.fonts.load('700 48px "Poppins"'),
        document.fonts.load('500 30px "Poppins"'),
        document.fonts.load('400 24px "Poppins"'),
      ]),
      new Promise((resolve) => window.setTimeout(resolve, 1400)),
    ]);
  } catch {
    // Clean fallback to system serif/sans
  }
}

/**
 * Draws the exact Polaroid footer lockup matching the mockup:
 * "2027" (italic gold serif) + "ATÉ AQUI" (bold gold) + "nos ajudou o Senhor" + "1 Samuel 7:12"
 */
function drawPolaroidLockupFooter(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  footerTop: number,
  canvasHeight: number,
  compact: boolean
) {
  const centerY = footerTop + (canvasHeight - footerTop) / 2;

  const yearFontSize = compact ? 74 : 126;
  const leadFontSize = compact ? 30 : 48;
  const verseFontSize = compact ? 18 : 30;
  const refFontSize = compact ? 15 : 24;
  const gapX = compact ? 16 : 26;

  ctx.save();
  ctx.textBaseline = 'alphabetic';

  const yearFont = `italic 500 ${yearFontSize}px "Lora", Georgia, serif`;
  const leadFont = `700 ${leadFontSize}px "Poppins", system-ui, -apple-system, sans-serif`;
  const verseFont = `500 ${verseFontSize}px "Poppins", system-ui, -apple-system, sans-serif`;
  const refFont = `400 ${refFontSize}px "Poppins", system-ui, -apple-system, sans-serif`;

  ctx.font = yearFont;
  const yearW = ctx.measureText('2027').width;

  ctx.font = leadFont;
  const leadW = ctx.measureText(CABINE_VERSE_LEAD).width;
  ctx.font = verseFont;
  const verseW = ctx.measureText(CABINE_VERSE_TEXT).width;
  ctx.font = refFont;
  const refW = ctx.measureText(CABINE_VERSE_REF).width;

  const rightW = Math.max(leadW, verseW, refW);
  const totalW = yearW + gapX + rightW;
  const startX = (canvasWidth - totalW) / 2;

  // Draw italic gold "2027"
  ctx.fillStyle = GOLD_PRIMARY;
  ctx.font = yearFont;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('2027', startX, centerY + (compact ? 2 : 4));

  // Draw right-hand text block stacked cleanly
  const textX = startX + yearW + gapX;
  const blockTopOffset = compact ? -25 : -42;
  const lineMidOffset = compact ? 4 : 6;
  const lineBotOffset = compact ? 26 : 42;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = GOLD_PRIMARY;
  ctx.font = leadFont;
  ctx.fillText(CABINE_VERSE_LEAD, textX, centerY + blockTopOffset);

  ctx.fillStyle = INK_WARM;
  ctx.font = verseFont;
  ctx.fillText(CABINE_VERSE_TEXT, textX, centerY + lineMidOffset);

  ctx.fillStyle = INK_MUTED;
  ctx.font = refFont;
  ctx.fillText(CABINE_VERSE_REF, textX, centerY + lineBotOffset);

  ctx.restore();
}

export interface RenderedCabineResult {
  format: CabineFormat;
  dataUrl: string;
  blob: Blob;
  file: File;
  /** For Fita: 10x15 cm sheet with 2 copies side by side for cutting */
  printDataUrl: string;
}

async function canvasToResult(
  canvas: HTMLCanvasElement,
  format: CabineFormat,
  filenameBase: string,
  printDataUrlOverride?: string
): Promise<RenderedCabineResult> {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem final.'))),
      'image/jpeg',
      0.95
    );
  });
  const file = new File([blob], `${filenameBase}.jpg`, { type: 'image/jpeg' });
  return {
    format,
    dataUrl,
    blob,
    file,
    printDataUrl: printDataUrlOverride || dataUrl,
  };
}

/**
 * Generates the final high-resolution Polaroid image strictly on-device.
 * Quadro: 1200x1800 (10x15 cm, 2x2 grid)
 * Fita:   600x1800 (5x15 cm, 4 vertical frames) + 1200x1800 print sheet with 2 copies side by side
 */
export async function renderCabinePolaroid(
  format: CabineFormat,
  photoDataUrls: string[],
  edits: CabinePhotoEdit[]
): Promise<RenderedCabineResult> {
  await ensureFontsReady();

  const imgs = await Promise.all(
    photoDataUrls.slice(0, 4).map((src) => loadImageElement(src))
  );

  const canvas = document.createElement('canvas');
  const layout = getCellGeometry(format);
  canvas.width = layout.width;
  canvas.height = layout.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a renderização de imagem.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Pure white Polaroid paper
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, layout.width, layout.height);

  if (format === 'quadro') {
    for (let i = 0; i < 4; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = QUADRO_LAYOUT.padX + col * (QUADRO_LAYOUT.cellWidth + QUADRO_LAYOUT.gap);
      const y = QUADRO_LAYOUT.padTop + row * (QUADRO_LAYOUT.cellHeight + QUADRO_LAYOUT.gap);
      const img = imgs[i];
      if (img) {
        drawEditedPhotoCell(
          ctx,
          img,
          edits[i] || DEFAULT_PHOTO_EDIT,
          x,
          y,
          QUADRO_LAYOUT.cellWidth,
          QUADRO_LAYOUT.cellHeight
        );
      } else {
        ctx.fillStyle = '#E6DDD0';
        ctx.fillRect(x, y, QUADRO_LAYOUT.cellWidth, QUADRO_LAYOUT.cellHeight);
      }
    }
    drawPolaroidLockupFooter(
      ctx,
      QUADRO_LAYOUT.width,
      QUADRO_LAYOUT.footerTop,
      QUADRO_LAYOUT.height,
      false
    );
    return canvasToResult(canvas, 'quadro', CABINE_FILENAME_QUADRO);
  }

  // Fita (vertical 4-photo strip)
  for (let i = 0; i < 4; i++) {
    const x = FITA_LAYOUT.padX;
    const y = FITA_LAYOUT.padTop + i * (FITA_LAYOUT.cellHeight + FITA_LAYOUT.gap);
    const img = imgs[i];
    if (img) {
      drawEditedPhotoCell(
        ctx,
        img,
        edits[i] || DEFAULT_PHOTO_EDIT,
        x,
        y,
        FITA_LAYOUT.cellWidth,
        FITA_LAYOUT.cellHeight
      );
    } else {
      ctx.fillStyle = '#E6DDD0';
      ctx.fillRect(x, y, FITA_LAYOUT.cellWidth, FITA_LAYOUT.cellHeight);
    }
  }
  drawPolaroidLockupFooter(
    ctx,
    FITA_LAYOUT.width,
    FITA_LAYOUT.footerTop,
    FITA_LAYOUT.height,
    true
  );

  // Build 10x15 cm print sheet containing 2 identical Fita copies side by side for cutting
  const printCanvas = document.createElement('canvas');
  printCanvas.width = QUADRO_OUTPUT_WIDTH;
  printCanvas.height = QUADRO_OUTPUT_HEIGHT;
  const pCtx = printCanvas.getContext('2d');
  let printDataUrl: string | undefined;

  if (pCtx) {
    pCtx.fillStyle = '#FFFFFF';
    pCtx.fillRect(0, 0, QUADRO_OUTPUT_WIDTH, QUADRO_OUTPUT_HEIGHT);
    pCtx.drawImage(canvas, 0, 0, FITA_OUTPUT_WIDTH, FITA_OUTPUT_HEIGHT);
    pCtx.drawImage(canvas, FITA_OUTPUT_WIDTH, 0, FITA_OUTPUT_WIDTH, FITA_OUTPUT_HEIGHT);

    // Subtle vertical dashed cut guide down the center
    pCtx.save();
    pCtx.strokeStyle = 'rgba(155, 138, 112, 0.42)';
    pCtx.lineWidth = 2;
    pCtx.setLineDash([14, 12]);
    pCtx.beginPath();
    pCtx.moveTo(FITA_OUTPUT_WIDTH, 0);
    pCtx.lineTo(FITA_OUTPUT_WIDTH, QUADRO_OUTPUT_HEIGHT);
    pCtx.stroke();
    pCtx.restore();

    printDataUrl = printCanvas.toDataURL('image/jpeg', 0.95);
  }

  return canvasToResult(canvas, 'fita', CABINE_FILENAME_FITA, printDataUrl);
}

/**
 * Safely decodes an uploaded photo from iPhone/Android/Desktop on-device.
 * Normalizes large camera files (12MP–48MP) down to max 1600px on the longest edge
 * so editing 4 photos in mobile Safari stays fast and avoids memory crashes.
 */
export async function decodeUploadedPhotoFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await loadImageElement(objectUrl);
    } catch {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.heic') || lower.endsWith('.heif') || file.type.includes('heic') || file.type.includes('heif')) {
        throw new Error(
          `O arquivo "${file.name}" (HEIC) não abriu neste navegador. Salve a foto em JPG/PNG ou abra pelo Safari no iPhone.`
        );
      }
      throw new Error(
        `Não foi possível abrir "${file.name}". Tente outra foto em JPG, PNG ou WebP.`
      );
    }

    const sw = img.naturalWidth || img.width;
    const sh = img.naturalHeight || img.height;
    if (!sw || !sh) {
      throw new Error(`Não foi possível ler as dimensões de "${file.name}".`);
    }

    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Navegador sem suporte a processamento de imagens.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dw, dh);
    ctx.drawImage(img, 0, 0, dw, dh);

    return canvas.toDataURL('image/jpeg', 0.92);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Generates clean sample Polaroid preview thumbnails for the admin panel.
 */
export async function renderCabineViradaSamplePreview(
  targetWidth = 540
): Promise<string> {
  await ensureFontsReady();

  const scale = targetWidth / QUADRO_OUTPUT_WIDTH;
  const targetHeight = Math.round(QUADRO_OUTPUT_HEIGHT * scale);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, QUADRO_OUTPUT_WIDTH, QUADRO_OUTPUT_HEIGHT);

  const tileShades: [string, string][] = [
    ['#C8B9A6', '#9A8874'],
    ['#C1B19E', '#8F7E6A'],
    ['#C3B4A1', '#92806C'],
    ['#B9A895', '#877562'],
  ];

  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = QUADRO_LAYOUT.padX + col * (QUADRO_LAYOUT.cellWidth + QUADRO_LAYOUT.gap);
    const y = QUADRO_LAYOUT.padTop + row * (QUADRO_LAYOUT.cellHeight + QUADRO_LAYOUT.gap);

    const grad = ctx.createLinearGradient(
      x,
      y,
      x + QUADRO_LAYOUT.cellWidth,
      y + QUADRO_LAYOUT.cellHeight
    );
    grad.addColorStop(0, tileShades[i][0]);
    grad.addColorStop(1, tileShades[i][1]);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, QUADRO_LAYOUT.cellWidth, QUADRO_LAYOUT.cellHeight);

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '500 32px "Poppins", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `foto ${i + 1}`,
      x + QUADRO_LAYOUT.cellWidth / 2,
      y + QUADRO_LAYOUT.cellHeight / 2
    );
  }

  drawPolaroidLockupFooter(
    ctx,
    QUADRO_LAYOUT.width,
    QUADRO_LAYOUT.footerTop,
    QUADRO_LAYOUT.height,
    false
  );
  return canvas.toDataURL('image/jpeg', 0.9);
}
