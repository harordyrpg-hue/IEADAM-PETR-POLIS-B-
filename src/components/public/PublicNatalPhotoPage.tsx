import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  Loader2,
  Scissors,
  ShoppingBag,
  SwitchCamera,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  buildNatalPhotoFile,
  DEFAULT_NATAL_TRANSFORM,
  drawNatalPolaroidPreview,
  NATAL_DESIGNS,
  NATAL_FORMAT_DIMENSIONS,
  NatalPhotoDesignId,
  NatalPhotoFormat,
  NatalPhotoTransform,
  preloadNatalAssets,
  renderNatalModelPreviewDataUrl,
  renderNatalPhotoHighRes,
} from '../../utils/natalPhotoRenderer.js';
import {
  isAppleMobileDevice,
  loadImageElement,
  savePreparedImageFiles,
} from '../../utils/confraPhotoRenderer.js';
import { NatalPhotoEditorModal } from './NatalPhotoEditorModal.js';
import {
  MidiaFireBoothPhoto,
  saveBoothPhotosForStore,
} from '../../utils/midiaFireBridge.js';
import { navigateToPublicRoute } from '../../utils/publicUrl.js';

type BoothStep = 'capture' | 'preview';

const MAX_BOOTH_PHOTOS = 8;
const LIMIT_NOTICE_TEXT = 'Você atingiu o limite de 8 fotos.';

interface SavedNatalSnapshot {
  id: string;
  design: NatalPhotoDesignId;
  format: NatalPhotoFormat;
  previewDataUrl: string;
  sourceUrl: string;
  transform: NatalPhotoTransform;
}

