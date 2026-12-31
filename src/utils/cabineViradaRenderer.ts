import { loadImageElement } from './confraPhotoRenderer.js';

export const CABINE_OUTPUT_WIDTH = 1080;
export const CABINE_OUTPUT_HEIGHT = 1920;

export const CABINE_VERSE_TEXT = 'Até aqui nos ajudou o Senhor';
export const CABINE_VERSE_REF = '1 Samuel 7:12';
export const CABINE_CHURCH_NAME = 'IEADAM Petrópolis B';
export const CABINE_FILENAME_BASE = 'cabine_da_virada_2027_ieadam_petropolis_b';

// Exact 1080x1920 Polaroid 2x2 layout geometry
const FRAME_PAD_X = 48;
const FRAME_PAD_TOP = 64;
const GRID_GAP = 26;
const CELL_WIDTH = Math.floor((CABINE_OUTPUT_WIDTH - FRAME_PAD_X * 2 - GRID_GAP) / 2); // 479px
const CELL_HEIGHT = 668; // ~3:4.18 vertical portrait ratio matching phone cameras cleanly
const CELL_RADIUS = 18;
const GRID_TOTAL_HEIGHT = CELL_HEIGHT * 2 + GRID_GAP; // 1362px
const FOOTER_TOP = FRAME_PAD_TOP + GRID_TOTAL_HEIGHT; // 1426px
const FOOTER_CENTER_Y = FOOTER_TOP + (CABINE_OUTPUT_HEIGHT - FOOTER_TOP) / 2; // 1673px

const GOLD_PRIMARY = '#B38326';
const INK_PRIMARY = '#1F1A14';
const INK_MUTED = '#6E6355';

function roundedRectPath(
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

/**
 * Draws an image into (dx, dy, dw, dh) using aspect-preserving cover cropping.
 * Zero stretching regardless of camera resolution or orientation.
 */
function drawImageCoverNoStretch(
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
    // Slight upper bias so faces and heads are framed naturally
    sy = Math.max(0, (sh - cropH) * 0.35);
  }

  ctx.drawImage(img, sx, sy, cropW, cropH, dx, dy, dw, dh);
}

async function ensureFontsReady(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      Promise.allSettled([
        document.fonts.load('500 120px "Lora"'),
        document.fonts.load('600 40px "Poppins"'),
        document.fonts.load('400 28px "Poppins"'),
      ]),
      new Promise((resolve) => window.setTimeout(resolve, 1200)),
    ]);
  } catch {
    // Proceed cleanly with system fallback serif/sans fonts
  }
}

function drawPolaroidFrameFooter(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // "2027" in refined gold serif
  ctx.fillStyle = GOLD_PRIMARY;
  ctx.font = '500 144px "Lora", Georgia, serif';
  ctx.fillText('2027', CABINE_OUTPUT_WIDTH / 2, FOOTER_CENTER_Y - 36);

  // Verse text
  ctx.fillStyle = INK_PRIMARY;
  ctx.font = '600 40px "Poppins", system-ui, -apple-system, sans-serif';
  ctx.fillText(CABINE_VERSE_TEXT, CABINE_OUTPUT_WIDTH / 2, FOOTER_CENTER_Y + 46);

  // Reference + church name
  ctx.fillStyle = INK_MUTED;
  ctx.font = '400 29px "Poppins", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${CABINE_VERSE_REF} · ${CABINE_CHURCH_NAME}`,
    CABINE_OUTPUT_WIDTH / 2,
    FOOTER_CENTER_Y + 102
  );

  ctx.restore();
}

export interface RenderedCabineResult {
  dataUrl: string;
  blob: Blob;
  file: File;
}

/**
 * Generates the final 1080x1920 vertical 2x2 Polaroid image strictly on-device.
 * No network calls, no filters, no options — single canonical visual.
 */
export async function renderCabineVirada2027(
  photoDataUrls: string[]
): Promise<RenderedCabineResult> {
  await ensureFontsReady();

  const imgs = await Promise.all(
    photoDataUrls.slice(0, 4).map((src) => loadImageElement(src))
  );

  const canvas = document.createElement('canvas');
  canvas.width = CABINE_OUTPUT_WIDTH;
  canvas.height = CABINE_OUTPUT_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a renderização de imagem.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Crisp pure white Polaroid frame background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CABINE_OUTPUT_WIDTH, CABINE_OUTPUT_HEIGHT);

  // 2x2 photo grid
  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = FRAME_PAD_X + col * (CELL_WIDTH + GRID_GAP);
    const y = FRAME_PAD_TOP + row * (CELL_HEIGHT + GRID_GAP);

    ctx.save();
    roundedRectPath(ctx, x, y, CELL_WIDTH, CELL_HEIGHT, CELL_RADIUS);
    ctx.clip();

    const img = imgs[i];
    if (img) {
      drawImageCoverNoStretch(ctx, img, x, y, CELL_WIDTH, CELL_HEIGHT);
    } else {
      ctx.fillStyle = '#E6DDD0';
      ctx.fillRect(x, y, CELL_WIDTH, CELL_HEIGHT);
    }
    ctx.restore();
  }

  // Canonical footer: 2027, verse, reference & church
  drawPolaroidFrameFooter(ctx);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Falha ao gerar arquivo da foto.'))),
      'image/jpeg',
      0.94
    );
  });

  const file = new File([blob], `${CABINE_FILENAME_BASE}.jpg`, {
    type: 'image/jpeg',
  });

  return { dataUrl, blob, file };
}

/**
 * Generates a clean preview thumbnail for the admin panel without using any user photos.
 */
export async function renderCabineViradaSamplePreview(
  targetWidth = 540
): Promise<string> {
  await ensureFontsReady();

  const scale = targetWidth / CABINE_OUTPUT_WIDTH;
  const targetHeight = Math.round(CABINE_OUTPUT_HEIGHT * scale);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.scale(scale, scale);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, CABINE_OUTPUT_WIDTH, CABINE_OUTPUT_HEIGHT);

  const tileShades: [string, string][] = [
    ['#C8B9A6', '#9A8874'],
    ['#C1B19E', '#8F7E6A'],
    ['#C3B4A1', '#92806C'],
    ['#B9A895', '#877562'],
  ];

  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = FRAME_PAD_X + col * (CELL_WIDTH + GRID_GAP);
    const y = FRAME_PAD_TOP + row * (CELL_HEIGHT + GRID_GAP);

    ctx.save();
    roundedRectPath(ctx, x, y, CELL_WIDTH, CELL_HEIGHT, CELL_RADIUS);
    ctx.clip();

    const grad = ctx.createLinearGradient(x, y, x + CELL_WIDTH, y + CELL_HEIGHT);
    grad.addColorStop(0, tileShades[i][0]);
    grad.addColorStop(1, tileShades[i][1]);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, CELL_WIDTH, CELL_HEIGHT);

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '500 32px "Poppins", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`foto ${i + 1}`, x + CELL_WIDTH / 2, y + CELL_HEIGHT / 2);
    ctx.restore();
  }

  drawPolaroidFrameFooter(ctx);
  return canvas.toDataURL('image/jpeg', 0.9);
}
