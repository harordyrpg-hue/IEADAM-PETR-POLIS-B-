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
  RotateCcw,
  ScanFace,
  Search,
  ShoppingBag,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import { ConfraGalleryMoment, ConfraGalleryPhoto } from '../../types.js';
import { api } from '../../services/api.js';
import {
  saveConfraPhotoToGallery,
  saveMultipleConfraPhotosToGallery,
} from '../../utils/confraPhotoRenderer.js';
import {
  extractSelfieDescriptorFromDataUrl,
  extractSelfieDescriptorFromFile,
  FaceMatchResult,
  matchGalleryPhotosByFace,
} from '../../utils/confraFaceRecognition.js';
import {
  LOJA_FIRE_GALLERY_TRANSFER_KEY,
  navigatePublicConfraSection,
} from '../../utils/publicUrl.js';

const MOMENT_FILTERS: ('Todas' | ConfraGalleryMoment)[] = [
  'Todas',
  'Louvor',
  'Palavra',
  'Comunhão',
  'Cabine',
  'Batismo',
  'Geral',
];

type FaceSensitivity = 'precise' | 'normal' | 'broad';

const SENSITIVITY_THRESHOLDS: Record<FaceSensitivity, number> = {
  precise: 0.48,
  normal: 0.56,
  broad: 0.62,
};

