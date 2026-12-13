import { ConfraGalleryFaceVector, ConfraGalleryPhoto } from '../types.js';

type FaceApiModule = typeof import('@vladmandic/face-api');

const MODEL_BASE_URL = '/models/face';

let faceApiPromise: Promise<FaceApiModule> | null = null;
let selfieModelsPromise: Promise<void> | null = null;
let ssdModelPromise: Promise<void> | null = null;

async function getFaceApi(): Promise<FaceApiModule> {
  if (!faceApiPromise) {
    faceApiPromise = import('@vladmandic/face-api');
  }
  return await faceApiPromise;
}

export async function ensureSelfieModelsLoaded(): Promise<FaceApiModule> {
  const faceapi = await getFaceApi();
  if (!selfieModelsPromise) {
    selfieModelsPromise = Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_BASE_URL),
      faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_BASE_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_BASE_URL),
    ]).then(() => undefined);
  }
  await selfieModelsPromise;
  return faceapi;
}

export async function ensureAdminDetectorModelsLoaded(): Promise<FaceApiModule> {
  const faceapi = await ensureSelfieModelsLoaded();
  if (!ssdModelPromise) {
    ssdModelPromise = faceapi.nets.ssdMobilenetv1
      .loadFromUri(MODEL_BASE_URL)
      .then(() => undefined);
  }
  await ssdModelPromise;
  return faceapi;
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
  source: HTMLImageElement | HTMLCanvasElement,
  srcW: number,
  srcH: number,
  maxDim: number,
  maxChars: number
): string {
  const attempts: { dim: number; quality: number }[] = [
    { dim: maxDim, quality: 0.88 },
    { dim: maxDim, quality: 0.8 },
    { dim: Math.round(maxDim * 0.82), quality: 0.76 },
    { dim: Math.round(maxDim * 0.68), quality: 0.72 },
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
    ctx.fillStyle = '#090705';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(source, 0, 0, w, h);
    const out = canvas.toDataURL('image/jpeg', attempt.quality);
    if (out.length <= maxChars) return out;
  }

  const fallbackScale = Math.min(1, 960 / Math.max(srcW, srcH));
  const fw = Math.max(1, Math.round(srcW * fallbackScale));
  const fh = Math.max(1, Math.round(srcH * fallbackScale));
  const canvas = document.createElement('canvas');
  canvas.width = fw;
  canvas.height = fh;
  const ctx = canvas.getContext('2d');
  ctx?.drawImage(source, 0, 0, fw, fh);
  return canvas.toDataURL('image/jpeg', 0.68);
}

export interface PreparedGalleryAssets {
  title: string;
  filename: string;
  width: number;
  height: number;
  thumbnailDataUrl: string;
  fullDataUrl: string;
  analysisCanvas: HTMLCanvasElement;
}

export async function prepareGalleryImageAssets(file: File): Promise<PreparedGalleryAssets> {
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

  // Analysis canvas (up to 1400px so small faces in event crowd photos are detected)
  const analysisScale = Math.min(1, 1400 / Math.max(srcW, srcH));
  const aw = Math.max(1, Math.round(srcW * analysisScale));
  const ah = Math.max(1, Math.round(srcH * analysisScale));
  const analysisCanvas = document.createElement('canvas');
  analysisCanvas.width = aw;
  analysisCanvas.height = ah;
  const actx = analysisCanvas.getContext('2d');
  actx?.drawImage(img, 0, 0, aw, ah);

  // Fast grid thumbnail (max 560px, capped at ~280 KB)
  const thumbnailDataUrl = encodeCanvasUnderLimit(img, srcW, srcH, 560, 280000);
  // Crisp download/lightbox image (max 1800px, capped safely under Firestore 1MB doc limit)
  const fullDataUrl = encodeCanvasUnderLimit(img, srcW, srcH, 1800, 860000);

  const rawName = (file.name || `confra_fire_${Date.now()}.jpg`).replace(/\.[^.]+$/, '');
  const cleanTitle = rawName
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  return {
    title: cleanTitle || 'Confra Fire 2026',
    filename: file.name || `confra_fire_${Date.now()}.jpg`,
    width: srcW,
    height: srcH,
    thumbnailDataUrl,
    fullDataUrl,
    analysisCanvas,
  };
}

function roundDescriptor(descriptor: Float32Array): number[] {
  const out = new Array<number>(descriptor.length);
  for (let i = 0; i < descriptor.length; i++) {
    out[i] = Math.round(descriptor[i] * 10000) / 10000;
  }
  return out;
}

