import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Dices,
  LayoutGrid,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BIBLE_BOOKS,
  BIBLE_BOOK_SECTIONS,
  BINGO_FREE_INDEX,
  BINGO_FREE_LABEL,
  BINGO_LETTERS,
  checkCardAgainstDrawn,
  evaluateBingoIndices,
  formatCallLabel,
  formatSpokenCall,
  generateCardByCode,
  generateRandomCardCode,
  generateUniqueCardCodes,
  getLetterForBook,
  getSectionForBook,
  loadDrawState,
  loadPlayerState,
  loadVoiceEnabled,
  normalizeCardCode,
  saveDrawState,
  savePlayerState,
  saveVoiceEnabled,
} from '../../utils/bibleBingo.js';
import { navigateToPublicRoute } from '../../utils/publicUrl.js';

export type BibleBingoMode = 'hub' | 'sorteio' | 'cartelas';

interface PublicBibleBingoPageProps {
  initialMode?: BibleBingoMode;
}

interface ConfettiPiece {
  id: number;
  left: string;
  top: string;
  dx: string;
  dy: string;
  rot: string;
  dur: string;
  delay: string;
  color: string;
  width: number;
  height: number;
  radius: string;
}

const CONFETTI_COLORS = [
  '#f3c94c',
  '#ffe07d',
  '#ffffff',
  '#ff5ca8',
  '#c084fc',
  '#38bdf8',
  '#4ade80',
];

const WHEEL_SIZE = 540;
const WHEEL_CENTER = WHEEL_SIZE / 2;
const WHEEL_RADIUS = 258;
const WHEEL_HUB_RADIUS = 46;
const SLICE_COUNT = BIBLE_BOOKS.length; // 66
const SLICE_ANGLE = 360 / SLICE_COUNT;

const WHEEL_SLICE_STYLES = [
  { fill: '#eab829', text: '#1a1f36' }, // Gold
  { fill: '#1b243c', text: '#ffffff' }, // Midnight navy
  { fill: '#ffffff', text: '#1b243c' }, // Crisp white
] as const;

