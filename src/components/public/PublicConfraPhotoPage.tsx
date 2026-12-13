import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Images,
  Lock,
  ShoppingBag,
  SwitchCamera,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import { ConfraPhotoEventState } from '../../types.js';
import { api } from '../../services/api.js';
import {
  renderConfraPhotoDesign,
  saveConfraPhotoToGallery,
  saveMultipleConfraPhotosToGallery,
} from '../../utils/confraPhotoRenderer.js';
import confraMoldePreview from '../../assets/images/confra_molde_geracao_fire_2026.png';
import { BoothSessionPhoto, PublicLojaFirePage } from './PublicLojaFirePage.js';
import { navigatePublicConfraSection } from '../../utils/publicUrl.js';

const MAX_BOOTH_PHOTOS = 7;

function isLojaFireUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const path = window.location.pathname.toLowerCase();
    const hash = window.location.hash.toLowerCase();
    const params = new URLSearchParams(window.location.search);
    return (
      path.includes('loja-fire') ||
      path.includes('lojafire') ||
      hash.includes('loja-fire') ||
      hash.includes('lojafire') ||
      params.has('loja') ||
      params.get('page') === 'loja-fire'
    );
  } catch {
    return false;
  }
}

export const PublicConfraPhotoPage: React.FC = () => {
  const [eventState, setEventState] = useState<ConfraPhotoEventState>(() =>
    api.getDefaultConfraPhotoEventState()
  );
  const [loading, setLoading] = useState(true);
  const [pageMode, setPageMode] = useState<'booth' | 'loja'>(() =>
    isLojaFireUrl() ? 'loja' : 'booth'
  );

  // Up to 7 booth photos (with ref to avoid stale closures on rapid capture)
  const [photos, setPhotos] = useState<BoothSessionPhoto[]>([]);
  const photosRef = useRef<BoothSessionPhoto[]>([]);
  photosRef.current = photos;

  const [processingCount, setProcessingCount] = useState(0);
  const [savingAll, setSavingAll] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [startedTracked, setStartedTracked] = useState(false);

  // Live Camera modal state
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const gallerySectionRef = useRef<HTMLElement | null>(null);

  // Hidden file inputs
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  // Zoom / iOS Hold-to-Save modal
  const [zoomedPhoto, setZoomedPhoto] = useState<{
    photo: BoothSessionPhoto;
    index: number;
    iosHoldHint?: boolean;
  } | null>(null);

  useEffect(() => {
    const onUrlChange = () => {
      setPageMode(isLojaFireUrl() ? 'loja' : 'booth');
    };
    window.addEventListener('hashchange', onUrlChange);
    window.addEventListener('popstate', onUrlChange);
    return () => {
      window.removeEventListener('hashchange', onUrlChange);
      window.removeEventListener('popstate', onUrlChange);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 2000);

    api
      .getConfraPhotoEventState()
      .then((res) => {
        if (active) {
          setEventState(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const unsub = api.subscribeConfraPhotoEventState((live) => {
      if (active) {
        setEventState(live);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      window.clearTimeout(timer);
      unsub();
    };
  }, []);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const markBoothStarted = () => {
    if (!startedTracked) {
      setStartedTracked(true);
      api.recordConfraPhotoStartClick().catch(() => {});
    }
  };

  const openLojaPage = () => {
    stopCameraStream();
    setCameraModalOpen(false);
    setPageMode('loja');
    navigatePublicConfraSection('loja-fire');
  };

  const openGaleriaPage = () => {
    stopCameraStream();
    setCameraModalOpen(false);
    navigatePublicConfraSection('galeria');
  };

  const backToBoothPage = () => {
    setPageMode('booth');
    navigatePublicConfraSection('fotos');
  };

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  const startLiveCamera = async (mode: 'user' | 'environment') => {
    stopCameraStream();
    setCameraError(null);
    setCameraReady(false);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraModalOpen(false);
      mobileCameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1600 },
          height: { ideal: 1600 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.onloadedmetadata = () => {
          video.play().catch(() => {});
          setCameraReady(true);
        };
        await video.play().catch(() => {});
        if (video.videoWidth > 0) {
          setCameraReady(true);
        }
      }
    } catch {
      setCameraError(
        'Não foi possível abrir a câmera. Use a câmera do celular ou escolha da galeria.'
      );
    }
  };

  const handleOpenCamera = () => {
    if (photosRef.current.length >= MAX_BOOTH_PHOTOS) {
      setRenderError(`Limite de ${MAX_BOOTH_PHOTOS} fotos atingido.`);
      return;
    }
    markBoothStarted();
    setRenderError(null);
    setCameraModalOpen(true);
    setCameraError(null);
    window.setTimeout(() => {
      startLiveCamera(facingMode);
    }, 60);
  };

  const handleSwitchCamera = () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    startLiveCamera(nextMode);
  };

  const addRawPhotosToBooth = async (rawUrls: string[]) => {
    if (rawUrls.length === 0) return;
    setRenderError(null);
    setStatusNotice(null);

    const hadZero = photosRef.current.length === 0;
    const remaining = MAX_BOOTH_PHOTOS - photosRef.current.length;
    if (remaining <= 0) {
      setRenderError(`Limite de ${MAX_BOOTH_PHOTOS} fotos atingido.`);
      return;
    }

    const batch = rawUrls.slice(0, remaining);
    if (rawUrls.length > remaining) {
      setRenderError(
        `Adicionadas ${remaining} foto(s) (limite máximo de ${MAX_BOOTH_PHOTOS}).`
      );
    }

    setProcessingCount((c) => c + batch.length);
    try {
      const generated: BoothSessionPhoto[] = [];
      for (const rawUrl of batch) {
        const framedUrl = await renderConfraPhotoDesign(rawUrl, 'design3', 2160);
        generated.push({
          id: `booth_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          rawUrl,
          framedUrl,
        });
      }
      setPhotos((prev) => {
        const next = [...prev, ...generated].slice(0, MAX_BOOTH_PHOTOS);
        photosRef.current = next;
        return next;
      });
      if (hadZero && generated.length > 0) {
        window.setTimeout(() => {
          gallerySectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 120);
      }
    } catch (err: any) {
      setRenderError(
        err?.message || 'Não foi possível montar uma das fotos. Tente outra imagem.'
      );
    } finally {
      setProcessingCount((c) => Math.max(0, c - batch.length));
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    if (photosRef.current.length >= MAX_BOOTH_PHOTOS) return;

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.96);
    const willHitLimit = photosRef.current.length + 1 >= MAX_BOOTH_PHOTOS;
    if (willHitLimit) {
      stopCameraStream();
      setCameraModalOpen(false);
    }
    void addRawPhotosToBooth([dataUrl]);
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const pickedFiles = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (pickedFiles.length === 0) return;

    markBoothStarted();
    const remaining = Math.max(0, MAX_BOOTH_PHOTOS - photosRef.current.length);
    if (remaining === 0) {
      setRenderError(`Limite de ${MAX_BOOTH_PHOTOS} fotos atingido.`);
      return;
    }

    const files = pickedFiles.slice(0, remaining);
    if (pickedFiles.length > remaining) {
      setRenderError(
        `Adicionadas ${remaining} foto(s) (limite máximo de ${MAX_BOOTH_PHOTOS}).`
      );
    }

    stopCameraStream();
    setCameraModalOpen(false);
    setProcessingCount((c) => c + files.length);

    const hadZero = photosRef.current.length === 0;
    let addedAny = false;

    try {
      for (const file of files) {
        const objectUrl = URL.createObjectURL(file);
        try {
          let framedUrl: string;
          try {
            framedUrl = await renderConfraPhotoDesign(objectUrl, 'design3', 2160);
          } catch {
            const fallbackDataUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () =>
                typeof reader.result === 'string'
                  ? resolve(reader.result)
                  : reject(new Error('Erro ao ler a imagem.'));
              reader.onerror = () => reject(new Error('Erro ao ler a imagem selecionada.'));
              reader.readAsDataURL(file);
            });
            framedUrl = await renderConfraPhotoDesign(fallbackDataUrl, 'design3', 2160);
          }

          const newPhoto: BoothSessionPhoto = {
            id: `booth_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            rawUrl: framedUrl,
            framedUrl,
          };

          setPhotos((prev) => {
            if (prev.length >= MAX_BOOTH_PHOTOS) return prev;
            const next = [...prev, newPhoto];
            photosRef.current = next;
            return next;
          });
          addedAny = true;
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }

      if (hadZero && addedAny) {
        window.setTimeout(() => {
          gallerySectionRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }, 120);
      }
    } catch (err: any) {
      setRenderError(err?.message || 'Erro ao abrir a foto selecionada.');
    } finally {
      setProcessingCount((c) => Math.max(0, c - files.length));
    }
  };

  const handleDownloadPhoto = async (photo: BoothSessionPhoto, index: number) => {
    setStatusNotice(null);
    setRenderError(null);
    try {
      const result = await saveConfraPhotoToGallery(
        photo.framedUrl,
        `confra_fire_2026_foto_${index + 1}`
      );
      if (result === 'cancelled') return;

      api.recordConfraPhotoDownloadClick('design3').catch(() => {});

      if (result === 'ios_hold_fallback') {
        setZoomedPhoto({ photo, index, iosHoldHint: true });
        return;
      }

      setStatusNotice(
        result === 'shared'
          ? `Foto #${index + 1} pronta! Toque em "Salvar Imagem".`
          : `Foto #${index + 1} salva na galeria!`
      );
    } catch {
      setRenderError('Não foi possível salvar a foto agora.');
    }
  };

  const handleDownloadAllPhotos = async () => {
    if (photos.length === 0 || savingAll) return;
    setStatusNotice(null);
    setRenderError(null);
    setSavingAll(true);
    try {
      const result = await saveMultipleConfraPhotosToGallery(
        photos.map((p, idx) => ({
          dataUrl: p.framedUrl,
          filenameBase: `confra_fire_2026_foto_${idx + 1}`,
        }))
      );
      if (result === 'cancelled') return;

      api.recordConfraPhotoDownloadClick('design3').catch(() => {});

      if (result === 'ios_hold_fallback') {
        setZoomedPhoto({ photo: photos[0], index: 0, iosHoldHint: true });
        return;
      }

      setStatusNotice(
        result === 'shared'
          ? `${photos.length} fotos prontas! Toque em "Salvar Imagens".`
          : `${photos.length} fotos salvas na galeria!`
      );
    } catch {
      setRenderError('Não foi possível baixar todas de uma vez. Baixe uma por uma.');
    } finally {
      setSavingAll(false);
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => {
      const next = prev.filter((p) => p.id !== id);
      photosRef.current = next;
      return next;
    });
    if (zoomedPhoto?.photo.id === id) {
      setZoomedPhoto(null);
    }
  };

  // ======================================================
  // LOJA FIRE VIEW
  // ======================================================
  if (pageMode === 'loja') {
    return (
      <PublicLojaFirePage
        onBackToBooth={backToBoothPage}
        boothPhotos={photos}
      />
    );
  }

  // ======================================================
  // LOADING STATE
  // ======================================================
  if (loading) {
    return (
      <div
        className="min-h-screen min-h-[100dvh] bg-[#090705] text-[#F7F3EA] flex flex-col items-center justify-center p-6"
        style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
      >
        <Camera className="w-7 h-7 text-amber-300 mb-3" />
        <p className="text-sm font-medium text-stone-300">Carregando...</p>
      </div>
    );
  }

  // ======================================================
  // PAUSED / CLOSED STATES
  // ======================================================
  if (eventState.status === 'pausado' || eventState.status === 'encerrado') {
    const isPaused = eventState.status === 'pausado';
    return (
      <div
        className="min-h-screen min-h-[100dvh] bg-[#090705] text-[#F7F3EA] py-10 px-4 flex flex-col items-center justify-center"
        style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
      >
        <div className="w-full max-w-md bg-[#14110E] border border-amber-200/20 rounded-2xl p-7 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-400/10 text-amber-300 flex items-center justify-center">
            {isPaused ? <Clock className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <h1
            className="text-xl font-extrabold text-[#F7F3EA]"
            style={{ fontFamily: '"Outfit", sans-serif' }}
          >
            {isPaused ? 'Cabine pausada' : 'Cabine encerrada'}
          </h1>
          <p className="text-sm text-stone-300 leading-relaxed">
            {isPaused ? eventState.pausedMessage : eventState.closedMessage}
          </p>
          <button
            type="button"
            onClick={openLojaPage}
            className="w-full min-h-[46px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>LOJA FIRE</span>
          </button>
        </div>
      </div>
    );
  }

  const remainingSlots = MAX_BOOTH_PHOTOS - photos.length;

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#090705] text-[#F7F3EA] flex flex-col"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileInputChange}
        className="sr-only"
      />
      <input
        ref={mobileCameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleFileInputChange}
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

      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 bg-[#090705]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <span
            className="text-base font-extrabold tracking-tight text-[#F7F3EA] whitespace-nowrap shrink-0"
            style={{ fontFamily: '"Outfit", sans-serif' }}
          >
            CONFRA FIRE
          </span>

          <nav className="flex items-center gap-4 sm:gap-5 text-xs sm:text-sm font-semibold text-stone-300">
            <button
              type="button"
              onClick={openGaleriaPage}
              className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Galeria 2026
            </button>
            <span className="text-xs font-mono tabular-nums text-stone-500 whitespace-nowrap hidden sm:inline">
              {photos.length}/{MAX_BOOTH_PHOTOS} fotos
            </span>
          </nav>

          <button
            type="button"
            onClick={openLojaPage}
            className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 stroke-[2.3]" />
            <span>LOJA FIRE</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-[max(3rem,env(safe-area-inset-bottom))] space-y-8">
        {/* Clean Capture Hero */}
        <section className="grid grid-cols-1 md:grid-cols-[1.1fr_0.9fr] gap-6 items-center">
          <div className="space-y-5">
            <div className="space-y-2">
              <h1
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F7F3EA] text-balance"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                Cabine de Fotos
              </h1>
              <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
                Tire ou escolha até 7 fotos e baixe na sua galeria com a moldura do Confra Fire.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={remainingSlots <= 0 || processingCount > 0}
                onClick={handleOpenCamera}
                className="min-h-[52px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#090705] font-extrabold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <Camera className="w-5 h-5 stroke-[2.2]" />
                <span>Tirar Foto</span>
              </button>

              <button
                type="button"
                disabled={remainingSlots <= 0 || processingCount > 0}
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[52px] px-5 rounded-xl bg-[#14110E] hover:bg-white/10 disabled:opacity-45 border border-white/15 text-[#F7F3EA] font-bold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <Upload className="w-5 h-5 text-amber-300 stroke-[2.2]" />
                <span>Escolher da Galeria</span>
              </button>
            </div>

            {remainingSlots === 0 && (
              <p className="text-xs text-amber-300">
                Limite de 7 fotos atingido. Remova alguma foto abaixo para trocar.
              </p>
            )}
          </div>

          {/* Official Frame Preview */}
          <div className="flex justify-center">
            <div className="w-full max-w-[250px] aspect-[4/5] rounded-2xl overflow-hidden border border-amber-300/25 bg-[#14110E] relative">
              <img
                src={photos.length > 0 ? photos[photos.length - 1].framedUrl : confraMoldePreview}
                alt="Moldura Confra Fire 2026"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {photos.length === 0 && (
                <div className="absolute inset-x-[16%] top-[21%] bottom-[29%] flex items-center justify-center text-center px-3 pointer-events-none">
                  <span className="text-xs font-semibold text-stone-600">
                    Sua foto aqui
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Feedback banners */}
        {renderError && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs sm:text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{renderError}</span>
          </div>
        )}

        {statusNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs sm:text-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{statusNotice}</span>
          </div>
        )}

        {processingCount > 0 && (
          <div className="p-4 rounded-xl bg-[#14110E] border border-amber-300/25 text-center text-sm font-medium text-amber-200">
            Preparando foto ({processingCount})...
          </div>
        )}

        {/* Gallery */}
        {photos.length > 0 && (
          <section ref={gallerySectionRef} className="space-y-4 scroll-mt-20 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2
                className="text-xl font-extrabold text-[#F7F3EA]"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                Suas Fotos ({photos.length}/{MAX_BOOTH_PHOTOS})
              </h2>

              {photos.length > 1 && (
                <button
                  type="button"
                  disabled={savingAll}
                  onClick={handleDownloadAllPhotos}
                  className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] text-xs sm:text-sm font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4 stroke-[2.4]" />
                  <span>{savingAll ? 'Preparando...' : `Baixar Todas (${photos.length})`}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {photos.map((photo, index) => (
                <article
                  key={photo.id}
                  className="rounded-2xl bg-[#14110E] border border-white/10 p-3 flex flex-col gap-3"
                >
                  <div className="relative aspect-[4/5] w-full rounded-xl overflow-hidden bg-[#090705]">
                    <button
                      type="button"
                      onClick={() => setZoomedPhoto({ photo, index, iosHoldHint: false })}
                      className="w-full h-full cursor-zoom-in block"
                      title="Ampliar"
                    >
                      <img
                        src={photo.framedUrl}
                        alt={`Foto ${index + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.id)}
                      className="absolute top-2 right-2 w-9 h-9 rounded-lg bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                      aria-label={`Remover foto ${index + 1}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <span className="pointer-events-none absolute bottom-2 right-2 w-8 h-8 rounded-lg bg-black/70 text-amber-200 flex items-center justify-center">
                      <ZoomIn className="w-4 h-4" />
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadPhoto(photo, index)}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.4]" />
                    <span>Baixar Foto #{index + 1}</span>
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Simple Galeria & Store Links */}
        <section className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={openGaleriaPage}
            className="min-h-[52px] px-5 rounded-xl bg-[#14110E] hover:bg-white/10 border border-white/15 text-[#F7F3EA] font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Images className="w-4 h-4 text-amber-300" />
            <span>Ver GALERIA CONFRA FIRE 2026</span>
          </button>
          <button
            type="button"
            onClick={openLojaPage}
            className="min-h-[52px] px-5 rounded-xl bg-[#14110E] hover:bg-white/10 border border-amber-300/35 text-amber-200 font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Ir para LOJA FIRE</span>
          </button>
        </section>
      </main>

      {/* ======================================================
          LIVE CAMERA CAPTURE MODAL
          ====================================================== */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#14110E] border border-white/15 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-bold text-[#F7F3EA]">
                Câmera ({photos.length}/{MAX_BOOTH_PHOTOS})
              </span>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraModalOpen(false);
                }}
                className="min-h-[40px] min-w-[40px] rounded-lg bg-white/10 hover:bg-white/15 text-stone-200 flex items-center justify-center cursor-pointer"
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
                      onClick={() => mobileCameraInputRef.current?.click()}
                      className="w-full min-h-[44px] px-4 bg-amber-400 text-[#090705] font-bold rounded-xl cursor-pointer"
                    >
                      Câmera do Celular
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCameraModalOpen(false);
                        galleryInputRef.current?.click();
                      }}
                      className="w-full min-h-[44px] px-4 bg-white/10 text-[#F7F3EA] font-bold rounded-xl cursor-pointer"
                    >
                      Escolher da Galeria
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative aspect-[4/5] max-h-[58vh] mx-auto w-full rounded-xl overflow-hidden bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className={`w-full h-full object-cover ${
                        facingMode === 'user' ? 'scale-x-[-1]' : ''
                      }`}
                    />
                    {!cameraReady && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-amber-200">
                        Abrindo câmera...
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      className="min-h-[48px] px-4 bg-white/10 hover:bg-white/15 text-[#F7F3EA] rounded-xl flex items-center justify-center gap-2 text-xs font-bold cursor-pointer"
                    >
                      <SwitchCamera className="w-4 h-4" />
                      <span>Virar</span>
                    </button>

                    <button
                      type="button"
                      disabled={photos.length >= MAX_BOOTH_PHOTOS || !cameraReady}
                      onClick={handleCaptureFrame}
                      className="flex-1 min-h-[48px] px-5 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#090705] font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4 stroke-[2.3]" />
                      <span>Tirar Foto</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================
          FULL VISUALIZATION & DOWNLOAD MODAL (WITH IPHONE PHOTOS SUPPORT)
          ====================================================== */}
      {zoomedPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/88 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomedPhoto(null)}
        >
          <div
            className="w-full max-w-lg bg-[#14110E] border border-white/15 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="font-bold text-sm text-[#F7F3EA]">
                Foto #{zoomedPhoto.index + 1}
              </span>
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                className="min-h-[40px] min-w-[40px] rounded-lg bg-white/10 hover:bg-white/15 text-stone-200 flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {zoomedPhoto.iosHoldHint && (
              <div className="mx-4 mt-4 p-3 rounded-xl bg-amber-400/15 border border-amber-300/35 text-xs text-amber-100 leading-relaxed">
                <strong>No iPhone:</strong> toque e segure a foto abaixo e escolha{' '}
                <strong>“Salvar em Fotos”</strong>.
              </div>
            )}

            <div className="p-4 flex justify-center">
              <img
                src={zoomedPhoto.photo.framedUrl}
                alt={`Foto ${zoomedPhoto.index + 1}`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[64vh] aspect-[4/5] object-contain rounded-xl"
              />
            </div>

            <div className="p-4 pt-0">
              <button
                type="button"
                onClick={() => handleDownloadPhoto(zoomedPhoto.photo, zoomedPhoto.index)}
                className="w-full min-h-[48px] bg-amber-400 hover:bg-amber-300 text-[#090705] font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 stroke-[2.4]" />
                <span>Baixar Foto</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
