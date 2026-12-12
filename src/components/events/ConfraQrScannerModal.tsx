import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  CameraOff,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flashlight,
  Image as ImageIcon,
  Keyboard,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  UserCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ConfraFireRegistration, ConfraFireSettings } from '../../types.js';
import { api } from '../../services/api.js';
import { useApp } from '../../context/AppContext.js';
import { formatConfraDateBR } from '../../utils/confraFirePdf.js';

interface ConfraQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  registrations: ConfraFireRegistration[];
  settings: ConfraFireSettings;
  onConfirmPaymentRequest?: (reg: ConfraFireRegistration) => void;
}

type ScanOutcome = 'checked_in_now' | 'already_checked_in' | 'not_found';

interface ScanResultState {
  outcome: ScanOutcome;
  registration: ConfraFireRegistration | null;
  code: string;
  scannedAt: string;
}

interface NativeBarcodeResult {
  rawValue?: string;
}

interface NativeBarcodeDetector {
  detect: (source: ImageBitmapSource) => Promise<NativeBarcodeResult[]>;
}

interface BarcodeDetectorStatic {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

async function createNativeQrDetector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === 'undefined') return null;
  const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorStatic }).BarcodeDetector;
  if (!Ctor) return null;

  try {
    if (typeof Ctor.getSupportedFormats === 'function') {
      const formats = await Ctor.getSupportedFormats();
      if (Array.isArray(formats) && !formats.includes('qr_code')) {
        return null;
      }
    }
    return new Ctor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

function decodeCanvasWithJsQr(
  vid: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  useCenterRoi: boolean
): string | null {
  const vw = vid.videoWidth;
  const vh = vid.videoHeight;
  if (!vw || !vh) return null;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  if (useCenterRoi) {
    // Center ROI matches the on-screen scan reticle for crisp resolution on phone screens
    const side = Math.max(120, Math.round(Math.min(vw, vh) * 0.72));
    const sx = Math.max(0, Math.round((vw - side) / 2));
    const sy = Math.max(0, Math.round((vh - side) / 2));
    const target = Math.min(480, side);
    if (canvas.width !== target || canvas.height !== target) {
      canvas.width = target;
      canvas.height = target;
    }
    ctx.drawImage(vid, sx, sy, side, side, 0, 0, target, target);
  } else {
    const scale = Math.min(1, 640 / Math.max(vw, vh));
    const tw = Math.max(1, Math.round(vw * scale));
    const th = Math.max(1, Math.round(vh * scale));
    if (canvas.width !== tw || canvas.height !== th) {
      canvas.width = tw;
      canvas.height = th;
    }
    ctx.drawImage(vid, 0, 0, vw, vh, 0, 0, tw, th);
  }

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: 'attemptBoth',
  });
  return decoded?.data || null;
}

function extractConfraCode(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) return '';

  // 1. JSON payload from generated QR code
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const candidate = String(parsed.codigo || parsed.id || '').trim();
      if (candidate) return candidate;
    } catch {}
  }

  // 2. URL payload (?confrafire=comprovante&codigo=CF-2026-XXXX)
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('codigo=')) {
    try {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://app.local/?${trimmed}`);
      const c =
        url.searchParams.get('codigo') ||
        url.searchParams.get('code') ||
        url.searchParams.get('id');
      if (c && c.trim()) return c.trim();
    } catch {}
  }

  // 3. Legacy payload CONFRA-FIRE:CF-2026-XXXX:Name
  if (trimmed.startsWith('CONFRA-FIRE:')) {
    const parts = trimmed.split(':');
    if (parts[1]?.trim()) return parts[1].trim();
  }

  // 4. Embedded CF-XXXX-XXXX code
  const cfMatch = trimmed.match(/CF-\d{4}-[A-Z0-9]+/i);
  if (cfMatch) return cfMatch[0].toUpperCase();

  return trimmed;
}

function playBeep(kind: 'success' | 'warning' | 'error') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (freq: number, start: number, dur: number, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(0.15, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };

    if (kind === 'success') {
      tone(659.25, 0, 0.09);
      tone(987.77, 0.08, 0.16);
    } else if (kind === 'warning') {
      tone(440, 0, 0.1, 'triangle');
      tone(440, 0.13, 0.12, 'triangle');
    } else {
      tone(230, 0, 0.2, 'sawtooth');
    }
  } catch {}
}

