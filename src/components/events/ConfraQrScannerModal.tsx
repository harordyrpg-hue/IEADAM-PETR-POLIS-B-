import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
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

type ScanOutcome =
  | 'checked_in_now'
  | 'already_checked_in'
  | 'not_found';

interface ScanResultState {
  outcome: ScanOutcome;
  registration: ConfraFireRegistration | null;
  code: string;
  scannedAt: string;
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
      const c = url.searchParams.get('codigo') || url.searchParams.get('code') || url.searchParams.get('id');
      if (c && c.trim()) return c.trim();
    } catch {}
  }

  // 3. Fallback format CONFRA-FIRE:CF-2026-XXXX:Name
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
      gain.gain.exponentialRampToValueAtTime(0.14, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };

    if (kind === 'success') {
      tone(587.33, 0, 0.12);
      tone(880, 0.11, 0.2);
    } else if (kind === 'warning') {
      tone(440, 0, 0.12, 'triangle');
      tone(440, 0.15, 0.14, 'triangle');
    } else {
      tone(240, 0, 0.22, 'sawtooth');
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

  const [cameraActive, setCameraActive] = useState(true);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [mobileTab, setMobileTab] = useState<'scanner' | 'arrived'>('scanner');
  const [manualInput, setManualInput] = useState('');
  const [presentSearch, setPresentSearch] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResultState | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ text: string; timestamp: number }>({ text: '', timestamp: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const captureInputRef = useRef<HTMLInputElement | null>(null);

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
  }, [registrations]);

  const handleDecodedPayload = useCallback(
    async (rawText: string) => {
      if (isProcessing) return;
      const code = extractConfraCode(rawText);
      if (!code) return;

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
          setScanResult({
            outcome: 'not_found',
            registration: null,
            code,
            scannedAt: nowIso,
          });
          notify(`QR "${code}" não encontrado nas inscrições do CONFRA FIRE.`, 'error');
          return;
        }

        if (found.checkedIn) {
          if (soundEnabled) playBeep('warning');
          setScanResult({
            outcome: 'already_checked_in',
            registration: found,
            code,
            scannedAt: nowIso,
          });
          notify(`${found.fullName} já havia confirmado presença.`, 'info');
          return;
        }

        // Automatically update attendance in Firestore so the list updates immediately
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
        setScanResult({
          outcome: 'checked_in_now',
          registration: updated,
          code,
          scannedAt: nowIso,
        });
        notify(`Presença confirmada: ${updated.fullName}!`, 'success');
      } catch {
        if (soundEnabled) playBeep('error');
        notify('Erro ao ler QR Code e atualizar presença.', 'error');
      } finally {
        setIsProcessing(false);
      }
    },
    [isProcessing, notify, registrations, soundEnabled, user]
  );

  const handleDecodedRef = useRef(handleDecodedPayload);
  useEffect(() => {
    handleDecodedRef.current = handleDecodedPayload;
  }, [handleDecodedPayload]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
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

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Câmera ao vivo indisponível neste navegador. Use "Fotografar QR", "Ler Foto" ou o código manual.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        await video.play().catch(() => {});
        setCameraReady(true);
      }

      const scanLoop = () => {
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        if (!vid || !canvas || !streamRef.current) return;

        if (vid.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && vid.videoWidth > 0) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (code?.data) {
              const now = Date.now();
              if (
                code.data !== lastScanRef.current.text ||
                now - lastScanRef.current.timestamp > 2500
              ) {
                lastScanRef.current = { text: code.data, timestamp: now };
                void handleDecodedRef.current(code.data);
              }
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanLoop);
      };

      rafRef.current = requestAnimationFrame(scanLoop);
    } catch {
      setCameraError(
        'Permissão da câmera recusada ou indisponível. Use "Fotografar QR", "Ler Foto" ou digite o código CF-...'
      );
    }
  }, [facingMode, stopCamera]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setScanResult(null);
      setManualInput('');
      return;
    }
    if (cameraActive) {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [isOpen, cameraActive, facingMode, startCamera, stopCamera]);

  const handleImageFileScan = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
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

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-5xl max-h-[94dvh] bg-neutral-900 border border-neutral-700 rounded-2xl overflow-hidden flex flex-col shadow-2xl">
        {/* Hidden inputs */}
        <input
          ref={captureInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleImageFileScan}
          className="sr-only"
        />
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
                Leitor QR — Presença CONFRA FIRE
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
              className="min-h-[38px] min-w-[38px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center cursor-pointer"
              title={soundEnabled ? 'Desativar som' : 'Ativar som'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-cyan-400" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 flex items-center justify-center cursor-pointer"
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
            className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              mobileTab === 'scanner'
                ? 'bg-cyan-400 text-neutral-950'
                : 'bg-neutral-800 text-neutral-300'
            }`}
          >
            Leitor QR
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('arrived')}
            className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              mobileTab === 'arrived'
                ? 'bg-emerald-500 text-neutral-950'
                : 'bg-neutral-800 text-neutral-300'
            }`}
          >
            Chegaram ({arrivedList.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-5 items-start">
          {/* LEFT: Camera Scanner & Scan Result */}
          <div className={`space-y-4 ${mobileTab === 'arrived' ? 'hidden lg:block' : 'block'}`}>
            {/* Camera Viewport */}
            <div className="rounded-2xl bg-neutral-950 border border-neutral-800 overflow-hidden">
              <div className="relative aspect-[4/3] max-h-[340px] w-full bg-black flex items-center justify-center">
                {cameraActive && !cameraError ? (
                  <>
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-48 h-48 border-2 border-cyan-400/80 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                    </div>
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/75 text-[11px] font-medium text-cyan-200 whitespace-nowrap">
                      {cameraReady ? 'Aponte para o QR Code do participante' : 'Iniciando câmera...'}
                    </div>
                  </>
                ) : (
                  <div className="p-6 text-center space-y-3 max-w-sm">
                    <CameraOff className="w-9 h-9 text-neutral-500 mx-auto" />
                    <p className="text-xs text-neutral-300 leading-relaxed">
                      {cameraError || 'Câmera pausada.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCameraActive(true);
                        void startCamera();
                      }}
                      className="px-4 min-h-[38px] bg-cyan-400 text-neutral-950 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      Tentar Câmera Novamente
                    </button>
                  </div>
                )}
              </div>

              {/* Camera controls bar */}
              <div className="p-3 border-t border-neutral-800 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Virar Câmera</span>
                </button>

                <button
                  type="button"
                  onClick={() => captureInputRef.current?.click()}
                  className="px-3 min-h-[38px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Fotografar QR</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Ler Foto / Print</span>
                </button>
              </div>
            </div>

            {/* Manual Code Fallback */}
            <form onSubmit={handleManualSubmit} className="flex gap-2">
              <input
                type="text"
                placeholder="Ou digite o código CF-2026-..."
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                className="flex-1 min-h-[42px] px-3.5 bg-neutral-950 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={isProcessing}
                className="px-4 min-h-[42px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                Confirmar
              </button>
            </form>

            {/* Scanned Result Feedback Card */}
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
                      {formatConfraDateBR(scanResult.registration.birthDate)} ({scanResult.registration.age} anos)
                    </div>
                    {scanResult.registration.isMinor && (
                      <div className="text-amber-300">
                        Menor de 18 · Responsável: {scanResult.registration.guardianName} ({scanResult.registration.guardianPhone})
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
                              className="px-3 min-h-[34px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Confirmar Pagou</span>
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() => handleUndoCheckIn(scanResult.registration!)}
                          className="px-2.5 min-h-[34px] bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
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
                  className="w-full pl-8 pr-3 min-h-[36px] bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-neutral-800/80">
              {filteredArrived.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  {arrivedList.length === 0
                    ? 'Nenhuma presença confirmada ainda. Leia um QR Code para atualizar a lista automaticamente.'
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