function polarToCartesian(cx: number, cy: number, radius: number, angleDegFromTop: number) {
  const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function buildSlicePath(index: number): string {
  const startAngle = index * SLICE_ANGLE;
  const endAngle = (index + 1) * SLICE_ANGLE;
  const outerStart = polarToCartesian(WHEEL_CENTER, WHEEL_CENTER, WHEEL_RADIUS, startAngle);
  const outerEnd = polarToCartesian(WHEEL_CENTER, WHEEL_CENTER, WHEEL_RADIUS, endAngle);
  const largeArcFlag = SLICE_ANGLE > 180 ? 1 : 0;
  return [
    `M ${WHEEL_CENTER} ${WHEEL_CENTER}`,
    `L ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${WHEEL_RADIUS} ${WHEEL_RADIUS} 0 ${largeArcFlag} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const PRECOMPUTED_SLICES = BIBLE_BOOKS.map((book, index) => {
  const midAngle = (index + 0.5) * SLICE_ANGLE;
  const flip = midAngle > 180;
  const labelRotation = flip ? midAngle + 90 : midAngle - 90;
  const labelRadius = WHEEL_RADIUS - 10;
  const style = WHEEL_SLICE_STYLES[index % 3];
  return {
    book,
    index,
    path: buildSlicePath(index),
    fill: style.fill,
    textFill: style.text,
    flip,
    labelRotation,
    labelRadius,
    fontSize: book.length > 14 ? 8.2 : book.length > 11 ? 9.1 : 10,
  };
});

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    if (mq.addEventListener) {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return reduced;
}

function playTone(
  ctx: AudioContext | null,
  freq: number,
  duration: number,
  startOffset = 0,
  gainPeak = 0.08,
  type: OscillatorType = 'triangle'
) {
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

const ConfettiOverlay: React.FC<{ pieces: ConfettiPiece[] }> = ({ pieces }) => {
  if (pieces.length === 0) return null;
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-[60] print:hidden"
    >
      {pieces.map((p) => (
        <span
          key={p.id}
          className="absolute animate-bingo-confetti"
          style={
            {
              left: p.left,
              top: p.top,
              width: `${p.width}px`,
              height: `${p.height}px`,
              borderRadius: p.radius,
              backgroundColor: p.color,
              '--confetti-dx': p.dx,
              '--confetti-dy': p.dy,
              '--confetti-rot': p.rot,
              '--confetti-dur': p.dur,
              '--confetti-delay': p.delay,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

interface PrintableCardProps {
  code: string;
}

const PrintableBingoCard: React.FC<PrintableCardProps> = ({ code }) => {
  const cells = useMemo(() => generateCardByCode(code), [code]);
  return (
    <div className="border-2 border-neutral-900 rounded-xl p-2.5 bg-white text-neutral-950 break-inside-avoid">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-neutral-300">
        <span className="font-editorial text-sm font-bold tracking-tight">Bingo Bíblico</span>
        <span className="font-mono text-xs font-bold tracking-widest bg-neutral-100 border border-neutral-300 px-1.5 py-0.5 rounded">
          {code}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1 pt-1.5 pb-1">
        {BINGO_LETTERS.map((letter) => (
          <div
            key={letter}
            className="text-center font-editorial text-sm font-bold text-neutral-950 leading-none"
          >
            {letter}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-5 gap-1">
        {cells.map((label, idx) => {
          const isFree = idx === BINGO_FREE_INDEX;
          return (
            <div
              key={`${code}-${idx}`}
              className={`min-h-[42px] px-0.5 py-1 rounded border flex items-center justify-center text-center leading-[1.08] font-semibold ${
                isFree
                  ? 'bg-amber-200 border-amber-700 text-neutral-950 font-bold text-[10px]'
                  : 'bg-white border-neutral-400 text-neutral-950 text-[8.5px]'
              }`}
            >
              <span className="break-words hyphens-auto">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PublicBibleBingoPage: React.FC<PublicBibleBingoPageProps> = ({
  initialMode = 'hub',
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [mode, setMode] = useState<BibleBingoMode>(initialMode);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => loadVoiceEnabled());

  // Sync mode when parent route changes
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Apply clean A4 print override only while Bingo Bíblico is mounted (leaves Polaroid 10x15cm untouched)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.add('bingo-print-mode');
    const styleEl = document.createElement('style');
    styleEl.id = 'bingo-a4-print-override';
    styleEl.media = 'print';
    styleEl.textContent = `
      @page { size: A4 portrait; margin: 10mm; }
      html, body.bingo-print-mode { width: auto !important; height: auto !important; background: #ffffff !important; color: #000000 !important; margin: 0 !important; padding: 0 !important; }
    `;
    document.head.appendChild(styleEl);

    const prevTitle = document.title;
    document.title =
      mode === 'sorteio'
        ? 'Sorteio · Bingo Bíblico'
        : mode === 'cartelas'
        ? 'Cartelas · Bingo Bíblico'
        : 'Bingo Bíblico';

    return () => {
      document.body.classList.remove('bingo-print-mode');
      styleEl.remove();
      document.title = prevTitle;
    };
  }, [mode]);

  // Audio context created lazily on first user gesture
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ensureAudioContext = useCallback(() => {
    if (!soundEnabled || typeof window === 'undefined') return null;
    try {
      if (!audioCtxRef.current) {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtor) {
          audioCtxRef.current = new AudioCtor();
        }
      }
      if (audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, [soundEnabled]);

  useEffect(() => {
    saveVoiceEnabled(voiceEnabled);
    if (!voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }, [voiceEnabled]);

  const speakBookCall = useCallback(
    (book: string, force = false) => {
      if (!force && !voiceEnabled) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(formatSpokenCall(book));
        utterance.lang = 'pt-BR';
        utterance.rate = 0.96;
        utterance.pitch = 1;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore speech synthesis errors on unsupported devices
      }
    },
    [voiceEnabled]
  );

  // Stop any queued speech on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
    };
  }, []);

  // Confetti state
  const [confettiPieces, setConfettiPieces] = useState<ConfettiPiece[]>([]);
  const confettiCounterRef = useRef(0);
  const confettiTimerRef = useRef<number | null>(null);

  const triggerConfetti = useCallback(
    (intensity: 'normal' | 'big' = 'normal') => {
      if (prefersReducedMotion) return;
      const count = intensity === 'big' ? 72 : 28;
      const baseId = confettiCounterRef.current;
      confettiCounterRef.current += count;
      const next: ConfettiPiece[] = Array.from({ length: count }, (_, idx) => {
        const fromCenter = intensity === 'normal';
        const leftPct = fromCenter ? 18 + Math.random() * 64 : 4 + Math.random() * 92;
        const topPct = fromCenter ? 4 + Math.random() * 14 : -4 + Math.random() * 18;
        const spreadX = (Math.random() - 0.5) * (intensity === 'big' ? 260 : 180);
        const dropY = (intensity === 'big' ? 520 : 320) + Math.random() * 240;
        const isRect = Math.random() > 0.25;
        return {
          id: baseId + idx,
          left: `${leftPct.toFixed(1)}%`,
          top: `${topPct.toFixed(1)}%`,
          dx: `${spreadX.toFixed(0)}px`,
          dy: `${dropY.toFixed(0)}px`,
          rot: `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540)}deg`,
          dur: `${(intensity === 'big' ? 2.2 : 1.6) + Math.random() * 0.9}s`,
          delay: `${Math.random() * (intensity === 'big' ? 0.35 : 0.14)}s`,
          color: CONFETTI_COLORS[(baseId + idx) % CONFETTI_COLORS.length],
          width: isRect ? 8 + Math.round(Math.random() * 6) : 9,
          height: isRect ? 12 + Math.round(Math.random() * 7) : 9,
          radius: isRect ? '2px' : '9999px',
        };
      });
      setConfettiPieces(next);
      if (confettiTimerRef.current) window.clearTimeout(confettiTimerRef.current);
      confettiTimerRef.current = window.setTimeout(
        () => setConfettiPieces([]),
        intensity === 'big' ? 3500 : 2500
      );
    },
    [prefersReducedMotion]
  );

  // ==========================
  // DRAWER (SORTEIO) STATE
  // ==========================
  const [drawnOrder, setDrawnOrder] = useState<string[]>(() => loadDrawState().drawnOrder);
  const [wheelRotation, setWheelRotation] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [popKey, setPopKey] = useState(0);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [checkCodeInput, setCheckCodeInput] = useState('');
  const [checkedResult, setCheckedResult] = useState<ReturnType<typeof checkCardAgainstDrawn> | null>(
    null
  );
  const [checkError, setCheckError] = useState<string | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  const drawnSet = useMemo(() => new Set(drawnOrder), [drawnOrder]);
  const lastDrawnBook = drawnOrder.length > 0 ? drawnOrder[drawnOrder.length - 1] : null;
  const remainingBooks = useMemo(
    () => BIBLE_BOOKS.filter((book) => !drawnSet.has(book)),
    [drawnSet]
  );

  useEffect(() => {
    saveDrawState(drawnOrder);
  }, [drawnOrder]);

  // Keep checked card synced if more books are drawn/undone while it's open
  useEffect(() => {
    setCheckedResult((prev) => {
      if (!prev) return null;
      return checkCardAgainstDrawn(prev.code, drawnOrder);
    });
  }, [drawnOrder]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
      if (confettiTimerRef.current) window.clearTimeout(confettiTimerRef.current);
    };
  }, []);

  const handleSpinWheel = useCallback(() => {
    if (isSpinning || remainingBooks.length === 0) return;

    const ctx = ensureAudioContext();
    playTone(ctx, 320, 0.08, 0, 0.06);

    const pickIdx = Math.floor(Math.random() * remainingBooks.length);
    const selectedBook = remainingBooks[pickIdx];
    const wheelIndex = BIBLE_BOOKS.indexOf(selectedBook);

    const currMod = ((wheelRotation % 360) + 360) % 360;
    const targetMod = (360 - (wheelIndex + 0.5) * SLICE_ANGLE) % 360;
    let delta = targetMod - currMod;
    if (delta < 0) delta += 360;

    const spinTurns = prefersReducedMotion ? 0 : 6;
    const nextRotation = wheelRotation + 360 * spinTurns + delta;

    setIsSpinning(true);
    setWheelRotation(nextRotation);

    const finishDraw = () => {
      setIsSpinning(false);
      setDrawnOrder((prev) => (prev.includes(selectedBook) ? prev : [...prev, selectedBook]));
      setPopKey((k) => k + 1);
      triggerConfetti('normal');
      playTone(ctx, 523.25, 0.16, 0, 0.09);
      playTone(ctx, 659.25, 0.18, 0.09, 0.09);
      playTone(ctx, 783.99, 0.28, 0.18, 0.1);
      speakBookCall(selectedBook);
    };

    if (prefersReducedMotion) {
      finishDraw();
      return;
    }

    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    spinTimerRef.current = window.setTimeout(finishDraw, 3550);
  }, [ensureAudioContext, isSpinning, prefersReducedMotion, remainingBooks, speakBookCall, triggerConfetti, wheelRotation]);

  const handleUndoLast = useCallback(() => {
    if (isSpinning || drawnOrder.length === 0) return;
    setDrawnOrder((prev) => prev.slice(0, -1));
    setPopKey((k) => k + 1);
  }, [drawnOrder.length, isSpinning]);

  const handleConfirmReset = useCallback(() => {
    if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    setIsSpinning(false);
    setDrawnOrder([]);
    setCheckedResult(null);
    setCheckError(null);
    setResetModalOpen(false);
    setWheelRotation(0);
    setPopKey((k) => k + 1);
  }, []);

  const handleToggleBook = useCallback(
    (book: string) => {
      if (isSpinning) return;
      setDrawnOrder((prev) => {
        if (prev.includes(book)) {
          return prev.filter((item) => item !== book);
        }
        return [...prev, book];
      });
      setPopKey((k) => k + 1);
    },
    [isSpinning]
  );

  const handleCheckCard = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const normalized = normalizeCardCode(checkCodeInput);
      if (normalized.length !== 5) {
        setCheckError('Digite os 5 caracteres do código da cartela.');
        setCheckedResult(null);
        return;
      }
      setCheckError(null);
      const res = checkCardAgainstDrawn(normalized, drawnOrder);
      setCheckedResult(res);
      if (res.result.isBingo) {
        const ctx = ensureAudioContext();
        triggerConfetti('big');
        playTone(ctx, 523.25, 0.16, 0, 0.1);
        playTone(ctx, 659.25, 0.16, 0.11, 0.1);
        playTone(ctx, 783.99, 0.18, 0.22, 0.11);
        playTone(ctx, 1046.5, 0.42, 0.34, 0.12);
      }
    },
    [checkCodeInput, drawnOrder, ensureAudioContext, triggerConfetti]
  );

  // ==========================
  // PARTICIPANT (CARTELAS) STATE
  // ==========================
  const [playerState, setPlayerState] = useState(() => loadPlayerState());
  const [printCountInput, setPrintCountInput] = useState(() => String(loadPlayerState().printCount));
  const [swapConfirmOpen, setSwapConfirmOpen] = useState(false);
  const [batchMessage, setBatchMessage] = useState<string | null>(null);
  const prevPlayerBingoRef = useRef(false);

  const playerCells = useMemo(() => generateCardByCode(playerState.code), [playerState.code]);
  const playerMarkedSet = useMemo(() => new Set(playerState.markedIndices), [playerState.markedIndices]);
  const playerBingo = useMemo(
    () => evaluateBingoIndices(playerState.markedIndices),
    [playerState.markedIndices]
  );
  const playerWinningSet = useMemo(
    () => new Set(playerBingo.winningCellIndices),
    [playerBingo.winningCellIndices]
  );

  useEffect(() => {
    savePlayerState(playerState);
  }, [playerState]);

  // Trigger big celebration the moment the player completes a BINGO
  useEffect(() => {
    if (mode !== 'cartelas') {
      prevPlayerBingoRef.current = playerBingo.isBingo;
      return;
    }
    if (playerBingo.isBingo && !prevPlayerBingoRef.current) {
      triggerConfetti('big');
      const ctx = ensureAudioContext();
      playTone(ctx, 523.25, 0.16, 0, 0.1);
      playTone(ctx, 659.25, 0.16, 0.11, 0.1);
      playTone(ctx, 783.99, 0.18, 0.22, 0.11);
      playTone(ctx, 1046.5, 0.42, 0.34, 0.12);
    }
    prevPlayerBingoRef.current = playerBingo.isBingo;
  }, [ensureAudioContext, mode, playerBingo.isBingo, triggerConfetti]);

  const handleTogglePlayerCell = useCallback((idx: number) => {
    if (idx === BINGO_FREE_INDEX) return;
    setPlayerState((prev) => {
      const exists = prev.markedIndices.includes(idx);
      const nextMarks = exists
        ? prev.markedIndices.filter((item) => item !== idx)
        : [...prev.markedIndices, idx];
      return {
        ...prev,
        markedIndices: nextMarks,
      };
    });
  }, []);

  const performSwapCard = useCallback(() => {
    setPlayerState((prev) => ({
      ...prev,
      code: generateRandomCardCode(),
      markedIndices: [],
    }));
    prevPlayerBingoRef.current = false;
    setSwapConfirmOpen(false);
  }, []);

  const handleSwapCardClick = useCallback(() => {
    if (playerState.markedIndices.length >= 3) {
      setSwapConfirmOpen(true);
      return;
    }
    performSwapCard();
  }, [performSwapCard, playerState.markedIndices.length]);

  const handleGeneratePrintCards = useCallback(() => {
    const parsed = Math.floor(Number(printCountInput));
    const safeCount = Number.isFinite(parsed) ? Math.max(1, Math.min(200, parsed)) : 20;
    setPrintCountInput(String(safeCount));
    const codes = generateUniqueCardCodes(safeCount, [playerState.code]);
    setPlayerState((prev) => ({
      ...prev,
      printCount: safeCount,
      printCodes: codes,
    }));
    setBatchMessage(`${safeCount} ${safeCount === 1 ? 'cartela gerada' : 'cartelas geradas'} e prontas para imprimir.`);
  }, [playerState.code, printCountInput]);

  const handlePrint = useCallback(() => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  }, []);

  const cardsToPrint =
    playerState.printCodes.length > 0 ? playerState.printCodes : [playerState.code];

  const switchMode = useCallback((nextMode: BibleBingoMode) => {
    setMode(nextMode);
    if (nextMode === 'sorteio') {
      navigateToPublicRoute('bingo-sorteio');
    } else if (nextMode === 'cartelas') {
      navigateToPublicRoute('bingo-cartelas');
    } else {
      navigateToPublicRoute('bingo');
    }
  }, []);

  return (
    <div
      className="min-h-screen min-h-[100dvh] text-white print:bg-white print:text-black print:min-h-0"
      style={{
        background:
          'linear-gradient(180deg, #2d1157 0%, #5c196d 42%, #8e2369 78%, #a62b70 100%)',
      }}
    >
      {/* Animated confetti (never printed, suppressed on reduced motion) */}
      <ConfettiOverlay pieces={confettiPieces} />

      {/* Screen UI */}
      <div className="print:hidden min-h-screen min-h-[100dvh] flex flex-col">
        {/* Discreet top navigation bar */}
        <header className="w-full max-w-5xl mx-auto px-4 pt-3 pb-1 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (mode === 'hub' ? navigateToPublicRoute('home') : switchMode('hub'))}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{mode === 'hub' ? 'Início' : 'Opções'}</span>
          </button>

          <div className="flex items-center gap-1.5">
            {mode !== 'hub' && (
              <div className="flex items-center bg-black/20 rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={() => switchMode('sorteio')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'sorteio'
                      ? 'bg-[#f2c33d] text-[#1a1f36]'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  Sorteio
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('cartelas')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    mode === 'cartelas'
                      ? 'bg-[#f2c33d] text-[#1a1f36]'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  Cartela
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              title={soundEnabled ? 'Silenciar sons' : 'Ativar sons'}
              aria-label={soundEnabled ? 'Silenciar sons' : 'Ativar sons'}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-5xl mx-auto px-2 sm:px-4 pt-3 pb-14">
          {/* ==================== HUB SCREEN ==================== */}
          {mode === 'hub' && (
            <div className="max-w-xl mx-auto py-8 sm:py-14 text-center space-y-8">
              <div className="space-y-2.5">
                <h1
                  className="font-editorial text-4xl sm:text-6xl font-bold tracking-tight text-[#f3c94c]"
                  style={{ textShadow: '0 4px 24px rgba(243, 201, 76, 0.35)' }}
                >
                  Bingo Bíblico
                </h1>
                <p className="text-sm sm:text-base text-white/90 max-w-md mx-auto">
                  66 livros da Bíblia evangélica, sem repetir no sorteio e com conferência instantânea pelo código da cartela.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
                <button
                  type="button"
                  onClick={() => switchMode('sorteio')}
                  className="group rounded-3xl p-6 bg-[#f2c33d] hover:bg-[#f7cf59] text-[#1a1f36] shadow-2xl transition-transform active:scale-[0.98] flex flex-col justify-between min-h-[190px] cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#1a1f36] text-[#f2c33d] flex items-center justify-center">
                    <Dices className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5 mt-5">
                    <h2 className="font-editorial text-2xl font-bold leading-tight">Sorteio</h2>
                    <p className="text-xs sm:text-sm font-medium text-[#1a1f36]/80 leading-snug">
                      Dirigente e telão: roleta brilhante, tabela de marcação, desfazer, reiniciar e conferir cartelas.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => switchMode('cartelas')}
                  className="group rounded-3xl p-6 bg-white hover:bg-[#fffdf6] text-[#1a1f36] border-2 border-[#f2c33d] shadow-2xl transition-transform active:scale-[0.98] flex flex-col justify-between min-h-[190px] cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#5c196d] text-[#f2c33d] flex items-center justify-center">
                    <LayoutGrid className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5 mt-5">
                    <h2 className="font-editorial text-2xl font-bold leading-tight">
                      Jogar como participante
                    </h2>
                    <p className="text-xs sm:text-sm font-medium text-[#1a1f36]/75 leading-snug">
                      Sua cartela 5×5 B-I-N-G-O com centro livre, marcação no celular e impressão de várias cartelas.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* ==================== SORTEIO (DIRIGENTE E TELÃO) ==================== */}
          {mode === 'sorteio' && (
            <div className="space-y-7">
              <div className="text-center pt-1">
                <h1
                  className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#f3c94c]"
                  style={{ textShadow: '0 4px 26px rgba(243, 201, 76, 0.38)' }}
                >
                  Bingo Bíblico
                </h1>
              </div>

              {/* Wheel + Pointer */}
              <div className="flex flex-col items-center">
                <div className="relative w-full max-w-[360px] sm:max-w-[440px] lg:max-w-[480px] aspect-square flex items-center justify-center">
                  {/* Top Golden Pointer */}
                  <div
                    aria-hidden="true"
                    className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
                  >
                    <svg width="34" height="36" viewBox="0 0 34 36">
                      <polygon
                        points="17,34 3,4 31,4"
                        fill="#f3c94c"
                        stroke="#1b243c"
                        strokeWidth="2.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>

                  {/* Wheel SVG */}
                  <div className="w-full h-full p-2 animate-bingo-aura">
                    <svg
                      viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
                      className="w-full h-full select-none"
                      style={{
                        transform: `rotate(${wheelRotation}deg)`,
                        transition: isSpinning && !prefersReducedMotion
                          ? 'transform 3.5s cubic-bezier(0.16, 0.88, 0.22, 1)'
                          : 'none',
                      }}
                      role="img"
                      aria-label={`Roleta do Bingo Bíblico com ${SLICE_COUNT} livros`}
                    >
                      <circle
                        cx={WHEEL_CENTER}
                        cy={WHEEL_CENTER}
                        r={WHEEL_RADIUS + 4}
                        fill="#f3c94c"
                      />
                      {PRECOMPUTED_SLICES.map((slice) => {
                        const isDrawn = drawnSet.has(slice.book);
                        const isLast = lastDrawnBook === slice.book;
                        return (
                          <g
                            key={slice.book}
                            style={{
                              opacity: isDrawn && !isLast ? 0.36 : 1,
                              transition: 'opacity 0.25s ease',
                            }}
                          >
                            <path
                              d={slice.path}
                              fill={slice.fill}
                              stroke={isLast ? '#f3c94c' : 'rgba(27, 36, 60, 0.25)'}
                              strokeWidth={isLast ? 1.8 : 0.4}
                            />
                            <g
                              transform={`rotate(${slice.labelRotation} ${WHEEL_CENTER} ${WHEEL_CENTER})`}
                            >
                              <text
                                x={
                                  slice.flip
                                    ? WHEEL_CENTER - slice.labelRadius
                                    : WHEEL_CENTER + slice.labelRadius
                                }
                                y={WHEEL_CENTER + 0.5}
                                textAnchor={slice.flip ? 'start' : 'end'}
                                dominantBaseline="middle"
                                fill={slice.textFill}
                                fontSize={slice.fontSize}
                                fontWeight="600"
                                fontFamily="Poppins, system-ui, sans-serif"
                              >
                                {slice.book}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                      {/* Center White Hub */}
                      <circle
                        cx={WHEEL_CENTER}
                        cy={WHEEL_CENTER}
                        r={WHEEL_HUB_RADIUS}
                        fill="#ffffff"
                        stroke="#f3c94c"
                        strokeWidth="4"
                      />
                    </svg>
                  </div>
                </div>

                {/* Drawn book pop-in readout (Letter, Book) */}
                <div
                  className="min-h-[82px] flex flex-col items-center justify-center text-center mt-2 px-2"
                  aria-live="polite"
                >
                  {lastDrawnBook ? (
                    <div key={`${lastDrawnBook}-${popKey}`} className="animate-bingo-pop space-y-1">
                      <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ffd54a]">
                        Último sorteado · {getSectionForBook(lastDrawnBook).title}
                      </span>
                      <div className="flex items-center justify-center gap-2.5 flex-wrap">
                        <span className="inline-flex items-center justify-center min-w-[44px] h-[44px] px-2.5 rounded-xl bg-[#ffd54a] text-[#3a1055] font-editorial text-3xl sm:text-4xl font-bold leading-none shadow-lg">
                          {getLetterForBook(lastDrawnBook)}
                        </span>
                        <span className="font-editorial text-3xl sm:text-5xl font-bold text-white leading-tight drop-shadow-[0_3px_14px_rgba(0,0,0,0.35)]">
                          {formatCallLabel(lastDrawnBook).replace(/^[BINGO], /, '')}
                        </span>
                        <button
                          type="button"
                          onClick={() => speakBookCall(lastDrawnBook, true)}
                          title={`Ouvir novamente: ${formatCallLabel(lastDrawnBook)}`}
                          aria-label={`Ouvir novamente: ${formatCallLabel(lastDrawnBook)}`}
                          className="min-w-[38px] min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                      <span className="sr-only">{formatCallLabel(lastDrawnBook)}</span>
                    </div>
                  ) : (
                    <div className="text-white/85 text-sm sm:text-base font-medium">
                      {isSpinning ? 'Girando…' : 'Pronto para sortear'}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="w-full max-w-xl flex flex-col items-center gap-3 mt-4 px-2">
                  <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={handleSpinWheel}
                      disabled={isSpinning || remainingBooks.length === 0}
                      className="min-h-[48px] px-6 sm:px-7 py-3 rounded-2xl bg-[#f2c33d] hover:bg-[#f7cf59] disabled:opacity-55 disabled:cursor-not-allowed text-[#1a1f36] text-sm sm:text-base font-bold shadow-lg transition-transform active:scale-[0.97] cursor-pointer"
                    >
                      {isSpinning
                        ? 'Girando...'
                        : remainingBooks.length === 0
                        ? 'Todos sorteados!'
                        : 'Girar a roleta'}
                    </button>

                    <button
                      type="button"
                      onClick={handleUndoLast}
                      disabled={isSpinning || drawnOrder.length === 0}
                      className="min-h-[48px] px-4 sm:px-5 py-3 rounded-2xl bg-white hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed text-[#1a1f36] text-sm sm:text-base font-bold shadow-lg transition-transform active:scale-[0.97] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Undo2 className="w-4 h-4" />
                      <span>Desfazer último</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setResetModalOpen(true)}
                      disabled={isSpinning || drawnOrder.length === 0}
                      className="min-h-[48px] px-4 sm:px-5 py-3 rounded-2xl bg-white hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed text-[#1a1f36] text-sm sm:text-base font-bold shadow-lg transition-transform active:scale-[0.97] inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Reiniciar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVoiceEnabled((v) => !v)}
                      aria-pressed={voiceEnabled}
                      className={`min-h-[48px] px-4 sm:px-5 py-3 rounded-2xl text-sm sm:text-base font-bold shadow-lg transition-transform active:scale-[0.97] inline-flex items-center gap-2 cursor-pointer ${
                        voiceEnabled
                          ? 'bg-[#ffd54a] hover:bg-[#ffe073] text-[#3a1055]'
                          : 'bg-white hover:bg-neutral-100 text-[#1a1f36]'
                      }`}
                    >
                      {voiceEnabled ? (
                        <Volume2 className="w-4 h-4 shrink-0" />
                      ) : (
                        <VolumeX className="w-4 h-4 shrink-0" />
                      )}
                      <span>{voiceEnabled ? 'Voz ligada' : 'Voz desligada'}</span>
                    </button>
                  </div>

                  <p className="text-sm sm:text-base font-medium text-white/95 tabular-nums pt-0.5">
                    {drawnOrder.length} de {SLICE_COUNT} sorteados
                  </p>
                </div>
              </div>

              {/* Card Verification Section */}
              <section className="max-w-2xl mx-auto space-y-3 pt-2 px-2">
                <h2 className="font-editorial text-xl sm:text-2xl font-bold text-white">
                  Conferir cartela
                </h2>
                <form
                  onSubmit={handleCheckCard}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                >
                  <input
                    type="text"
                    value={checkCodeInput}
                    onChange={(e) => setCheckCodeInput(e.target.value.toUpperCase())}
                    placeholder="CÓDIGO DA CARTELA"
                    aria-label="Código da cartela"
                    maxLength={5}
                    className="flex-1 min-h-[48px] px-4 rounded-2xl bg-white text-[#1a1f36] placeholder:text-neutral-400 font-mono text-base font-bold tracking-wider uppercase outline-none focus:ring-4 focus:ring-[#f2c33d]/60"
                  />
                  <button
                    type="submit"
                    className="min-h-[48px] px-6 rounded-2xl bg-white hover:bg-neutral-100 text-[#1a1f36] text-base font-bold shadow-md transition-transform active:scale-[0.97] inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                    <span>Conferir</span>
                  </button>
                </form>

                {checkError && (
                  <p className="text-xs sm:text-sm font-semibold text-[#ffe07d]">{checkError}</p>
                )}

                {checkedResult && (
                  <div className="rounded-3xl bg-white text-[#1a1f36] border-[3px] border-[#f2c33d] p-4 sm:p-5 shadow-2xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-editorial text-lg font-bold">
                          Cartela · <span className="font-mono tracking-wider">{checkedResult.code}</span>
                        </p>
                        <p className="text-xs font-medium text-neutral-600 tabular-nums">
                          {checkedResult.result.matchedBooksCount} de {checkedResult.result.totalBooks} livros sorteados
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCheckedResult(null)}
                        className="p-2 rounded-xl hover:bg-neutral-100 text-neutral-600 cursor-pointer"
                        aria-label="Fechar conferência"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {checkedResult.result.isBingo ? (
                      <div className="animate-bingo-banner rounded-2xl bg-[#f2c33d] text-[#1a1f36] px-4 py-3 flex items-center justify-center gap-2 font-editorial text-xl font-bold shadow">
                        <Sparkles className="w-5 h-5" />
                        <span>
                          {checkedResult.result.isFullCard
                            ? 'BINGO! Cartela cheia!'
                            : `BINGO! ${checkedResult.result.winningLines.length} ${
                                checkedResult.result.winningLines.length === 1
                                  ? 'linha completa'
                                  : 'linhas completas'
                              }!`}
                        </span>
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-neutral-100 text-neutral-700 px-4 py-2.5 text-center text-sm font-semibold">
                        Cartela válida · Ainda não completou uma linha, coluna ou diagonal.
                      </div>
                    )}

                    <div className="grid grid-cols-5 gap-1.5">
                      {BINGO_LETTERS.map((letter) => (
                        <div
                          key={`check-${letter}`}
                          className="text-center font-editorial text-lg font-bold text-[#1a1f36]"
                        >
                          {letter}
                        </div>
                      ))}
                      {checkedResult.cells.map((label, idx) => {
                        const isFree = idx === BINGO_FREE_INDEX;
                        const isHit = checkedResult.matchedIndices.includes(idx);
                        const isWin = checkedResult.result.winningCellIndices.includes(idx);
                        return (
                          <div
                            key={`check-cell-${idx}`}
                            className={`min-h-[50px] sm:min-h-[58px] px-1 py-1.5 rounded-xl border-2 flex flex-col items-center justify-center text-center leading-[1.1] font-semibold text-[10px] sm:text-xs ${
                              isWin
                                ? 'bg-[#10b981] border-[#047857] text-white shadow'
                                : isFree
                                ? 'bg-[#eab829] border-[#c49210] text-[#1a1f36] font-bold'
                                : isHit
                                ? 'bg-[#f2c33d]/35 border-[#eab829] text-[#1a1f36]'
                                : 'bg-white border-neutral-200 text-neutral-500'
                            }`}
                          >
                            <span className="break-words">{label}</span>
                            {isHit && !isFree && (
                              <Check className="w-3 h-3 mt-0.5 shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Interactive 66-book table: EXACT 5 side-by-side B-I-N-G-O columns, no horizontal scroll */}
              <section className="max-w-3xl mx-auto space-y-3 pt-2">
                <div className="space-y-1 px-2">
                  <h2 className="font-editorial text-xl sm:text-2xl font-bold text-white">
                    Tabela de sorteados
                  </h2>
                  <p className="text-sm sm:text-base text-white/90">
                    Toque em um livro para marcar ou desmarcar.
                  </p>
                  <p className="text-[11px] sm:text-xs text-white/80 leading-relaxed">
                    {BIBLE_BOOK_SECTIONS.map((s) => `${s.letter}: ${s.title}`).join(' · ')}
                  </p>
                </div>

                <div className="grid grid-cols-5 gap-1 sm:gap-1.5 items-start w-full">
                  {BIBLE_BOOK_SECTIONS.map((section) => {
                    const sectionDrawnCount = section.books.filter((b) => drawnSet.has(b)).length;
                    return (
                      <div key={section.id} className="grid gap-1 sm:gap-1.5 min-w-0">
                        <div
                          title={`${section.letter} · ${section.title} (${sectionDrawnCount}/${section.books.length})`}
                          className="rounded-lg sm:rounded-xl bg-[#ffd54a] text-[#3a1055] text-center py-1.5 sm:py-2 px-0.5 shadow-sm select-none"
                        >
                          <div className="font-editorial text-2xl sm:text-4xl font-bold leading-none">
                            {section.letter}
                          </div>
                          <div className="hidden sm:block text-[9px] font-semibold leading-tight mt-1 px-1 opacity-85 truncate">
                            {section.title}
                          </div>
                          <div className="sr-only">
                            {section.title}: {sectionDrawnCount} de {section.books.length} sorteados
                          </div>
                        </div>

                        {section.books.map((book) => {
                          const isDrawn = drawnSet.has(book);
                          const isLast = lastDrawnBook === book;
                          return (
                            <button
                              key={book}
                              type="button"
                              onClick={() => handleToggleBook(book)}
                              aria-pressed={isDrawn}
                              aria-label={`${section.letter}, ${book}${isDrawn ? ' (sorteado)' : ''}`}
                              className={`w-full min-h-[42px] sm:min-h-[46px] px-0.5 sm:px-1.5 py-1 rounded-lg sm:rounded-xl font-bold transition-all active:scale-[0.96] flex items-center justify-center text-center leading-[1.12] tracking-[-0.02em] cursor-pointer shadow-sm [overflow-wrap:anywhere] text-[clamp(8.5px,2.25vw,13px)] ${
                                isDrawn
                                  ? `bg-[#e0a82e] text-[#14213d] ${
                                      isLast ? 'ring-2 ring-white shadow-md' : ''
                                    }`
                                  : 'bg-white hover:bg-neutral-100 text-[#14213d]'
                              }`}
                            >
                              {book}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* ==================== CARTELAS (PARTICIPANTES) ==================== */}
          {mode === 'cartelas' && (
            <div className="max-w-lg mx-auto space-y-6 pt-1 pb-6">
              <div className="text-center space-y-2">
                <h1
                  className="font-editorial text-4xl sm:text-5xl font-bold tracking-tight text-[#f3c94c]"
                  style={{ textShadow: '0 4px 24px rgba(243, 201, 76, 0.35)' }}
                >
                  Sua cartela
                </h1>
                <p className="text-sm sm:text-base text-white/95 leading-snug">
                  Toque no livro quando ele for sorteado. Informe o código ao dirigente.
                </p>
              </div>

              {/* Player BINGO Celebration */}
              {playerBingo.isBingo && (
                <div className="animate-bingo-banner rounded-2xl bg-[#f2c33d] text-[#1a1f36] px-4 py-3.5 shadow-xl text-center space-y-0.5">
                  <div className="font-editorial text-2xl sm:text-3xl font-bold flex items-center justify-center gap-2">
                    <Sparkles className="w-6 h-6" />
                    <span>BINGO!</span>
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <p className="text-xs sm:text-sm font-bold">
                    {playerBingo.isFullCard
                      ? 'Cartela cheia! Mostre o código ao dirigente.'
                      : 'Mostre sua tela ou informe o código ao dirigente para conferir!'}
                  </p>
                </div>
              )}

              {/* 5x5 Card */}
              <div className="rounded-3xl bg-white text-[#1a1f36] border-[3px] border-[#f2c33d] p-2.5 sm:p-4 shadow-2xl space-y-2">
                <div className="text-center font-editorial text-base sm:text-lg font-bold tracking-tight pt-0.5">
                  Bingo Bíblico ·{' '}
                  <span className="font-mono tracking-wider">{playerState.code}</span>
                </div>

                <div className="grid grid-cols-5 gap-1 sm:gap-2 pt-1">
                  {BINGO_LETTERS.map((letter) => (
                    <div
                      key={letter}
                      className="text-center font-editorial text-xl sm:text-2xl font-bold text-[#1a1f36] leading-none"
                    >
                      {letter}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-5 gap-1 sm:gap-2 pt-1">
                  {playerCells.map((label, idx) => {
                    const isFree = idx === BINGO_FREE_INDEX;
                    const isMarked = isFree || playerMarkedSet.has(idx);
                    const isWinning = playerWinningSet.has(idx);
                    return (
                      <button
                        key={`${playerState.code}-${idx}`}
                        type="button"
                        onClick={() => handleTogglePlayerCell(idx)}
                        disabled={isFree}
                        aria-pressed={isMarked}
                        className={`relative aspect-square min-h-[58px] px-0.5 sm:px-1 rounded-xl sm:rounded-2xl border-2 flex flex-col items-center justify-center text-center transition-all select-none ${
                          isFree
                            ? isWinning
                              ? 'bg-[#eab829] border-[#047857] text-[#1a1f36] font-bold shadow-md'
                              : 'bg-[#eab829] border-[#d4a11c] text-[#1a1f36] font-bold'
                            : isWinning
                            ? 'bg-[#10b981] border-[#047857] text-white font-bold shadow-md cursor-pointer active:scale-95'
                            : isMarked
                            ? 'bg-[#5c196d] border-[#f2c33d] text-white font-bold shadow-inner cursor-pointer active:scale-95'
                            : 'bg-white hover:bg-neutral-50 border-neutral-200 text-[#1a1f36] font-semibold cursor-pointer active:scale-95'
                        }`}
                      >
                        <span className="text-[10px] sm:text-xs leading-[1.12] break-words">
                          {label}
                        </span>
                        {isMarked && !isFree && (
                          <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 mt-0.5 shrink-0 opacity-95" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-1 text-center text-[11px] font-semibold text-neutral-500 tabular-nums">
                  {playerBingo.matchedBooksCount} de {playerBingo.totalBooks} livros marcados
                </div>
              </div>

              {/* Swap Card Button */}
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleSwapCardClick}
                  className="min-h-[48px] px-7 py-3 rounded-2xl bg-white hover:bg-neutral-100 text-[#1a1f36] text-base font-bold shadow-lg transition-transform active:scale-[0.97] inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Trocar cartela</span>
                </button>
              </div>

              {/* Bulk Generator + Print */}
              <section className="space-y-3 pt-3">
                <h2 className="font-editorial text-xl sm:text-2xl font-bold text-white">
                  Cartelas para imprimir
                </h2>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={200}
                    inputMode="numeric"
                    value={printCountInput}
                    onChange={(e) => setPrintCountInput(e.target.value)}
                    aria-label="Quantidade de cartelas para imprimir"
                    className="w-24 min-h-[48px] px-3 rounded-2xl bg-white text-[#1a1f36] text-base font-bold text-center tabular-nums outline-none focus:ring-4 focus:ring-[#f2c33d]/60"
                  />
                  <button
                    type="button"
                    onClick={handleGeneratePrintCards}
                    className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#f2c33d] hover:bg-[#f7cf59] text-[#1a1f36] text-base font-bold shadow-lg transition-transform active:scale-[0.97] cursor-pointer"
                  >
                    Gerar cartelas
                  </button>
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="min-h-[48px] px-6 py-3 rounded-2xl bg-white hover:bg-neutral-100 text-[#1a1f36] text-base font-bold shadow-lg transition-transform active:scale-[0.97] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Imprimir</span>
                  </button>
                </div>

                {batchMessage && (
                  <p className="text-center text-sm font-semibold text-[#ffe07d]">{batchMessage}</p>
                )}

                <p className="text-center text-sm text-white/90 leading-relaxed">
                  {playerState.printCodes.length > 0
                    ? `${playerState.printCodes.length} cartelas prontas no lote. Toque em Imprimir ou salve em PDF.`
                    : 'Depois de gerar, toque em Imprimir ou salve em PDF.'}
                </p>

                {playerState.printCodes.length > 0 && (
                  <div className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        setPlayerState((prev) => ({ ...prev, printCodes: [] }));
                        setBatchMessage(null);
                      }}
                      className="text-xs font-semibold text-white/80 hover:text-white underline underline-offset-4 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Limpar lote ({playerState.printCodes.length})</span>
                    </button>
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>

      {/* ==================== PRINT-ONLY CLEAN LAYOUT ==================== */}
      <div className="hidden print:block bg-white text-black p-0 m-0">
        <div className="grid grid-cols-2 gap-3.5">
          {cardsToPrint.map((code) => (
            <PrintableBingoCard key={`print-${code}`} code={code} />
          ))}
        </div>
      </div>

      {/* ==================== IN-APP CONFIRMATION MODALS ==================== */}
      {resetModalOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
          onClick={() => setResetModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="bingo-reset-title"
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white text-[#1a1f36] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="bingo-reset-title" className="font-editorial text-xl font-bold">
              Reiniciar sorteio?
            </h3>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Todos os {drawnOrder.length} livros sorteados serão desmarcados neste aparelho para começar uma nova partida.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-[#1a1f36] text-sm font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold cursor-pointer"
              >
                Reiniciar
              </button>
            </div>
          </div>
        </div>
      )}

      {swapConfirmOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 print:hidden"
          onClick={() => setSwapConfirmOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="bingo-swap-title"
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white text-[#1a1f36] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="bingo-swap-title" className="font-editorial text-xl font-bold">
              Trocar de cartela?
            </h3>
            <p className="text-sm text-neutral-600 leading-relaxed">
              Você já marcou {playerState.markedIndices.length} livros na cartela{' '}
              <span className="font-mono font-bold">{playerState.code}</span>. Deseja gerar uma nova cartela?
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSwapConfirmOpen(false)}
                className="min-h-[44px] px-4 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-[#1a1f36] text-sm font-semibold cursor-pointer"
              >
                Manter atual
              </button>
              <button
                type="button"
                onClick={performSwapCard}
                className="min-h-[44px] px-5 rounded-xl bg-[#5c196d] hover:bg-[#491257] text-white text-sm font-bold cursor-pointer"
              >
                Gerar nova
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