export const PublicNatalPhotoPage: React.FC = () => {
  const [step, setStep] = useState<BoothStep>('capture');
  const [selectedDesign, setSelectedDesign] = useState<NatalPhotoDesignId>('noite_santa');
  const [selectedFormat, setSelectedFormat] = useState<NatalPhotoFormat>('post');
  const [photoSrc, setPhotoSrc] = useState<string | null>(null);
  const [loadedUserImg, setLoadedUserImg] = useState<HTMLImageElement | null>(null);
  const [transform, setTransform] = useState<NatalPhotoTransform>(DEFAULT_NATAL_TRANSFORM);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);

  // Sample model previews shown cleanly on the initial capture step
  const [samplePreviews, setSamplePreviews] = useState<
    Partial<Record<NatalPhotoDesignId, string>>
  >({});

  const [renderingDownload, setRenderingDownload] = useState<boolean>(false);
  const [savingToList, setSavingToList] = useState<boolean>(false);
  const [openingStore, setOpeningStore] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [iosHoldModal, setIosHoldModal] = useState<{
    dataUrl: string;
    file: File;
    label: string;
  } | null>(null);
  const [savedSnapshots, setSavedSnapshots] = useState<SavedNatalSnapshot[]>([]);
  const [preparingFormats, setPreparingFormats] = useState<boolean>(false);

  const readyExportsRef = useRef<
    Partial<Record<NatalPhotoFormat, { key: string; dataUrl: string; file: File }>>
  >({});

  // Live camera modal state
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [useTimer, setUseTimer] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    void preloadNatalAssets();

    // Render clean "Sua foto aqui" model preview cards for the landing step
    (async () => {
      try {
        const [noite, manjedoura, feliz] = await Promise.all([
          renderNatalModelPreviewDataUrl('noite_santa', 720),
          renderNatalModelPreviewDataUrl('manjedoura_dourada', 720),
          renderNatalModelPreviewDataUrl('feliz_natal', 720),
        ]);
        if (active) {
          setSamplePreviews({
            noite_santa: noite,
            manjedoura_dourada: manjedoura,
            feliz_natal: feliz,
          });
        }
      } catch {}
    })();

    return () => {
      active = false;
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      objectUrlsRef.current.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      });
    };
  }, []);

  useEffect(() => {
    if (!photoSrc) {
      setLoadedUserImg(null);
      return;
    }
    let active = true;
    loadImageElement(photoSrc)
      .then((img) => {
        if (active) setLoadedUserImg(img);
      })
      .catch(() => {
        if (active) {
          setNotice({ type: 'err', text: 'Não foi possível carregar essa foto. Tente outra.' });
        }
      });
    return () => {
      active = false;
    };
  }, [photoSrc]);

  // Draw finished Polaroid cleanly on the preview screen (updates for both Post & Story)
  useEffect(() => {
    if (step !== 'preview' || !loadedUserImg) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const raf = window.requestAnimationFrame(() => {
      void drawNatalPolaroidPreview(
        canvas,
        loadedUserImg,
        selectedDesign,
        transform,
        false,
        selectedFormat
      );
    });
    return () => window.cancelAnimationFrame(raf);
  }, [step, loadedUserImg, selectedDesign, transform, selectedFormat]);

  // Pre-render BOTH Post and Story high-res JPEG Files in the background so iPhone Safari
  // can invoke navigator.share({ files }) SYNCHRONOUSLY inside the user's tap gesture.
  const currentExportKey = `${photoSrc || ''}|${selectedDesign}|${JSON.stringify(transform)}`;
  useEffect(() => {
    if (step !== 'preview' || !photoSrc || !loadedUserImg) return;
    let cancelled = false;
    readyExportsRef.current = {};
    setPreparingFormats(true);

    (async () => {
      try {
        const order: NatalPhotoFormat[] =
          selectedFormat === 'story' ? ['story', 'post'] : ['post', 'story'];
        for (const fmt of order) {
          if (cancelled) return;
          const spec = NATAL_FORMAT_DIMENSIONS[fmt];
          const dataUrl = await renderNatalPhotoHighRes(
            photoSrc,
            selectedDesign,
            transform,
            spec.exportWidth,
            fmt
          );
          if (cancelled) return;
          const file = await buildNatalPhotoFile(
            dataUrl,
            `natal_ieadam_petropolis_b_2026_${selectedDesign}_${fmt}`
          );
          if (cancelled) return;
          readyExportsRef.current[fmt] = { key: currentExportKey, dataUrl, file };
        }
      } catch {
        // Fallback rendering happens on click if background pre-render fails
      } finally {
        if (!cancelled) setPreparingFormats(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [step, photoSrc, loadedUserImg, selectedDesign, transform, selectedFormat, currentExportKey]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3800);
    return () => window.clearTimeout(t);
  }, [notice]);

  const stopCamera = useCallback(() => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setCountdown(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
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
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = useCallback(
    async (mode: 'user' | 'environment') => {
      stopCamera();
      setCameraError(null);
      setCameraReady(false);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraOpen(false);
        nativeCameraInputRef.current?.click();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1440 },
          },
          audio: false,
        });
        streamRef.current = stream;
        const vid = videoRef.current;
        if (vid) {
          vid.srcObject = stream;
          vid.setAttribute('playsinline', 'true');
          const markReady = () => {
            if (vid.videoWidth > 0) setCameraReady(true);
          };
          vid.onloadedmetadata = markReady;
          vid.oncanplay = markReady;
          await vid.play().catch(() => {});
          markReady();
        }
      } catch {
        setCameraError(
          'Não foi possível acessar a câmera. Você pode usar a câmera do celular ou enviar uma foto da galeria.'
        );
      }
    },
    [stopCamera]
  );

  const handleOpenCamera = () => {
    if (savedSnapshots.length >= MAX_BOOTH_PHOTOS) {
      setNotice({ type: 'err', text: LIMIT_NOTICE_TEXT });
      return;
    }
    setCameraOpen(true);
    window.setTimeout(() => {
      void startCamera(facingMode);
    }, 60);
  };

  const enterPreviewWithPhoto = (src: string) => {
    stopCamera();
    setCameraOpen(false);
    setPhotoSrc(src);
    setTransform(DEFAULT_NATAL_TRANSFORM);
    setStep('preview');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const captureVideoFrame = useCallback(() => {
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
    enterPreviewWithPhoto(canvas.toDataURL('image/jpeg', 0.95));
  }, [facingMode, stopCamera]);

  const handleShutterClick = () => {
    if (!cameraReady || countdown !== null) return;
    if (!useTimer) {
      captureVideoFrame();
      return;
    }
    let remaining = 3;
    setCountdown(remaining);
    timerIntervalRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (timerIntervalRef.current) {
          window.clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        setCountdown(null);
        captureVideoFrame();
      } else {
        setCountdown(remaining);
      }
    }, 900);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (step === 'capture' && savedSnapshots.length >= MAX_BOOTH_PHOTOS) {
      setNotice({ type: 'err', text: LIMIT_NOTICE_TEXT });
      return;
    }

    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    enterPreviewWithPhoto(url);
  };

  const handleDownloadFormat = (targetFormat: NatalPhotoFormat) => {
    if (!photoSrc || renderingDownload) return;
    setNotice(null);
    setIosHoldModal(null);

    const spec = NATAL_FORMAT_DIMENSIONS[targetFormat];
    const cached = readyExportsRef.current[targetFormat];

    // FAST PATH: Pre-rendered JPEG File is ready — call savePreparedImageFiles SYNCHRONOUSLY
    // so iPhone Safari preserves the tap gesture and opens "Salvar Imagem" straight to Fotos!
    if (cached && cached.key === currentExportKey) {
      void savePreparedImageFiles([cached.file]).then((result) => {
        if (result === 'cancelled') return;
        if (result === 'ios_hold_fallback') {
          setIosHoldModal({ dataUrl: cached.dataUrl, file: cached.file, label: spec.label });
          return;
        }
        setNotice({
          type: 'ok',
          text:
            result === 'shared'
              ? `${spec.label} pronto! Toque em “Salvar Imagem” para guardar em Fotos.`
              : `${spec.label} salvo em imagem!`,
        });
      });
      return;
    }

    // Fallback when tapped before background pre-render finishes
    setRenderingDownload(true);
    void (async () => {
      try {
        const highRes = await renderNatalPhotoHighRes(
          photoSrc,
          selectedDesign,
          transform,
          spec.exportWidth,
          targetFormat
        );
        const file = await buildNatalPhotoFile(
          highRes,
          `natal_ieadam_petropolis_b_2026_${selectedDesign}_${targetFormat}`
        );
        readyExportsRef.current[targetFormat] = { key: currentExportKey, dataUrl: highRes, file };

        // On iPhone, after async awaits the user gesture has expired — show the image modal
        // with a fresh-tap "Salvar em Fotos" button (never triggers <a download> / Arquivos!).
        if (isAppleMobileDevice()) {
          setIosHoldModal({ dataUrl: highRes, file, label: spec.label });
          return;
        }

        const result = await savePreparedImageFiles([file]);
        if (result !== 'cancelled') {
          setNotice({ type: 'ok', text: `${spec.label} salvo em imagem!` });
        }
      } catch {
        setNotice({ type: 'err', text: 'Não foi possível preparar a imagem agora.' });
      } finally {
        setRenderingDownload(false);
      }
    })();
  };

  const saveCurrentPhotoSnapshot = async (): Promise<boolean> => {
    if (!photoSrc) return false;
    const transformJson = JSON.stringify(transform);
    const alreadySaved = savedSnapshots.some(
      (s) =>
        s.sourceUrl === photoSrc &&
        s.design === selectedDesign &&
        s.format === selectedFormat &&
        JSON.stringify(s.transform) === transformJson
    );
    if (alreadySaved) return true;

    if (savedSnapshots.length >= MAX_BOOTH_PHOTOS) {
      setNotice({ type: 'err', text: LIMIT_NOTICE_TEXT });
      return false;
    }

    const previewDataUrl = await renderNatalPhotoHighRes(
      photoSrc,
      selectedDesign,
      transform,
      720,
      selectedFormat
    );
    const snap: SavedNatalSnapshot = {
      id: `natal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      design: selectedDesign,
      format: selectedFormat,
      previewDataUrl,
      sourceUrl: photoSrc,
      transform: { ...transform },
    };
    setSavedSnapshots((prev) =>
      prev.length >= MAX_BOOTH_PHOTOS ? prev : [snap, ...prev].slice(0, MAX_BOOTH_PHOTOS)
    );
    return true;
  };

  const handleSaveToSessionList = async () => {
    if (!photoSrc || savingToList) return;
    setSavingToList(true);
    try {
      const saved = await saveCurrentPhotoSnapshot();
      if (saved) {
        setNotice({ type: 'ok', text: 'Salva na lista de fotos abaixo.' });
      }
    } catch {
      setNotice({ type: 'err', text: 'Não foi possível salvar agora.' });
    } finally {
      setSavingToList(false);
    }
  };

  const handleTakeMorePhotos = async () => {
    if (!photoSrc || savingToList) return;
    if (savedSnapshots.length >= MAX_BOOTH_PHOTOS) {
      setNotice({ type: 'err', text: LIMIT_NOTICE_TEXT });
      return;
    }
    setSavingToList(true);
    try {
      const transformJson = JSON.stringify(transform);
      const alreadySaved = savedSnapshots.some(
        (s) =>
          s.sourceUrl === photoSrc &&
          s.design === selectedDesign &&
          s.format === selectedFormat &&
          JSON.stringify(s.transform) === transformJson
      );
      const nextCount = alreadySaved ? savedSnapshots.length : savedSnapshots.length + 1;
      await saveCurrentPhotoSnapshot();
      if (nextCount >= MAX_BOOTH_PHOTOS) {
        setNotice({ type: 'err', text: LIMIT_NOTICE_TEXT });
        return;
      }
      setCameraOpen(true);
      window.setTimeout(() => {
        void startCamera(facingMode);
      }, 60);
    } catch {
      setNotice({ type: 'err', text: 'Não foi possível preparar a próxima foto.' });
    } finally {
      setSavingToList(false);
    }
  };

  const handleDownloadSnapshot = async (snap: SavedNatalSnapshot) => {
    const spec = NATAL_FORMAT_DIMENSIONS[snap.format];
    setRenderingDownload(true);
    try {
      const highRes = await renderNatalPhotoHighRes(
        snap.sourceUrl,
        snap.design,
        snap.transform,
        spec.exportWidth,
        snap.format
      );
      const file = await buildNatalPhotoFile(
        highRes,
        `natal_ieadam_petropolis_b_2026_${snap.design}_${snap.format}`
      );
      if (isAppleMobileDevice()) {
        setIosHoldModal({ dataUrl: highRes, file, label: spec.label });
        return;
      }
      const res = await savePreparedImageFiles([file]);
      if (res !== 'cancelled') {
        setNotice({ type: 'ok', text: `${spec.label} salvo em imagem!` });
      }
    } catch {
      setNotice({ type: 'err', text: 'Erro ao preparar esta imagem.' });
    } finally {
      setRenderingDownload(false);
    }
  };

  const handleGoToStore = async () => {
    if (!photoSrc || openingStore) return;
    setOpeningStore(true);
    try {
      const currentId = `booth_curr_${selectedDesign}_${selectedFormat}`;
      const cached = readyExportsRef.current[selectedFormat];
      const currentDataUrl =
        cached && cached.key === currentExportKey
          ? cached.dataUrl
          : await renderNatalPhotoHighRes(
              photoSrc,
              selectedDesign,
              transform,
              1200,
              selectedFormat
            );

      const transformJson = JSON.stringify(transform);
      const duplicateSnap = savedSnapshots.find(
        (s) =>
          s.sourceUrl === photoSrc &&
          s.design === selectedDesign &&
          s.format === selectedFormat &&
          JSON.stringify(s.transform) === transformJson
      );

      const items: MidiaFireBoothPhoto[] = [
        {
          id: currentId,
          label: NATAL_DESIGNS[selectedDesign].name,
          source: selectedFormat === 'story' ? 'cabine_story' : 'cabine_post',
          designName: NATAL_DESIGNS[selectedDesign].name,
          dataUrl: currentDataUrl,
          createdAt: Date.now(),
        },
        ...savedSnapshots
          .filter((snap) => snap.id !== duplicateSnap?.id)
          .map((snap) => ({
            id: snap.id,
            label: NATAL_DESIGNS[snap.design].name,
            source: (snap.format === 'story' ? 'cabine_story' : 'cabine_post') as
              | 'cabine_story'
              | 'cabine_post',
            designName: NATAL_DESIGNS[snap.design].name,
            dataUrl: snap.previewDataUrl,
            createdAt: Date.now(),
          })),
      ];

      saveBoothPhotosForStore(items, [currentId]);
      navigateToPublicRoute('loja-midia-fire');
    } catch {
      setNotice({ type: 'err', text: 'Não foi possível abrir a loja com esta foto agora.' });
    } finally {
      setOpeningStore(false);
    }
  };

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#080B13] text-[#F7F3EA] flex flex-col overflow-x-hidden"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="sr-only"
      />
      <input
        ref={nativeCameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleFileSelected}
        className="sr-only"
      />

      {/* Minimal Header */}
      <header className="sticky top-0 z-30 bg-[#080B13]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          {step === 'preview' ? (
            <button
              type="button"
              onClick={() => setStep('capture')}
              className="min-h-[40px] px-2 -ml-2 rounded-xl text-sm font-semibold text-stone-300 hover:text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>Nova Foto</span>
            </button>
          ) : (
            <span
              className="text-sm sm:text-base font-bold tracking-wide text-[#F7F3EA] whitespace-nowrap"
              style={{ fontFamily: '"Cinzel", Georgia, serif' }}
            >
              Natal IEADAM 2026
            </span>
          )}

          {step === 'preview' ? (
            <span
              className="hidden sm:inline text-xs font-semibold text-amber-300/90 whitespace-nowrap"
              style={{ fontFamily: '"Cinzel", Georgia, serif' }}
            >
              Prévia da Polaroid
            </span>
          ) : (
            <span className="hidden sm:inline text-xs text-stone-400 whitespace-nowrap">
              Petrópolis B
            </span>
          )}

          {step === 'preview' ? (
            <button
              type="button"
              onClick={() => setIsEditorOpen(true)}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Scissors className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Editar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenCamera}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080B13] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-4 h-4 stroke-[2.3] shrink-0" />
              <span>Tirar Foto</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-10 flex flex-col">
        {/* Feedback Notice */}
        {notice && (
          <div
            className={`sticky top-16 z-40 mb-5 p-3 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2.5 shadow-lg backdrop-blur-md ${
              notice.type === 'ok'
                ? 'bg-[#0C261F]/95 border-emerald-500/35 text-emerald-100'
                : 'bg-[#2A1016]/95 border-rose-500/35 text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Fechar aviso"
              className="p-1 opacity-75 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ============================================================
            STEP 1: CLEAN CAPTURE / MODEL PICKER (No Editor Clutter!)
            ============================================================ */}
        {step === 'capture' && (
          <div className="flex-1 flex flex-col items-center justify-center space-y-8 sm:space-y-10">
            <div className="text-center max-w-xl space-y-2.5">
              <div className="text-xs font-medium text-amber-300/90">
                Cabine de Fotos · IEADAM Petrópolis B · 2026
              </div>
              <h1
                className="text-3xl sm:text-5xl font-bold tracking-tight text-[#F7F3EA] text-balance leading-[1.1]"
                style={{ fontFamily: '"Cinzel", Georgia, serif' }}
              >
                NATAL 2026
              </h1>
              <p className="text-sm sm:text-base text-stone-400 leading-relaxed">
                Escolha o modelo de Polaroid abaixo e tire ou envie sua foto. Depois você pode visualizar, editar e baixar.
              </p>
            </div>

            {/* 3 Clean Polaroid Model Previews */}
            <div className="w-full max-w-4xl grid grid-cols-1 min-[480px]:grid-cols-3 gap-3.5 sm:gap-5">
              {(['noite_santa', 'manjedoura_dourada', 'feliz_natal'] as NatalPhotoDesignId[]).map(
                (id) => {
                  const meta = NATAL_DESIGNS[id];
                  const active = selectedDesign === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedDesign(id)}
                      className={`group rounded-2xl overflow-hidden border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-amber-400 ring-2 ring-amber-400/40 bg-[#121829]'
                          : 'border-white/10 hover:border-white/25 bg-[#0E1320]'
                      }`}
                    >
                      <div className="aspect-[4/5] w-full overflow-hidden bg-black">
                        <img
                          src={samplePreviews[id] || meta.bgSrc}
                          alt={`Modelo ${meta.name}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>
                      <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[#F7F3EA] truncate">
                            {meta.name}
                          </div>
                          {meta.subtitle && (
                            <div className="text-[11px] text-stone-400 truncate">
                              {meta.subtitle}
                            </div>
                          )}
                        </div>
                        {active && (
                          <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                }
              )}
            </div>

            {/* Primary Actions: Camera or Upload */}
            <div className="w-full max-w-md flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleOpenCamera}
                className="flex-1 min-h-[52px] px-6 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#080B13] font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Camera className="w-5 h-5 stroke-[2.3] shrink-0" />
                <span>Tirar Foto</span>
              </button>

              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="flex-1 min-h-[52px] px-6 rounded-2xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/15 text-[#F7F3EA] font-semibold text-sm sm:text-base flex items-center justify-center gap-2.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Upload className="w-5 h-5 text-amber-300 shrink-0" />
                <span>Enviar Foto</span>
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            STEP 2: CLEAN VISUALIZATION SCREEN (Download or Edit!)
            ============================================================ */}
        {step === 'preview' && photoSrc && (
          <div className="flex-1 flex flex-col items-center justify-center space-y-4 sm:space-y-5">
            {/* Switch between Model & Output Format */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0F1422] border border-white/10">
                {(['noite_santa', 'manjedoura_dourada', 'feliz_natal'] as NatalPhotoDesignId[]).map(
                  (id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedDesign(id)}
                      className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        selectedDesign === id
                          ? 'bg-amber-400 text-[#080B13] font-bold'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      {NATAL_DESIGNS[id].name}
                    </button>
                  )
                )}
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0F1422] border border-white/10">
                {(['post', 'story'] as NatalPhotoFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setSelectedFormat(fmt)}
                    className={`px-3.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      selectedFormat === fmt
                        ? 'bg-white/15 text-amber-200 font-bold'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    {NATAL_FORMAT_DIMENSIONS[fmt].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Unobstructed Finished Polaroid */}
            <div
              className={`rounded-2xl overflow-hidden bg-[#0E1320] border border-white/10 shadow-2xl transition-all ${
                selectedFormat === 'story' ? 'w-full max-w-[330px]' : 'w-full max-w-[440px]'
              }`}
            >
              <canvas
                ref={previewCanvasRef}
                width={NATAL_FORMAT_DIMENSIONS[selectedFormat].width}
                height={NATAL_FORMAT_DIMENSIONS[selectedFormat].height}
                className="w-full h-auto block"
                aria-label={`Sua Polaroid de Natal — ${NATAL_FORMAT_DIMENSIONS[selectedFormat].label}`}
              />
            </div>

            {/* Clear Primary Choices: Edit + Download Both Formats */}
            <div className="w-full max-w-[460px] space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={renderingDownload}
                  onClick={() => handleDownloadFormat('post')}
                  className="min-h-[48px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#080B13] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {renderingDownload ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 stroke-[2.3] shrink-0" />
                  )}
                  <span>Baixar Post (Feed)</span>
                </button>

                <button
                  type="button"
                  disabled={renderingDownload}
                  onClick={() => handleDownloadFormat('story')}
                  className="min-h-[48px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#080B13] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {renderingDownload ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 stroke-[2.3] shrink-0" />
                  )}
                  <span>Baixar Story/Status</span>
                </button>
              </div>
              {preparingFormats && (
                <p className="text-[11px] text-stone-500 text-center">
                  Preparando imagens em alta qualidade...
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(true)}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-[#F7F3EA] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Scissors className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Editar Foto</span>
                </button>

                <button
                  type="button"
                  disabled={savingToList}
                  onClick={() => void handleTakeMorePhotos()}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] disabled:opacity-50 border border-white/15 text-[#F7F3EA] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  {savingToList ? (
                    <Loader2 className="w-4 h-4 animate-spin text-amber-300 shrink-0" />
                  ) : (
                    <Camera className="w-4 h-4 text-amber-300 shrink-0" />
                  )}
                  <span>Tirar mais fotos</span>
                </button>
              </div>

              <button
                type="button"
                disabled={openingStore}
                onClick={() => void handleGoToStore()}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#0D2142] hover:bg-[#14305E] disabled:opacity-55 border border-[#E5C16C]/45 text-[#F5F2EA] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                {openingStore ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#E5C16C] shrink-0" />
                ) : (
                  <ShoppingBag className="w-4 h-4 text-[#E5C16C] shrink-0" />
                )}
                <span>{openingStore ? 'Abrindo loja...' : 'Comprar produtos na loja'}</span>
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs text-stone-400">
              <button
                type="button"
                disabled={savingToList}
                onClick={handleSaveToSessionList}
                className="hover:text-amber-300 underline underline-offset-4 cursor-pointer disabled:opacity-50"
              >
                {savingToList ? 'Salvando...' : 'Guardar na lista'}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                className="hover:text-white underline underline-offset-4 cursor-pointer"
              >
                Trocar foto
              </button>
            </div>
          </div>
        )}

        {/* Saved Session Photos Strip (appears only when user saves photos) */}
        {savedSnapshots.length > 0 && (
          <section className="mt-10 pt-6 border-t border-white/10 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-base font-bold text-[#F7F3EA]"
                style={{ fontFamily: '"Cinzel", Georgia, serif' }}
              >
                Minhas Fotos ({savedSnapshots.length})
              </h2>
              <button
                type="button"
                onClick={() => setSavedSnapshots([])}
                className="text-xs text-stone-400 hover:text-stone-200 cursor-pointer"
              >
                Limpar
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {savedSnapshots.map((snap) => (
                <article
                  key={snap.id}
                  className="bg-[#0F1422] border border-white/10 rounded-xl overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDesign(snap.design);
                      setSelectedFormat(snap.format);
                      setPhotoSrc(snap.sourceUrl);
                      setTransform({ ...snap.transform });
                      setStep('preview');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`${
                      snap.format === 'story' ? 'aspect-[9/16]' : 'aspect-[4/5]'
                    } w-full overflow-hidden bg-black cursor-pointer`}
                    title="Abrir esta Polaroid"
                  >
                    <img
                      src={snap.previewDataUrl}
                      alt={`Polaroid ${NATAL_DESIGNS[snap.design].name}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="p-1.5 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleDownloadSnapshot(snap)}
                      className="flex-1 min-h-[34px] rounded-lg bg-amber-400 hover:bg-amber-300 text-[#080B13] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{NATAL_FORMAT_DIMENSIONS[snap.format].shortLabel}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSavedSnapshots((prev) => prev.filter((item) => item.id !== snap.id))
                      }
                      aria-label="Remover foto salva"
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-stone-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-white/10 py-5 px-4 text-center space-y-1">
        <p className="text-xs text-stone-400 font-medium">
          Natal IEADAM Petrópolis B 2026
        </p>
        <p className="text-[11px] text-stone-500">
          desenvolvido por Pedro Henrique - Mídia PTB
        </p>
      </footer>

      {/* ============================================================
          STEP 3: DEDICATED FULL-SCREEN PHOTO EDITOR MODAL
          ============================================================ */}
      {isEditorOpen && photoSrc && (
        <NatalPhotoEditorModal
          photoSrc={photoSrc}
          design={selectedDesign}
          initialTransform={transform}
          onCancel={() => setIsEditorOpen(false)}
          onApply={(nextTransform) => {
            setTransform(nextTransform);
            setIsEditorOpen(false);
            setNotice({ type: 'ok', text: 'Edição aplicada na sua Polaroid!' });
          }}
        />
      )}

      {/* Live Camera Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#0F1422] border border-white/15 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-bold text-[#F7F3EA] flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-300" />
                <span>Câmera</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setCameraOpen(false);
                }}
                aria-label="Fechar câmera"
                className="min-h-[44px] min-w-[44px] rounded-lg bg-white/10 hover:bg-white/15 text-stone-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {cameraError ? (
                <div className="p-4 rounded-xl bg-white/5 text-center space-y-3 text-xs text-stone-200">
                  <p>{cameraError}</p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-amber-400 text-[#080B13] font-bold cursor-pointer"
                    >
                      Usar Câmera do Celular
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCameraOpen(false);
                        uploadInputRef.current?.click();
                      }}
                      className="w-full min-h-[46px] px-4 rounded-xl bg-white/10 text-[#F7F3EA] font-semibold cursor-pointer"
                    >
                      Escolher Foto da Galeria
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-black">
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
                    {countdown !== null && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                        <span className="text-7xl font-bold text-amber-300 font-mono tabular-nums drop-shadow-lg">
                          {countdown}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = facingMode === 'user' ? 'environment' : 'user';
                        setFacingMode(next);
                        void startCamera(next);
                      }}
                      className="min-h-[48px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <SwitchCamera className="w-4 h-4" />
                      <span>Virar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUseTimer((t) => !t)}
                      className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                        useTimer
                          ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                          : 'bg-white/10 border-transparent text-stone-200 hover:bg-white/15'
                      }`}
                    >
                      <Timer className="w-4 h-4" />
                      <span>3s</span>
                    </button>

                    <button
                      type="button"
                      disabled={!cameraReady || countdown !== null}
                      onClick={handleShutterClick}
                      className="flex-1 min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#080B13] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-4 h-4 stroke-[2.3]" />
                      <span>{countdown !== null ? `${countdown}...` : 'Capturar'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* iPhone / Pure Image Save Modal (never opens Files/Arquivos) */}
      {iosHoldModal && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-4"
          onClick={() => setIosHoldModal(null)}
        >
          <div
            className="max-w-sm text-center space-y-1 text-xs text-amber-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-bold text-amber-300">
              Salvar imagem em Fotos · {iosHoldModal.label}
            </div>
            <p>
              Toque em <strong>“Salvar em Fotos”</strong> ou pressione e segure a imagem abaixo.
            </p>
          </div>
          <img
            src={iosHoldModal.dataUrl}
            alt="Sua Polaroid de Natal pronta para salvar"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[64dvh] max-w-full object-contain rounded-xl shadow-2xl"
          />
          <div
            className="w-full max-w-xs flex flex-col gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                void savePreparedImageFiles([iosHoldModal.file]).then((res) => {
                  if (res === 'shared' || res === 'downloaded') {
                    setIosHoldModal(null);
                    setNotice({
                      type: 'ok',
                      text: 'Imagem pronta! Toque em “Salvar Imagem” para guardar em Fotos.',
                    });
                  }
                });
              }}
              className="w-full min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080B13] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 stroke-[2.3]" />
              <span>Salvar em Fotos</span>
            </button>
            <button
              type="button"
              onClick={() => setIosHoldModal(null)}
              className="w-full min-h-[42px] px-6 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
