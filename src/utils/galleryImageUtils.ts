import type { ConfraGalleryPhoto } from '../types.js';

/**
 * Lightweight browser photo & video preparation utility for GALERIA DE FOTOS MIDIA FIRE.
 * Zero ML / facial recognition dependencies — fast binary blobs, poster frames & clean filenames.
 */

export interface PreparedGalleryUpload {
  mediaType: 'photo' | 'video';
  title: string;
  filename: string;
  mimeType: string;
  width: number;
  height: number;
  durationSec?: number;
  fileSize: number;
  thumbnailDataUrl: string;
  thumbnailBlob: Blob;
  fullDataUrl?: string;
  fullBlob: Blob;
}

const IMAGE_EXT_RE = /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif)$/i;
const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|3gp|3g2|mkv|avi|ogv)$/i;

export function isGalleryImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return IMAGE_EXT_RE.test(file.name || '');
}

export function isGalleryVideoFile(file: File): boolean {
  if (file.type && file.type.startsWith('video/')) return true;
  return VIDEO_EXT_RE.test(file.name || '');
}

export function isGalleryVideoRecord(photo?: Partial<ConfraGalleryPhoto> | null): boolean {
  if (!photo) return false;
  if (photo.mediaType === 'video') return true;
  if (photo.id && photo.id.startsWith('mfv_')) return true;
  if (photo.mimeType && photo.mimeType.startsWith('video/')) return true;
  if (photo.filename && VIDEO_EXT_RE.test(photo.filename)) return true;
  if (photo.mediaUrl && VIDEO_EXT_RE.test(photo.mediaUrl.split('?')[0])) return true;
  return false;
}

export function formatVideoDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.max(1, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function cleanMediaTitle(rawFilename: string, fallback = 'Mídia Fire'): string {
  const base = (rawFilename || '').replace(/\.[^.]+$/, '');
  const clean = base
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return clean || fallback;
}

function makeSafeSlug(text: string): string {
  return (text || 'midia')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || `midia_${Date.now()}`;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const header = parts[0] || 'data:image/jpeg;base64';
  const base64 = parts[1] || '';
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size > 0) {
            resolve(blob);
            return;
          }
          try {
            const fallbackUrl = canvas.toDataURL('image/jpeg', quality);
            resolve(dataUrlToBlob(fallbackUrl));
          } catch {
            reject(new Error('Falha ao gerar imagem.'));
          }
        },
        'image/jpeg',
        quality
      );
    } catch {
      try {
        const fallbackUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrlToBlob(fallbackUrl));
      } catch {
        reject(new Error('Falha ao gerar imagem.'));
      }
    }
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível decodificar a imagem selecionada.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Erro ao ler arquivo.'));
    };
    reader.onerror = () => reject(new Error('Erro ao ler arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

async function decodeImageSource(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  // Fast modern path: handles EXIF orientation and avoids big dataURL memory spikes on mobile
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
      return {
        source: bitmap,
        width: bitmap.width || 1200,
        height: bitmap.height || 900,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {}
        },
      };
    } catch {
      // Fallback below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    return {
      source: img,
      width: img.naturalWidth || img.width || 1200,
      height: img.naturalHeight || img.height || 900,
      cleanup: () => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {}
      },
    };
  } catch {
    URL.revokeObjectURL(objectUrl);
    const dataUrl = await readFileAsDataUrl(file);
    const img = await loadHtmlImage(dataUrl);
    return {
      source: img,
      width: img.naturalWidth || img.width || 1200,
      height: img.naturalHeight || img.height || 900,
      cleanup: () => {},
    };
  }
}

function drawResizedCanvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  maxDim: number
): HTMLCanvasElement {
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
  }
  return canvas;
}

function encodeCanvasUnderLimit(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  maxDim: number,
  maxChars: number
): string {
  const attempts: { dim: number; quality: number }[] = [
    { dim: maxDim, quality: 0.85 },
    { dim: Math.round(maxDim * 0.85), quality: 0.78 },
    { dim: Math.round(maxDim * 0.72), quality: 0.72 },
  ];

  for (const attempt of attempts) {
    const canvas = drawResizedCanvas(source, srcW, srcH, attempt.dim);
    const out = canvas.toDataURL('image/jpeg', attempt.quality);
    if (out.length <= maxChars) return out;
  }
  return drawResizedCanvas(source, srcW, srcH, 480).toDataURL('image/jpeg', 0.68);
}

function createFallbackVideoPosterCanvas(label: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 640, 360);
    grad.addColorStop(0, '#18181b');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 360);

    // Subtle amber play circle
    ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
    ctx.beginPath();
    ctx.arc(320, 165, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(309, 146);
    ctx.lineTo(309, 184);
    ctx.lineTo(341, 165);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d4d4d8';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label.slice(0, 36) || 'Vídeo Midia Fire', 320, 248);
  }
  return canvas;
}