export const ConfraQrScannerModal: React.FC<ConfraQrScannerModalProps> = ({
  isOpen,
  onClose,
  registrations,
  onConfirmPaymentRequest,
}) => {
  const { user, notify } = useApp();

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mobileTab, setMobileTab] = useState<'scanner' | 'arrived'>('scanner');
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [presentSearch, setPresentSearch] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [reticleFlash, setReticleFlash] = useState<ScanOutcome | null>(null);
  const [scanResult, setScanResult] = useState<ScanResultState | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ key: string; timestamp: number }>({ key: '', timestamp: 0 });
  const isProcessingRef = useRef(false);
  const scanBusyRef = useRef(false);
  const cameraRunRef = useRef(0);
  const lastFrameTickRef = useRef(0);
  const passCountRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const arrivedList = useMemo(() => {
    return registrations
      .filter((r) => r.checkedIn)
      .sort((a, b) => {
        const ta = a.checkInAt ? new Date(a.checkInAt).getTime() : 0;
        const tb = b.checkInAt ? new Date(b.checkInAt).getTime() : 0;
        return tb - ta;
      });
  }, [registrations]);

  const filteredArrived = useMemo(() => {
    if (!presentSearch.trim()) return arrivedList;
    const q = presentSearch.toLowerCase();
    return arrivedList.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.registrationCode.toLowerCase().includes(q) ||
        (r.cellName || '').toLowerCase().includes(q)
    );
  }, [arrivedList, presentSearch]);

  // Keep live scanResult registration synced when Firestore updates
  useEffect(() => {
    if (!scanResult?.registration) return;
    const live = registrations.find((r) => r.id === scanResult.registration?.id);
    if (live) {
      setScanResult((prev) => (prev ? { ...prev, registration: live } : null));
    }
  }, [registrations, scanResult?.registration]);

  const triggerReticleFlash = useCallback((outcome: ScanOutcome) => {
    setReticleFlash(outcome);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setReticleFlash(null);
    }, 950);
  }, []);

  const handleDecodedPayload = useCallback(
    async (rawText: string) => {
      if (isProcessingRef.current) return;
      const code = extractConfraCode(rawText);
      if (!code) return;

      isProcessingRef.current = true;
      setIsProcessing(true);

      try {
        const needle = code.toLowerCase();
        let found =
          registrations.find(
            (r) =>
              r.registrationCode.toLowerCase() === needle ||
              r.id.toLowerCase() === needle
          ) || null;

        if (!found) {
          found = await api.getConfraFireRegistrationByCode(code);
        }

        const nowIso = new Date().toISOString();

        if (!found) {
          if (soundEnabled) playBeep('error');
          try {
            navigator.vibrate?.([60, 40, 60]);
          } catch {}
          triggerReticleFlash('not_found');
          setScanResult({
            outcome: 'not_found',
            registration: null,
            code,
            scannedAt: nowIso,
          });
          notify(`Código "${code}" não encontrado nas inscrições.`, 'error');
          return;
        }

        if (found.checkedIn) {
          if (soundEnabled) playBeep('warning');
          try {
            navigator.vibrate?.(50);
          } catch {}
          triggerReticleFlash('already_checked_in');
          setScanResult({
            outcome: 'already_checked_in',
            registration: found,
            code,
            scannedAt: nowIso,
          });
          notify(`${found.fullName} já havia confirmado presença.`, 'info');
          return;
        }

        await api.toggleConfraFireCheckIn(
          found.id,
          true,
          user ? { uid: user.uid, name: user.name } : undefined
        );

        const updated: ConfraFireRegistration = {
          ...found,
          checkedIn: true,
          checkInAt: nowIso,
          checkedInByName: user?.name || 'Administração',
        };

        if (soundEnabled) playBeep('success');
        try {
          navigator.vibrate?.(85);
        } catch {}
        triggerReticleFlash('checked_in_now');
        setScanResult({
          outcome: 'checked_in_now',
          registration: updated,
          code,
          scannedAt: nowIso,
        });
        notify(`Presença confirmada: ${updated.fullName}`, 'success');
      } catch {
        if (soundEnabled) playBeep('error');
        notify('Erro ao validar QR Code e atualizar presença.', 'error');
      } finally {
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
    },
    [notify, registrations, soundEnabled, triggerReticleFlash, user]
  );

  const handleDecodedRef = useRef(handleDecodedPayload);
  useEffect(() => {
    handleDecodedRef.current = handleDecodedPayload;
  }, [handleDecodedPayload]);

  const stopCamera = useCallback(() => {
    cameraRunRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    scanBusyRef.current = false;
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
    setTorchSupported(false);
    setTorchOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    const runId = cameraRunRef.current;
    setCameraError(null);
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Câmera ao vivo indisponível neste navegador. Use a opção de digitar o código abaixo.'
      );
      setShowManualInput(true);
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            focusMode: { ideal: 'continuous' },
          } as MediaTrackConstraints,
          audio: false,
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: facingMode } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        }
      }

      if (cameraRunRef.current !== runId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      // Probe torch capability (helpful in dim event halls)
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        try {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          setTorchSupported(Boolean(caps?.torch));
        } catch {
          setTorchSupported(false);
        }
      }

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        const markReady = () => {
          if (video.videoWidth > 0) {
            setCameraReady(true);
          }
        };
        video.onloadedmetadata = markReady;
        video.oncanplay = markReady;
        await video.play().catch(() => {});
        if (cameraRunRef.current !== runId) return;
        markReady();
      }

      const nativeDetector = await createNativeQrDetector();
      if (cameraRunRef.current !== runId) return;

      const scanLoop = async (timestamp: number) => {
        if (!streamRef.current) return;

        // Run ~11 scans per second without overloading mobile CPUs
        if (
          !scanBusyRef.current &&
          !isProcessingRef.current &&
          timestamp - lastFrameTickRef.current >= 90
        ) {
          const vid = videoRef.current;
          const canvas = canvasRef.current;
          if (vid && canvas && vid.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && vid.videoWidth > 0) {
            setCameraReady(true);
            scanBusyRef.current = true;
            lastFrameTickRef.current = timestamp;

            try {
              let detectedText: string | null = null;

              // 1. Hardware-accelerated native BarcodeDetector (Android/Chrome/Edge)
              if (nativeDetector) {
                try {
                  const results = await nativeDetector.detect(vid);
                  if (results.length > 0 && results[0]?.rawValue) {
                    detectedText = results[0].rawValue;
                  }
                } catch {
                  // Fall through to jsQR if native frame detection fails
                }
              }

              // 2. Hybrid multi-pass jsQR fallback (center ROI crop + full frame)
              if (!detectedText) {
                const useCenterRoi = passCountRef.current % 2 === 0;
                passCountRef.current += 1;
                detectedText = decodeCanvasWithJsQr(vid, canvas, useCenterRoi);
              }

              if (detectedText) {
                const dedupKey = (extractConfraCode(detectedText) || detectedText).toUpperCase();
                const now = Date.now();
                if (
                  dedupKey !== lastScanRef.current.key ||
                  now - lastScanRef.current.timestamp > 3500
                ) {
                  lastScanRef.current = { key: dedupKey, timestamp: now };
                  void handleDecodedRef.current(detectedText);
                }
              }
            } finally {
              scanBusyRef.current = false;
            }
          }
        }

        if (streamRef.current) {
          rafRef.current = requestAnimationFrame((ts) => {
            void scanLoop(ts);
          });
        }
      };

      rafRef.current = requestAnimationFrame((ts) => {
        void scanLoop(ts);
      });
    } catch {
      if (cameraRunRef.current === runId) {
        setCameraError(
          'Permissão da câmera recusada ou indisponível. Digite o código abaixo ou leia uma imagem.'
        );
        setShowManualInput(true);
      }
    }
  }, [facingMode, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next }] as unknown as MediaTrackConstraintSet[],
      });
      setTorchOn(next);
    } catch {
      notify('Não foi possível controlar o flash neste aparelho.', 'info');
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScanResult(null);
      setReticleFlash(null);
      setManualInput('');
      setShowManualInput(false);
      lastScanRef.current = { key: '', timestamp: 0 };
      return;
    }

    void startCamera();
    return () => {
      stopCamera();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, [isOpen, facingMode, startCamera, stopCamera]);

  const handleImageFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        const detector = await createNativeQrDetector();
        if (detector) {
          try {
            const res = await detector.detect(img);
            if (res[0]?.rawValue) {
              void handleDecodedPayload(res[0].rawValue);
              return;
            }
          } catch {}
        }

        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded?.data) {
          void handleDecodedPayload(decoded.data);
        } else {
          notify('Nenhum QR Code identificado nesta imagem.', 'error');
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      notify('Erro ao carregar a imagem.', 'error');
    };
    img.src = url;
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    void handleDecodedPayload(manualInput.trim());
    setManualInput('');
  };

  const handleUndoCheckIn = async (reg: ConfraFireRegistration) => {
    try {
      await api.toggleConfraFireCheckIn(reg.id, false);
      notify(`Presença de ${reg.fullName} desmarcada.`, 'info');
      setScanResult(null);
    } catch {
      notify('Erro ao desfazer check-in.', 'error');
    }
  };

  if (!isOpen) return null;

  const cornerColorClass =
    reticleFlash === 'checked_in_now'
      ? 'border-emerald-400'
      : reticleFlash === 'already_checked_in'
      ? 'border-cyan-300'
      : reticleFlash === 'not_found'
      ? 'border-rose-400'
      : 'border-cyan-400';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[94dvh] bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden flex flex-col shadow-2xl">
        {/* Hidden helpers */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageFileScan}
          className="sr-only"
        />
        <canvas ref={canvasRef} className="hidden" />

        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-neutral-100 truncate">
                Leitor QR — Check-in Automático
              </h2>
              <p className="text-[11px] text-neutral-400 font-mono tabular-nums truncate">
                {arrivedList.length} de {registrations.length} presentes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center cursor-pointer"
              title={soundEnabled ? 'Desativar som' : 'Ativar som'}
              aria-label={soundEnabled ? 'Desativar som' : 'Ativar som'}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-cyan-400" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center justify-center cursor-pointer"
              aria-label="Fechar leitor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Tabs */}
        <div className="lg:hidden px-4 pt-3 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobileTab('scanner')}
            className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              mobileTab === 'scanner'
                ? 'bg-cyan-400 text-neutral-950'
                : 'bg-neutral-800 text-neutral-300'
            }`}
          >
            Leitor ao Vivo
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('arrived')}
            className={`flex-1 min-h-[44px] rounded-xl text-xs font-bold transition-colors whitespace-nowrap tabular-nums cursor-pointer ${
              mobileTab === 'arrived'
                ? 'bg-emerald-500 text-neutral-950'
                : 'bg-neutral-800 text-neutral-300'
            }`}
          >
            Chegaram ({arrivedList.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-[1.12fr_0.88fr] gap-5 items-start">
          {/* LEFT: Pro Auto-Scanning Viewfinder + Scan Result + Secondary Manual Entry */}
          <div className={`space-y-3.5 ${mobileTab === 'arrived' ? 'hidden lg:block' : 'block'}`}>
            {/* Live Camera Viewfinder */}
            <div className="relative rounded-2xl bg-black border border-neutral-800 overflow-hidden aspect-[4/3] max-h-[380px] w-full flex items-center justify-center">
              {!cameraError ? (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`w-full h-full object-cover ${
                      facingMode === 'user' ? '-scale-x-100' : ''
                    }`}
                  />

                  {/* Precision Reticle Overlay */}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div
                      className={`relative w-52 h-52 sm:w-56 sm:h-56 transition-transform duration-200 ${
                        reticleFlash ? 'scale-[1.03]' : 'scale-100'
                      }`}
                    >
                      {/* Outer dim mask */}
                      <div className="absolute inset-0 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.48)]" />

                      {/* Animated laser scan line */}
                      {cameraReady && !reticleFlash && (
                        <div className="absolute inset-2 overflow-hidden rounded-xl">
                          <div className="w-full h-full animate-qr-beam flex items-center">
                            <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_rgba(34,211,238,0.9)]" />
                          </div>
                        </div>
                      )}

                      {/* Flash feedback ring on instant decode */}
                      {reticleFlash && (
                        <div
                          className={`absolute inset-0 rounded-2xl border-2 ${
                            reticleFlash === 'checked_in_now'
                              ? 'border-emerald-400 bg-emerald-400/15'
                              : reticleFlash === 'already_checked_in'
                              ? 'border-cyan-300 bg-cyan-400/15'
                              : 'border-rose-400 bg-rose-500/15'
                          }`}
                        />
                      )}

                      {/* Crisp 4 corner brackets */}
                      <span
                        className={`absolute top-0 left-0 w-7 h-7 border-t-[3.5px] border-l-[3.5px] rounded-tl-xl transition-colors ${cornerColorClass}`}
                      />
                      <span
                        className={`absolute top-0 right-0 w-7 h-7 border-t-[3.5px] border-r-[3.5px] rounded-tr-xl transition-colors ${cornerColorClass}`}
                      />
                      <span
                        className={`absolute bottom-0 left-0 w-7 h-7 border-b-[3.5px] border-l-[3.5px] rounded-bl-xl transition-colors ${cornerColorClass}`}
                      />
                      <span
                        className={`absolute bottom-0 right-0 w-7 h-7 border-b-[3.5px] border-r-[3.5px] rounded-br-xl transition-colors ${cornerColorClass}`}
                      />
                    </div>
                  </div>

                  {/* Top-right floating camera HUD controls */}
                  <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                    {torchSupported && (
                      <button
                        type="button"
                        onClick={toggleTorch}
                        className={`min-h-[44px] min-w-[44px] px-3 rounded-xl backdrop-blur-md border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          torchOn
                            ? 'bg-amber-400 text-neutral-950 border-amber-300'
                            : 'bg-black/60 text-neutral-100 border-white/15 hover:bg-black/80'
                        }`}
                        title="Lanterna"
                        aria-label="Alternar lanterna"
                      >
                        <Flashlight className="w-4 h-4" />
                        <span className="hidden sm:inline">Lanterna</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                      }
                      className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 text-neutral-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      title="Virar câmera"
                      aria-label="Virar câmera"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span className="hidden sm:inline">Virar</span>
                    </button>
                  </div>

                  {/* Bottom sleek scanning hint */}
                  <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/10 text-[11px] font-medium text-neutral-100 whitespace-nowrap">
                    {isProcessing
                      ? 'Validando inscrição...'
                      : cameraReady
                      ? 'Aponte para o QR Code — leitura automática'
                      : 'Iniciando câmera...'}
                  </div>
                </>
              ) : (
                <div className="p-6 text-center space-y-3 max-w-sm">
                  <CameraOff className="w-9 h-9 text-neutral-500 mx-auto" />
                  <p className="text-xs text-neutral-300 leading-relaxed">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      void startCamera();
                    }}
                    className="px-4 min-h-[44px] bg-cyan-400 text-neutral-950 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    Tentar Câmera Novamente
                  </button>
                </div>
              )}
            </div>

            {/* Instant Scan Result Feedback Card */}
            {scanResult && (
              <div
                className={`p-4 rounded-2xl border space-y-3 ${
                  scanResult.outcome === 'checked_in_now'
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : scanResult.outcome === 'already_checked_in'
                    ? 'bg-cyan-500/10 border-cyan-500/40'
                    : 'bg-rose-500/10 border-rose-500/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {scanResult.outcome === 'checked_in_now' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                    ) : scanResult.outcome === 'already_checked_in' ? (
                      <UserCheck className="w-5 h-5 text-cyan-400 shrink-0" />
                    ) : (
                      <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
                    )}
                    <span className="text-sm font-bold text-neutral-100">
                      {scanResult.outcome === 'checked_in_now'
                        ? 'Presença Confirmada Agora!'
                        : scanResult.outcome === 'already_checked_in'
                        ? 'Participante Já Estava Presente'
                        : 'QR Code Não Encontrado'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScanResult(null)}
                    className="text-xs text-neutral-400 hover:text-white cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>

                {scanResult.registration ? (
                  <div className="space-y-2 text-xs text-neutral-200">
                    <div className="text-base font-bold text-white">
                      {scanResult.registration.fullName}
                    </div>
                    <div className="font-mono tabular-nums text-amber-300">
                      {scanResult.registration.registrationCode} · {scanResult.registration.phone}
                    </div>
                    <div className="text-neutral-300">
                      Célula: <strong>{scanResult.registration.cellName || '—'}</strong> ·{' '}
                      {formatConfraDateBR(scanResult.registration.birthDate)} (
                      {scanResult.registration.age} anos)
                    </div>
                    {scanResult.registration.isMinor && (
                      <div className="text-amber-300">
                        Menor de 18 · Responsável: {scanResult.registration.guardianName} (
                        {scanResult.registration.guardianPhone})
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <span
                        className={`font-bold ${
                          scanResult.registration.paymentStatus === 'paid'
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }`}
                      >
                        {scanResult.registration.paymentStatus === 'paid'
                          ? `Contribuição Paga${
                              scanResult.registration.paidAmount > 0
                                ? ` (R$ ${scanResult.registration.paidAmount.toFixed(2)})`
                                : ''
                            }`
                          : 'Contribuição Pendente'}
                      </span>

                      <div className="flex items-center gap-2">
                        {scanResult.registration.paymentStatus !== 'paid' &&
                          onConfirmPaymentRequest && (
                            <button
                              type="button"
                              onClick={() => onConfirmPaymentRequest(scanResult.registration!)}
                              className="px-3 min-h-[38px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Confirmar Pagou</span>
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() => handleUndoCheckIn(scanResult.registration!)}
                          className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Desfazer</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-rose-200 font-mono break-all">
                    Código lido: {scanResult.code}
                  </p>
                )}
              </div>
            )}

            {/* Discreet Secondary Option: Manual Code Input & Image Fallback */}
            <div className="rounded-xl bg-neutral-950/70 border border-neutral-800/90 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowManualInput((v) => !v)}
                className="w-full px-3.5 min-h-[44px] flex items-center justify-between gap-2 text-xs text-neutral-400 hover:text-neutral-200 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Keyboard className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Digitar código manualmente (opção secundária)</span>
                </span>
                {showManualInput ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {showManualInput && (
                <div className="px-3.5 pb-3.5 pt-1 border-t border-neutral-800/70 space-y-2.5">
                  <form onSubmit={handleManualSubmit} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Ex: CF-2026-1234"
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value)}
                      className="flex-1 min-h-[44px] px-3.5 bg-neutral-900 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={isProcessing || !manualInput.trim()}
                      className="px-4 min-h-[44px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Confirmar
                    </button>
                  </form>

                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] text-neutral-400 hover:text-neutral-200 flex items-center gap-1.5 py-1 cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Ler QR de imagem salva / print</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Live Arrivals List */}
          <div
            className={`rounded-2xl bg-neutral-950 border border-neutral-800 flex flex-col max-h-[540px] ${
              mobileTab === 'scanner' ? 'hidden lg:flex' : 'flex'
            }`}
          >
            <div className="p-3.5 border-b border-neutral-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-neutral-100 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <span>Chegaram no Evento</span>
                </h3>
                <span className="text-xs font-mono tabular-nums font-bold text-emerald-400">
                  {arrivedList.length} presente(s)
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={presentSearch}
                  onChange={(e) => setPresentSearch(e.target.value)}
                  placeholder="Filtrar presentes..."
                  className="w-full pl-8 pr-3 min-h-[38px] bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-neutral-800/80">
              {filteredArrived.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  {arrivedList.length === 0
                    ? 'Nenhuma presença confirmada ainda. Aponte a câmera para o QR Code para atualizar automaticamente.'
                    : 'Nenhum resultado para o filtro.'}
                </div>
              ) : (
                filteredArrived.map((item) => (
                  <div key={item.id} className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-neutral-100 truncate">
                        {item.fullName}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-neutral-400">
                        {item.registrationCode}
                        {item.cellName ? ` · ${item.cellName}` : ''}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-[11px] font-bold ${
                          item.paymentStatus === 'paid' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {item.paymentStatus === 'paid' ? 'Pago' : 'Pendente'}
                      </div>
                      {item.checkInAt && (
                        <div className="text-[10px] font-mono tabular-nums text-neutral-500">
                          {new Date(item.checkInAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
