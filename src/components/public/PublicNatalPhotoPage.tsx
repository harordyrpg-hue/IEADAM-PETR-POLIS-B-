import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FlipHorizontal,
  Grid3X3,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Plus,
  RotateCcw,
  RotateCw,
  SwitchCamera,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_NATAL_TRANSFORM,
  drawNatalPolaroidPreview,
  NATAL_BASE_HEIGHT,
  NATAL_BASE_WIDTH,
  NATAL_DESIGNS,
  NATAL_POLAROID_LAYOUT,
  NatalPhotoDesignId,
  NatalPhotoFilter,
  NatalPhotoTransform,
  preloadNatalAssets,
  renderNatalPhotoHighRes,
  saveNatalPhotoToDevice,
} from '../../utils/natalPhotoRenderer.js';
import { loadImageElement } from '../../utils/confraPhotoRenderer.js';
import natalSampleFamily from '../../assets/images/natal_sample_family_1798041124732.jpg';

interface SavedNatalSnapshot {
  id: string;
  design: NatalPhotoDesignId;
  previewDataUrl: string;
  sourceUrl: string;
  transform: NatalPhotoTransform;
}

const FILTER_OPTIONS: { id: NatalPhotoFilter; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'quente', label: 'Quente' },
  { id: 'suave', label: 'Suave' },
  { id: 'pb', label: 'P&B' },
];