export const PublicConfraGalleryPage: React.FC = () => {
  const [photos, setPhotos] = useState<ConfraGalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);

  // Manual search, filter & layout
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMoment, setSelectedMoment] = useState<'Todas' | ConfraGalleryMoment>('Todas');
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
  const [loadingFullId, setLoadingFullId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [sendingToStoreId, setSendingToStoreId] = useState<string | null>(null);
  const [sendingBatchToStore, setSendingBatchToStore] = useState(false);
  const [iosHoldFallback, setIosHoldFallback] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);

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
          'Não conseguimos identificar um rosto nítido na selfie. Tente novamente em um local mais iluminado.'
        );
        return;
      }
      setSelfieDescriptor(result.descriptor);
      setSelfiePreviewUrl(result.previewUrl);
    } catch {
      setFaceError('Não foi possível processar a selfie agora. Tente escolher uma foto da galeria.');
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
          'Nenhum rosto foi identificado nesta foto. Escolha uma foto em que seu rosto esteja bem visível.'
        );
        return;
      }
      setSelfieDescriptor(result.descriptor);
      setSelfiePreviewUrl(result.previewUrl);
    } catch {
      setFaceError('Erro ao analisar a foto selecionada. Tente outra imagem.');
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

  const togglePhotoSelection = (photoId: string) => {
    setSelectedPhotoIds((prev) => {
      if (prev.includes(photoId)) return prev.filter((id) => id !== photoId);
      if (prev.length >= 10) {
        setStatusNotice('Máximo de 10 fotos selecionadas por vez.');
        return prev;
      }
      return [...prev, photoId];
    });
  };

  // Moment counts for quiet metadata inside filter bar
  const momentCounts = useMemo(() => {
    const counts: Record<string, number> = { Todas: photos.length };
    for (const p of photos) {
      counts[p.moment] = (counts[p.moment] || 0) + 1;
    }
    return counts;
  }, [photos]);

  // Compute facial matches + manual filters cleanly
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

    if (selectedMoment !== 'Todas') {
      list = list.filter((p) => p.moment === selectedMoment);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.moment.toLowerCase().includes(q) ||
          (p.photographer || '').toLowerCase().includes(q)
      );
    }

    return list;
  }, [faceMatchMap, photos, searchQuery, selectedMoment, selfieDescriptor, sortOrder]);

  // Fetch full high-res image on demand (lightbox or download)
  const resolveHighResUrl = useCallback(
    async (photo: ConfraGalleryPhoto): Promise<string> => {
      if (highResCache[photo.id]) return highResCache[photo.id];
      setLoadingFullId(photo.id);
      try {
        const fileDoc = await api.getConfraGalleryPhotoFile(photo.id);
        const url = fileDoc?.dataUrl || photo.thumbnailDataUrl;
        setHighResCache((prev) => ({ ...prev, [photo.id]: url }));
        return url;
      } finally {
        setLoadingFullId((curr) => (curr === photo.id ? null : curr));
      }
    },
    [highResCache]
  );

  const activeLightboxPhoto =
    lightboxIndex !== null && visiblePhotos[lightboxIndex] ? visiblePhotos[lightboxIndex] : null;

  useEffect(() => {
    if (!activeLightboxPhoto) return;
    setIosHoldFallback(null);
    if (!highResCache[activeLightboxPhoto.id]) {
      void resolveHighResUrl(activeLightboxPhoto);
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

  const handleDownloadSingle = async (photo: ConfraGalleryPhoto, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setStatusNotice(null);
    setIosHoldFallback(null);
    setDownloadingId(photo.id);
    try {
      const highResUrl = await resolveHighResUrl(photo);
      const res = await saveConfraPhotoToGallery(
        highResUrl,
        `galeria_confra_fire_2026_${photo.id.slice(-6)}`
      );
      if (res === 'cancelled') return;
      if (res === 'ios_hold_fallback') {
        const idx = visiblePhotos.findIndex((p) => p.id === photo.id);
        if (idx >= 0) setLightboxIndex(idx);
        setIosHoldFallback(highResUrl);
        return;
      }
      setStatusNotice(
        res === 'shared'
          ? 'Foto pronta! Toque em "Salvar Imagem" para guardar em Fotos.'
          : 'Foto salva em alta qualidade no seu aparelho!'
      );
    } catch {
      setFaceError('Não foi possível baixar esta foto agora.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadBatchList = async (targetPhotos: ConfraGalleryPhoto[]) => {
    if (targetPhotos.length === 0 || downloadingBatch) return;
    const batch = targetPhotos.slice(0, 10);
    setDownloadingBatch(true);
    setStatusNotice(null);
    try {
      const items = await Promise.all(
        batch.map(async (photo, idx) => ({
          dataUrl: await resolveHighResUrl(photo),
          filenameBase: `galeria_confra_fire_2026_${idx + 1}`,
        }))
      );
      const res = await saveMultipleConfraPhotosToGallery(items);
      if (res === 'cancelled') return;
      if (res === 'ios_hold_fallback') {
        const idx = visiblePhotos.findIndex((p) => p.id === batch[0].id);
        setLightboxIndex(idx >= 0 ? idx : 0);
        setIosHoldFallback(items[0].dataUrl);
        return;
      }
      setStatusNotice(
        res === 'shared'
          ? `${items.length} foto(s) prontas! Toque em "Salvar Imagens".`
          : `${items.length} foto(s) salvas na sua galeria!`
      );
    } catch {
      setFaceError('Não foi possível baixar todas de uma vez. Baixe clicando em cada foto.');
    } finally {
      setDownloadingBatch(false);
    }
  };

  const handleBuyPhotoInStore = async (photo: ConfraGalleryPhoto, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (sendingToStoreId) return;
    setSendingToStoreId(photo.id);
    try {
      const highResUrl = await resolveHighResUrl(photo);
      const transferPayload = [
        {
          id: `gal_${photo.id}`,
          filename: `${photo.title || 'confra_fire_2026'}.jpg`,
          dataUrl: highResUrl,
        },
      ];
      try {
        sessionStorage.setItem(
          LOJA_FIRE_GALLERY_TRANSFER_KEY,
          JSON.stringify(transferPayload)
        );
      } catch {
        try {
          sessionStorage.setItem(
            LOJA_FIRE_GALLERY_TRANSFER_KEY,
            JSON.stringify([
              {
                id: `gal_${photo.id}`,
                filename: `${photo.title || 'confra_fire_2026'}.jpg`,
                dataUrl: photo.thumbnailDataUrl,
              },
            ])
          );
        } catch {}
      }
      navigatePublicConfraSection('loja-fire');
    } finally {
      setSendingToStoreId(null);
    }
  };

  const handleBuySelectedInStore = async () => {
    const selectedList = photos.filter((p) => selectedPhotoIds.includes(p.id)).slice(0, 7);
    if (selectedList.length === 0 || sendingBatchToStore) return;
    setSendingBatchToStore(true);
    try {
      const payload = await Promise.all(
        selectedList.map(async (photo) => {
          const url = await resolveHighResUrl(photo);
          return {
            id: `gal_${photo.id}`,
            filename: `${photo.title || 'confra_fire_2026'}.jpg`,
            dataUrl: url,
          };
        })
      );
      try {
        sessionStorage.setItem(LOJA_FIRE_GALLERY_TRANSFER_KEY, JSON.stringify(payload));
      } catch {
        try {
          sessionStorage.setItem(
            LOJA_FIRE_GALLERY_TRANSFER_KEY,
            JSON.stringify(
              selectedList.map((p) => ({
                id: `gal_${p.id}`,
                filename: `${p.title || 'confra_fire_2026'}.jpg`,
                dataUrl: p.thumbnailDataUrl,
              }))
            )
          );
        } catch {}
      }
      navigatePublicConfraSection('loja-fire');
    } finally {
      setSendingBatchToStore(false);
    }
  };

  const handleGoToLoja = () => {
    navigatePublicConfraSection('loja-fire');
  };

  const indexedFacesTotal = useMemo(
    () => photos.reduce((acc, p) => acc + (p.faceCount || 0), 0),
    [photos]
  );

  const selectedPhotoObjects = useMemo(
    () => photos.filter((p) => selectedPhotoIds.includes(p.id)),
    [photos, selectedPhotoIds]
  );

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#090705] text-[#F7F3EA] flex flex-col"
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

      {/* Top Credit Bar */}
      <div className="bg-[#120F0B] border-b border-amber-300/15 px-4 py-2 text-center">
        <p className="text-xs font-semibold text-amber-200 leading-snug">
          Feito pela equipe de mídia
        </p>
        <p className="text-[11px] text-stone-300 leading-snug">
          Programador: Pedro Henrique
        </p>
      </div>

      {/* 3-Zone Top Navigation Bar (Strict single-row contract) */}
      <header className="sticky top-0 z-30 bg-[#090705]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-13 sm:h-14 flex items-center justify-between gap-4 sm:gap-8">
          <span
            className="text-sm sm:text-base font-extrabold tracking-tight text-[#F7F3EA] truncate whitespace-nowrap shrink-0"
            style={{ fontFamily: '"Outfit", sans-serif' }}
          >
            GALERIA CONFRA FIRE 2026
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-300">
            <button
              type="button"
              onClick={() => navigatePublicConfraSection('galeria')}
              className="text-amber-300 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Galeria
            </button>
            <button
              type="button"
              onClick={() => navigatePublicConfraSection('fotos')}
              className="hover:text-[#F7F3EA] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cabine de Fotos
            </button>
            <button
              type="button"
              onClick={() => navigatePublicConfraSection('loja-fire')}
              className="hover:text-[#F7F3EA] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              LOJA FIRE
            </button>
          </nav>

          <button
            type="button"
            onClick={handleOpenSelfieCamera}
            disabled={analyzingSelfie}
            className="min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanFace className="w-4 h-4 stroke-[2.3]" />
            <span>{analyzingSelfie ? 'Analisando...' : 'Buscar por Rosto'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-9 pb-24 md:pb-14 space-y-6 sm:space-y-8">
        {/* Editorial Split Hero */}
        <section className="rounded-2xl bg-[#120F0B] border border-white/10 overflow-hidden">
          <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6 items-center">
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-amber-300/90">
                Álbum Oficial · IEADAM Petrópolis B
              </div>
              <h1
                className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#F7F3EA] text-balance leading-[1.12]"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                GALERIA CONFRA FIRE 2026
              </h1>
              <p className="text-sm sm:text-base text-stone-300 leading-relaxed max-w-2xl">
                Toque em qualquer foto para abrir em tela cheia, baixar em alta definição ou levar direto para a Loja Fire.
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-400 font-mono tabular-nums pt-0.5">
                <span>{photos.length} foto(s) publicadas</span>
                <span aria-hidden="true">·</span>
                <span>{indexedFacesTotal} rosto(s) mapeados</span>
              </div>
            </div>

            {/* Primary & Secondary Action Surface */}
            <div className="rounded-xl bg-[#0B0907] border border-white/10 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={analyzingSelfie}
                  onClick={handleOpenSelfieCamera}
                  className="min-h-[46px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Camera className="w-4 h-4 stroke-[2.3] shrink-0" />
                  <span>{analyzingSelfie ? 'Analisando...' : 'Tirar Selfie'}</span>
                </button>

                <button
                  type="button"
                  disabled={analyzingSelfie}
                  onClick={() => selfieFileInputRef.current?.click()}
                  className="min-h-[46px] px-4 rounded-xl bg-[#1A1612] hover:bg-white/10 disabled:opacity-50 border border-white/15 text-[#F7F3EA] font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Enviar Foto</span>
                </button>
              </div>

              <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-3">
                <span className="text-xs text-stone-400">
                  Polaroid &amp; Quadros do Confra
                </span>
                <button
                  type="button"
                  onClick={handleGoToLoja}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] font-bold text-xs flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Comprar Produtos na Loja</span>
                </button>
              </div>
            </div>
          </div>

          {/* Active Facial Search Filter Bar */}
          {selfieDescriptor && (
            <div className="px-5 sm:px-7 py-4 border-t border-white/10 bg-[#0E0B09] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {selfiePreviewUrl && (
                  <img
                    src={selfiePreviewUrl}
                    alt="Sua selfie de busca"
                    className="w-12 h-12 rounded-xl object-cover border border-amber-300/40 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-sm font-bold text-amber-300">
                    Reconhecimento Facial ·{' '}
                    <span className="font-mono tabular-nums">
                      {visiblePhotos.length} foto(s) encontrada(s)
                    </span>
                  </div>
                  <p className="text-xs text-stone-400">
                    Ordenado da maior para a menor semelhança com o seu rosto.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 p-1 bg-[#090705] border border-white/10 rounded-xl">
                  {(
                    [
                      { id: 'precise', label: 'Exata' },
                      { id: 'normal', label: 'Normal' },
                      { id: 'broad', label: 'Abrangente' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSensitivity(opt.id)}
                      className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        sensitivity === opt.id
                          ? 'bg-amber-400 text-[#090705] font-bold'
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
                    className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {downloadingBatch
                        ? 'Preparando...'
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

          {/* Alerts / Notices */}
          {(faceError || statusNotice) && (
            <div className="px-5 sm:px-7 pb-5 space-y-2.5">
              {faceError && (
                <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs sm:text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{faceError}</span>
                </div>
              )}

              {statusNotice && (
                <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs sm:text-sm flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{statusNotice}</span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Search, Sort, Multi-Select & Moment Filter Controls */}
        <section className="space-y-3">
          <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
            <div className="relative flex-1 max-w-lg">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar foto por título, momento ou fotógrafo..."
                className="w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-[#120F0B] border border-white/15 focus:border-amber-400 focus:outline-none text-sm text-[#F7F3EA] placeholder:text-stone-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] rounded-lg text-stone-400 hover:text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 justify-between sm:justify-end">
              {!selfieDescriptor && (
                <div className="flex items-center gap-1 p-1 bg-[#120F0B] border border-white/10 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSortOrder('newest')}
                    className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      sortOrder === 'newest'
                        ? 'bg-amber-400 text-[#090705] font-bold'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    Mais recentes
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortOrder('oldest')}
                    className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                      sortOrder === 'oldest'
                        ? 'bg-amber-400 text-[#090705] font-bold'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    Mais antigas
                  </button>
                </div>
              )}

              {visiblePhotos.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectionMode}
                  className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    selectionMode
                      ? 'bg-amber-400 text-[#090705] border-amber-400'
                      : 'bg-[#120F0B] text-stone-200 border-white/15 hover:border-white/30'
                  }`}
                >
                  <CheckSquare className="w-4 h-4 shrink-0" />
                  <span>{selectionMode ? 'Concluir Seleção' : 'Selecionar Várias'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Horizontal Moment Filter Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {MOMENT_FILTERS.map((moment) => {
              const count = momentCounts[moment] || 0;
              return (
                <button
                  key={moment}
                  type="button"
                  onClick={() => setSelectedMoment(moment)}
                  className={`px-3.5 min-h-[40px] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border flex items-center gap-1.5 ${
                    selectedMoment === moment
                      ? 'bg-amber-400 text-[#090705] border-amber-400 font-bold'
                      : 'bg-[#120F0B] text-stone-300 border-white/10 hover:border-white/25'
                  }`}
                >
                  <span>{moment}</span>
                  {count > 0 && (
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        selectedMoment === moment ? 'text-[#090705]/75' : 'text-stone-500'
                      }`}
                    >
                      · {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Responsive Photo Album Grid */}
        {loading ? (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl overflow-hidden bg-[#120F0B] border border-white/10 animate-pulse"
              >
                <div className="aspect-[4/3] bg-white/5" />
                <div className="p-3 space-y-2">
                  <div className="h-3.5 w-2/3 bg-white/10 rounded" />
                  <div className="h-9 w-full bg-white/5 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : visiblePhotos.length === 0 ? (
          <div className="rounded-2xl bg-[#120F0B] border border-white/10 p-8 sm:p-14 text-center space-y-3">
            <Images className="w-9 h-9 text-amber-300/70 mx-auto" />
            <h2
              className="text-lg font-bold text-[#F7F3EA]"
              style={{ fontFamily: '"Outfit", sans-serif' }}
            >
              {photos.length === 0
                ? 'Nenhuma foto publicada ainda'
                : selfieDescriptor
                ? 'Nenhuma foto encontrada com esse rosto'
                : 'Nenhuma foto corresponde à busca'}
            </h2>
            <p className="text-sm text-stone-400 max-w-md mx-auto">
              {photos.length === 0
                ? 'As fotos oficiais do evento serão publicadas aqui pela equipe de mídia em breve.'
                : selfieDescriptor
                ? 'Experimente tocar em "Abrangente" acima ou limpe a busca facial para explorar todas as fotos manualmente.'
                : 'Limpe o filtro de busca ou escolha outro momento acima.'}
            </p>
            {selfieDescriptor && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {sensitivity !== 'broad' && (
                  <button
                    type="button"
                    onClick={() => setSensitivity('broad')}
                    className="min-h-[44px] px-4 rounded-xl bg-amber-400 text-[#090705] text-xs font-extrabold cursor-pointer"
                  >
                    Tentar Modo Abrangente
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearFacialFilter}
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 text-[#F7F3EA] text-xs font-bold cursor-pointer"
                >
                  Mostrar Todas as Fotos
                </button>
              </div>
            )}
          </div>
        ) : (
          <section className="grid grid-cols-1 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {visiblePhotos.map((photo, index) => {
              const match = faceMatchMap.get(photo.id);
              const isDownloading = downloadingId === photo.id;
              const isSendingToStore = sendingToStoreId === photo.id;
              const isSelected = selectedPhotoIds.includes(photo.id);

              return (
                <article
                  key={photo.id}
                  className={`group relative rounded-2xl overflow-hidden bg-[#120F0B] border transition-colors flex flex-col ${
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
                    className="relative aspect-[4/3] w-full overflow-hidden bg-black block cursor-pointer text-left"
                  >
                    <img
                      src={highResCache[photo.id] || photo.thumbnailDataUrl}
                      alt={photo.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

                    {selectionMode && (
                      <div
                        className={`absolute top-2.5 right-2.5 w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-amber-400 border-amber-400 text-[#090705]'
                            : 'bg-black/65 border-white/40 text-transparent'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </div>
                    )}

                    <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-white truncate">
                          {photo.title}
                        </div>
                        <div className="text-[11px] text-stone-300 truncate">
                          {photo.moment}
                          {match ? ` · ${match.similarityPercent}% compatível` : ''}
                        </div>
                      </div>
                    </div>
                  </button>

                  <div className="p-2.5 sm:p-3 flex flex-col gap-2 bg-[#120F0B] border-t border-white/10">
                    <div className="text-[11px] text-stone-400 font-mono tabular-nums truncate">
                      {photo.faceCount > 0
                        ? `${photo.faceCount} rosto(s)`
                        : photo.photographer || 'Equipe de Mídia'}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={(e) => handleDownloadSingle(photo, e)}
                        className="min-h-[40px] px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Download className="w-3.5 h-3.5 stroke-[2.3] shrink-0" />
                        <span>{isDownloading ? '...' : 'Download'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSendingToStore}
                        onClick={(e) => handleBuyPhotoInStore(photo, e)}
                        title="Comprar Polaroid ou Quadro na Loja Fire"
                        className="min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] disabled:opacity-50 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>{isSendingToStore ? '...' : 'Loja'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* Quick Links to Cabine de Fotos & Loja Fire (Desktop & Scroll Bottom) */}
        <section className="pt-4 border-t border-white/10 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#120F0B] border border-white/10 p-5 flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <h2
                className="text-base font-bold text-[#F7F3EA]"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                Cabine de Fotos Confra Fire
              </h2>
              <p className="text-xs text-stone-400">
                Tire até 7 fotos com a moldura oficial #SomosFire2026.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigatePublicConfraSection('fotos')}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-amber-300" />
              <span>Abrir Cabine</span>
            </button>
          </div>

          <div className="rounded-2xl bg-[#120F0B] border border-amber-300/25 p-5 flex items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <h2
                className="text-base font-bold text-[#F7F3EA]"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                LOJA FIRE (Polaroid &amp; Quadros)
              </h2>
              <p className="text-xs text-stone-400">
                Encomende suas lembranças impressas para retirar na igreja.
              </p>
            </div>
            <button
              type="button"
              onClick={handleGoToLoja}
              className="min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] text-xs font-extrabold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Comprar Produtos na Loja</span>
            </button>
          </div>
        </section>
      </main>

      {/* Batch Selection Action Floating Bar (when 1+ photos selected) */}
      {selectionMode && selectedPhotoObjects.length > 0 && (
        <div className="fixed bottom-[60px] md:bottom-4 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-30 max-w-xl w-auto bg-[#16120D]/95 backdrop-blur-md border border-amber-300/35 rounded-2xl p-2.5 sm:px-4 shadow-2xl flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-amber-200 font-mono tabular-nums px-1">
            {selectedPhotoObjects.length} selecionada(s)
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={downloadingBatch}
              onClick={() => void handleDownloadBatchList(selectedPhotoObjects)}
              className="min-h-[40px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingBatch ? '...' : 'Baixar'}</span>
            </button>

            <button
              type="button"
              disabled={sendingBatchToStore}
              onClick={handleBuySelectedInStore}
              className="min-h-[40px] px-3 rounded-xl bg-white/15 hover:bg-white/20 disabled:opacity-50 text-[#F7F3EA] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {sendingBatchToStore
                  ? 'Abrindo...'
                  : `Levar p/ Loja (${Math.min(7, selectedPhotoObjects.length)})`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Thumb-Zone Navigation Bar (< 768px) */}
      <nav
        aria-label="Navegação rápida"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#090705]/95 backdrop-blur-md border-t border-white/10 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-3 h-14">
          <button
            type="button"
            onClick={() => navigatePublicConfraSection('galeria')}
            className="flex flex-col items-center justify-center gap-0.5 text-amber-300 cursor-pointer"
          >
            <Images className="w-5 h-5" />
            <span className="text-[11px] font-bold">Galeria</span>
          </button>

          <button
            type="button"
            onClick={() => navigatePublicConfraSection('fotos')}
            className="flex flex-col items-center justify-center gap-0.5 text-stone-300 hover:text-white cursor-pointer"
          >
            <Camera className="w-5 h-5" />
            <span className="text-[11px] font-medium">Cabine</span>
          </button>

          <button
            type="button"
            onClick={() => navigatePublicConfraSection('loja-fire')}
            className="flex flex-col items-center justify-center gap-0.5 text-stone-300 hover:text-white cursor-pointer"
          >
            <ShoppingBag className="w-5 h-5 text-amber-300" />
            <span className="text-[11px] font-bold">Loja Fire</span>
          </button>
        </div>
      </nav>

      {/* ======================================================
          SELFIE LIVE CAMERA MODAL
          ====================================================== */}
      {selfieCameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#14110E] border border-white/15 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-bold text-[#F7F3EA] flex items-center gap-2">
                <ScanFace className="w-4 h-4 text-amber-300" />
                <span>Selfie para Busca Facial</span>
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
                      className="w-full min-h-[46px] px-4 bg-amber-400 text-[#090705] font-bold rounded-xl cursor-pointer"
                    >
                      Usar Câmera do Celular
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelfieCameraOpen(false);
                        selfieFileInputRef.current?.click();
                      }}
                      className="w-full min-h-[46px] px-4 bg-white/10 text-[#F7F3EA] font-bold rounded-xl cursor-pointer"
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
                      <div className="w-52 h-64 rounded-full border-2 border-amber-300/75 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]" />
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
                      className="min-h-[48px] px-4 bg-white/10 hover:bg-white/15 text-[#F7F3EA] rounded-xl flex items-center justify-center gap-2 text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      <SwitchCamera className="w-4 h-4" />
                      <span>Virar</span>
                    </button>

                    <button
                      type="button"
                      disabled={!cameraReady}
                      onClick={handleCaptureSelfie}
                      className="flex-1 min-h-[48px] px-5 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#090705] font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <ScanFace className="w-4 h-4 stroke-[2.3]" />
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
          FULLSCREEN PHOTO LIGHTBOX (Touch Swipe + Keyboard)
          ====================================================== */}
      {activeLightboxPhoto && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/94 backdrop-blur-sm flex flex-col justify-between p-3 sm:p-6 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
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
              <div className="text-sm sm:text-base font-bold text-[#F7F3EA] truncate">
                {activeLightboxPhoto.title}
              </div>
              <div className="text-xs text-stone-400 truncate">
                {activeLightboxPhoto.moment} · {activeLightboxPhoto.photographer} ·{' '}
                <span className="font-mono tabular-nums">
                  {lightboxIndex + 1} / {visiblePhotos.length}
                </span>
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
              className="max-w-md mx-auto my-2 p-3 rounded-xl bg-amber-400/15 border border-amber-300/35 text-xs text-amber-100 text-center"
              onClick={(e) => e.stopPropagation()}
            >
              <strong>No iPhone:</strong> toque e segure a foto abaixo e escolha{' '}
              <strong>“Salvar em Fotos”</strong>.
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
                className="max-h-[70dvh] max-w-full object-contain rounded-xl select-none"
              />
              {loadingFullId === activeLightboxPhoto.id && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-black/80 text-[11px] text-amber-200 whitespace-nowrap">
                  Carregando alta resolução...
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

          {/* Mobile Lightbox Prev/Next + Swipe Hint */}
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

          {/* Lightbox Footer Download + Comprar Produtos na Loja */}
          <div
            className="max-w-xl w-full mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={downloadingId === activeLightboxPhoto.id}
              onClick={() => handleDownloadSingle(activeLightboxPhoto)}
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] font-extrabold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 stroke-[2.4]" />
              <span>
                {downloadingId === activeLightboxPhoto.id
                  ? 'Preparando...'
                  : 'Baixar Foto'}
              </span>
            </button>

            <button
              type="button"
              disabled={sendingToStoreId === activeLightboxPhoto.id}
              onClick={() => handleBuyPhotoInStore(activeLightboxPhoto)}
              className="flex-1 min-h-[48px] px-5 rounded-xl bg-white/15 hover:bg-white/20 disabled:opacity-50 text-[#F7F3EA] border border-white/15 font-extrabold text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-amber-300" />
              <span>
                {sendingToStoreId === activeLightboxPhoto.id
                  ? 'Abrindo Loja...'
                  : 'Comprar Produtos na Loja'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
