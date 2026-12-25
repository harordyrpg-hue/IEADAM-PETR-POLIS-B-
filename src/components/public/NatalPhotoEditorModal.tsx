import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal,
  Grid3X3,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Type,
  X,
} from 'lucide-react';
import {
  DEFAULT_NATAL_TRANSFORM,
  drawTransformedUserPhoto,
  NATAL_CULTO_OFICIAL_APERTURE,
  NATAL_DESIGNS,
  NATAL_POLAROID_LAYOUT,
  NatalPhotoDesignId,
  NatalPhotoFilter,
  NatalPhotoTransform,
} from '../../utils/natalPhotoRenderer.js';
import { loadImageElement } from '../../utils/confraPhotoRenderer.js';

type EditorTool = 'crop' | 'filter' | 'text';

interface NatalPhotoEditorModalProps {
  photoSrc: string;
  design: NatalPhotoDesignId;
  initialTransform: NatalPhotoTransform;
  onCancel: () => void;
  onApply: (nextTransform: NatalPhotoTransform) => void;
}

const FILTER_ITEMS: { id: NatalPhotoFilter; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'quente', label: 'Quente' },
  { id: 'suave', label: 'Suave' },
  { id: 'pb', label: 'P&B' },
];

function touchDistance(t1: React.Touch, t2: React.Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

export const NatalPhotoEditorModal: React.FC<NatalPhotoEditorModalProps> = ({
  photoSrc,
  design,
  initialTransform,
  onCancel,
  onApply,
}) => {
  const stageW =
    design === 'culto_oficial'
      ? NATAL_CULTO_OFICIAL_APERTURE.w
      : NATAL_POLAROID_LAYOUT.photoW;
  const stageH =
    design === 'culto_oficial'
      ? NATAL_CULTO_OFICIAL_APERTURE.h
      : NATAL_POLAROID_LAYOUT.photoH;
  const apertureRatio = stageW / stageH;

  const [draft, setDraft] = useState<NatalPhotoTransform>(() => ({ ...initialTransform }));
  const [activeTool, setActiveTool] = useState<EditorTool>('crop');
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [isInteracting, setIsInteracting] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const panDragRef = useRef<{
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  } | null>(null);

  const pinchRef = useRef<{
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    originOffsetX: number;
    originOffsetY: number;
  } | null>(null);

  const cornerDragRef = useRef<{
    pointerId: number;
    startDistFromCenter: number;
    startZoom: number;
  } | null>(null);

  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadImageElement(photoSrc)
      .then((img) => {
        if (active) setLoadedImg(img);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [photoSrc]);

  // Render live cropped image inside editor canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !loadedImg) return;
    const raf = window.requestAnimationFrame(() => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      drawTransformedUserPhoto(
        ctx,
        loadedImg,
        0,
        0,
        stageW,
        stageH,
        draft,
        design === 'noite_santa'
          ? '#0B1326'
          : design === 'culto_oficial'
          ? '#2B0606'
          : '#181410'
      );
    });
    return () => window.cancelAnimationFrame(raf);
  }, [draft, loadedImg, design, stageW, stageH]);

  // Keyboard Escape to cancel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const applyPanDelta = (
    dx: number,
    dy: number,
    originOffsetX: number,
    originOffsetY: number
  ) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const scaleFactor = rect && rect.width > 0 ? stageW / rect.width : 1;
    const sensitivity = Math.max(stageW * 0.44, 240);
    const nextX = Math.max(
      -1,
      Math.min(1, originOffsetX + (dx * scaleFactor) / sensitivity)
    );
    const nextY = Math.max(
      -1,
      Math.min(1, originOffsetY + (dy * scaleFactor) / sensitivity)
    );
    setDraft((prev) => ({ ...prev, offsetX: nextX, offsetY: nextY }));
  };

  // Touch events: 1 finger drags photo, 2 fingers pinch-to-zoom + drag!
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (cornerDragRef.current) return;
    if (e.touches.length === 2) {
      e.preventDefault();
      panDragRef.current = null;
      const dist = Math.max(10, touchDistance(e.touches[0], e.touches[1]));
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      pinchRef.current = {
        startDist: dist,
        startZoom: draftRef.current.zoom,
        startMidX: midX,
        startMidY: midY,
        originOffsetX: draftRef.current.offsetX,
        originOffsetY: draftRef.current.offsetY,
      };
      setIsInteracting(true);
    } else if (e.touches.length === 1) {
      pinchRef.current = null;
      panDragRef.current = {
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        originOffsetX: draftRef.current.offsetX,
        originOffsetY: draftRef.current.offsetY,
      };
      setIsInteracting(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (cornerDragRef.current) return;
    if (e.touches.length === 2 && pinchRef.current) {
      e.preventDefault();
      const dist = Math.max(10, touchDistance(e.touches[0], e.touches[1]));
      const ratio = dist / pinchRef.current.startDist;
      const nextZoom = Number(
        Math.max(0.75, Math.min(3.5, pinchRef.current.startZoom * ratio)).toFixed(3)
      );
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const rect = stageRef.current?.getBoundingClientRect();
      const scaleFactor = rect && rect.width > 0 ? stageW / rect.width : 1;
      const sensitivity = Math.max(stageW * 0.44, 240);
      const nextX = Math.max(
        -1,
        Math.min(
          1,
          pinchRef.current.originOffsetX +
            ((midX - pinchRef.current.startMidX) * scaleFactor) / sensitivity
        )
      );
      const nextY = Math.max(
        -1,
        Math.min(
          1,
          pinchRef.current.originOffsetY +
            ((midY - pinchRef.current.startMidY) * scaleFactor) / sensitivity
        )
      );
      setDraft((prev) => ({
        ...prev,
        zoom: nextZoom,
        offsetX: nextX,
        offsetY: nextY,
      }));
    } else if (e.touches.length === 1 && panDragRef.current) {
      e.preventDefault();
      applyPanDelta(
        e.touches[0].clientX - panDragRef.current.startX,
        e.touches[0].clientY - panDragRef.current.startY,
        panDragRef.current.originOffsetX,
        panDragRef.current.originOffsetY
      );
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 0) {
      panDragRef.current = null;
      pinchRef.current = null;
      setIsInteracting(false);
    } else if (e.touches.length === 1) {
      pinchRef.current = null;
      panDragRef.current = {
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        originOffsetX: draftRef.current.offsetX,
        originOffsetY: draftRef.current.offsetY,
      };
    }
  };

  // Mouse drag support on desktop
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (cornerDragRef.current) return;
    if (e.button !== 0) return;
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originOffsetX: draftRef.current.offsetX,
      originOffsetY: draftRef.current.offsetY,
    };
    setIsInteracting(true);
  };

  useEffect(() => {
    if (!isInteracting) return;
    const onMove = (e: MouseEvent) => {
      if (!panDragRef.current) return;
      applyPanDelta(
        e.clientX - panDragRef.current.startX,
        e.clientY - panDragRef.current.startY,
        panDragRef.current.originOffsetX,
        panDragRef.current.originOffsetY
      );
    };
    const onUp = () => {
      panDragRef.current = null;
      setIsInteracting(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isInteracting]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setDraft((prev) => ({
      ...prev,
      zoom: Number(Math.max(0.75, Math.min(3.5, prev.zoom + delta)).toFixed(2)),
    }));
  };

  // Corner handle drag: dragging inward crops tighter (zooms in), outward widens (zooms out)
  const handleCornerPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    cornerDragRef.current = {
      pointerId: e.pointerId,
      startDistFromCenter: Math.max(40, Math.hypot(e.clientX - cx, e.clientY - cy)),
      startZoom: draftRef.current.zoom,
    };
    setIsInteracting(true);
  };

  const handleCornerPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const c = cornerDragRef.current;
    if (!c || c.pointerId !== e.pointerId) return;
    e.stopPropagation();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const currDist = Math.max(30, Math.hypot(e.clientX - cx, e.clientY - cy));
    // Pulling handle inward (smaller dist) zooms in to crop tighter
    const factor = c.startDistFromCenter / currDist;
    const nextZoom = Number(Math.max(0.75, Math.min(3.5, c.startZoom * factor)).toFixed(2));
    setDraft((prev) => ({ ...prev, zoom: nextZoom }));
  };

  const handleCornerPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (cornerDragRef.current?.pointerId === e.pointerId) {
      cornerDragRef.current = null;
      setIsInteracting(false);
    }
  };

  const handleReset = () => {
    setDraft((prev) => ({
      ...DEFAULT_NATAL_TRANSFORM,
      customSubtitle: prev.customSubtitle,
      filter: prev.filter,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#05070D] text-[#F7F3EA] flex flex-col select-none"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
    >
      {/* Top Editor Header Bar */}
      <header className="h-14 px-3 sm:px-6 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 bg-[#080B13]">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[40px] px-3 rounded-xl text-xs sm:text-sm font-semibold text-stone-300 hover:text-white hover:bg-white/10 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <X className="w-4 h-4 shrink-0" />
          <span>Cancelar</span>
        </button>

        <span className="text-xs sm:text-sm font-semibold text-[#F7F3EA] whitespace-nowrap truncate">
          {activeTool === 'crop'
            ? 'Cortar e Ajustar'
            : activeTool === 'filter'
            ? 'Tom da Foto'
            : 'Legenda'}
        </span>

        <button
          type="button"
          onClick={() => onApply(draft)}
          className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#05070D] text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Check className="w-4 h-4 stroke-[2.5] shrink-0" />
          <span>Concluir</span>
        </button>
      </header>

      {/* Main Centered Photo Editor Canvas */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-6 overflow-hidden">
        <div
          ref={stageRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onMouseDown={handleMouseDown}
          onWheel={handleWheel}
          className={`relative w-full max-w-[520px] max-h-full bg-black touch-none ${
            isInteracting ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          style={{ aspectRatio: `${apertureRatio}` }}
        >
          <canvas
            ref={canvasRef}
            width={stageW}
            height={stageH}
            className="w-full h-full block rounded-sm"
            aria-label="Área de edição da foto"
          />

          {/* Rule-of-Thirds Grid & Crop Frame Overlay */}
          {showGrid && (
            <div className="pointer-events-none absolute inset-0 border border-white/80">
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/40" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/40" />
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/40" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/40" />
            </div>
          )}

          {/* Active Crop Corner Handles (only shown when Scissors/Crop tool is selected) */}
          {activeTool === 'crop' && (
            <>
              <button
                type="button"
                aria-label="Ajustar corte pelo canto superior esquerdo"
                onPointerDown={handleCornerPointerDown}
                onPointerMove={handleCornerPointerMove}
                onPointerUp={handleCornerPointerUp}
                onPointerCancel={handleCornerPointerUp}
                className="absolute -top-2 -left-2 w-10 h-10 flex items-start justify-start cursor-nwse-resize touch-none"
              >
                <span className="w-6 h-6 border-t-[3.5px] border-l-[3.5px] border-amber-300 rounded-tl-sm block" />
              </button>
              <button
                type="button"
                aria-label="Ajustar corte pelo canto superior direito"
                onPointerDown={handleCornerPointerDown}
                onPointerMove={handleCornerPointerMove}
                onPointerUp={handleCornerPointerUp}
                onPointerCancel={handleCornerPointerUp}
                className="absolute -top-2 -right-2 w-10 h-10 flex items-start justify-end cursor-nesw-resize touch-none"
              >
                <span className="w-6 h-6 border-t-[3.5px] border-r-[3.5px] border-amber-300 rounded-tr-sm block" />
              </button>
              <button
                type="button"
                aria-label="Ajustar corte pelo canto inferior esquerdo"
                onPointerDown={handleCornerPointerDown}
                onPointerMove={handleCornerPointerMove}
                onPointerUp={handleCornerPointerUp}
                onPointerCancel={handleCornerPointerUp}
                className="absolute -bottom-2 -left-2 w-10 h-10 flex items-end justify-start cursor-nesw-resize touch-none"
              >
                <span className="w-6 h-6 border-b-[3.5px] border-l-[3.5px] border-amber-300 rounded-bl-sm block" />
              </button>
              <button
                type="button"
                aria-label="Ajustar corte pelo canto inferior direito"
                onPointerDown={handleCornerPointerDown}
                onPointerMove={handleCornerPointerMove}
                onPointerUp={handleCornerPointerUp}
                onPointerCancel={handleCornerPointerUp}
                className="absolute -bottom-2 -right-2 w-10 h-10 flex items-end justify-end cursor-nwse-resize touch-none"
              >
                <span className="w-6 h-6 border-b-[3.5px] border-r-[3.5px] border-amber-300 rounded-br-sm block" />
              </button>
            </>
          )}
        </div>

        {/* Quiet Gesture Hint Below Frame */}
        <p className="mt-3 text-[11px] sm:text-xs text-stone-400 text-center">
          {activeTool === 'crop'
            ? 'Arraste para mover · use dois dedos para ampliar · puxe os cantos para cortar'
            : activeTool === 'filter'
            ? 'Escolha o tom ideal para a sua Polaroid de Natal'
            : 'Personalize a frase abaixo do nome Natal IEADAM'}
        </p>
      </div>

      {/* Bottom Studio Controls Tray (Single Active Tool) */}
      <div className="shrink-0 bg-[#0A0E17] border-t border-white/10 pb-[env(safe-area-inset-bottom)]">
        {/* Contextual Tool Sub-Bar */}
        <div className="max-w-xl mx-auto px-4 py-3 border-b border-white/10 min-h-[76px] flex flex-col justify-center">
          {activeTool === 'crop' && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-mono tabular-nums text-stone-400 w-10 shrink-0">
                  {Math.round(draft.zoom * 100)}%
                </span>
                <input
                  type="range"
                  min={0.75}
                  max={3.5}
                  step={0.02}
                  value={draft.zoom}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, zoom: Number(e.target.value) }))
                  }
                  aria-label="Zoom"
                  className="flex-1 accent-amber-400 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Resetar</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      rotation: ((prev.rotation + 90) % 360) as 0 | 90 | 180 | 270,
                    }))
                  }
                  className="flex-1 min-h-[38px] px-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-stone-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCw className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Girar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, flipX: !prev.flipX }))}
                  className={`flex-1 min-h-[38px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    draft.flipX
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-400/60'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] text-stone-200'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Espelhar</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      fitMode: prev.fitMode === 'cover' ? 'contain' : 'cover',
                    }))
                  }
                  className="flex-1 min-h-[38px] px-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-stone-200 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {draft.fitMode === 'cover' ? (
                    <Minimize2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  )}
                  <span>{draft.fitMode === 'cover' ? 'Inteira' : 'Preencher'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  className={`flex-1 min-h-[38px] px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    showGrid
                      ? 'bg-amber-400/20 text-amber-200 border border-amber-400/60'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] text-stone-200'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
                  <span>Grade</span>
                </button>
              </div>
            </div>
          )}

          {activeTool === 'filter' && (
            <div className="grid grid-cols-4 gap-2">
              {FILTER_ITEMS.map((item) => {
                const active = draft.filter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, filter: item.id }))}
                    className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-amber-400 border-amber-400 text-[#05070D] font-bold'
                        : 'bg-white/[0.05] border-white/10 text-stone-200 hover:border-white/25'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {activeTool === 'text' && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={42}
                  value={draft.customSubtitle}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, customSubtitle: e.target.value }))
                  }
                  placeholder={`Padrão: “${NATAL_DESIGNS[design].verse}”`}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-black/60 border border-white/15 focus:border-amber-400 focus:outline-none text-sm text-[#F7F3EA] placeholder:text-stone-500"
                />
                {draft.customSubtitle && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, customSubtitle: '' }))}
                    className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-stone-200 cursor-pointer shrink-0"
                  >
                    Limpar
                  </button>
                )}
              </div>
              <p className="text-[11px] text-stone-500">
                O título “NATAL IEADAM · PETRÓPOLIS B · 2026” sempre permanece na Polaroid.
              </p>
            </div>
          )}
        </div>

        {/* Primary Bottom Icon Tool Dock (Cortar / Tom / Legenda) */}
        <nav
          aria-label="Ferramentas de edição"
          className="max-w-md mx-auto grid grid-cols-3 h-16"
        >
          <button
            type="button"
            onClick={() => setActiveTool('crop')}
            className={`flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeTool === 'crop' ? 'text-amber-300' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Scissors className="w-5 h-5" />
            <span className="text-[11px] font-semibold">Cortar</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool('filter')}
            className={`flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeTool === 'filter' ? 'text-amber-300' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
            <span className="text-[11px] font-semibold">Tom</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTool('text')}
            className={`flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
              activeTool === 'text' ? 'text-amber-300' : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Type className="w-5 h-5" />
            <span className="text-[11px] font-semibold">Legenda</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
