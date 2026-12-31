import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  ImagePlus,
  RefreshCw,
  RotateCw,
  ShoppingBag,
  SlidersHorizontal,
  SwitchCamera,
  Undo2,
  X,
} from 'lucide-react';
import {
  CABINE_CHURCH_NAME,
  CABINE_VERSE_LEAD,
  CABINE_VERSE_REF,
  CABINE_VERSE_TEXT,
  CabineFormat,
  CabinePhotoEdit,
  CabineRotation,
  DEFAULT_PHOTO_EDIT,
  FITA_LAYOUT,
  QUADRO_LAYOUT,
  RenderedCabineResult,
  computeCoverPlacement,
  decodeUploadedPhotoFile,
  drawEditedPhotoCell,
  getCellAspectRatio,
  renderCabinePolaroid,
} from '../../utils/cabineViradaRenderer.js';
import {
  isAppleMobileDevice,
  loadImageElement,
  savePreparedImageFiles,
} from '../../utils/confraPhotoRenderer.js';
import {
  MidiaFireBoothPhoto,
  saveBoothPhotosForStore,
} from '../../utils/midiaFireBridge.js';
import { navigateToPublicRoute } from '../../utils/publicUrl.js';

type BoothScreen = 'start' | 'format' | 'camera' | 'upload' | 'studio' | 'reveal' | 'ready';
type CaptureMode = 'camera' | 'upload';
type CameraErrorKind = 'denied' | 'not_found' | 'busy' | 'unsupported' | 'unknown';

interface StudioSnapshot {
  photos: string[];
  edits: CabinePhotoEdit[];
}

const TOTAL_PHOTOS = 4;
const COUNTDOWN_SECONDS = 8;
const AUTO_REVEAL_MS = 10000;
const REVEAL_ANIM_MS = 950;
const MAX_HISTORY = 35;

const SERIF_FONT = "'Lora', Georgia, serif";
const SANS_FONT = "'Poppins', system-ui, -apple-system, sans-serif";

const PREVIEW_GRADIENTS = [
  'bg-gradient-to-br from-[#C8B9A6] to-[#98856F]',
  'bg-gradient-to-br from-[#BFB09C] to-[#8F7C66]',
  'bg-gradient-to-br from-[#C2B3A0] to-[#93806B]',
  'bg-gradient-to-br from-[#B8A793] to-[#86745E]',
];

function createDefaultEdits(): CabinePhotoEdit[] {
  return Array.from({ length: TOTAL_PHOTOS }, () => ({ ...DEFAULT_PHOTO_EDIT }));
}

function cloneEdits(edits: CabinePhotoEdit[]): CabinePhotoEdit[] {
  return edits.map((e) => ({ ...e }));
}

/**
 * Crisp mini Polaroid art card used purely on Início and Escolha o formato screens.
 */