export async function prepareSimpleGalleryPhoto(file: File): Promise<PreparedGalleryUpload> {
  const title = cleanMediaTitle(file.name, 'Foto Midia Fire');
  const slug = makeSafeSlug(title);
  const filename = `midia_fire_${slug}.jpg`;

  try {
    const decoded = await decodeImageSource(file);
    try {
      const thumbCanvas = drawResizedCanvas(decoded.source, decoded.width, decoded.height, 640);
      const fullCanvas = drawResizedCanvas(decoded.source, decoded.width, decoded.height, 1920);
      const thumbnailBlob = await canvasToJpegBlob(thumbCanvas, 0.8);
      const fullBlob = await canvasToJpegBlob(fullCanvas, 0.88);
      const thumbnailDataUrl = encodeCanvasUnderLimit(
        decoded.source,
        decoded.width,
        decoded.height,
        560,
        140000
      );

      return {
        mediaType: 'photo',
        title,
        filename,
        mimeType: 'image/jpeg',
        width: decoded.width,
        height: decoded.height,
        fileSize: fullBlob.size || file.size,
        thumbnailDataUrl,
        thumbnailBlob,
        fullBlob,
      };
    } finally {
      decoded.cleanup();
    }
  } catch {
    // Last-resort direct binary pass-through (e.g., HEIC/raw formats that browser canvas refuses to decode)
    const fallbackCanvas = createFallbackVideoPosterCanvas(title);
    const fallbackBlob = await canvasToJpegBlob(fallbackCanvas, 0.78);
    const fallbackExt = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    return {
      mediaType: 'photo',
      title,
      filename: `midia_fire_${slug}.${fallbackExt || 'jpg'}`,
      mimeType: file.type || 'image/jpeg',
      width: 1200,
      height: 900,
      fileSize: file.size,
      thumbnailDataUrl: fallbackCanvas.toDataURL('image/jpeg', 0.72),
      thumbnailBlob: fallbackBlob,
      fullBlob: file,
    };
  }
}

export async function prepareSimpleGalleryVideo(file: File): Promise<PreparedGalleryUpload> {
  const title = cleanMediaTitle(file.name, 'Vídeo Midia Fire');
  const slug = makeSafeSlug(title);
  const rawExt = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ext = VIDEO_EXT_RE.test(`.${rawExt}`) ? rawExt : 'mp4';
  const filename = `midia_fire_${slug}.${ext}`;
  const mimeType = file.type && file.type.startsWith('video/') ? file.type : `video/${ext === 'mov' ? 'quicktime' : 'mp4'}`;

  let width = 1280;
  let height = 720;
  let durationSec: number | undefined;
  let posterCanvas: HTMLCanvasElement | null = null;

  const objectUrl = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', 'true');

      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        try {
          video.pause();
          video.removeAttribute('src');
          video.load();
        } catch {}
        resolve();
      };

      const timer = window.setTimeout(done, 4500);

      const captureFrame = () => {
        try {
          const vw = video.videoWidth || 1280;
          const vh = video.videoHeight || 720;
          width = vw;
          height = vh;
          if (Number.isFinite(video.duration) && video.duration > 0) {
            durationSec = video.duration;
          }
          posterCanvas = drawResizedCanvas(video, vw, vh, 640);
        } catch {}
        done();
      };

      video.onloadedmetadata = () => {
        width = video.videoWidth || width;
        height = video.videoHeight || height;
        if (Number.isFinite(video.duration) && video.duration > 0) {
          durationSec = video.duration;
        }
        try {
          const targetTime =
            Number.isFinite(video.duration) && video.duration > 0.6
              ? Math.min(1.0, video.duration * 0.2)
              : 0;
          if (targetTime > 0) {
            video.currentTime = targetTime;
          } else {
            captureFrame();
          }
        } catch {
          captureFrame();
        }
      };

      video.onseeked = captureFrame;
      video.onloadeddata = () => {
        if (!posterCanvas) {
          window.setTimeout(() => {
            if (!settled) captureFrame();
          }, 120);
        }
      };
      video.onerror = done;
      video.src = objectUrl;
    });
  } finally {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {}
  }

  const finalPoster = posterCanvas || createFallbackVideoPosterCanvas(title);
  const thumbnailBlob = await canvasToJpegBlob(finalPoster, 0.78);
  const thumbnailDataUrl = finalPoster.toDataURL('image/jpeg', 0.72);

  return {
    mediaType: 'video',
    title,
    filename,
    mimeType,
    width,
    height,
    durationSec,
    fileSize: file.size,
    thumbnailDataUrl,
    thumbnailBlob,
    fullBlob: file,
  };
}

export async function prepareGalleryMedia(file: File): Promise<PreparedGalleryUpload> {
  if (isGalleryVideoFile(file)) {
    return prepareSimpleGalleryVideo(file);
  }
  return prepareSimpleGalleryPhoto(file);
}