export async function extractAllFacesFromSource(
  source: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement,
  mode: 'admin' | 'selfie' = 'admin'
): Promise<ConfraGalleryFaceVector[]> {
  const faceapi =
    mode === 'admin'
      ? await ensureAdminDetectorModelsLoaded()
      : await ensureSelfieModelsLoaded();

  const srcWidth =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
      ? source.naturalWidth || source.width
      : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
      ? source.naturalHeight || source.height
      : source.height;

  if (!srcWidth || !srcHeight) return [];

  // Normalize onto canvas to eliminate EXIF orientation or cross-size quirks
  const maxDim = mode === 'admin' ? 1400 : 880;
  const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
  const cw = Math.max(1, Math.round(srcWidth * scale));
  const ch = Math.max(1, Math.round(srcHeight * scale));
  const workCanvas = document.createElement('canvas');
  workCanvas.width = cw;
  workCanvas.height = ch;
  const ctx = workCanvas.getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(source, 0, 0, cw, ch);

  let detections =
    mode === 'admin'
      ? await faceapi
          .detectAllFaces(
            workCanvas,
            new faceapi.SsdMobilenetv1Options({ minConfidence: 0.38, maxResults: 35 })
          )
          .withFaceLandmarks(true)
          .withFaceDescriptors()
      : await faceapi
          .detectAllFaces(
            workCanvas,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.32 })
          )
          .withFaceLandmarks(true)
          .withFaceDescriptors();

  // Fallback detector if primary returned 0 faces
  if (detections.length === 0) {
    if (mode === 'admin') {
      detections = await faceapi
        .detectAllFaces(
          workCanvas,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.28 })
        )
        .withFaceLandmarks(true)
        .withFaceDescriptors();
    } else {
      await ensureAdminDetectorModelsLoaded();
      detections = await faceapi
        .detectAllFaces(
          workCanvas,
          new faceapi.SsdMobilenetv1Options({ minConfidence: 0.34, maxResults: 10 })
        )
        .withFaceLandmarks(true)
        .withFaceDescriptors();
    }
  }

  return detections
    .map((det) => {
      const box = det.detection.box;
      return {
        x: Math.max(0, Math.min(1, Math.round((box.x / cw) * 1000) / 1000)),
        y: Math.max(0, Math.min(1, Math.round((box.y / ch) * 1000) / 1000)),
        w: Math.max(0.01, Math.min(1, Math.round((box.width / cw) * 1000) / 1000)),
        h: Math.max(0.01, Math.min(1, Math.round((box.height / ch) * 1000) / 1000)),
        descriptor: roundDescriptor(det.descriptor),
      };
    })
    .sort((a, b) => b.w * b.h - a.w * a.h)
    .slice(0, 30);
}

export async function extractSelfieDescriptorFromFile(
  file: File
): Promise<{ descriptor: number[]; previewUrl: string } | null> {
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

  const faces = await extractAllFacesFromSource(img, 'selfie');
  if (faces.length === 0) return null;

  const previewUrl = encodeCanvasUnderLimit(
    img,
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    360,
    120000
  );

  return {
    descriptor: faces[0].descriptor,
    previewUrl,
  };
}

export async function extractSelfieDescriptorFromDataUrl(
  dataUrl: string
): Promise<{ descriptor: number[]; previewUrl: string } | null> {
  const img = await loadHtmlImage(dataUrl);
  const faces = await extractAllFacesFromSource(img, 'selfie');
  if (faces.length === 0) return null;

  const previewUrl = encodeCanvasUnderLimit(
    img,
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    360,
    120000
  );

  return {
    descriptor: faces[0].descriptor,
    previewUrl,
  };
}

export async function reindexGalleryPhotoFromDataUrl(
  dataUrl: string
): Promise<ConfraGalleryFaceVector[]> {
  const img = await loadHtmlImage(dataUrl);
  return await extractAllFacesFromSource(img, 'admin');
}

export function computeEuclideanDistance(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 999;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export interface FaceMatchResult {
  photo: ConfraGalleryPhoto;
  distance: number;
  similarityPercent: number;
  matchedBox: { x: number; y: number; w: number; h: number };
}

export function matchGalleryPhotosByFace(
  selfieDescriptor: number[],
  photos: ConfraGalleryPhoto[],
  maxDistance = 0.56
): FaceMatchResult[] {
  const matches: FaceMatchResult[] = [];

  for (const photo of photos) {
    if (!Array.isArray(photo.faces) || photo.faces.length === 0) continue;

    let bestDist = Infinity;
    let bestFace: ConfraGalleryFaceVector | null = null;

    for (const face of photo.faces) {
      if (!Array.isArray(face.descriptor) || face.descriptor.length === 0) continue;
      const dist = computeEuclideanDistance(selfieDescriptor, face.descriptor);
      if (dist < bestDist) {
        bestDist = dist;
        bestFace = face;
      }
    }

    if (bestFace && bestDist <= maxDistance) {
      const similarityPercent = Math.max(
        52,
        Math.min(99, Math.round((1 - bestDist / 0.82) * 100))
      );
      matches.push({
        photo,
        distance: bestDist,
        similarityPercent,
        matchedBox: {
          x: bestFace.x,
          y: bestFace.y,
          w: bestFace.w,
          h: bestFace.h,
        },
      });
    }
  }

  return matches.sort((a, b) => a.distance - b.distance);
}