export const PublicNatalPhotoPage: React.FC = () => {
  const [selectedDesign, setSelectedDesign] = useState<NatalPhotoDesignId>('noite_santa');
  const [photoSrc, setPhotoSrc] = useState<string>(natalSampleFamily);
  const [isUsingSample, setIsUsingSample] = useState<boolean>(true);
  const [loadedUserImg, setLoadedUserImg] = useState<HTMLImageElement | null>(null);
  const [transform, setTransform] = useState<NatalPhotoTransform>(DEFAULT_NATAL_TRANSFORM);
  const [showGrid, setShowGrid] = useState<boolean>(false);

  const [renderingDownload, setRenderingDownload] = useState<boolean>(false);
  const [savingToList, setSavingToList] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [iosHoldImage, setIosHoldImage] = useState<string | null>(null);
  const [savedSnapshots, setSavedSnapshots] = useState<SavedNatalSnapshot[]>([]);

  // Live camera modal state
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [useTimer, setUseTimer] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const editorSectionRef = useRef<HTMLElement | null>(null);
  const savedSectionRef = useRef<HTMLElement | null>(null);
  const timerIntervalRef = useRef<number | null>(null);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  } | null>(null);

  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    void preloadNatalAssets();
    return () => {
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      objectUrlsRef.current.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      });
    };
  }, []);

  // Load current user photo into HTMLImageElement
  useEffect(() => {
    let active = true;
    loadImageElement(photoSrc)
      .then((img) => {
        if (active) setLoadedUserImg(img);
      })
      .catch(() => {
        if (active) {
          setNotice({ type: 'err', text: 'Não foi possível carregar essa foto. Tente outra imagem.' });
        }
      });
    return () => {
      active = false;
    };
  }, [photoSrc]);

  // Live 60fps canvas preview whenever design, photo, transform, or grid changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedUserImg) return;
    let rafId = window.requestAnimationFrame(() => {
      void drawNatalPolaroidPreview(canvas, loadedUserImg, selectedDesign, transform, showGrid);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [loadedUserImg, selectedDesign, transform, showGrid]);

  // Auto-dismiss brief feedback notices
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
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
    setCameraOpen(true);
    window.setTimeout(() => {
      void startCamera(facingMode);
    }, 60);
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
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);

    stopCamera();
    setCameraOpen(false);
    setPhotoSrc(dataUrl);
    setIsUsingSample(false);
    setTransform((prev) => ({
      ...DEFAULT_NATAL_TRANSFORM,
      customSubtitle: prev.customSubtitle,
    }));
    setNotice({ type: 'ok', text: 'Foto capturada! Arraste ou use o zoom para enquadrar.' });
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

    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    stopCamera();
    setCameraOpen(false);
    setPhotoSrc(url);
    setIsUsingSample(false);
    setTransform((prev) => ({
      ...DEFAULT_NATAL_TRANSFORM,
      customSubtitle: prev.customSubtitle,
    }));
    setNotice({ type: 'ok', text: 'Foto carregada! Arraste para mover ou corte usando o zoom.' });
    editorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Interactive pointer drag on the Polaroid canvas (accounts for the Polaroid's slight tilt angle!)
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!loadedUserImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originOffsetX: transform.offsetX,
      originOffsetY: transform.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const scaleToBase = NATAL_BASE_WIDTH / rect.width;
    const rawDx = (e.clientX - drag.startX) * scaleToBase;
    const rawDy = (e.clientY - drag.startY) * scaleToBase;

    const tiltDeg =
      selectedDesign === 'noite_santa'
        ? NATAL_POLAROID_LAYOUT.noiteTiltDeg
        : NATAL_POLAROID_LAYOUT.manjedouraTiltDeg;
    const rad = (-tiltDeg * Math.PI) / 180;
    const localDx = rawDx * Math.cos(rad) - rawDy * Math.sin(rad);
    const localDy = rawDx * Math.sin(rad) + rawDy * Math.cos(rad);

    // Map pixel movement gently into normalized [-1, 1] offset
    const sensitivity = Math.max(NATAL_POLAROID_LAYOUT.photoW * 0.42, 240);
    const nextX = Math.max(-1, Math.min(1, drag.originOffsetX + localDx / sensitivity));
    const nextY = Math.max(-1, Math.min(1, drag.originOffsetY + localDy / sensitivity));

    setTransform((prev) => ({
      ...prev,
      offsetX: nextX,
      offsetY: nextY,
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      setIsDragging(false);
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setTransform((prev) => ({
      ...prev,
      zoom: Number(Math.max(0.8, Math.min(3.5, prev.zoom + delta)).toFixed(2)),
    }));
  };

  const handleRotate = () => {
    setTransform((prev) => ({
      ...prev,
      rotation: ((prev.rotation + 90) % 360) as 0 | 90 | 180 | 270,
    }));
  };

  const handleFlip = () => {
    setTransform((prev) => ({
      ...prev,
      flipX: !prev.flipX,
    }));
  };

  const handleResetCrop = () => {
    setTransform((prev) => ({
      ...DEFAULT_NATAL_TRANSFORM,
      customSubtitle: prev.customSubtitle,
      filter: prev.filter,
    }));
  };

  const handleDownloadCurrent = async () => {
    if (renderingDownload) return;
    setRenderingDownload(true);
    setNotice(null);
    setIosHoldImage(null);
    try {
      const highRes = await renderNatalPhotoHighRes(photoSrc, selectedDesign, transform, 2160);
      const result = await saveNatalPhotoToDevice(
        highRes,
        `natal_ieadam_petropolis_b_2026_${selectedDesign}`
      );
      if (result === 'cancelled') return;
      if (result === 'ios_hold_fallback') {
        setIosHoldImage(highRes);
        return;
      }
      setNotice({
        type: 'ok',
        text:
          result === 'shared'
            ? 'Foto pronta! Toque em “Salvar Imagem” para guardar em Fotos.'
            : 'Polaroid salva em alta qualidade no seu aparelho!',
      });
    } catch {
      setNotice({ type: 'err', text: 'Não foi possível gerar a foto para download.' });
    } finally {
      setRenderingDownload(false);
    }
  };

  const handleSaveToSessionList = async () => {
    if (savingToList) return;
    setSavingToList(true);
    try {
      const previewDataUrl = await renderNatalPhotoHighRes(photoSrc, selectedDesign, transform, 720);
      const snap: SavedNatalSnapshot = {
        id: `natal_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        design: selectedDesign,
        previewDataUrl,
        sourceUrl: photoSrc,
        transform: { ...transform },
      };
      setSavedSnapshots((prev) => [snap, ...prev].slice(0, 6));
      setNotice({ type: 'ok', text: 'Polaroid adicionada em Minhas Fotos.' });
    } catch {
      setNotice({ type: 'err', text: 'Não foi possível salvar esta versão agora.' });
    } finally {
      setSavingToList(false);
    }
  };

  const handleDownloadSnapshot = async (snap: SavedNatalSnapshot) => {
    setRenderingDownload(true);
    try {
      const highRes = await renderNatalPhotoHighRes(snap.sourceUrl, snap.design, snap.transform, 2160);
      const res = await saveNatalPhotoToDevice(
        highRes,
        `natal_ieadam_petropolis_b_2026_${snap.design}`
      );
      if (res === 'ios_hold_fallback') {
        setIosHoldImage(highRes);
      } else if (res !== 'cancelled') {
        setNotice({ type: 'ok', text: 'Polaroid salva no seu aparelho!' });
      }
    } catch {
      setNotice({ type: 'err', text: 'Erro ao baixar esta Polaroid.' });
    } finally {
      setRenderingDownload(false);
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

      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#080B13]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#cabine-natal"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-sm sm:text-base font-bold tracking-wide text-[#F7F3EA] whitespace-nowrap shrink-0"
            style={{ fontFamily: '"Cinzel", Georgia, serif' }}
          >
            Natal IEADAM 2026
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-300 shrink-0">
            <button
              type="button"
              onClick={() => editorSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="hover:text-[#F7F3EA] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              Cabine
            </button>
            <button
              type="button"
              onClick={() =>
                setSelectedDesign((prev) =>
                  prev === 'noite_santa' ? 'manjedoura_dourada' : 'noite_santa'
                )
              }
              className="hover:text-[#F7F3EA] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
            >
              Trocar Modelo
            </button>
            {savedSnapshots.length > 0 && (
              <button
                type="button"
                onClick={() => savedSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="hover:text-[#F7F3EA] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
              >
                Minhas Fotos ({savedSnapshots.length})
              </button>
            )}
          </nav>

          <button
            type="button"
            disabled={renderingDownload}
            onClick={handleDownloadCurrent}
            className="min-h-[40px] px-3.5 sm:px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#080B13] text-xs sm:text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {renderingDownload ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 stroke-[2.3] shrink-0" />
            )}
            <span>{renderingDownload ? 'Gerando...' : 'Baixar Polaroid'}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-10">
        {/* Intro Heading */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-medium text-amber-300/90">
              Cabine de Fotos · IEADAM Petrópolis B · 2026
            </div>
            <h1
              className="text-2xl sm:text-4xl font-bold tracking-tight text-[#F7F3EA] text-balance leading-[1.12]"
              style={{ fontFamily: '"Cinzel", Georgia, serif' }}
            >
              Natal · Nascimento de Jesus
            </h1>
            <p className="text-sm sm:text-base text-stone-400 leading-relaxed">
              Tire uma foto ou envie da galeria, escolha um dos 2 modelos de Polaroid e arraste a imagem para enquadrar do seu jeito.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenCamera}
              className="flex-1 md:flex-none min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#080B13] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Camera className="w-4 h-4 stroke-[2.3] shrink-0" />
              <span>Tirar Foto</span>
            </button>

            <button
              type="button"
              onClick={() => uploadInputRef.current?.click()}
              className="flex-1 md:flex-none min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 text-[#F7F3EA] font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Enviar Foto</span>
            </button>
          </div>
        </section>

        {/* Feedback Banner */}
        {notice && (
          <div
            className={`p-3 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2.5 ${
              notice.type === 'ok'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                : 'bg-rose-500/10 border-rose-500/25 text-rose-200'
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

        {/* Main Studio Split: Interactive Polaroid Canvas (Left) + Controls & Crop Editor (Right) */}
        <section
          ref={editorSectionRef}
          className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_430px] gap-6 lg:gap-8 items-start"
        >
          {/* Interactive Preview & Drag-to-Position Polaroid */}
          <div className="space-y-3">
            <div className="relative w-full max-w-[560px] mx-auto rounded-2xl overflow-hidden bg-[#0E1320] border border-white/10 shadow-2xl">
              <canvas
                ref={canvasRef}
                width={NATAL_BASE_WIDTH}
                height={NATAL_BASE_HEIGHT}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleCanvasWheel}
                className={`w-full h-auto block select-none touch-none ${
                  isDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
                aria-label="Prévia da Polaroid de Natal — arraste para mover e enquadrar a foto"
              />
            </div>

            <div className="max-w-[560px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-stone-400 px-1">
              <span className="flex items-center gap-1.5">
                <Move className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Arraste direto na foto para mover</span>
              </span>
              {isUsingSample ? (
                <span className="text-amber-300/90">Foto de exemplo · envie ou tire a sua</span>
              ) : (
                <span className="font-mono tabular-nums text-stone-500">
                  {Math.round(transform.zoom * 100)}% · 2160 × 2700 px
                </span>
              )}
            </div>
          </div>

          {/* Editor Controls Panel */}
          <div className="bg-[#0F1422] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-5">
            {/* 1. Model Selector (2 Polaroid Models) */}
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-stone-300">
                Escolha o modelo da Polaroid
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(['noite_santa', 'manjedoura_dourada'] as NatalPhotoDesignId[]).map((id) => {
                  const meta = NATAL_DESIGNS[id];
                  const active = selectedDesign === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSelectedDesign(id)}
                      className={`group rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-amber-400 ring-1 ring-amber-400/50 bg-amber-400/10'
                          : 'border-white/10 hover:border-white/25 bg-[#0A0E18]'
                      }`}
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-black">
                        <img
                          src={meta.bgSrc}
                          alt={meta.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="p-2.5">
                        <div className="text-xs font-bold text-[#F7F3EA] truncate">
                          {meta.name}
                        </div>
                        <div className="text-[11px] text-stone-400 truncate">
                          {meta.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Crop / Zoom / Position Controls */}
            <div className="space-y-3 pt-4 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-300">
                  Cortar e ajustar na moldura
                </span>
                <button
                  type="button"
                  onClick={handleResetCrop}
                  className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Centralizar</span>
                </button>
              </div>

              {/* Zoom Slider */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setTransform((p) => ({
                      ...p,
                      zoom: Number(Math.max(0.8, p.zoom - 0.1).toFixed(2)),
                    }))
                  }
                  aria-label="Diminuir zoom"
                  className="min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-stone-200 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <div className="flex-1 flex flex-col gap-1">
                  <input
                    type="range"
                    min={0.8}
                    max={3.5}
                    step={0.02}
                    value={transform.zoom}
                    onChange={(e) =>
                      setTransform((p) => ({ ...p, zoom: Number(e.target.value) }))
                    }
                    aria-label="Zoom da foto"
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[11px] text-stone-500 font-mono tabular-nums">
                    <span>Zoom</span>
                    <span>{Math.round(transform.zoom * 100)}%</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setTransform((p) => ({
                      ...p,
                      zoom: Number(Math.min(3.5, p.zoom + 0.1).toFixed(2)),
                    }))
                  }
                  aria-label="Aumentar zoom"
                  className="min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-stone-200 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {/* Fit Mode Toggle (Preencher / Inteira) */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTransform((p) => ({ ...p, fitMode: 'cover' }))}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                    transform.fitMode === 'cover'
                      ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                      : 'bg-[#0A0E18] border-white/10 text-stone-300 hover:border-white/25'
                  }`}
                >
                  <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Preencher</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTransform((p) => ({ ...p, fitMode: 'contain' }))}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                    transform.fitMode === 'contain'
                      ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                      : 'bg-[#0A0E18] border-white/10 text-stone-300 hover:border-white/25'
                  }`}
                >
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Foto Inteira</span>
                </button>
              </div>

              {/* Rotate, Flip, Grid */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleRotate}
                  className="min-h-[42px] px-2.5 rounded-xl bg-[#0A0E18] hover:bg-white/[0.08] border border-white/10 text-stone-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Girar</span>
                </button>
                <button
                  type="button"
                  onClick={handleFlip}
                  className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    transform.flipX
                      ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                      : 'bg-[#0A0E18] hover:bg-white/[0.08] border-white/10 text-stone-200'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Espelhar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    showGrid
                      ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                      : 'bg-[#0A0E18] hover:bg-white/[0.08] border-white/10 text-stone-200'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
                  <span>Grade</span>
                </button>
              </div>
            </div>

            {/* 3. Subtle Lighting Filter */}
            <div className="space-y-2 pt-4 border-t border-white/10">
              <div className="text-xs font-semibold text-stone-300">Tom da foto</div>
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#0A0E18] border border-white/10 rounded-xl">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTransform((p) => ({ ...p, filter: opt.id }))}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      transform.filter === opt.id
                        ? 'bg-amber-400 text-[#080B13] font-bold'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4. Optional Family / Personal Line */}
            <div className="space-y-1.5 pt-4 border-t border-white/10">
              <label
                htmlFor="natal-custom-subtitle"
                className="text-xs font-semibold text-stone-300 block"
              >
                Legenda opcional na Polaroid
              </label>
              <input
                id="natal-custom-subtitle"
                type="text"
                maxLength={42}
                value={transform.customSubtitle}
                onChange={(e) =>
                  setTransform((p) => ({ ...p, customSubtitle: e.target.value }))
                }
                placeholder={`Padrão: “${NATAL_DESIGNS[selectedDesign].verse}”`}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0E18] border border-white/12 focus:border-amber-400 focus:outline-none text-sm text-[#F7F3EA] placeholder:text-stone-500"
              />
            </div>

            {/* 5. Primary Actions */}
            <div className="space-y-2.5 pt-4 border-t border-white/10">
              <button
                type="button"
                disabled={renderingDownload}
                onClick={handleDownloadCurrent}
                className="w-full min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#080B13] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {renderingDownload ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 stroke-[2.3] shrink-0" />
                )}
                <span>
                  {renderingDownload ? 'Preparando alta qualidade...' : 'Baixar Polaroid'}
                </span>
              </button>

              <button
                type="button"
                disabled={savingToList}
                onClick={handleSaveToSessionList}
                className="w-full min-h-[42px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/12 text-[#F7F3EA] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {savingToList ? 'Salvando...' : 'Guardar em Minhas Fotos'}
              </button>
            </div>
          </div>
        </section>

        {/* Session Saved Polaroids Strip */}
        {savedSnapshots.length > 0 && (
          <section ref={savedSectionRef} className="pt-6 border-t border-white/10 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-lg font-bold text-[#F7F3EA]"
                style={{ fontFamily: '"Cinzel", Georgia, serif' }}
              >
                Minhas Fotos ({savedSnapshots.length})
              </h2>
              <button
                type="button"
                onClick={() => setSavedSnapshots([])}
                className="text-xs text-stone-400 hover:text-stone-200 cursor-pointer"
              >
                Limpar lista
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3">
              {savedSnapshots.map((snap) => (
                <article
                  key={snap.id}
                  className="bg-[#0F1422] border border-white/10 rounded-xl overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDesign(snap.design);
                      setPhotoSrc(snap.sourceUrl);
                      setIsUsingSample(false);
                      setTransform({ ...snap.transform });
                      editorSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="aspect-[4/5] w-full overflow-hidden bg-black cursor-pointer"
                    title="Voltar a editar esta Polaroid"
                  >
                    <img
                      src={snap.previewDataUrl}
                      alt={`Polaroid ${NATAL_DESIGNS[snap.design].name}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="p-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDownloadSnapshot(snap)}
                      className="flex-1 min-h-[36px] rounded-lg bg-amber-400 hover:bg-amber-300 text-[#080B13] text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSavedSnapshots((prev) => prev.filter((item) => item.id !== snap.id))
                      }
                      aria-label="Remover foto salva"
                      className="min-h-[36px] min-w-[36px] rounded-lg bg-white/[0.06] hover:bg-rose-500/20 text-stone-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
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

      <footer className="border-t border-white/10 py-5 px-4 text-center">
        <p className="text-xs text-stone-500">
          Natal IEADAM Petrópolis B 2026 · Feito pela equipe de mídia
        </p>
      </footer>

      {/* Live Camera Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-[#0F1422] border border-white/15 rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-bold text-[#F7F3EA] flex items-center gap-2">
                <Camera className="w-4 h-4 text-amber-300" />
                <span>Câmera · Cabine de Natal</span>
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

      {/* iOS Hold-to-Save Fallback Modal */}
      {iosHoldImage && (
        <div
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-4"
          onClick={() => setIosHoldImage(null)}
        >
          <div
            className="max-w-sm text-center space-y-1 text-xs text-amber-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-sm font-bold text-amber-300">Salvar no iPhone</div>
            <p>
              Toque e segure a imagem abaixo e escolha <strong>“Salvar em Fotos”</strong>.
            </p>
          </div>
          <img
            src={iosHoldImage}
            alt="Sua Polaroid de Natal pronta para salvar"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[72dvh] max-w-full object-contain rounded-xl shadow-2xl"
          />
          <button
            type="button"
            onClick={() => setIosHoldImage(null)}
            className="min-h-[44px] px-6 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}
    </div>
  );
};
