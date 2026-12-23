import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  Images,
  Loader2,
  Maximize2,
  RotateCcw,
  ScanFace,
  Search,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import { ConfraGalleryPhoto } from '../../types.js';
import { api } from '../../services/api.js';
import {
  buildJpegFile,
  isAppleMobileDevice,
  savePreparedImageFiles,
} from '../../utils/confraPhotoRenderer.js';
import {
  extractSelfieDescriptorFromDataUrl,
  extractSelfieDescriptorFromFile,
  FaceMatchResult,
  matchGalleryPhotosByFace,
} from '../../utils/confraFaceRecognition.js';

type FaceSensitivity = 'precise' | 'normal' | 'broad';

const SENSITIVITY_THRESHOLDS: Record<FaceSensitivity, number> = {
  precise: 0.48,
  normal: 0.56,
  broad: 0.62,
};

function sanitizeDownloadBase(title: string, fallbackId: string): string {
  const slug = (title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return slug ? `foto_${slug}` : `foto_${fallbackId.slice(-6)}`;
}

export const PublicConfraGalleryPage: React.FC = () => {
  const [photos, setPhotos] = useState<ConfraGalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);

  // Manual search & sort
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  // Batch multi-select mode
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);

  // Facial recognition state
  const [selfieDescriptor, setSelfieDescriptor] = useState<number[] | null>(null);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null);
  const [sensitivity, setSensitivity] = useState<FaceSensitivity>('normal');
  const [analyzingSelfie, setAnalyzingSelfie] = useState(false);
  const [faceError, setFaceError] = useState<string | null>(null);

  // Selfie Live Camera Modal
  const [selfieCameraOpen, setSelfieCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Hidden file inputs for selfie upload / native camera
  const selfieFileInputRef = useRef<HTMLInputElement | null>(null);
  const selfieNativeCamRef = useRef<HTMLInputElement | null>(null);

  // Fullscreen Lightbox, Swipe & Download state
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [highResCache, setHighResCache] = useState<Record<string, string>>({});
  const [loadingHighResId, setLoadingHighResId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [iosHoldFallback, setIosHoldFallback] = useState<string | null>(null);
  const [iosReadyFiles, setIosReadyFiles] = useState<File[] | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const preparedFilesRef = useRef<Map<string, File>>(new Map());

  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 2500);

    const unsub = api.subscribeConfraGalleryPhotos((list) => {
      if (!active) return;
      setPhotos(list);
      setLoading(false);
    });

    return () => {
      active = false;
      window.clearTimeout(timeout);
      unsub();
    };
  }, []);

  // Auto-dismiss brief feedback notices
  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => setStatusNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  // Lock page scroll when modal or lightbox is open
  useEffect(() => {
    if (lightboxIndex === null && !selfieCameraOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxIndex, selfieCameraOpen]);

  const stopSelfieCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  useEffect(() => {
    return () => {
      stopSelfieCamera();
    };
  }, [stopSelfieCamera]);

  const startSelfieCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      stopSelfieCamera();
      setCameraError(null);
      setCameraReady(false);

      if (!navigator.mediaDevices?.getUserMedia) {
        setSelfieCameraOpen(false);
        selfieNativeCamRef.current?.click();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1080 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        streamRef.current = stream;
        const vid = videoRef.current;
        if (vid) {
          vid.srcObject = stream;
          vid.setAttribute('playsinline', 'true');
          const mark = () => {
            if (vid.videoWidth > 0) setCameraReady(true);
          };
          vid.onloadedmetadata = mark;
          vid.oncanplay = mark;
          await vid.play().catch(() => {});
          mark();
        }
      } catch {
        setCameraError(
          'Não foi possível abrir a câmera. Escolha uma foto do seu rosto na galeria.'
        );
      }
    },
    [stopSelfieCamera]
  );

  const handleOpenSelfieCamera = () => {
    setFaceError(null);
    setStatusNotice(null);
    setSelfieCameraOpen(true);
    window.setTimeout(() => {
      void startSelfieCamera(facingMode);
    }, 60);
  };

  const handleCaptureSelfie = async () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight) return;

    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopSelfieCamera();
    setSelfieCameraOpen(false);

    setAnalyzingSelfie(true);
    setFaceError(null);
    setStatusNotice(null);
    try {
      const result = await extractSelfieDescriptorFromDataUrl(dataUrl);
      if (!result) {
        setFaceError(
          'Não identificamos um rosto nítido na selfie. Tente novamente em um local iluminado.'
        );
        return;
      }
      setSelfieDescriptor(result.descriptor);
      setSelfiePreviewUrl(result.previewUrl);
    } catch {
      setFaceError('Não foi possível processar a selfie. Tente enviar uma foto da galeria.');
    } finally {
      setAnalyzingSelfie(false);
    }
  };

  const handleSelfieFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopSelfieCamera();
    setSelfieCameraOpen(false);
    setAnalyzingSelfie(true);
    setFaceError(null);
    setStatusNotice(null);

    try {
      const result = await extractSelfieDescriptorFromFile(file);
      if (!result) {
        setFaceError(
          'Nenhum rosto identificado nesta foto. Escolha uma foto com o rosto bem visível.'
        );
        return;
      }
      setSelfieDescriptor(result.descriptor);
      setSelfiePreviewUrl(result.previewUrl);
    } catch {
      setFaceError('Não foi possível abrir esta foto. Tente outra imagem.');
    } finally {
      setAnalyzingSelfie(false);
    }
  };

  const clearFacialFilter = () => {
    setSelfieDescriptor(null);
    setSelfiePreviewUrl(null);
    setFaceError(null);
    setStatusNotice(null);
  };

  const toggleSelectionMode = () => {
    setSelectionMode((prev) => {
      if (prev) setSelectedPhotoIds([]);
      return !prev;
    });
  };

  const clearSelection = () => {
    setSelectedPhotoIds([]);
    setSelectionMode(false);
  };

  const togglePhotoSelection = (photoId: string) => {
    setSelectedPhotoIds((prev) => {
      if (prev.includes(photoId)) return prev.filter((id) => id !== photoId);
      if (prev.length >= 10) {
        setStatusNotice('Máximo de 10 fotos por download.');
        return prev;
      }
      return [...prev, photoId];
    });
  };

  // Compute facial matches + manual search cleanly
  const faceMatchMap = useMemo(() => {
    if (!selfieDescriptor) return new Map<string, FaceMatchResult>();
    const threshold = SENSITIVITY_THRESHOLDS[sensitivity];
    const matches = matchGalleryPhotosByFace(selfieDescriptor, photos, threshold);
    return new Map(matches.map((m) => [m.photo.id, m]));
  }, [photos, selfieDescriptor, sensitivity]);

  const visiblePhotos = useMemo(() => {
    let list = photos;

    if (selfieDescriptor) {
      list = list.filter((p) => faceMatchMap.has(p.id));
      list = [...list].sort((a, b) => {
        const da = faceMatchMap.get(a.id)?.distance ?? 99;
        const db = faceMatchMap.get(b.id)?.distance ?? 99;
        return da - db;
      });
    } else if (sortOrder === 'oldest') {
      list = [...list].reverse();
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          (p.photographer || '').toLowerCase().includes(q)
      );
    }

    return list;
  }, [faceMatchMap, photos, searchQuery, selfieDescriptor, sortOrder]);

  // Fetch full high-res image & prepare JPEG File on demand (lightbox or download)
  const resolveHighResUrl = useCallback(
    async (photo: ConfraGalleryPhoto): Promise<string> => {
      if (highResCache[photo.id]) {
        if (!preparedFilesRef.current.has(photo.id)) {
          void buildJpegFile(highResCache[photo.id], sanitizeDownloadBase(photo.title, photo.id))
            .then((file) => preparedFilesRef.current.set(photo.id, file))
            .catch(() => {});
        }
        return highResCache[photo.id];
      }
      setLoadingHighResId(photo.id);
      try {
        const fileDoc = await api.getConfraGalleryPhotoFile(photo.id);
        const url = fileDoc?.dataUrl || photo.thumbnailDataUrl;
        setHighResCache((prev) => ({ ...prev, [photo.id]: url }));
        void buildJpegFile(url, sanitizeDownloadBase(photo.title, photo.id))
          .then((file) => preparedFilesRef.current.set(photo.id, file))
          .catch(() => {});
        return url;
      } finally {
        setLoadingHighResId((curr) => (curr === photo.id ? null : curr));
      }
    },
    [highResCache]
  );

  const activeLightboxPhoto =
    lightboxIndex !== null && visiblePhotos[lightboxIndex] ? visiblePhotos[lightboxIndex] : null;

  useEffect(() => {
    if (!activeLightboxPhoto) return;
    setIosHoldFallback(null);
    setIosReadyFiles(null);
    if (!highResCache[activeLightboxPhoto.id]) {
      void resolveHighResUrl(activeLightboxPhoto);
    } else if (!preparedFilesRef.current.has(activeLightboxPhoto.id)) {
      void buildJpegFile(
        highResCache[activeLightboxPhoto.id],
        sanitizeDownloadBase(activeLightboxPhoto.title, activeLightboxPhoto.id)
      )
        .then((file) => preparedFilesRef.current.set(activeLightboxPhoto.id, file))
        .catch(() => {});
    }
  }, [activeLightboxPhoto, highResCache, resolveHighResUrl]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      else if (e.key === 'ArrowRight') {
        setLightboxIndex((i) =>
          i === null ? null : Math.min(visiblePhotos.length - 1, i + 1)
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, visiblePhotos.length]);

  const handleDownloadSingle = (photo: ConfraGalleryPhoto, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setStatusNotice(null);
    setIosHoldFallback(null);
    setIosReadyFiles(null);

    const cachedFile = preparedFilesRef.current.get(photo.id);
    if (cachedFile) {
      // SYNCHRONOUS fast path: preserves iPhone Safari tap gesture -> opens "Salvar Imagem" straight to Fotos!
      void savePreparedImageFiles([cachedFile]).then((res) => {
        if (res === 'cancelled') return;
        if (res === 'ios_hold_fallback') {
          const idx = visiblePhotos.findIndex((p) => p.id === photo.id);
          if (idx >= 0) setLightboxIndex(idx);
          setIosHoldFallback(highResCache[photo.id] || photo.thumbnailDataUrl);
          setIosReadyFiles([cachedFile]);
          return;
        }
        setStatusNotice(
          res === 'shared'
            ? 'Foto pronta! Toque em "Salvar Imagem" para guardar em Fotos.'
            : 'Foto salva em imagem!'
        );
      });
      return;
    }

    setDownloadingId(photo.id);
    void (async () => {
      try {
        const highResUrl = await resolveHighResUrl(photo);
        const file = await buildJpegFile(
          highResUrl,
          sanitizeDownloadBase(photo.title, photo.id)
        );
        preparedFilesRef.current.set(photo.id, file);

        // On iPhone, async awaits expire the tap gesture — open the photo with a fresh-tap "Salvar em Fotos" button.
        if (isAppleMobileDevice()) {
          const idx = visiblePhotos.findIndex((p) => p.id === photo.id);
          if (idx >= 0) setLightboxIndex(idx);
          setIosHoldFallback(highResUrl);
          setIosReadyFiles([file]);
          return;
        }

        const res = await savePreparedImageFiles([file]);
        if (res !== 'cancelled') {
          setStatusNotice('Foto salva em imagem!');
        }
      } catch {
        setFaceError('Não foi possível baixar esta foto agora.');
      } finally {
        setDownloadingId(null);
      }
    })();
  };

  const handleDownloadBatchList = async (targetPhotos: ConfraGalleryPhoto[]) => {
    if (targetPhotos.length === 0 || downloadingBatch) return;
    const batch = targetPhotos.slice(0, 10);
    setDownloadingBatch(true);
    setStatusNotice(null);
    setIosHoldFallback(null);
    setIosReadyFiles(null);
    try {
      const files: File[] = [];
      let firstUrl = '';
      for (let idx = 0; idx < batch.length; idx++) {
        const photo = batch[idx];
        const url = await resolveHighResUrl(photo);
        if (idx === 0) firstUrl = url;
        const cached = preparedFilesRef.current.get(photo.id);
        const file =
          cached ||
          (await buildJpegFile(url, `${sanitizeDownloadBase(photo.title, photo.id)}_${idx + 1}`));
        preparedFilesRef.current.set(photo.id, file);
        files.push(file);
      }

      if (isAppleMobileDevice()) {
        const idx = visiblePhotos.findIndex((p) => p.id === batch[0].id);
        setLightboxIndex(idx >= 0 ? idx : 0);
        setIosHoldFallback(firstUrl);
        setIosReadyFiles(files);
        return;
      }

      const res = await savePreparedImageFiles(files);
      if (res !== 'cancelled') {
        setStatusNotice(`${files.length} foto(s) salvas em imagem!`);
      }
    } catch {
      setFaceError('Não foi possível baixar todas de uma vez. Baixe uma por vez.');
    } finally {
      setDownloadingBatch(false);
    }
  };

  const selectedPhotoObjects = useMemo(
    () => photos.filter((p) => selectedPhotoIds.includes(p.id)),
    [photos, selectedPhotoIds]
  );

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#0B0A09] text-[#F7F3EA] flex flex-col overflow-x-hidden"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
    >
      {/* Hidden inputs for selfie selection */}
      <input
        ref={selfieFileInputRef}
        type="file"
        accept="image/*"
        onChange={handleSelfieFileChange}
        className="sr-only"
      />
      <input
        ref={selfieNativeCamRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleSelfieFileChange}
        className="sr-only"
      />

      {/* Minimal Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#0B0A09]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-baseline gap-2.5">
            <span
              className="text-sm sm:text-base font-bold tracking-tight text-[#F7F3EA] truncate"
              style={{ fontFamily: '"Outfit", sans-serif' }}
            >
              Álbum de Fotos
            </span>
            <span className="hidden sm:inline text-xs text-stone-400 whitespace-nowrap shrink-0">
              PT-B Mídia
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenSelfieCamera}
            disabled={analyzingSelfie}
            className="min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#0B0A09] text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanFace className="w-4 h-4 stroke-[2.2] shrink-0" />
            <span>{analyzingSelfie ? 'Buscando...' : 'Achar meu Rosto'}</span>
          </button>
        </div>
      </header>

      <main
        className={`flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8 ${
          selectionMode && selectedPhotoObjects.length > 0 ? 'pb-28' : 'pb-12'
        }`}
      >
        {/* Clean Editorial Album Intro */}
        <section className="border-b border-white/10 pb-6 sm:pb-8 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-medium text-amber-300/90">
                PT-B Mídia · Galeria Pública
              </div>
              <h1
                className="text-2xl sm:text-4xl font-bold tracking-tight text-[#F7F3EA] text-balance leading-[1.12]"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                Álbum de Fotos
              </h1>
              <p className="text-sm sm:text-base text-stone-400 leading-relaxed">
                Toque em qualquer foto para visualizar em tela cheia ou baixar diretamente no seu aparelho.
              </p>
              {photos.length > 0 && (
                <div className="text-xs text-stone-500 font-mono tabular-nums pt-0.5">
                  {photos.length} {photos.length === 1 ? 'foto disponível' : 'fotos disponíveis'}
                </div>
              )}
            </div>

            {/* Optional Facial Search Controls */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={analyzingSelfie}
                onClick={handleOpenSelfieCamera}
                className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#0B0A09] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4 stroke-[2.2] shrink-0" />
                <span>{analyzingSelfie ? 'Analisando...' : 'Tirar Selfie'}</span>
              </button>

              <button
                type="button"
                disabled={analyzingSelfie}
                onClick={() => selfieFileInputRef.current?.click()}
                className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] disabled:opacity-50 border border-white/12 text-[#F7F3EA] font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Enviar Foto</span>
              </button>
            </div>
          </div>

          {/* Active Facial Search Bar */}
          {selfieDescriptor && (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-[#14120F] border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
              <div className="flex items-center gap-3 min-w-0">
                {selfiePreviewUrl && (
                  <img
                    src={selfiePreviewUrl}
                    alt="Sua selfie de busca"
                    className="w-11 h-11 rounded-xl object-cover border border-amber-300/40 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-amber-300">
                    Fotos encontradas ·{' '}
                    <span className="font-mono tabular-nums">{visiblePhotos.length}</span>
                  </div>
                  <p className="text-xs text-stone-400">
                    Ordenadas pelas mais parecidas com o seu rosto.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-[#0B0A09] border border-white/10 rounded-xl">
                  {(
                    [
                      { id: 'precise', label: 'Exata' },
                      { id: 'normal', label: 'Normal' },
                      { id: 'broad', label: 'Mais fotos' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSensitivity(opt.id)}
                      className={`px-2.5 sm:px-3 min-h-[34px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        sensitivity === opt.id
                          ? 'bg-amber-400 text-[#0B0A09] font-bold'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {visiblePhotos.length > 1 && (
                  <button
                    type="button"
                    disabled={downloadingBatch}
                    onClick={() => void handleDownloadBatchList(visiblePhotos)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#0B0A09] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {downloadingBatch
                        ? 'Baixando...'
                        : `Baixar (${Math.min(10, visiblePhotos.length)})`}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={clearFacialFilter}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ver Todas</span>
                </button>
              </div>
            </div>
          )}

          {/* Error or Temporary Feedback Notice */}
          {(faceError || statusNotice) && (
            <div className="space-y-2">
              {faceError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-200 text-xs sm:text-sm flex items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{faceError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFaceError(null)}
                    aria-label="Fechar aviso"
                    className="p-1 text-rose-300 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {statusNotice && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200 text-xs sm:text-sm flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{statusNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStatusNotice(null)}
                    aria-label="Fechar aviso"
                    className="p-1 text-emerald-300 hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Search, Sort & Multi-Select Toolbar */}
        <section className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="w-4 h-4 text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar foto..."
              className="w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-[#14120F] border border-white/10 focus:border-amber-400/80 focus:outline-none text-sm text-[#F7F3EA] placeholder:text-stone-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] rounded-lg text-stone-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            {!selfieDescriptor && (
              <div className="flex items-center gap-1 p-1 bg-[#14120F] border border-white/10 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSortOrder('newest')}
                  className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    sortOrder === 'newest'
                      ? 'bg-amber-400 text-[#0B0A09] font-bold'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  Recentes
                </button>
                <button
                  type="button"
                  onClick={() => setSortOrder('oldest')}
                  className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    sortOrder === 'oldest'
                      ? 'bg-amber-400 text-[#0B0A09] font-bold'
                      : 'text-stone-300 hover:text-white'
                  }`}
                >
                  Antigas
                </button>
              </div>
            )}

            {visiblePhotos.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectionMode}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  selectionMode
                    ? 'bg-amber-400 text-[#0B0A09] border-amber-400 font-bold'
                    : 'bg-[#14120F] text-stone-200 border-white/12 hover:border-white/25'
                }`}
              >
                <CheckSquare className="w-4 h-4 shrink-0" />
                <span>{selectionMode ? 'Concluir' : 'Selecionar várias'}</span>
              </button>
            )}
          </div>
        </section>

        {/* Responsive Photography Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl overflow-hidden bg-[#14120F] border border-white/10 animate-pulse"
              >
                <div className="aspect-[4/3] bg-white/[0.04]" />
                <div className="p-2.5 flex items-center justify-between gap-2">
                  <div className="h-3.5 w-2/3 bg-white/[0.05] rounded" />
                  <div className="h-9 w-20 bg-white/[0.05] rounded-xl shrink-0" />
                </div>
              </div>
            ))}
          </div>
        ) : visiblePhotos.length === 0 ? (
          <div className="rounded-2xl bg-[#14120F] border border-white/10 p-10 sm:p-16 text-center space-y-3">
            <Images className="w-9 h-9 text-amber-300/60 mx-auto" />
            <h2
              className="text-lg font-bold text-[#F7F3EA]"
              style={{ fontFamily: '"Outfit", sans-serif' }}
            >
              {photos.length === 0
                ? 'Nenhuma foto publicada ainda'
                : selfieDescriptor
                ? 'Nenhuma foto encontrada com esse rosto'
                : 'Nenhuma foto encontrada'}
            </h2>
            <p className="text-sm text-stone-400 max-w-md mx-auto">
              {photos.length === 0
                ? 'Em breve as fotos serão publicadas aqui pela equipe de mídia.'
                : selfieDescriptor
                ? 'Toque em "Mais fotos" acima ou limpe o filtro para ver todo o álbum.'
                : 'Limpe o campo de busca acima para ver todas as fotos.'}
            </p>
            {selfieDescriptor && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {sensitivity !== 'broad' && (
                  <button
                    type="button"
                    onClick={() => setSensitivity('broad')}
                    className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#0B0A09] text-xs font-bold cursor-pointer"
                  >
                    Ver Mais Fotos Parecidas
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearFacialFilter}
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 text-[#F7F3EA] text-xs font-semibold cursor-pointer"
                >
                  Mostrar Todas as Fotos
                </button>
              </div>
            )}
          </div>
        ) : (
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {visiblePhotos.map((photo, index) => {
              const isDownloading = downloadingId === photo.id;
              const isSelected = selectedPhotoIds.includes(photo.id);

              return (
                <article
                  key={photo.id}
                  className={`group relative rounded-2xl overflow-hidden bg-[#14120F] border transition-colors flex flex-col ${
                    isSelected
                      ? 'border-amber-400 ring-1 ring-amber-400/50'
                      : 'border-white/10 hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      selectionMode ? togglePhotoSelection(photo.id) : setLightboxIndex(index)
                    }
                    className="relative aspect-[4/3] w-full overflow-hidden bg-black block cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    aria-label={selectionMode ? `Selecionar ${photo.title}` : `Visualizar ${photo.title}`}
                  >
                    <img
                      src={highResCache[photo.id] || photo.thumbnailDataUrl}
                      alt={photo.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />

                    {/* Subtle hover expand cue on desktop */}
                    {!selectionMode && (
                      <div className="hidden sm:flex absolute top-2.5 right-2.5 w-8 h-8 rounded-lg bg-black/60 text-white/90 items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                        <Maximize2 className="w-3.5 h-3.5" />
                      </div>
                    )}

                    {selectionMode && (
                      <div
                        className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-amber-400 border-amber-400 text-[#0B0A09]'
                            : 'bg-black/65 border-white/40 text-transparent'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </div>
                    )}
                  </button>

                  <div className="p-2.5 sm:p-3 bg-[#14120F] flex flex-col gap-2">
                    <div className="text-xs font-medium text-stone-200 truncate">
                      {photo.title}
                    </div>

                    <button
                      type="button"
                      disabled={isDownloading}
                      onClick={(e) => handleDownloadSingle(photo, e)}
                      className="w-full min-h-[42px] sm:min-h-[40px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#0B0A09] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {isDownloading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Download className="w-3.5 h-3.5 stroke-[2.3] shrink-0" />
                      )}
                      <span>{isDownloading ? 'Baixando...' : 'Baixar'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      {/* Subtle Footer */}
      <footer className="border-t border-white/10 py-5 px-4 text-center">
        <p className="text-xs text-stone-500">
          Feito pela equipe de mídia · PT-B Mídia
        </p>
      </footer>

      {/* Floating Batch Download Bar */}
      {selectionMode && selectedPhotoObjects.length > 0 && (
        <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-30 max-w-md w-auto bg-[#181511]/95 backdrop-blur-md border border-amber-300/35 rounded-2xl p-2.5 sm:px-4 shadow-2xl flex items-center justify-between gap-3">
          <span className="text-xs font-semibold text-amber-200 font-mono tabular-nums px-1 whitespace-nowrap">
            {selectedPhotoObjects.length}{' '}
            {selectedPhotoObjects.length === 1 ? 'selecionada' : 'selecionadas'}
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={downloadingBatch}
              onClick={() => void handleDownloadBatchList(selectedPhotoObjects)}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#0B0A09] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {downloadingBatch ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{downloadingBatch ? 'Baixando...' : 'Baixar selecionadas'}</span>
            </button>

            <button
              type="button"
              onClick={clearSelection}
              aria-label="Cancelar seleção"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-stone-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================
          SELFIE LIVE CAMERA MODAL
          ====================================================== */}
      {selfieCameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#14120F] border border-white/15 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-bold text-[#F7F3EA] flex items-center gap-2">
                <ScanFace className="w-4 h-4 text-amber-300" />
                <span>Selfie para Achar suas Fotos</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  stopSelfieCamera();
                  setSelfieCameraOpen(false);
                }}
                className="min-h-[44px] min-w-[44px] rounded-lg bg-white/10 hover:bg-white/15 text-stone-200 flex items-center justify-center cursor-pointer"
                aria-label="Fechar câmera"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {cameraError ? (
                <div className="p-4 bg-white/5 rounded-xl text-xs text-stone-200 space-y-3 text-center">
                  <p>{cameraError}</p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => selfieNativeCamRef.current?.click()}
                      className="w-full min-h-[46px] px-4 bg-amber-400 text-[#0B0A09] font-bold rounded-xl cursor-pointer"
                    >
                      Usar Câmera do Celular
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelfieCameraOpen(false);
                        selfieFileInputRef.current?.click();
                      }}
                      className="w-full min-h-[46px] px-4 bg-white/10 text-[#F7F3EA] font-semibold rounded-xl cursor-pointer"
                    >
                      Escolher Foto da Galeria
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative aspect-square max-h-[54vh] mx-auto w-full rounded-2xl overflow-hidden bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className={`w-full h-full object-cover ${
                        facingMode === 'user' ? 'scale-x-[-1]' : ''
                      }`}
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-48 h-60 sm:w-52 sm:h-64 rounded-full border-2 border-amber-300/75 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]" />
                    </div>
                    {!cameraReady && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-amber-200">
                        Abrindo câmera...
                      </div>
                    )}
                  </div>

                  <p className="text-center text-xs text-stone-400">
                    Centralize seu rosto dentro do círculo com boa iluminação.
                  </p>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next = facingMode === 'user' ? 'environment' : 'user';
                        setFacingMode(next);
                        void startSelfieCamera(next);
                      }}
                      className="min-h-[48px] px-4 bg-white/10 hover:bg-white/15 text-[#F7F3EA] rounded-xl flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <SwitchCamera className="w-4 h-4" />
                      <span>Virar</span>
                    </button>

                    <button
                      type="button"
                      disabled={!cameraReady}
                      onClick={handleCaptureSelfie}
                      className="flex-1 min-h-[48px] px-5 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#0B0A09] font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <ScanFace className="w-4 h-4 stroke-[2.2]" />
                      <span>Procurar Minhas Fotos</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================
          FULLSCREEN PHOTO LIGHTBOX (View & Download Only)
          ====================================================== */}
      {activeLightboxPhoto && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex flex-col justify-between p-3 sm:p-6 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          onClick={() => setLightboxIndex(null)}
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const delta = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (delta < -48 && lightboxIndex < visiblePhotos.length - 1) {
              setLightboxIndex((i) =>
                i === null ? null : Math.min(visiblePhotos.length - 1, i + 1)
              );
            } else if (delta > 48 && lightboxIndex > 0) {
              setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)));
            }
          }}
        >
          {/* Lightbox Top Bar */}
          <div
            className="flex items-center justify-between gap-3 max-w-5xl w-full mx-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-semibold text-[#F7F3EA] truncate">
                {activeLightboxPhoto.title}
              </div>
              <div className="text-xs text-stone-400 font-mono tabular-nums flex items-center gap-2">
                <span>
                  {lightboxIndex + 1} / {visiblePhotos.length}
                </span>
                {activeLightboxPhoto.photographer && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate font-sans">{activeLightboxPhoto.photographer}</span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Fechar foto"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {iosHoldFallback && (
            <div
              className="max-w-md mx-auto my-2 p-3 rounded-xl bg-amber-400/15 border border-amber-300/35 text-xs text-amber-100 text-center space-y-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <strong>Salvar em Fotos:</strong> toque em{' '}
                <strong>“{iosReadyFiles && iosReadyFiles.length > 1 ? `Salvar ${iosReadyFiles.length} Imagens` : 'Salvar em Fotos'}”</strong>{' '}
                abaixo ou pressione e segure a foto.
              </div>
            </div>
          )}

          {/* Main Image & Prev/Next */}
          <div
            className="flex-1 min-h-0 flex items-center justify-center gap-3 max-w-6xl w-full mx-auto my-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={lightboxIndex <= 0}
              onClick={() => setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)))}
              className="hidden sm:flex min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-25 text-white items-center justify-center cursor-pointer shrink-0"
              aria-label="Foto anterior"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="relative max-h-full max-w-full flex items-center justify-center">
              <img
                src={
                  iosHoldFallback ||
                  highResCache[activeLightboxPhoto.id] ||
                  activeLightboxPhoto.thumbnailDataUrl
                }
                alt={activeLightboxPhoto.title}
                referrerPolicy="no-referrer"
                className="max-h-[68dvh] sm:max-h-[74dvh] max-w-full object-contain rounded-xl select-none"
              />
              {loadingHighResId === activeLightboxPhoto.id && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-black/75 text-[11px] text-stone-200 flex items-center gap-1.5 whitespace-nowrap">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
                  <span>Carregando alta qualidade...</span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={lightboxIndex >= visiblePhotos.length - 1}
              onClick={() =>
                setLightboxIndex((i) =>
                  i === null ? null : Math.min(visiblePhotos.length - 1, i + 1)
                )
              }
              className="hidden sm:flex min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-25 text-white items-center justify-center cursor-pointer shrink-0"
              aria-label="Próxima foto"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile Lightbox Prev/Next */}
          {visiblePhotos.length > 1 && (
            <div
              className="flex sm:hidden items-center justify-between max-w-xl w-full mx-auto mb-2 px-1"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={lightboxIndex <= 0}
                onClick={() => setLightboxIndex((i) => (i === null ? null : Math.max(0, i - 1)))}
                className="min-h-[40px] px-3 rounded-xl bg-white/10 disabled:opacity-30 text-xs text-white flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Anterior</span>
              </button>
              <span className="text-[11px] text-stone-400">Deslize para navegar</span>
              <button
                type="button"
                disabled={lightboxIndex >= visiblePhotos.length - 1}
                onClick={() =>
                  setLightboxIndex((i) =>
                    i === null ? null : Math.min(visiblePhotos.length - 1, i + 1)
                  )
                }
                className="min-h-[40px] px-3 rounded-xl bg-white/10 disabled:opacity-30 text-xs text-white flex items-center gap-1 cursor-pointer"
              >
                <span>Próxima</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Lightbox Footer: Single Download Action (uses fresh tap when iOS Files are ready) */}
          <div
            className="max-w-sm w-full mx-auto flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {iosReadyFiles && iosReadyFiles.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  void savePreparedImageFiles(iosReadyFiles).then((res) => {
                    if (res === 'shared' || res === 'downloaded') {
                      setIosReadyFiles(null);
                      setIosHoldFallback(null);
                      setStatusNotice(
                        iosReadyFiles.length > 1
                          ? `${iosReadyFiles.length} fotos prontas! Toque em "Salvar Imagens" para guardar em Fotos.`
                          : 'Foto pronta! Toque em "Salvar Imagem" para guardar em Fotos.'
                      );
                    }
                  });
                }}
                className="w-full min-h-[48px] px-6 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0A09] font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 stroke-[2.3] shrink-0" />
                <span>
                  {iosReadyFiles.length > 1
                    ? `Salvar ${iosReadyFiles.length} Imagens em Fotos`
                    : 'Salvar em Fotos'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={downloadingId === activeLightboxPhoto.id}
                onClick={() => handleDownloadSingle(activeLightboxPhoto)}
                className="w-full min-h-[48px] px-6 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#0B0A09] font-bold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
              >
                {downloadingId === activeLightboxPhoto.id ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 stroke-[2.3] shrink-0" />
                )}
                <span>
                  {downloadingId === activeLightboxPhoto.id
                    ? 'Preparando...'
                    : 'Baixar Imagem'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
