/**
 * Lightweight browser image preparation utility for GALERIA DE FOTOS MIDIA FIRE.
 * Zero ML / facial recognition dependencies — fast thumbnails & crisp JPEG downloads.
 */

export interface PreparedGalleryUpload {
  title: string;
  filename: string;
  width: number;
  height: number;
  thumbnailDataUrl: string;
  fullDataUrl: string;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível abrir a imagem selecionada.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Erro ao ler imagem.'));
    };
    reader.onerror = () => reject(new Error('Erro ao ler imagem selecionada.'));
    reader.readAsDataURL(file);
  });
}

function encodeCanvasUnderLimit(
  source: HTMLImageElement,
  srcW: number,
  srcH: number,
  maxDim: number,
  maxChars: number
): string {
  const attempts: { dim: number; quality: number }[] = [
    { dim: maxDim, quality: 0.9 },
    { dim: maxDim, quality: 0.82 },
    { dim: Math.round(maxDim * 0.85), quality: 0.78 },
    { dim: Math.round(maxDim * 0.72), quality: 0.74 },
  ];

  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.dim / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    const out = canvas.toDataURL('image/jpeg', attempt.quality);
    if (out.length <= maxChars) return out;
  }

  const fallbackScale = Math.min(1, 1024 / Math.max(srcW, srcH));
  const fw = Math.max(1, Math.round(srcW * fallbackScale));
  const fh = Math.max(1, Math.round(srcH * fallbackScale));
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext('2d');
  ctx?.drawImage(source, 0, 0, fw, fh);
  return canvas.toDataURL('image/jpeg', 0.7);
}

export async function prepareSimpleGalleryPhoto(file: File): Promise<PreparedGalleryUpload> {
  const objectUrl = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    try {
      img = await loadHtmlImage(objectUrl);
    } catch {
      const dataUrl = await readFileAsDataUrl(file);
      img = await loadHtmlImage(dataUrl);
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }

  const srcW = img.naturalWidth || img.width || 1200;
  const srcH = img.naturalHeight || img.height || 900;

  // Crisp fast grid thumbnail (max 640px, safely under 280 KB)
  const thumbnailDataUrl = encodeCanvasUnderLimit(img, srcW, srcH, 640, 280000);
  // High quality viewing/download image (max 1920px, safely under Firestore 1MB doc limit)
  const fullDataUrl = encodeCanvasUnderLimit(img, srcW, srcH, 1920, 880000);

  const rawName = (file.name || `midia_fire_${Date.now()}.jpg`).replace(/\.[^.]+$/, '');
  const cleanTitle = rawName
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  const slug = (cleanTitle || 'foto')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

  return {
    title: cleanTitle || 'Foto Midia Fire',
    filename: `midia_fire_${slug || Date.now()}.jpg`,
    width: srcW,
    height: srcH,
    thumbnailDataUrl,
    fullDataUrl,
  };
}