const PolaroidMockCard: React.FC<{ variant: CabineFormat; size?: 'hero' | 'picker' }> = ({
  variant,
  size = 'picker',
}) => {
  if (variant === 'quadro') {
    const widthClass =
      size === 'hero'
        ? 'w-[116px] sm:w-[146px] md:w-[164px] p-1.5 pb-2 sm:p-2 sm:pb-2.5'
        : 'w-full max-w-[146px] sm:max-w-[184px] p-2 pb-2.5';
    return (
      <div
        className={`${widthClass} bg-white shadow-[0_14px_34px_rgba(92,68,26,0.16)] border border-[#EFE6D7] select-none`}
      >
        <div className="grid grid-cols-2 gap-1">
          {PREVIEW_GRADIENTS.map((cls, i) => (
            <div key={i} className={`aspect-[524/680] ${cls}`} />
          ))}
        </div>
        <div className="pt-1.5 sm:pt-2 pb-0.5 flex items-center justify-center gap-1 sm:gap-1.5 leading-none">
          <span
            className={`${size === 'hero' ? 'text-[13px] sm:text-[16px]' : 'text-[16px] sm:text-[20px]'} italic font-normal text-[#B38326]`}
            style={{ fontFamily: SERIF_FONT }}
          >
            2027
          </span>
          <div className="text-left leading-[1.15]">
            <div
              className={`${size === 'hero' ? 'text-[5.5px] sm:text-[7px]' : 'text-[7px] sm:text-[8.5px]'} font-bold text-[#B38326] tracking-wide`}
            >
              {CABINE_VERSE_LEAD}
            </div>
            <div className={`${size === 'hero' ? 'text-[4.5px] sm:text-[5.5px]' : 'text-[5.5px] sm:text-[6.5px]'} text-[#5C4A2E]`}>
              {CABINE_VERSE_TEXT}
            </div>
            <div className={`${size === 'hero' ? 'text-[4px] sm:text-[5px]' : 'text-[4.5px] sm:text-[5.5px]'} text-[#7A6C56]`}>
              {CABINE_VERSE_REF}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const widthClass =
    size === 'hero'
      ? 'w-[59px] sm:w-[74px] md:w-[84px] p-1 pb-1.5 sm:p-1.5 sm:pb-2'
      : 'w-full max-w-[78px] sm:max-w-[96px] p-1.5 pb-2';
  return (
    <div
      className={`${widthClass} bg-white shadow-[0_14px_34px_rgba(92,68,26,0.16)] border border-[#EFE6D7] select-none`}
    >
      <div className="flex flex-col gap-1">
        {PREVIEW_GRADIENTS.map((cls, i) => (
          <div key={i} className={`aspect-[504/359] w-full ${cls}`} />
        ))}
      </div>
      <div className="pt-1 sm:pt-1.5 flex items-center justify-center gap-0.5 sm:gap-1 leading-none">
        <span
          className={`${size === 'hero' ? 'text-[8px] sm:text-[10px]' : 'text-[10px] sm:text-[12px]'} italic font-normal text-[#B38326]`}
          style={{ fontFamily: SERIF_FONT }}
        >
          2027
        </span>
        <div className="text-left leading-[1.12]">
          <div className={`${size === 'hero' ? 'text-[3.6px] sm:text-[4.5px]' : 'text-[4.5px] sm:text-[5.2px]'} font-bold text-[#B38326]`}>
            {CABINE_VERSE_LEAD}
          </div>
          <div className={`${size === 'hero' ? 'text-[2.8px] sm:text-[3.5px]' : 'text-[3.5px] sm:text-[4px]'} text-[#5C4A2E] whitespace-nowrap`}>
            {CABINE_VERSE_TEXT}
          </div>
        </div>
      </div>
    </div>
  );
};

interface GoldSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  displayValue?: string;
  onStartAdjust: () => void;
  onChange: (value: number) => void;
}

const GoldSlider: React.FC<GoldSliderProps> = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  displayValue,
  onStartAdjust,
  onChange,
}) => {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[12px] font-medium text-[#3A2F1E]">
        <label htmlFor={id}>{label}</label>
        {displayValue && <span className="tabular-nums text-[#7A6C56]">{displayValue}</span>}
      </div>
      <div className="relative flex items-center h-5">
        <div className="w-full h-1.5 rounded-full bg-[#E5D7BC] overflow-hidden pointer-events-none">
          <div
            className="h-full bg-[#B38326] rounded-full"
            style={{ width: `${pct}%` }}
          />
        </div>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onPointerDown={onStartAdjust}
          onFocus={onStartAdjust}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#B38326] border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.22)]"
          style={{ left: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const PublicNatalPhotoPage: React.FC = () => {
  const [screen, setScreen] = useState<BoothScreen>('start');
  const [captureMode, setCaptureMode] = useState<CaptureMode>('camera');
  const [format, setFormat] = useState<CabineFormat>('quadro');

  // Photos & Studio State
  const [photos, setPhotos] = useState<string[]>([]);
  const [edits, setEdits] = useState<CabinePhotoEdit[]>(() => createDefaultEdits());
  const [activeSlot, setActiveSlot] = useState<number>(0);
  const [historyCount, setHistoryCount] = useState<number>(0);

  // Camera Capture State
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [currentShotIndex, setCurrentShotIndex] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashActive, setFlashActive] = useState<boolean>(false);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<CameraErrorKind | null>(null);
  const [switchingCamera, setSwitchingCamera] = useState<boolean>(false);
  const cameraFacingRef = useRef<'user' | 'environment'>('user');
  const photosRef = useRef<string[]>([]);

  // Upload State
  const [uploadSlots, setUploadSlots] = useState<(string | null)[]>([null, null, null, null]);
  const [uploadBusy, setUploadBusy] = useState<boolean>(false);
  const [uploadWarning, setUploadWarning] = useState<string | null>(null);

  // Reveal & Ready State
  const [renderingFinal, setRenderingFinal] = useState<boolean>(false);
  const [finalResult, setFinalResult] = useState<RenderedCabineResult | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [revealStarted, setRevealStarted] = useState<boolean>(false);
  const [revealSecondsLeft, setRevealSecondsLeft] = useState<number>(10);

  const [notice, setNotice] = useState<string | null>(null);
  const [iosSaveModalOpen, setIosSaveModalOpen] = useState<boolean>(false);
  const [sharingBusy, setSharingBusy] = useState<boolean>(false);

  // Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionIdRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const historyRef = useRef<StudioSnapshot[]>([]);
  const sliderSnapshotPendingRef = useRef<boolean>(false);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    maxShiftX: number;
    maxShiftY: number;
    pushedUndo: boolean;
  } | null>(null);
  const multiTouchPinchRef = useRef<{
    startDist: number;
    startZoom: number;
    pushedUndo: boolean;
  } | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const uploadReplaceTargetRef = useRef<number | null>(null);
  const studioReplaceInputRef = useRef<HTMLInputElement | null>(null);
  const finalResultRef = useRef<RenderedCabineResult | null>(null);
  const revealTriggeredRef = useRef<boolean>(false);

  useEffect(() => {
    finalResultRef.current = finalResult;
  }, [finalResult]);

  // Keep page title & body background synced
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevTitle = document.title;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlBg = html.style.backgroundColor;
    const prevBodyBg = body.style.backgroundColor;
    const prevScheme = html.style.colorScheme;

    document.title = '2027 Cabine da Virada · IEADAM Petrópolis B';
    const bg = screen === 'camera' ? '#15120D' : '#FCF8F0';
    html.style.backgroundColor = bg;
    html.style.colorScheme = screen === 'camera' ? 'dark' : 'light';
    body.style.backgroundColor = bg;

    return () => {
      document.title = prevTitle;
      html.style.backgroundColor = prevHtmlBg;
      body.style.backgroundColor = prevBodyBg;
      html.style.colorScheme = prevScheme;
    };
  }, [screen]);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => {
      window.clearTimeout(id);
      window.clearInterval(id);
    });
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const stopCamera = useCallback(() => {
    sessionIdRef.current += 1;
    clearAllTimers();
    setCountdown(null);
    setFlashActive(false);
    setCameraReady(false);

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }

    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {}
    }
  }, [clearAllTimers]);

  useEffect(() => {
    return () => {
      stopCamera();
      imgCacheRef.current.clear();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 4600);
    return () => window.clearTimeout(id);
  }, [notice]);

  // Undo History Helpers
  const pushUndoSnapshot = useCallback((currentPhotos: string[], currentEdits: CabinePhotoEdit[]) => {
    const next: StudioSnapshot = {
      photos: [...currentPhotos],
      edits: cloneEdits(currentEdits),
    };
    historyRef.current = [...historyRef.current.slice(-(MAX_HISTORY - 1)), next];
    setHistoryCount(historyRef.current.length);
  }, []);

  const handleUndo = useCallback(() => {
    const prev = historyRef.current.pop();
    if (!prev) return;
    setHistoryCount(historyRef.current.length);
    setPhotos(prev.photos);
    setEdits(prev.edits);
    sliderSnapshotPendingRef.current = false;
  }, []);

  // Draw active Studio photo preview using the EXACT same renderer as final Polaroid export
  const activePhotoSrc = photos[activeSlot] || '';
  const activeEdit = edits[activeSlot] || DEFAULT_PHOTO_EDIT;
  const cellAspectRatio = useMemo(() => getCellAspectRatio(format), [format]);

  useEffect(() => {
    if (screen !== 'studio' || !activePhotoSrc) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;

    const previewW = format === 'fita' ? 504 : 524;
    const previewH = format === 'fita' ? 359 : 680;
    if (canvas.width !== previewW || canvas.height !== previewH) {
      canvas.width = previewW;
      canvas.height = previewH;
    }

    let cancelled = false;

    const paint = (img: HTMLImageElement) => {
      if (cancelled) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#E8DFD2';
      ctx.fillRect(0, 0, previewW, previewH);
      drawEditedPhotoCell(ctx, img, activeEdit, 0, 0, previewW, previewH);
    };

    const cached = imgCacheRef.current.get(activePhotoSrc);
    if (cached) {
      paint(cached);
    } else {
      void loadImageElement(activePhotoSrc)
        .then((img) => {
          imgCacheRef.current.set(activePhotoSrc, img);
          paint(img);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [screen, activePhotoSrc, activeEdit, format]);

  useEffect(() => {
    cameraFacingRef.current = cameraFacing;
  }, [cameraFacing]);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Camera Frame Capture (mirrors ONLY the front camera, never the rear camera)
  const captureCurrentFrame = useCallback((): string | null => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight) return null;

    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(vid.videoWidth, vid.videoHeight));
    const dw = Math.max(1, Math.round(vid.videoWidth * scale));
    const dh = Math.max(1, Math.round(vid.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (cameraFacingRef.current === 'user') {
      ctx.translate(dw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, dw, dh);

    return canvas.toDataURL('image/jpeg', 0.92);
  }, []);

  const openStudioWithPhotos = useCallback((nextPhotos: string[]) => {
    // Stop camera tracks immediately when entering studio
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {}
    }

    historyRef.current = [];
    setHistoryCount(0);
    setPhotos(nextPhotos.slice(0, TOTAL_PHOTOS));
    setEdits(createDefaultEdits());
    setActiveSlot(0);
    setNotice(null);
    setRenderError(null);
    setFinalResult(null);
    setScreen('studio');
  }, []);

  // Manual shutter trigger: starts 8-second countdown ONLY after pressing "Tirar foto (8 segundos)"
  const handleTriggerSingleShot = useCallback(() => {
    if (!cameraReady || countdown !== null || switchingCamera) return;
    if (photosRef.current.length >= TOTAL_PHOTOS) return;

    const activeSessionId = sessionIdRef.current;
    const shotIdx = photosRef.current.length;
    setCurrentShotIndex(shotIdx);

    let remaining = COUNTDOWN_SECONDS;
    setCountdown(remaining);

    const finalizeCapture = (frame: string) => {
      if (sessionIdRef.current !== activeSessionId) return;
      const nextPhotos = [...photosRef.current, frame].slice(0, TOTAL_PHOTOS);
      photosRef.current = nextPhotos;
      setPhotos(nextPhotos);
      setCurrentShotIndex(Math.min(nextPhotos.length, TOTAL_PHOTOS - 1));

      if (nextPhotos.length >= TOTAL_PHOTOS) {
        scheduleTimeout(() => {
          if (sessionIdRef.current === activeSessionId) {
            openStudioWithPhotos(nextPhotos);
          }
        }, 320);
      }
    };

    const tick = () => {
      if (sessionIdRef.current !== activeSessionId) return;
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
        scheduleTimeout(tick, 1000);
      } else {
        setCountdown(null);
        setFlashActive(true);
        const frame = captureCurrentFrame();
        scheduleTimeout(() => {
          if (sessionIdRef.current !== activeSessionId) return;
          setFlashActive(false);
        }, 180);

        if (frame) {
          finalizeCapture(frame);
        } else {
          scheduleTimeout(() => {
            if (sessionIdRef.current !== activeSessionId) return;
            const retryFrame = captureCurrentFrame();
            if (!retryFrame) {
              setCameraError('busy');
              setCameraReady(false);
              return;
            }
            finalizeCapture(retryFrame);
          }, 220);
        }
      }
    };

    scheduleTimeout(tick, 1000);
  }, [cameraReady, captureCurrentFrame, countdown, openStudioWithPhotos, scheduleTimeout, switchingCamera]);

  const startCameraFlow = useCallback(
    async (desiredFacing?: 'user' | 'environment', preservePhotos = false) => {
      const targetFacing = desiredFacing || cameraFacingRef.current || 'user';
      stopCamera();
      const mySessionId = sessionIdRef.current;

      setCameraFacing(targetFacing);
      cameraFacingRef.current = targetFacing;
      setScreen('camera');
      if (!preservePhotos) {
        setPhotos([]);
        photosRef.current = [];
        setCurrentShotIndex(0);
      }
      setCameraError(null);
      setCameraReady(false);
      setSwitchingCamera(preservePhotos);
      setFinalResult(null);
      setRenderError(null);
      setNotice(null);
      setIosSaveModalOpen(false);

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        setSwitchingCamera(false);
        setCameraError('unsupported');
        return;
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 1600 },
          },
          audio: false,
        });
      } catch (err: any) {
        const name = String(err?.name || '');
        if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: targetFacing },
              audio: false,
            });
          } catch (fallbackErr: any) {
            if (sessionIdRef.current !== mySessionId) return;
            setSwitchingCamera(false);
            const fbName = String(fallbackErr?.name || '');
            if (fbName === 'NotAllowedError' || fbName === 'PermissionDeniedError') {
              setCameraError('denied');
            } else if (fbName === 'NotFoundError' || fbName === 'DevicesNotFoundError') {
              setCameraError('not_found');
            } else if (fbName === 'NotReadableError' || fbName === 'TrackStartError') {
              setCameraError('busy');
            } else {
              setCameraError('unknown');
            }
            return;
          }
        } else {
          if (sessionIdRef.current !== mySessionId) return;
          setSwitchingCamera(false);
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setCameraError('denied');
          } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            setCameraError('not_found');
          } else if (name === 'NotReadableError' || name === 'TrackStartError') {
            setCameraError('busy');
          } else {
            setCameraError('unknown');
          }
          return;
        }
      }

      if (sessionIdRef.current !== mySessionId) {
        stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        return;
      }

      streamRef.current = stream;

      const attachAndWait = () => {
        if (sessionIdRef.current !== mySessionId) return;
        const vid = videoRef.current;
        if (!vid) {
          scheduleTimeout(attachAndWait, 40);
          return;
        }
        vid.srcObject = stream;
        vid.setAttribute('playsinline', 'true');
        vid.setAttribute('webkit-playsinline', 'true');

        let readyHandled = false;
        const handleReady = () => {
          if (sessionIdRef.current !== mySessionId || readyHandled) return;
          if (vid.videoWidth > 0 && vid.videoHeight > 0) {
            readyHandled = true;
            setCameraReady(true);
            setSwitchingCamera(false);
          }
        };

        vid.onloadedmetadata = handleReady;
        vid.oncanplay = handleReady;
        vid.play().then(handleReady).catch(() => {
          handleReady();
        });

        scheduleTimeout(handleReady, 900);
      };

      attachAndWait();
    },
    [scheduleTimeout, stopCamera]
  );

  const handleSwitchCamera = () => {
    if (countdown !== null || switchingCamera) return;
    const nextFacing = cameraFacingRef.current === 'user' ? 'environment' : 'user';
    void startCameraFlow(nextFacing, true);
  };

  // Screen navigation actions
  const handleChooseMode = (mode: CaptureMode) => {
    setCaptureMode(mode);
    setNotice(null);
    setUploadWarning(null);
    setScreen('format');
  };

  const handleChooseFormat = (selected: CabineFormat) => {
    setFormat(selected);
    setNotice(null);
    setUploadWarning(null);
    if (captureMode === 'camera') {
      void startCameraFlow();
    } else {
      setScreen('upload');
    }
  };

  const handleSwitchToUploadFromCamera = () => {
    stopCamera();
    setCaptureMode('upload');
    setUploadWarning(null);
    setScreen('upload');
  };

  const handleBackToStart = () => {
    stopCamera();
    setPhotos([]);
    setUploadSlots([null, null, null, null]);
    setEdits(createDefaultEdits());
    historyRef.current = [];
    setHistoryCount(0);
    setFinalResult(null);
    setRenderError(null);
    setCameraError(null);
    setUploadWarning(null);
    setNotice(null);
    imgCacheRef.current.clear();
    setScreen('start');
  };

  const handleOpenStore = () => {
    const boothPhotos: MidiaFireBoothPhoto[] = [];
    const preselectedIds: string[] = [];
    const now = Date.now();

    if (finalResult?.dataUrl) {
      const id = `cabine_2027_${finalResult.format}_${now}`;
      boothPhotos.push({
        id,
        label: finalResult.format === 'fita' ? 'Fita Cabine 2027' : 'Quadro Cabine 2027',
        source: finalResult.format === 'fita' ? 'cabine_story' : 'cabine_post',
        designName: finalResult.format === 'fita' ? 'Fita Polaroid' : 'Quadro Polaroid',
        dataUrl: finalResult.dataUrl,
        createdAt: now,
      });
      preselectedIds.push(id);
    }

    photos.slice(0, TOTAL_PHOTOS).forEach((dataUrl, idx) => {
      if (!dataUrl) return;
      boothPhotos.push({
        id: `cabine_2027_foto_${idx + 1}_${now}`,
        label: `Foto ${idx + 1} da cabine`,
        source: 'cabine_post',
        designName: `Foto ${idx + 1}`,
        dataUrl,
        createdAt: now + idx + 1,
      });
    });

    if (boothPhotos.length > 0) {
      saveBoothPhotosForStore(boothPhotos, preselectedIds);
    }

    navigateToPublicRoute('loja-midia-fire');
  };

  // Upload handlers (supports iPhone HEIC/JPG/PNG/WebP with clear Portuguese error messages)
  const triggerUploadPicker = (targetSlot: number | null) => {
    uploadReplaceTargetRef.current = targetSlot;
    if (uploadInputRef.current) {
      uploadInputRef.current.value = '';
      uploadInputRef.current.multiple = targetSlot === null;
      uploadInputRef.current.click();
    }
  };

  const handleUploadFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const files = Array.from(fileList);
    const targetSlot = uploadReplaceTargetRef.current;
    uploadReplaceTargetRef.current = null;

    setUploadBusy(true);
    setUploadWarning(null);

    const errors: string[] = [];
    const nextSlots = [...uploadSlots];

    if (targetSlot !== null) {
      try {
        const decoded = await decodeUploadedPhotoFile(files[0]);
        nextSlots[targetSlot] = decoded;
      } catch (err: any) {
        errors.push(err?.message || 'Não foi possível abrir a foto selecionada.');
      }
    } else {
      // Fill empty slots first, then overwrite from slot 0 if user picked 4+ fresh photos
      const emptyIndices = nextSlots
        .map((v, idx) => (v === null ? idx : -1))
        .filter((idx) => idx >= 0);

      let cursor = 0;
      for (const file of files) {
        let slotIdx: number;
        if (emptyIndices.length > 0 && cursor < emptyIndices.length) {
          slotIdx = emptyIndices[cursor];
        } else if (cursor < TOTAL_PHOTOS) {
          slotIdx = cursor;
        } else {
          break;
        }

        try {
          const decoded = await decodeUploadedPhotoFile(file);
          nextSlots[slotIdx] = decoded;
          cursor += 1;
        } catch (err: any) {
          errors.push(err?.message || `Não foi possível abrir "${file.name}".`);
        }
      }
    }

    setUploadSlots(nextSlots);
    setUploadBusy(false);

    if (errors.length > 0) {
      setUploadWarning(errors[0]);
    }
  };

  const handleRemoveUploadSlot = (idx: number) => {
    setUploadSlots((prev) => {
      const copy = [...prev];
      copy[idx] = null;
      return copy;
    });
    setPhotos((prev) => {
      const copy = [...prev];
      copy[idx] = '';
      return copy;
    });
    setEdits((prev) => {
      const copy = cloneEdits(prev);
      copy[idx] = { ...DEFAULT_PHOTO_EDIT };
      return copy;
    });
  };

  const uploadCount = uploadSlots.filter(Boolean).length;

  const handleOpenUploadSlotInStudio = (slotIdx: number) => {
    const syncedPhotos = Array.from({ length: TOTAL_PHOTOS }, (_, i) => uploadSlots[i] || '');
    if (!syncedPhotos[slotIdx]) return;
    historyRef.current = [];
    setHistoryCount(0);
    setPhotos(syncedPhotos);
    setActiveSlot(slotIdx);
    setNotice(null);
    setRenderError(null);
    setFinalResult(null);
    setScreen('studio');
  };

  const handleProceedFromUpload = () => {
    const complete = uploadSlots.filter((s): s is string => Boolean(s));
    if (complete.length < TOTAL_PHOTOS) return;
    const syncedPhotos = Array.from({ length: TOTAL_PHOTOS }, (_, i) => uploadSlots[i] || '');
    historyRef.current = [];
    setHistoryCount(0);
    setPhotos(syncedPhotos);
    setActiveSlot(0);
    setNotice(null);
    setRenderError(null);
    setFinalResult(null);
    setScreen('studio');
  };

  // Studio Editing Helpers
  const updateActiveEdit = (patch: Partial<CabinePhotoEdit>, recordUndo = false) => {
    if (recordUndo) {
      pushUndoSnapshot(photos, edits);
    }
    setEdits((prev) => {
      const next = cloneEdits(prev);
      next[activeSlot] = {
        ...next[activeSlot],
        ...patch,
      };
      return next;
    });
  };

  const handleSliderStart = () => {
    if (!sliderSnapshotPendingRef.current) {
      pushUndoSnapshot(photos, edits);
      sliderSnapshotPendingRef.current = true;
    }
  };

  const handleSliderChange = (patch: Partial<CabinePhotoEdit>) => {
    updateActiveEdit(patch, false);
  };

  const handleSliderEnd = () => {
    sliderSnapshotPendingRef.current = false;
  };

  const handleRotateActive = () => {
    pushUndoSnapshot(photos, edits);
    const nextRotation = ((activeEdit.rotation + 90) % 360) as CabineRotation;
    setEdits((prev) => {
      const next = cloneEdits(prev);
      next[activeSlot] = {
        ...next[activeSlot],
        rotation: nextRotation,
        panX: 0,
        panY: 0,
      };
      return next;
    });
  };

  const handleMoveSlotOrder = (direction: -1 | 1) => {
    const targetIdx = activeSlot + direction;
    if (targetIdx < 0 || targetIdx >= TOTAL_PHOTOS) return;
    pushUndoSnapshot(photos, edits);

    setPhotos((prev) => {
      const next = [...prev];
      const temp = next[activeSlot];
      next[activeSlot] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });

    setEdits((prev) => {
      const next = cloneEdits(prev);
      const temp = next[activeSlot];
      next[activeSlot] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });

    if (captureMode === 'upload') {
      setUploadSlots((prev) => {
        const next = [...prev];
        const temp = next[activeSlot];
        next[activeSlot] = next[targetIdx];
        next[targetIdx] = temp;
        return next;
      });
    }

    setActiveSlot(targetIdx);
  };

  const handleStudioReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setNotice(null);
    try {
      const decoded = await decodeUploadedPhotoFile(file);
      pushUndoSnapshot(photos, edits);
      setPhotos((prev) => {
        const next = [...prev];
        next[activeSlot] = decoded;
        return next;
      });
      setEdits((prev) => {
        const next = cloneEdits(prev);
        next[activeSlot] = { ...DEFAULT_PHOTO_EDIT };
        return next;
      });
      if (captureMode === 'upload') {
        setUploadSlots((prev) => {
          const next = [...prev];
          next[activeSlot] = decoded;
          return next;
        });
      }
    } catch (err: any) {
      setNotice(err?.message || 'Não foi possível abrir esta foto.');
    }
  };

  // Interactive Pointer Panning inside Studio Canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    const cached = imgCacheRef.current.get(activePhotoSrc);
    if (!canvas || !cached) return;

    const rect = canvas.getBoundingClientRect();
    const layoutW = format === 'fita' ? FITA_LAYOUT.cellWidth : QUADRO_LAYOUT.cellWidth;
    const layoutH = format === 'fita' ? FITA_LAYOUT.cellHeight : QUADRO_LAYOUT.cellHeight;
    const placement = computeCoverPlacement(
      cached.naturalWidth || cached.width,
      cached.naturalHeight || cached.height,
      layoutW,
      layoutH,
      activeEdit.zoom,
      activeEdit.panX,
      activeEdit.panY,
      activeEdit.rotation
    );

    const scaleToCssX = rect.width / layoutW;
    const scaleToCssY = rect.height / layoutH;

    canvas.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: activeEdit.panX,
      startPanY: activeEdit.panY,
      maxShiftX: placement.maxShiftX * scaleToCssX,
      maxShiftY: placement.maxShiftY * scaleToCssY,
      pushedUndo: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;

    if (!drag.pushedUndo) {
      pushUndoSnapshot(photos, edits);
      drag.pushedUndo = true;
    }

    const nextPanX =
      drag.maxShiftX > 1
        ? Math.max(-1, Math.min(1, drag.startPanX + dx / drag.maxShiftX))
        : 0;
    const nextPanY =
      drag.maxShiftY > 1
        ? Math.max(-1, Math.min(1, drag.startPanY + dy / drag.maxShiftY))
        : 0;

    setEdits((prev) => {
      const next = cloneEdits(prev);
      next[activeSlot] = {
        ...next[activeSlot],
        panX: nextPanX,
        panY: nextPanY,
      };
      return next;
    });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
      dragStateRef.current = null;
    }
  };

  // Optional 2-finger pinch-to-zoom on touch screens
  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      multiTouchPinchRef.current = {
        startDist: Math.hypot(dx, dy),
        startZoom: activeEdit.zoom,
        pushedUndo: false,
      };
    }
  };

  const handleCanvasTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && multiTouchPinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / Math.max(10, multiTouchPinchRef.current.startDist);
      const nextZoom = Math.max(1, Math.min(3, multiTouchPinchRef.current.startZoom * ratio));

      if (!multiTouchPinchRef.current.pushedUndo) {
        pushUndoSnapshot(photos, edits);
        multiTouchPinchRef.current.pushedUndo = true;
      }

      setEdits((prev) => {
        const next = cloneEdits(prev);
        next[activeSlot] = {
          ...next[activeSlot],
          zoom: Number(nextZoom.toFixed(2)),
        };
        return next;
      });
    }
  };

  const handleCanvasTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length < 2) {
      multiTouchPinchRef.current = null;
    }
  };

  // Finish Studio -> Render High-Res Polaroid -> Interactive Tap-to-Reveal (or 10s auto-reveal)
  const triggerRevealNow = useCallback(() => {
    if (revealTriggeredRef.current) return;
    revealTriggeredRef.current = true;
    clearAllTimers();
    setRevealStarted(true);
    scheduleTimeout(() => {
      setScreen('ready');
    }, REVEAL_ANIM_MS);
  }, [clearAllTimers, scheduleTimeout]);

  const handleFinishStudio = async () => {
    const readyCount = photos.filter(Boolean).length;
    if (readyCount < TOTAL_PHOTOS) {
      setScreen('upload');
      return;
    }
    if (renderingFinal) return;
    clearAllTimers();
    revealTriggeredRef.current = false;
    setRenderingFinal(true);
    setRenderError(null);
    setNotice(null);
    setRevealStarted(false);
    setRevealSecondsLeft(10);

    try {
      const result = await renderCabinePolaroid(format, photos, edits);
      setFinalResult(result);
      setScreen('reveal');
    } catch {
      setRenderError('Não foi possível montar a foto no aparelho. Tente ajustar e concluir novamente.');
      setScreen('ready');
    } finally {
      setRenderingFinal(false);
    }
  };

  // Auto-reveal after 10 seconds if user doesn't tap
  useEffect(() => {
    if (screen !== 'reveal' || revealStarted) return;

    const autoTimer = window.setTimeout(() => {
      triggerRevealNow();
    }, AUTO_REVEAL_MS);

    const countdownInterval = window.setInterval(() => {
      setRevealSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    return () => {
      window.clearTimeout(autoTimer);
      window.clearInterval(countdownInterval);
    };
  }, [screen, revealStarted, triggerRevealNow]);

  // Ready Actions
  const handleSavePhoto = () => {
    const result = finalResultRef.current;
    if (!result) return;
    setNotice(null);

    void savePreparedImageFiles([result.file]).then((outcome) => {
      if (outcome === 'cancelled') return;
      if (outcome === 'ios_hold_fallback') {
        setIosSaveModalOpen(true);
        return;
      }
      setNotice(
        outcome === 'shared'
          ? 'Toque em "Salvar Imagem" para guardar em Fotos.'
          : 'Foto salva no aparelho!'
      );
    });
  };

  const handleSharePhoto = () => {
    const result = finalResultRef.current;
    if (!result || sharingBusy) return;
    setNotice(null);

    const nav = navigator as Navigator & {
      canShare?: (data?: ShareData) => boolean;
    };

    if (typeof nav.share !== 'function') {
      setNotice('Compartilhamento indisponível neste aparelho. Use "Salvar foto".');
      return;
    }

    const sharePayload: ShareData = {
      files: [result.file],
      title: '2027 Cabine da Virada',
      text: `${CABINE_VERSE_LEAD} ${CABINE_VERSE_TEXT} · ${CABINE_VERSE_REF} — ${CABINE_CHURCH_NAME}`,
    };

    try {
      if (typeof nav.canShare === 'function' && !nav.canShare({ files: [result.file] })) {
        setNotice('Compartilhamento de imagem indisponível neste navegador. Use "Salvar foto".');
        return;
      }
    } catch {
      setNotice('Não foi possível compartilhar agora. Use "Salvar foto".');
      return;
    }

    setSharingBusy(true);
    void nav
      .share(sharePayload)
      .catch((err: any) => {
        if (err?.name === 'AbortError') return;
        if (isAppleMobileDevice()) {
          setNotice('Não foi possível abrir o compartilhamento. Você pode tocar em "Salvar foto".');
        } else {
          setNotice('Compartilhamento não suportado aqui. Use "Salvar foto".');
        }
      })
      .finally(() => {
        setSharingBusy(false);
      });
  };

  const handleReturnToStudioFromReady = () => {
    setNotice(null);
    setRenderError(null);
    setScreen('studio');
  };

  const getCameraErrorContent = (kind: CameraErrorKind) => {
    switch (kind) {
      case 'denied':
        return {
          title: 'Permissão da câmera bloqueada',
          body: 'Libere o acesso à câmera nas configurações do navegador ou envie 4 fotos do celular:',
          steps: [
            'No iPhone (Safari): toque em "AA" na barra de endereço → Ajustes do Site → Câmera → Permitir. Ou em Ajustes → Safari → Câmera.',
            'No Android (Chrome): toque no ícone de cadeado ou configurações ao lado do endereço → Permissões → Câmera → Permitir.',
          ],
        };
      case 'not_found':
        return {
          title: 'Câmera frontal não encontrada',
          body: 'Não encontramos uma câmera disponível neste aparelho. Você pode enviar 4 fotos da galeria.',
          steps: [],
        };
      case 'busy':
        return {
          title: 'Câmera em uso por outro app',
          body: 'Feche outros aplicativos usando a câmera e tente de novo, ou envie suas fotos do celular.',
          steps: [],
        };
      case 'unsupported':
        return {
          title: 'Câmera indisponível neste navegador',
          body: 'Abra pelo Safari (iPhone) ou Chrome (Android) em HTTPS, ou envie 4 fotos direto do celular.',
          steps: [],
        };
      default:
        return {
          title: 'Não foi possível abrir a câmera',
          body: 'Confira a permissão da câmera ou envie 4 fotos do celular.',
          steps: [],
        };
    }
  };

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] w-full flex flex-col overflow-hidden transition-colors duration-200"
      style={{
        fontFamily: SANS_FONT,
        backgroundColor: screen === 'camera' ? '#15120D' : '#FCF8F0',
        color: screen === 'camera' ? '#FFFFFF' : '#231E18',
      }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        onChange={(e) => void handleUploadFilesChange(e)}
        className="hidden"
      />
      <input
        ref={studioReplaceInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        onChange={(e) => void handleStudioReplaceFile(e)}
        className="hidden"
      />

      {/* Main UI */}
      <div className="flex-1 min-h-0 flex flex-col w-full overflow-hidden">
        {/* ============================================================
            TELA 1: INÍCIO
           ============================================================ */}
        {screen === 'start' && (
          <main className="flex-1 h-full min-h-0 flex flex-col items-center justify-center px-5 py-4 sm:py-6 text-center overflow-hidden">
            <div className="w-full max-w-md h-full min-h-0 flex flex-col items-center justify-center gap-4 sm:gap-6">
              <h1 className="shrink-0 flex flex-col items-center leading-none select-none">
                <span
                  className="text-[52px] sm:text-[74px] md:text-[84px] font-normal tracking-tight tabular-nums"
                  style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
                >
                  2027
                </span>
                <span
                  className="mt-0.5 text-[22px] sm:text-[30px] md:text-[34px] font-bold tracking-[0.06em] uppercase"
                  style={{ fontFamily: SANS_FONT, color: '#B38326' }}
                >
                  Cabine
                </span>
                <span
                  className="mt-0.5 text-[19px] sm:text-[25px] md:text-[28px] italic font-normal"
                  style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
                >
                  da virada
                </span>
              </h1>

              {/* Layered Quadro + Fita Polaroid Preview */}
              <div className="shrink min-h-0 flex items-end justify-center gap-2.5 sm:gap-3.5 select-none">
                <PolaroidMockCard variant="quadro" size="hero" />
                <PolaroidMockCard variant="fita" size="hero" />
              </div>

              <div className="shrink-0 w-full max-w-[320px] space-y-2 sm:space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleChooseMode('camera')}
                  className="w-full min-h-[46px] sm:min-h-[50px] px-7 rounded-full bg-[#9B6E19] hover:bg-[#875F15] active:scale-[0.985] text-white font-semibold text-[14px] sm:text-[15px] tracking-wide transition-all cursor-pointer whitespace-nowrap shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B6E19]"
                >
                  Tirar fotos
                </button>

                <button
                  type="button"
                  onClick={() => handleChooseMode('upload')}
                  className="w-full min-h-[44px] sm:min-h-[48px] px-7 rounded-full bg-transparent hover:bg-[#F3E9D6]/60 border-[1.5px] border-[#9B6E19] text-[#875E12] font-semibold text-[14px] sm:text-[15px] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B6E19]"
                >
                  Enviar do celular
                </button>

                <button
                  type="button"
                  onClick={handleOpenStore}
                  className="w-full min-h-[42px] sm:min-h-[44px] px-5 rounded-full bg-[#F3E9D6]/75 hover:bg-[#EADBC0] border border-[#D4B883] text-[#5C4A2E] font-semibold text-[12.5px] sm:text-[13px] transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B6E19]"
                >
                  <ShoppingBag className="w-4 h-4 text-[#9B6E19] shrink-0" />
                  <span>Comprar fotos e quadros na loja</span>
                </button>
              </div>

              <p className="shrink-0 text-[11px] sm:text-xs text-[#63584A]">
                PTB Mídia · {CABINE_CHURCH_NAME}
              </p>
            </div>
          </main>
        )}

        {/* ============================================================
            TELA 2: FORMATO (Quadro 2×2 ou Fita vertical)
           ============================================================ */}
        {screen === 'format' && (
          <main className="flex-1 h-full min-h-0 flex flex-col items-center justify-between px-4 sm:px-6 pt-3 pb-5 sm:pb-8 text-center overflow-hidden">
            <div className="shrink-0 w-full max-w-md flex items-center justify-between min-h-[44px]">
              <button
                type="button"
                onClick={handleBackToStart}
                aria-label="Voltar ao início"
                className="min-h-[44px] min-w-[44px] -ml-2 rounded-full flex items-center justify-center text-[#5C4A2E] hover:bg-[#EFE4D1] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-[18px] sm:text-[21px] font-bold text-[#231E18]">
                Escolha o formato
              </h2>
              <div className="w-[44px]" aria-hidden="true" />
            </div>

            <div className="flex-1 min-h-0 w-full max-w-md grid grid-cols-2 gap-3 sm:gap-6 items-end content-center">
              <button
                type="button"
                onClick={() => handleChooseFormat('quadro')}
                className="group w-full flex flex-col items-center justify-end gap-2.5 p-2 rounded-2xl transition-transform active:scale-[0.985] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9B6E19]"
              >
                <div className="w-full flex justify-center transition-transform group-hover:-translate-y-0.5">
                  <PolaroidMockCard variant="quadro" size="picker" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-[15px] font-semibold text-[#231E18]">Quadro</div>
                  <div className="text-[11px] sm:text-xs text-[#6E6355]">Grade 2×2 · 10×15 cm</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleChooseFormat('fita')}
                className="group w-full flex flex-col items-center justify-end gap-2.5 p-2 rounded-2xl transition-transform active:scale-[0.985] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#9B6E19]"
              >
                <div className="w-full flex justify-center transition-transform group-hover:-translate-y-0.5">
                  <PolaroidMockCard variant="fita" size="picker" />
                </div>
                <div className="space-y-0.5">
                  <div className="text-[15px] font-semibold text-[#231E18]">Fita</div>
                  <div className="text-[11px] sm:text-xs text-[#6E6355]">4 fotos na vertical</div>
                </div>
              </button>
            </div>

            <p className="shrink-0 text-xs text-[#7A6C56]">
              Toque em um formato para continuar
            </p>
          </main>
        )}

        {/* ============================================================
            TELA 3A: CÂMERA FRONTAL / TRASEIRA (DISPARO MANUAL · 8 SEGUNDOS)
           ============================================================ */}
        {screen === 'camera' && (
          <main className="flex-1 h-full min-h-0 flex flex-col items-center justify-between px-4 sm:px-6 pt-3 pb-4 sm:pb-5 overflow-hidden">
            <div className="shrink-0 w-full max-w-md flex items-center justify-between gap-2 min-h-[44px]">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setScreen('format');
                }}
                aria-label="Voltar para escolha de formato"
                className="min-h-[44px] min-w-[44px] -ml-2 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="flex-1 text-center text-[14px] sm:text-base font-semibold text-white tabular-nums truncate">
                {cameraError
                  ? 'Acesso à câmera'
                  : !cameraReady
                  ? switchingCamera
                    ? 'Trocando câmera...'
                    : 'Abrindo câmera...'
                  : countdown !== null
                  ? `Foto ${Math.min(currentShotIndex + 1, TOTAL_PHOTOS)} de ${TOTAL_PHOTOS} · faça a pose!`
                  : `Foto ${Math.min(photos.length + 1, TOTAL_PHOTOS)} de ${TOTAL_PHOTOS} · ${cameraFacing === 'user' ? 'Frontal' : 'Traseira'}`}
              </div>

              {!cameraError ? (
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  disabled={countdown !== null || switchingCamera}
                  aria-label={cameraFacing === 'user' ? 'Usar câmera traseira' : 'Usar câmera frontal'}
                  title={cameraFacing === 'user' ? 'Trocar para câmera traseira' : 'Trocar para câmera frontal'}
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-full flex items-center justify-center text-white/90 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                >
                  <SwitchCamera className="w-5 h-5" />
                </button>
              ) : (
                <div className="w-[44px] shrink-0" aria-hidden="true" />
              )}
            </div>

            {cameraError ? (
              <div className="w-full max-w-sm my-auto max-h-full rounded-[24px] bg-[#221D16] border border-white/10 p-4 sm:p-6 space-y-2.5 sm:space-y-3.5 text-center overflow-hidden">
                {(() => {
                  const info = getCameraErrorContent(cameraError);
                  return (
                    <>
                      <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#B38326]/20 text-[#E0B354] flex items-center justify-center mx-auto">
                        <AlertCircle className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>
                      <h2 className="text-base sm:text-lg font-semibold text-white leading-snug">
                        {info.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#D6CEC2] leading-relaxed">
                        {info.body}
                      </p>
                      {info.steps.length > 0 && (
                        <ul className="text-left text-[11px] sm:text-xs text-[#C8BEB0] space-y-1.5 sm:space-y-2 bg-black/25 rounded-2xl p-3 sm:p-4 leading-snug">
                          {info.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      )}
                      <div className="pt-1 space-y-2">
                        <button
                          type="button"
                          onClick={handleSwitchToUploadFromCamera}
                          className="w-full min-h-[44px] sm:min-h-[48px] px-6 rounded-full bg-[#B38326] hover:bg-[#9C711F] text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Enviar do celular
                        </button>
                        <button
                          type="button"
                          onClick={() => void startCameraFlow(cameraFacingRef.current, photosRef.current.length > 0)}
                          className="w-full min-h-[42px] sm:min-h-[44px] px-6 rounded-full border border-white/25 hover:bg-white/10 text-white font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Tentar novamente
                        </button>
                        <button
                          type="button"
                          onClick={handleBackToStart}
                          className="w-full min-h-[36px] px-5 rounded-full text-[#C8BEB0] hover:text-white text-xs font-medium transition-colors cursor-pointer"
                        >
                          Voltar ao início
                        </button>
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : (
              <>
                <div className="w-full max-w-[420px] flex-1 min-h-0 flex items-center justify-center my-1.5 overflow-hidden">
                  <div className="relative w-full h-full rounded-[24px] overflow-hidden bg-[#26211A]">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className={`w-full h-full object-cover ${cameraFacing === 'user' ? 'scale-x-[-1]' : ''}`}
                    />

                    {countdown !== null && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                        <span
                          className="text-[112px] sm:text-[140px] font-normal text-white leading-none select-none tabular-nums drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
                          style={{ fontFamily: SERIF_FONT }}
                        >
                          {countdown}
                        </span>
                      </div>
                    )}

                    {!cameraReady && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#26211A] text-[#E6DDD0] text-sm gap-2 px-6 text-center">
                        <span>
                          {switchingCamera
                            ? 'Trocando câmera...'
                            : `Permitir acesso à câmera ${cameraFacing === 'user' ? 'frontal' : 'traseira'}...`}
                        </span>
                      </div>
                    )}

                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 bg-white pointer-events-none transition-opacity duration-150 ${
                        flashActive ? 'opacity-90' : 'opacity-0'
                      }`}
                    />
                  </div>
                </div>

                {/* Manual Shutter Trigger + 4 Progress Dots */}
                <div className="shrink-0 w-full max-w-[360px] flex flex-col items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleTriggerSingleShot}
                    disabled={!cameraReady || countdown !== null || switchingCamera || photos.length >= TOTAL_PHOTOS}
                    className="w-full min-h-[48px] sm:min-h-[52px] px-6 rounded-full bg-[#B38326] hover:bg-[#9C711F] disabled:opacity-55 active:scale-[0.985] text-white font-semibold text-[14px] sm:text-[15px] flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-lg"
                  >
                    <Camera className="w-5 h-5 shrink-0" />
                    <span>
                      {countdown !== null
                        ? `Preparando... (${countdown}s)`
                        : 'Tirar foto (8 segundos)'}
                    </span>
                  </button>

                  <div
                    className="flex items-center justify-center gap-3"
                    role="status"
                    aria-label={`${photos.length} de ${TOTAL_PHOTOS} fotos tiradas`}
                  >
                    {Array.from({ length: TOTAL_PHOTOS }).map((_, idx) => {
                      const isCaptured = idx < photos.length;
                      const isActive = idx === photos.length && cameraReady;
                      return (
                        <span
                          key={idx}
                          className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full transition-colors duration-200 ${
                            isCaptured || isActive ? 'bg-[#D9A438]' : 'bg-[#574E42]'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </main>
        )}

        {/* ============================================================
            TELA 3B: ENVIO DO CELULAR (ESCOLHER 4 FOTOS)
           ============================================================ */}
        {screen === 'upload' && (
          <main className="flex-1 h-full min-h-0 flex flex-col items-center justify-between px-4 sm:px-5 pt-3 pb-4 sm:pb-6 text-center overflow-hidden">
            <div className="shrink-0 w-full max-w-md flex flex-col items-center">
              <div className="w-full flex items-center justify-between min-h-[44px]">
                <button
                  type="button"
                  onClick={() => setScreen('format')}
                  aria-label="Voltar para escolha de formato"
                  className="min-h-[44px] min-w-[44px] -ml-2 rounded-full flex items-center justify-center text-[#5C4A2E] hover:bg-[#EFE4D1] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="text-[18px] sm:text-[19px] font-bold text-[#231E18]">
                  Escolha 4 fotos
                </h2>
                <div className="w-[44px]" aria-hidden="true" />
              </div>

              <p className="mt-0.5 text-[11px] sm:text-xs text-[#6E6355] max-w-xs leading-snug">
                Formato <strong>{format === 'quadro' ? 'Quadro' : 'Fita'}</strong> · aceita iPhone e Android. Tudo fica no aparelho.
              </p>

              {uploadWarning && (
                <div
                  role="alert"
                  className="mt-2 w-full max-w-sm rounded-2xl bg-[#FDECEA] border border-[#E5B3AC] px-3 py-2 text-[11px] text-[#6D251D] flex items-start gap-2 text-left"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span className="flex-1 leading-snug">{uploadWarning}</span>
                  <button
                    type="button"
                    onClick={() => setUploadWarning(null)}
                    aria-label="Fechar aviso"
                    className="p-0.5 text-[#6D251D] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 w-full max-w-[340px] my-3 grid grid-cols-2 grid-rows-2 gap-2.5">
              {uploadSlots.map((src, idx) => (
                <div key={idx} className="relative min-h-0 h-full">
                  <button
                    type="button"
                    disabled={uploadBusy}
                    onClick={() => triggerUploadPicker(src ? idx : null)}
                    className={`w-full h-full rounded-2xl overflow-hidden border-2 transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer ${
                      src
                        ? 'border-[#B38326] bg-white shadow-sm'
                        : 'border-dashed border-[#C7B089] bg-[#F6EFE2] hover:bg-[#EFE5D1]'
                    }`}
                  >
                    {src ? (
                      <img
                        src={src}
                        alt={`Foto ${idx + 1} escolhida`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <>
                        <ImagePlus className="w-6 h-6 text-[#9B6E19]" />
                        <span className="text-xs font-semibold text-[#5C4A2E]">
                          Foto {idx + 1}
                        </span>
                      </>
                    )}
                  </button>

                  {src && (
                    <button
                      type="button"
                      onClick={() => handleRemoveUploadSlot(idx)}
                      aria-label={`Remover foto ${idx + 1}`}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {src && (
                    <button
                      type="button"
                      onClick={() => handleOpenUploadSlotInStudio(idx)}
                      aria-label={`Ajustar foto ${idx + 1}`}
                      className="absolute bottom-2 right-2 min-h-[26px] px-2.5 rounded-full bg-white/95 hover:bg-white text-[#5C4A2E] text-[11px] font-semibold flex items-center gap-1 shadow-md border border-[#D4B883] cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3 text-[#9B6E19]" />
                      <span>Ajustar</span>
                    </button>
                  )}

                  {src && (
                    <span className="absolute bottom-2 left-2 w-6 h-6 rounded-full bg-[#9B6E19] text-white text-[11px] font-bold flex items-center justify-center shadow">
                      {idx + 1}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="shrink-0 w-full max-w-[340px] space-y-2">
              {uploadCount < TOTAL_PHOTOS && (
                <button
                  type="button"
                  disabled={uploadBusy}
                  onClick={() => triggerUploadPicker(null)}
                  className="w-full min-h-[46px] sm:min-h-[50px] px-6 rounded-full bg-[#9B6E19] hover:bg-[#875F15] disabled:opacity-60 text-white font-semibold text-[14px] sm:text-[15px] transition-colors cursor-pointer"
                >
                  {uploadBusy
                    ? 'Abrindo fotos...'
                    : uploadCount === 0
                    ? 'Selecionar fotos'
                    : `Escolher mais (${uploadCount}/${TOTAL_PHOTOS})`}
                </button>
              )}

              {uploadCount === TOTAL_PHOTOS && (
                <>
                  <button
                    type="button"
                    disabled={uploadBusy}
                    onClick={handleProceedFromUpload}
                    className="w-full min-h-[46px] sm:min-h-[50px] px-6 rounded-full bg-[#9B6E19] hover:bg-[#875F15] text-white font-semibold text-[14px] sm:text-[15px] transition-colors cursor-pointer shadow-sm"
                  >
                    Ajustar fotos
                  </button>
                  <button
                    type="button"
                    disabled={uploadBusy}
                    onClick={() => triggerUploadPicker(null)}
                    className="w-full min-h-[40px] px-6 rounded-full border border-[#9B6E19] text-[#875E12] font-medium text-sm cursor-pointer"
                  >
                    Trocar todas
                  </button>
                </>
              )}
            </div>
          </main>
        )}

        {/* ============================================================
            TELA 4: ESTÚDIO (enquadramento: mover, zoom, girar, trocar, reordenar, desfazer)
           ============================================================ */}
        {screen === 'studio' && (
          <main className="flex-1 h-full min-h-0 flex flex-col items-center justify-between px-4 sm:px-5 pt-2.5 pb-3.5 sm:pb-5 overflow-hidden">
            <div className="shrink-0 w-full max-w-md flex items-center justify-between min-h-[40px] sm:min-h-[44px]">
              <button
                type="button"
                onClick={() => setScreen(captureMode === 'upload' ? 'upload' : 'format')}
                aria-label="Voltar"
                className="min-h-[40px] min-w-[40px] -ml-2 rounded-full flex items-center justify-center text-[#5C4A2E] hover:bg-[#EFE4D1] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h2 className="text-[17px] sm:text-[19px] font-bold text-[#231E18]">Ajuste sua foto</h2>
              <div className="w-[40px]" aria-hidden="true" />
            </div>

            <div className="flex-1 min-h-0 w-full max-w-[360px] flex flex-col items-center justify-between gap-2 sm:gap-2.5 pt-1">
              {/* Interactive Canvas Preview scaling cleanly to remaining viewport height */}
              <div className="flex-1 min-h-0 w-full flex flex-col items-center justify-center gap-1 overflow-hidden">
                <div className="flex-1 min-h-0 w-full flex items-center justify-center p-1">
                  <canvas
                    ref={previewCanvasRef}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                    onPointerCancel={handleCanvasPointerUp}
                    onTouchStart={handleCanvasTouchStart}
                    onTouchMove={handleCanvasTouchMove}
                    onTouchEnd={handleCanvasTouchEnd}
                    className="block max-h-full max-w-full w-auto h-auto ring-2 ring-[#B38326] bg-[#E8DFD2] shadow-[0_10px_28px_rgba(92,68,26,0.12)] touch-none cursor-grab active:cursor-grabbing select-none"
                    style={{ aspectRatio: String(cellAspectRatio) }}
                    aria-label={`Prévia da foto ${activeSlot + 1}. Arraste para mover e enquadrar.`}
                  />
                </div>
                <span className="shrink-0 text-[11px] text-[#7A6C56]">
                  Arraste para mover e enquadrar
                </span>
              </div>

              {/* Photo Slot Selector Pills + Compact Filmstrip */}
              <div className="shrink-0 w-full flex flex-col items-center gap-1.5">
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleMoveSlotOrder(-1)}
                    disabled={activeSlot === 0}
                    aria-label="Mover foto para antes"
                    title="Mover para antes"
                    className="w-8 h-8 rounded-full border border-[#C9A86A] text-[#875E12] disabled:opacity-35 hover:bg-[#F3E9D6] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>

                  {Array.from({ length: TOTAL_PHOTOS }).map((_, idx) => {
                    const selected = idx === activeSlot;
                    const hasPhoto = Boolean(photos[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!hasPhoto}
                        onClick={() => setActiveSlot(idx)}
                        aria-label={`Editar foto ${idx + 1}`}
                        aria-pressed={selected}
                        className={`w-8 h-8 rounded-full text-[13px] font-semibold tabular-nums transition-colors ${
                          !hasPhoto
                            ? 'bg-[#F5EDE0] text-[#B3A38B] border border-dashed border-[#D8C7AB] cursor-not-allowed'
                            : selected
                            ? 'bg-[#B38326] text-white border border-[#B38326] cursor-pointer'
                            : 'bg-transparent text-[#875E12] border border-[#C9A86A] hover:bg-[#F3E9D6] cursor-pointer'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => handleMoveSlotOrder(1)}
                    disabled={activeSlot === TOTAL_PHOTOS - 1}
                    aria-label="Mover foto para depois"
                    title="Mover para depois"
                    className="w-8 h-8 rounded-full border border-[#C9A86A] text-[#875E12] disabled:opacity-35 hover:bg-[#F3E9D6] flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Compact Reorder Filmstrip */}
                <div className="flex items-center justify-center gap-1.5">
                  {Array.from({ length: TOTAL_PHOTOS }).map((_, idx) => {
                    const src = photos[idx];
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!src}
                        onClick={() => setActiveSlot(idx)}
                        className={`w-8 h-8 rounded-lg overflow-hidden border-2 transition-all flex items-center justify-center ${
                          !src
                            ? 'border-dashed border-[#D8C7AB] bg-[#F5EDE0] text-[10px] text-[#9B8970] cursor-not-allowed'
                            : idx === activeSlot
                            ? 'border-[#B38326] scale-105 shadow-sm cursor-pointer'
                            : 'border-[#E2D4BC] opacity-75 hover:opacity-100 cursor-pointer'
                        }`}
                      >
                        {src ? (
                          <img src={src} alt={`Miniatura ${idx + 1}`} className="w-full h-full object-cover" />
                        ) : (
                          <span>{idx + 1}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Zoom Slider only (framing adjustment — no brightness/contrast/filters) */}
              <div
                className="shrink-0 w-full"
                onPointerUp={handleSliderEnd}
                onTouchEnd={handleSliderEnd}
              >
                <GoldSlider
                  id="cabine-zoom"
                  label="Zoom"
                  min={1}
                  max={3}
                  step={0.02}
                  value={activeEdit.zoom}
                  displayValue={`${activeEdit.zoom.toFixed(1)}×`}
                  onStartAdjust={handleSliderStart}
                  onChange={(v) => handleSliderChange({ zoom: v })}
                />
              </div>

              {/* Action Pills: Girar, Trocar, Desfazer */}
              <div className="shrink-0 w-full flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleRotateActive}
                  className="min-h-[34px] px-3.5 rounded-full border border-[#C9A86A] text-[#875E12] hover:bg-[#F3E9D6] text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Girar</span>
                </button>

                <button
                  type="button"
                  onClick={() => studioReplaceInputRef.current?.click()}
                  className="min-h-[34px] px-3.5 rounded-full border border-[#C9A86A] text-[#875E12] hover:bg-[#F3E9D6] text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Trocar</span>
                </button>

                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={historyCount === 0}
                  className="min-h-[34px] px-3.5 rounded-full border border-[#C9A86A] text-[#875E12] disabled:opacity-40 hover:bg-[#F3E9D6] text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Desfazer</span>
                </button>
              </div>

              {notice && (
                <div
                  role="status"
                  className="shrink-0 w-full rounded-2xl bg-[#F3E9D6] border border-[#D8C299] px-3 py-2 text-[11px] text-[#3A2F1E] flex items-center justify-between gap-2 text-left"
                >
                  <span className="leading-snug">{notice}</span>
                  <button
                    type="button"
                    onClick={() => setNotice(null)}
                    aria-label="Fechar aviso"
                    className="p-0.5 text-[#63584A] cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Primary CTA: Concluir (or Voltar para fotos when <4 uploaded) */}
              <button
                type="button"
                disabled={renderingFinal}
                onClick={() => void handleFinishStudio()}
                className="shrink-0 w-full min-h-[44px] sm:min-h-[48px] px-6 rounded-full bg-[#9B6E19] hover:bg-[#875F15] disabled:opacity-60 active:scale-[0.985] text-white font-semibold text-[14px] sm:text-[15px] transition-all cursor-pointer shadow-sm"
              >
                {renderingFinal
                  ? 'Montando foto...'
                  : photos.filter(Boolean).length < TOTAL_PHOTOS
                  ? `Voltar para fotos (${photos.filter(Boolean).length}/${TOTAL_PHOTOS})`
                  : 'Concluir'}
              </button>
            </div>
          </main>
        )}

        {/* ============================================================
            TELA 5A: REVELAÇÃO POLAROID (toque para revelar ou auto em 10s)
           ============================================================ */}
        {screen === 'reveal' && finalResult && (
          <main
            onClick={triggerRevealNow}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerRevealNow();
              }
            }}
            aria-label="Toque para revelar sua foto Polaroid"
            className="flex-1 h-full min-h-0 flex flex-col items-center justify-center px-5 py-4 sm:py-6 text-center cursor-pointer select-none overflow-hidden focus-visible:outline-none"
          >
            <div className="w-full h-full min-h-0 flex flex-col items-center justify-center gap-4">
              <div
                className={`relative max-w-full bg-white shadow-[0_18px_46px_rgba(92,68,26,0.18)] border border-[#EFE6D7] transition-transform duration-700 ease-out overflow-hidden ${
                  revealStarted ? 'scale-100' : 'scale-[0.97]'
                }`}
                style={{
                  height: finalResult.format === 'fita' ? 'min(70dvh, 240vw)' : 'min(68dvh, 125vw)',
                  aspectRatio: finalResult.format === 'fita' ? '1 / 3' : '2 / 3',
                }}
              >
                {/* Exact High-Res Polaroid underneath */}
                <img
                  src={finalResult.dataUrl}
                  alt="Foto Polaroid revelando"
                  className="w-full h-full object-contain block pointer-events-none"
                />

                {/* Developing film chemical overlay that dissolves cleanly upon tap or after 10s */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 bg-[#1B1712] transition-opacity duration-[900ms] ease-out pointer-events-none ${
                    revealStarted ? 'opacity-0' : 'opacity-[0.88]'
                  }`}
                />

                {/* Subtle Polaroid white paper frame shimmer visible even before developing */}
                <div
                  aria-hidden="true"
                  className={`absolute inset-0 pointer-events-none transition-opacity duration-[700ms] ${
                    revealStarted ? 'opacity-0' : 'opacity-100'
                  } border-[12px] border-white ${
                    finalResult.format === 'fita' ? 'border-b-[38px]' : 'border-b-[68px]'
                  }`}
                />
              </div>

              {!revealStarted && (
                <div className="shrink-0 space-y-0.5">
                  <p className="text-[13px] font-medium text-[#875E12] tracking-wide animate-cabine-hint">
                    toque para revelar
                  </p>
                  <p className="text-[11px] text-[#8E816E] tabular-nums">
                    revelação automática em {revealSecondsLeft}s
                  </p>
                </div>
              )}
            </div>
          </main>
        )}

        {/* ============================================================
            TELA 5B: PRONTA ("Sua foto está pronta!")
           ============================================================ */}
        {screen === 'ready' && (
          <main className="flex-1 h-full min-h-0 flex flex-col items-center justify-between px-4 sm:px-5 pt-3 pb-4 sm:py-6 text-center overflow-hidden">
            <div className="w-full max-w-[360px] h-full min-h-0 flex flex-col items-center justify-between gap-2.5 sm:gap-3.5">
              <h2
                className="shrink-0 text-[26px] sm:text-[32px] italic font-normal leading-tight"
                style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
              >
                {renderError ? 'Ops!' : 'Sua foto está pronta!'}
              </h2>

              {renderError ? (
                <div className="my-auto w-full rounded-[20px] bg-white p-6 shadow-[0_12px_32px_rgba(92,68,26,0.1)] space-y-4">
                  <p className="text-sm text-[#231E18] leading-relaxed">{renderError}</p>
                  <button
                    type="button"
                    onClick={handleReturnToStudioFromReady}
                    className="w-full min-h-[48px] px-6 rounded-full bg-[#9B6E19] hover:bg-[#875F15] text-white font-semibold text-sm cursor-pointer"
                  >
                    Voltar ao estúdio
                  </button>
                </div>
              ) : (
                <>
                  {finalResult && (
                    <div className="flex-1 min-h-0 w-full flex items-center justify-center py-0.5 overflow-hidden">
                      <img
                        src={finalResult.dataUrl}
                        alt="2027 Cabine da Virada — Até aqui nos ajudou o Senhor — 1 Samuel 7:12"
                        className="block max-h-full max-w-full w-auto h-auto object-contain bg-white shadow-[0_16px_40px_rgba(92,68,26,0.16)] border border-[#EFE6D7] select-none"
                      />
                    </div>
                  )}

                  {notice && (
                    <div
                      role="status"
                      className="shrink-0 w-full rounded-2xl bg-[#F3E9D6] border border-[#D8C299] px-3 py-2 text-[11px] text-[#3A2F1E] flex items-center justify-between gap-2 text-left"
                    >
                      <span className="leading-snug">{notice}</span>
                      <button
                        type="button"
                        onClick={() => setNotice(null)}
                        aria-label="Fechar aviso"
                        className="p-0.5 text-[#63584A] hover:text-[#231E18] cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="shrink-0 w-full space-y-2">
                    <button
                      type="button"
                      onClick={handleSavePhoto}
                      disabled={!finalResult}
                      className="w-full min-h-[44px] sm:min-h-[48px] px-6 rounded-full bg-[#9B6E19] hover:bg-[#875F15] disabled:opacity-50 active:scale-[0.985] text-white font-semibold text-[14px] sm:text-[15px] transition-all cursor-pointer whitespace-nowrap shadow-sm"
                    >
                      Salvar foto
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleSharePhoto}
                        disabled={!finalResult || sharingBusy}
                        className="w-full min-h-[42px] sm:min-h-[44px] px-4 rounded-full bg-transparent hover:bg-[#F3E9D6]/60 disabled:opacity-50 border-[1.5px] border-[#9B6E19] text-[#875E12] font-semibold text-[13px] sm:text-[14px] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Compartilhar
                      </button>

                      <button
                        type="button"
                        onClick={handleBackToStart}
                        className="w-full min-h-[42px] sm:min-h-[44px] px-4 rounded-full bg-transparent hover:bg-[#F3E9D6]/60 border-[1.5px] border-[#C9A86A] text-[#5C4A2E] font-semibold text-[13px] sm:text-[14px] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Tirar outra
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleReturnToStudioFromReady}
                        className="w-full min-h-[42px] sm:min-h-[44px] px-4 rounded-full bg-transparent hover:bg-[#F3E9D6]/60 border-[1.5px] border-[#9B6E19] text-[#875E12] font-semibold text-[13px] sm:text-[14px] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Editar
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenStore}
                        className="w-full min-h-[42px] sm:min-h-[44px] px-3 rounded-full bg-[#F3E9D6] hover:bg-[#EADBC0] border border-[#C9A86A] text-[#5C4A2E] font-semibold text-[12.5px] sm:text-[13px] transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-[#9B6E19] shrink-0" />
                        <span>Comprar na loja</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </main>
        )}
      </div>

      {/* iPhone fallback save modal */}
      {iosSaveModalOpen && finalResult && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-5 gap-4 text-center"
          onClick={() => setIosSaveModalOpen(false)}
        >
          <p className="text-sm text-[#F7F3EA] max-w-xs leading-relaxed">
            Pressione e segure a imagem abaixo e toque em <strong>&ldquo;Salvar em Fotos&rdquo;</strong>.
          </p>
          <img
            src={finalResult.dataUrl}
            alt="2027 Cabine da Virada pronta para salvar"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[68dvh] w-auto shadow-2xl"
          />
          <button
            type="button"
            onClick={() => setIosSaveModalOpen(false)}
            className="min-h-[46px] px-7 rounded-full bg-[#B38326] text-white font-semibold text-sm cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}
    </div>
  );
};
