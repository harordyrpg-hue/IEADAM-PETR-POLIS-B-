import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Download,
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
    try {
      if (!window.location.hash.includes('loja-fire')) {
        window.location.hash = '#loja-fire';
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const backToBoothPage = () => {
    setPageMode('booth');
    try {
      if (window.location.hash.includes('loja-fire')) {
        window.location.hash = '#fotos';
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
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
        'Não foi possível abrir a câmera pelo navegador. Toque abaixo para usar a câmera do celular ou escolher da galeria.'
      );
    }
  };

  const handleOpenCamera = () => {
    if (photosRef.current.length >= MAX_BOOTH_PHOTOS) {
      setRenderError(`Você já atingiu o limite de ${MAX_BOOTH_PHOTOS} fotos na cabine.`);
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
      setRenderError(`Limite máximo de ${MAX_BOOTH_PHOTOS} fotos atingido.`);
      return;
    }

    const batch = rawUrls.slice(0, remaining);
    if (rawUrls.length > remaining) {
      setRenderError(
        `Foram adicionadas ${remaining} foto(s) para respeitar o limite de ${MAX_BOOTH_PHOTOS} fotos.`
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
    const fileList = e.target.files;
    e.target.value = '';
    if (!fileList || fileList.length === 0) return;

    markBoothStarted();
    const remaining = Math.max(0, MAX_BOOTH_PHOTOS - photosRef.current.length);
    if (remaining === 0) {
      setRenderError(
        `Limite de ${MAX_BOOTH_PHOTOS} fotos atingido. Remova alguma foto para adicionar outra.`
      );
      return;
    }

    const files = Array.from(fileList).slice(0, remaining);
    try {
      const urls = await Promise.all(
        files.map(
          (file) =>
            new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () =>
                typeof reader.result === 'string'
                  ? resolve(reader.result)
                  : reject(new Error('Erro ao ler a imagem.'));
              reader.onerror = () => reject(new Error('Erro ao ler a imagem selecionada.'));
              reader.readAsDataURL(file);
            })
        )
      );
      stopCameraStream();
      setCameraModalOpen(false);
      await addRawPhotosToBooth(urls);
    } catch (err: any) {
      setRenderError(err?.message || 'Erro ao abrir a foto selecionada.');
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
          ? `Foto #${index + 1} pronta! Toque em "Salvar Imagem" para guardar direto no app Fotos.`
          : `Foto #${index + 1} salva em alta qualidade na sua galeria!`
      );
    } catch {
      setRenderError('Não foi possível salvar a foto agora. Tente novamente.');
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
          ? `${photos.length} fotos prontas! Toque em "Salvar Imagens" para guardar direto no app Fotos.`
          : `${photos.length} fotos salvas em alta qualidade na sua galeria!`
      );
    } catch {
      setRenderError('Não foi possível baixar todas as fotos de uma vez. Tente baixar uma por uma.');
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
        <div className="w-12 h-12 rounded-2xl border border-amber-300/30 bg-[#14110E] flex items-center justify-center mb-4">
          <Camera className="w-6 h-6 text-amber-300" />
        </div>
        <p className="text-sm font-semibold text-amber-200 tracking-wide">
          Carregando Cabine de Fotos Confra Fire...
        </p>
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
          <div
            className={`w-14 h-14 mx-auto rounded-2xl border flex items-center justify-center ${
              isPaused
                ? 'bg-amber-400/10 border-amber-400/30 text-amber-300'
                : 'bg-rose-500/10 border-rose-400/30 text-rose-300'
            }`}
          >
            {isPaused ? <Clock className="w-7 h-7" /> : <Lock className="w-7 h-7" />}
          </div>
          <h1
            className="text-xl font-extrabold text-[#F7F3EA]"
            style={{ fontFamily: '"Outfit", sans-serif' }}
          >
            {isPaused ? 'Cabine de fotos pausada' : 'Cabine de fotos encerrada'}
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
            <span>Abrir LOJA FIRE</span>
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
        className="hidden"
      />
      <input
        ref={mobileCameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Single-Row Header (3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-[#090705]/92 backdrop-blur-md border-b border-amber-200/12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <span
            className="text-base sm:text-lg font-extrabold tracking-tight text-[#F7F3EA] whitespace-nowrap shrink-0"
            style={{ fontFamily: '"Outfit", sans-serif' }}
          >
            CONFRA FIRE
          </span>

          <div className="hidden sm:flex items-center gap-3 text-xs text-stone-400 whitespace-nowrap">
            <span>Edição 2026</span>
            <span aria-hidden="true">·</span>
            <span>Geração Fire</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-amber-300 font-semibold">
              {photos.length}/{MAX_BOOTH_PHOTOS} fotos
            </span>
          </div>

          <button
            type="button"
            onClick={openLojaPage}
            className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 stroke-[2.3]" />
            <span>LOJA FIRE</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-[max(3.5rem,env(safe-area-inset-bottom))] space-y-8">
        {/* Hero / Capture Controls */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-6 lg:gap-8 items-stretch">
          {/* Left: Action Panel */}
          <div className="rounded-2xl bg-[#14110E] border border-amber-200/15 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="text-xs font-medium text-amber-300/85">
                IEADAM Petrópolis B · Moldura Oficial #SomosFire
              </div>
              <h1
                className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F7F3EA] text-balance leading-[1.12]"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                Cabine de Fotos Geração Fire
              </h1>
              <p className="text-sm sm:text-base text-stone-300 leading-relaxed max-w-xl">
                Tire ou escolha até <strong className="text-amber-300">7 fotos</strong> na moldura oficial Edição 2026 e salve como foto normal em alta qualidade na galeria do seu celular.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-stone-400 border-b border-white/10 pb-3">
                <span>Suas fotos nesta sessão</span>
                <span className="font-mono tabular-nums font-bold text-amber-300">
                  {photos.length} de {MAX_BOOTH_PHOTOS}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={remainingSlots <= 0 || processingCount > 0}
                  onClick={handleOpenCamera}
                  className="min-h-[52px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#090705] font-extrabold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Camera className="w-5 h-5 stroke-[2.2]" />
                  <span>{photos.length > 0 ? 'Tirar Mais Fotos' : 'Tirar Foto Agora'}</span>
                </button>

                <button
                  type="button"
                  disabled={remainingSlots <= 0 || processingCount > 0}
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[52px] px-5 rounded-xl bg-[#1B1712] hover:bg-white/10 disabled:opacity-45 border border-amber-200/20 text-[#F7F3EA] font-bold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Upload className="w-5 h-5 text-amber-300 stroke-[2.2]" />
                  <span>Escolher da Galeria</span>
                </button>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-stone-400">
                  {remainingSlots > 0
                    ? `Você ainda pode adicionar ${remainingSlots} foto(s).`
                    : 'Limite de 7 fotos atingido. Remova alguma para trocar.'}
                </span>
                <button
                  type="button"
                  onClick={openLojaPage}
                  className="min-h-[40px] px-3.5 rounded-xl border border-amber-300/35 text-amber-200 hover:bg-amber-400/10 text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Ir para LOJA FIRE</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Frame Preview */}
          <div className="rounded-2xl bg-[#14110E] border border-amber-200/15 p-5 flex flex-col items-center justify-center gap-3">
            <div className="w-full max-w-[260px] aspect-[4/5] rounded-xl overflow-hidden border border-amber-300/25 bg-[#090705] relative">
              <img
                src={photos.length > 0 ? photos[photos.length - 1].framedUrl : confraMoldePreview}
                alt="Molde oficial Geração Fire Edição 2026"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              {photos.length === 0 && (
                <div className="absolute inset-x-[16%] top-[21%] bottom-[29%] flex items-center justify-center text-center px-3 pointer-events-none">
                  <span className="text-xs font-semibold text-stone-600">
                    Sua foto aparecerá aqui
                  </span>
                </div>
              )}
            </div>
            <div className="text-xs text-stone-400 text-center">
              {photos.length > 0
                ? `Prévia da última foto (#${photos.length}) · Alta qualidade`
                : 'Moldura oficial única · Edição 2026 (#SomosFire)'}
            </div>
          </div>
        </section>

        {/* Notices & Errors */}
        {renderError && (
          <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs sm:text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{renderError}</span>
          </div>
        )}

        {statusNotice && (
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs sm:text-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{statusNotice}</span>
          </div>
        )}

        {processingCount > 0 && (
          <div className="p-5 rounded-2xl bg-[#14110E] border border-amber-300/25 text-center text-sm font-semibold text-amber-200">
            Aplicando moldura Geração Fire em alta qualidade ({processingCount} restante)...
          </div>
        )}

        {/* ======================================================
            VISUALIZATION PAGE / GALLERY (UP TO 7 PHOTOS)
            ====================================================== */}
        {photos.length > 0 && (
          <section ref={gallerySectionRef} className="space-y-5 scroll-mt-20">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <h2
                  className="text-xl sm:text-2xl font-extrabold text-[#F7F3EA]"
                  style={{ fontFamily: '"Outfit", sans-serif' }}
                >
                  Visualização das suas Fotos
                </h2>
                <p className="text-xs sm:text-sm text-stone-400 mt-0.5">
                  Toque em Baixar Foto para salvar como imagem normal em alta qualidade na galeria.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono tabular-nums font-bold text-amber-300">
                  {photos.length} / {MAX_BOOTH_PHOTOS}
                </span>
                {photos.length > 1 && (
                  <button
                    type="button"
                    disabled={savingAll}
                    onClick={handleDownloadAllPhotos}
                    className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 stroke-[2.4]" />
                    <span>{savingAll ? 'Preparando...' : `Baixar Todas (${photos.length})`}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {photos.map((photo, index) => (
                <article
                  key={photo.id}
                  className="rounded-2xl bg-[#14110E] border border-amber-200/15 p-4 flex flex-col gap-3.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono tabular-nums font-bold text-amber-300">
                      Foto #{index + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(photo.id)}
                      className="min-h-[36px] px-2.5 rounded-lg text-stone-400 hover:text-rose-300 hover:bg-rose-500/10 flex items-center gap-1 transition-colors cursor-pointer"
                      aria-label={`Remover foto ${index + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remover</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setZoomedPhoto({ photo, index, iosHoldHint: false })}
                    className="relative aspect-[4/5] w-full rounded-xl overflow-hidden border border-white/10 bg-[#090705] cursor-zoom-in group"
                    title="Toque para ampliar"
                  >
                    <img
                      src={photo.framedUrl}
                      alt={`Foto ${index + 1} Confra Fire Edição 2026`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <span className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-lg bg-black/70 text-amber-200 flex items-center justify-center">
                      <ZoomIn className="w-4 h-4" />
                    </span>
                  </button>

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

        {/* Store Banner at Bottom */}
        <section className="rounded-2xl bg-[#14110E] border border-amber-300/25 p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-amber-300">
              Loja Fire · Caixa de Polaroid &amp; Quadro Decorativo
            </div>
            <h2
              className="text-lg sm:text-xl font-bold text-[#F7F3EA]"
              style={{ fontFamily: '"Outfit", sans-serif' }}
            >
              {photos.length > 0
                ? `Encomende suas ${photos.length} foto(s) em Polaroid ou Quadro na Loja Fire`
                : 'Quer encomendar suas fotos em Polaroid ou Quadro na parede?'}
            </h2>
            <p className="text-xs sm:text-sm text-stone-300">
              Entrega no dia 15/12 às 19:30 (terça-feira) na igreja. A partir de R$ 10,00 · Recomendado por R$ 20,00.
            </p>
          </div>
          <button
            type="button"
            onClick={openLojaPage}
            className="w-full sm:w-auto min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 stroke-[2.3]" />
            <span>Abrir LOJA FIRE</span>
          </button>
        </section>
      </main>

      {/* ======================================================
          LIVE CAMERA CAPTURE MODAL
          ====================================================== */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#14110E] border border-amber-200/25 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-300" />
                <span className="text-sm font-bold text-[#F7F3EA]">
                  Câmera ({photos.length}/{MAX_BOOTH_PHOTOS} fotos)
                </span>
              </div>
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
                <div className="p-4 bg-amber-400/10 border border-amber-300/30 rounded-xl text-xs text-amber-100 space-y-3 text-center">
                  <p className="leading-relaxed">{cameraError}</p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => mobileCameraInputRef.current?.click()}
                      className="w-full min-h-[44px] px-4 bg-amber-400 text-[#090705] font-bold rounded-xl cursor-pointer"
                    >
                      Usar Câmera do Celular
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
                  <div className="relative aspect-[4/5] max-h-[58vh] mx-auto w-full rounded-xl overflow-hidden bg-black border border-white/15">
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
                      <span>Tirar Foto ({photos.length + 1}/{MAX_BOOTH_PHOTOS})</span>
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
            className="w-full max-w-lg bg-[#14110E] border border-amber-200/25 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10">
              <span className="font-bold text-sm text-[#F7F3EA] truncate">
                Foto #{zoomedPhoto.index + 1} · Confra Fire 2026
              </span>
              <button
                type="button"
                onClick={() => setZoomedPhoto(null)}
                className="min-h-[40px] min-w-[40px] rounded-lg bg-white/10 hover:bg-white/15 text-stone-200 flex items-center justify-center cursor-pointer"
                aria-label="Fechar visualização"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {zoomedPhoto.iosHoldHint && (
              <div className="mx-4 mt-4 p-3 rounded-xl bg-amber-400/15 border border-amber-300/35 text-xs text-amber-100 leading-relaxed">
                <strong>No iPhone:</strong> toque e segure a foto abaixo por 1 segundo e escolha{' '}
                <strong>“Salvar em Fotos”</strong> para ir direto para sua galeria (não para Arquivos).
              </div>
            )}

            <div className="p-4 flex justify-center">
              <img
                src={zoomedPhoto.photo.framedUrl}
                alt={`Foto ${zoomedPhoto.index + 1} Confra Fire 2026`}
                referrerPolicy="no-referrer"
                className="w-full max-h-[64vh] aspect-[4/5] object-contain rounded-xl border border-white/10"
              />
            </div>

            <div className="p-4 pt-0 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadPhoto(zoomedPhoto.photo, zoomedPhoto.index)}
                className="flex-1 min-h-[48px] bg-amber-400 hover:bg-amber-300 text-[#090705] font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 stroke-[2.4]" />
                <span>Baixar Foto em Alta Qualidade</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
