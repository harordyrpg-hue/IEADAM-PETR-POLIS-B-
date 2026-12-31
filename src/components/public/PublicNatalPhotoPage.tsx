import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, AlertCircle, X } from 'lucide-react';
import {
  CABINE_CHURCH_NAME,
  CABINE_VERSE_REF,
  CABINE_VERSE_TEXT,
  RenderedCabineResult,
  renderCabineVirada2027,
} from '../../utils/cabineViradaRenderer.js';
import {
  isAppleMobileDevice,
  savePreparedImageFiles,
} from '../../utils/confraPhotoRenderer.js';

type BoothScreen = 'start' | 'camera' | 'revealing' | 'ready';

type CameraErrorKind = 'denied' | 'not_found' | 'busy' | 'unsupported' | 'unknown';

const TOTAL_PHOTOS = 4;
const COUNTDOWN_SECONDS = 3;
const REVEAL_DURATION_MS = 2400; // Strictly <= 3s

const SERIF_FONT = "'Lora', Georgia, serif";
const SANS_FONT = "'Poppins', system-ui, -apple-system, sans-serif";

export const PublicNatalPhotoPage: React.FC = () => {
  const [screen, setScreen] = useState<BoothScreen>('start');
  const [capturedPhotos, setCapturedPhotos] = useState<string[]>([]);
  const [currentShotIndex, setCurrentShotIndex] = useState<number>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [flashActive, setFlashActive] = useState<boolean>(false);
  const [cameraReady, setCameraReady] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<CameraErrorKind | null>(null);
  const [revealProgressVisible, setRevealProgressVisible] = useState<boolean>(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const [finalResult, setFinalResult] = useState<RenderedCabineResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [iosSaveModalOpen, setIosSaveModalOpen] = useState<boolean>(false);
  const [sharingBusy, setSharingBusy] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionIdRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const finalResultRef = useRef<RenderedCabineResult | null>(null);

  useEffect(() => {
    finalResultRef.current = finalResult;
  }, [finalResult]);

  // Keep page title & soft cream body background synced while on this public page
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
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(id);
  }, [notice]);

  const captureCurrentFrame = useCallback((): string | null => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight) return null;

    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Mirror horizontally to match front camera preview accurately
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL('image/jpeg', 0.92);
  }, []);

  const beginRevealPhase = useCallback(
    (photos: string[], activeSessionId: number) => {
      // Stop camera immediately once the 4th photo is captured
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

      setCapturedPhotos(photos);
      setRenderError(null);
      setFinalResult(null);
      setRevealProgressVisible(false);
      setScreen('revealing');
      setNotice(null);

      // Gentle reveal fade trigger
      window.requestAnimationFrame(() => {
        if (sessionIdRef.current === activeSessionId) {
          setRevealProgressVisible(true);
        }
      });

      const startedAt = Date.now();
      let rendered: RenderedCabineResult | null = null;
      let renderFailed = false;

      const finishIfReady = () => {
        if (sessionIdRef.current !== activeSessionId) return;
        if (renderFailed) {
          setRenderError('Não foi possível montar a imagem no aparelho. Tente tirar outra foto.');
          setScreen('ready');
          return;
        }
        if (rendered) {
          setFinalResult(rendered);
          setScreen('ready');
        }
      };

      void renderCabineVirada2027(photos)
        .then((res) => {
          if (sessionIdRef.current !== activeSessionId) return;
          rendered = res;
          const elapsed = Date.now() - startedAt;
          const waitMore = Math.max(0, REVEAL_DURATION_MS - elapsed);
          if (waitMore === 0) {
            finishIfReady();
          } else {
            scheduleTimeout(finishIfReady, waitMore);
          }
        })
        .catch(() => {
          if (sessionIdRef.current !== activeSessionId) return;
          renderFailed = true;
          finishIfReady();
        });
    },
    [scheduleTimeout]
  );

  const runFourPhotoSequence = useCallback(
    (activeSessionId: number) => {
      const photos: string[] = [];

      const runSingleShot = (shotIdx: number) => {
        if (sessionIdRef.current !== activeSessionId) return;
        setCurrentShotIndex(shotIdx);
        let remaining = COUNTDOWN_SECONDS;
        setCountdown(remaining);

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
              photos.push(frame);
              setCapturedPhotos([...photos]);
            } else {
              // Retry once briefly if video frame wasn't painted yet
              scheduleTimeout(() => {
                if (sessionIdRef.current !== activeSessionId) return;
                const retryFrame = captureCurrentFrame();
                if (!retryFrame) {
                  setCameraError('busy');
                  setCameraReady(false);
                  return;
                }
                photos.push(retryFrame);
                setCapturedPhotos([...photos]);
                if (photos.length >= TOTAL_PHOTOS) {
                  scheduleTimeout(() => beginRevealPhase(photos, activeSessionId), 360);
                } else {
                  scheduleTimeout(() => runSingleShot(photos.length), 520);
                }
              }, 220);
              return;
            }

            if (photos.length >= TOTAL_PHOTOS) {
              scheduleTimeout(() => beginRevealPhase(photos, activeSessionId), 360);
            } else {
              scheduleTimeout(() => runSingleShot(photos.length), 520);
            }
          }
        };

        scheduleTimeout(tick, 1000);
      };

      runSingleShot(0);
    },
    [beginRevealPhase, captureCurrentFrame, scheduleTimeout]
  );

  const startCameraFlow = useCallback(async () => {
    stopCamera();
    const mySessionId = sessionIdRef.current;

    setScreen('camera');
    setCapturedPhotos([]);
    setCurrentShotIndex(0);
    setCameraError(null);
    setCameraReady(false);
    setFinalResult(null);
    setRenderError(null);
    setNotice(null);
    setIosSaveModalOpen(false);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraError('unsupported');
      return;
    }

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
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
            video: { facingMode: 'user' },
            audio: false,
          });
        } catch (fallbackErr: any) {
          if (sessionIdRef.current !== mySessionId) return;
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

    // Wait one tick so <video> element is mounted in DOM
    const attachAndStart = () => {
      if (sessionIdRef.current !== mySessionId) return;
      const vid = videoRef.current;
      if (!vid) {
        scheduleTimeout(attachAndStart, 40);
        return;
      }
      vid.srcObject = stream;
      vid.setAttribute('playsinline', 'true');
      vid.setAttribute('webkit-playsinline', 'true');

      let sequenceStarted = false;
      const handleReady = () => {
        if (sessionIdRef.current !== mySessionId || sequenceStarted) return;
        if (vid.videoWidth > 0 && vid.videoHeight > 0) {
          sequenceStarted = true;
          setCameraReady(true);
          // Give the user a tiny beat to see their reflection before counting 3-2-1
          scheduleTimeout(() => {
            runFourPhotoSequence(mySessionId);
          }, 420);
        }
      };

      vid.onloadedmetadata = handleReady;
      vid.oncanplay = handleReady;
      vid.play().then(handleReady).catch(() => {
        handleReady();
      });

      // Fallback readiness check if metadata event already fired
      scheduleTimeout(handleReady, 900);
    };

    attachAndStart();
  }, [runFourPhotoSequence, scheduleTimeout, stopCamera]);

  const handleBackToStart = () => {
    stopCamera();
    setCapturedPhotos([]);
    setFinalResult(null);
    setRenderError(null);
    setCameraError(null);
    setNotice(null);
    setScreen('start');
  };

  const handleSavePhoto = () => {
    const result = finalResultRef.current;
    if (!result) return;
    setNotice(null);

    // Invoke synchronously on tap so iOS Safari preserves user gesture for Fotos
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
      text: `${CABINE_VERSE_TEXT} · ${CABINE_VERSE_REF} — ${CABINE_CHURCH_NAME}`,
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

  const handlePrintPhoto = () => {
    if (!finalResult) return;
    setNotice(null);
    try {
      window.print();
    } catch {
      setNotice('Impressão indisponível neste aparelho. Use "Salvar foto".');
    }
  };

  const handleRetake = () => {
    void startCameraFlow();
  };

  const getCameraErrorContent = (kind: CameraErrorKind) => {
    switch (kind) {
      case 'denied':
        return {
          title: 'Permissão da câmera bloqueada',
          body: 'Para tirar suas 4 fotos, libere o acesso à câmera nas configurações do navegador:',
          steps: [
            'No iPhone (Safari): toque em "AA" na barra de endereço → Ajustes do Site → Câmera → Permitir. Ou em Ajustes → Safari → Câmera.',
            'No Android (Chrome): toque no ícone de cadeado ou configurações ao lado do endereço → Permissões → Câmera → Permitir.',
          ],
        };
      case 'not_found':
        return {
          title: 'Câmera frontal não encontrada',
          body: 'Não encontramos uma câmera disponível neste aparelho. Verifique se a câmera está conectada e tente novamente.',
          steps: [],
        };
      case 'busy':
        return {
          title: 'Câmera em uso por outro app',
          body: 'Feche outros aplicativos ou abas que estejam usando a câmera e tente novamente.',
          steps: [],
        };
      case 'unsupported':
        return {
          title: 'Câmera indisponível neste navegador',
          body: 'Abra este link pelo Safari (iPhone) ou Chrome (Android) em conexão segura (HTTPS) para ativar a câmera frontal.',
          steps: [],
        };
      default:
        return {
          title: 'Não foi possível abrir a câmera',
          body: 'Verifique a permissão de câmera do navegador e tente novamente.',
          steps: [],
        };
    }
  };

  return (
    <div
      className="min-h-screen min-h-[100dvh] w-full flex flex-col transition-colors duration-200"
      style={{
        fontFamily: SANS_FONT,
        backgroundColor: screen === 'camera' ? '#15120D' : '#FCF8F0',
        color: screen === 'camera' ? '#FFFFFF' : '#231E18',
      }}
    >
      {/* Print-only full-page output: prints ONLY the 1080x1920 photo */}
      {finalResult && (
        <div className="hidden print:flex print:fixed print:inset-0 print:bg-white print:items-center print:justify-center print:z-[999]">
          <img
            src={finalResult.dataUrl}
            alt="2027 Cabine da Virada — IEADAM Petrópolis B"
            className="w-full h-full object-contain"
          />
        </div>
      )}

      {/* Non-print UI */}
      <div className="print:hidden flex-1 flex flex-col w-full">
        {/* ============================================================
            TELA 1: INÍCIO
           ============================================================ */}
        {screen === 'start' && (
          <main className="flex-1 flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="w-full max-w-md flex flex-col items-center">
              <h1 className="flex flex-col items-center leading-none select-none">
                <span
                  className="text-[76px] sm:text-[92px] font-normal tracking-tight tabular-nums"
                  style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
                >
                  2027
                </span>
                <span
                  className="mt-1.5 text-[30px] sm:text-[36px] font-bold tracking-[0.06em] uppercase"
                  style={{ fontFamily: SANS_FONT, color: '#B38326' }}
                >
                  Cabine
                </span>
                <span
                  className="mt-1 text-[26px] sm:text-[30px] italic font-normal"
                  style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
                >
                  da virada
                </span>
              </h1>

              <p className="mt-8 text-[15px] sm:text-base font-medium text-[#231E18] leading-snug max-w-[300px]">
                Faça a pose e leve sua foto de 2027.
              </p>

              <p className="mt-3 text-[13px] text-[#63584A] tabular-nums">
                4 fotos · contagem de 3 segundos
              </p>

              <button
                type="button"
                onClick={() => void startCameraFlow()}
                className="mt-9 w-full max-w-[320px] min-h-[54px] px-7 rounded-full bg-[#9B6E19] hover:bg-[#875F15] active:scale-[0.985] text-white font-semibold text-[15px] tracking-wide transition-all cursor-pointer whitespace-nowrap shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B6E19]"
              >
                Tirar minhas fotos
              </button>

              <p className="mt-6 text-xs text-[#63584A]">
                PTB Mídia · {CABINE_CHURCH_NAME}
              </p>
            </div>
          </main>
        )}

        {/* ============================================================
            TELA 2: CÂMERA FRONTAL (4 FOTOS · CONTAGEM 3s)
           ============================================================ */}
        {screen === 'camera' && (
          <main className="flex-1 flex flex-col items-center justify-between px-4 sm:px-6 pt-4 pb-6 min-h-[100dvh]">
            {/* Top Bar Indicator */}
            <div className="w-full max-w-md flex items-center justify-between gap-2 min-h-[44px]">
              <button
                type="button"
                onClick={handleBackToStart}
                aria-label="Voltar ao início"
                className="min-h-[44px] min-w-[44px] -ml-2 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="flex-1 text-center text-[15px] sm:text-base font-semibold text-white tabular-nums truncate">
                {cameraError
                  ? 'Acesso à câmera'
                  : !cameraReady
                  ? 'Abrindo câmera...'
                  : `Foto ${Math.min(currentShotIndex + 1, TOTAL_PHOTOS)} de ${TOTAL_PHOTOS} · Sorria!`}
              </div>

              <div className="w-[44px] shrink-0" aria-hidden="true" />
            </div>

            {/* Camera Viewport or Denial Instructions */}
            {cameraError ? (
              <div className="w-full max-w-sm my-auto rounded-[24px] bg-[#221D16] border border-white/10 p-6 space-y-4 text-center">
                {(() => {
                  const info = getCameraErrorContent(cameraError);
                  return (
                    <>
                      <div className="w-12 h-12 rounded-full bg-[#B38326]/20 text-[#E0B354] flex items-center justify-center mx-auto">
                        <AlertCircle className="w-6 h-6" />
                      </div>
                      <h2 className="text-lg font-semibold text-white leading-snug">
                        {info.title}
                      </h2>
                      <p className="text-sm text-[#D6CEC2] leading-relaxed">
                        {info.body}
                      </p>
                      {info.steps.length > 0 && (
                        <ul className="text-left text-xs text-[#C8BEB0] space-y-2.5 bg-black/25 rounded-2xl p-4 leading-relaxed">
                          {info.steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      )}
                      <div className="pt-2 space-y-2.5">
                        <button
                          type="button"
                          onClick={() => void startCameraFlow()}
                          className="w-full min-h-[50px] px-6 rounded-full bg-[#B38326] hover:bg-[#9C711F] text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Tentar novamente
                        </button>
                        <button
                          type="button"
                          onClick={handleBackToStart}
                          className="w-full min-h-[44px] px-5 rounded-full text-[#D6CEC2] hover:text-white text-xs font-medium transition-colors cursor-pointer"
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
                <div className="w-full max-w-[420px] flex-1 flex items-center justify-center my-2 min-h-0">
                  <div className="relative w-full h-full max-h-[72dvh] aspect-[3/4] rounded-[26px] overflow-hidden bg-[#26211A]">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-cover scale-x-[-1]"
                    />

                    {/* Subtle warm center scrim while counting down so numeral is effortless to read */}
                    {countdown !== null && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                        <span
                          className="text-[120px] sm:text-[138px] font-normal text-white leading-none select-none tabular-nums drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
                          style={{ fontFamily: SERIF_FONT }}
                        >
                          {countdown}
                        </span>
                      </div>
                    )}

                    {/* Loading indicator before camera stream paints */}
                    {!cameraReady && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#26211A] text-[#E6DDD0] text-sm gap-2 px-6 text-center">
                        <span>Permitir acesso à câmera frontal...</span>
                      </div>
                    )}

                    {/* Shutter flash */}
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 bg-white pointer-events-none transition-opacity duration-150 ${
                        flashActive ? 'opacity-90' : 'opacity-0'
                      }`}
                    />
                  </div>
                </div>

                {/* 4 Progress Dots */}
                <div
                  className="flex items-center justify-center gap-3 pt-2"
                  role="status"
                  aria-label={`${capturedPhotos.length} de ${TOTAL_PHOTOS} fotos tiradas`}
                >
                  {Array.from({ length: TOTAL_PHOTOS }).map((_, idx) => {
                    const isCaptured = idx < capturedPhotos.length;
                    const isActive = idx === capturedPhotos.length && cameraReady;
                    return (
                      <span
                        key={idx}
                        className={`w-3 h-3 rounded-full transition-colors duration-200 ${
                          isCaptured || isActive ? 'bg-[#D9A438]' : 'bg-[#574E42]'
                        }`}
                      />
                    );
                  })}
                </div>
              </>
            )}
          </main>
        )}

        {/* ============================================================
            TELA 3: REVELANDO (máx. 3 segundos)
           ============================================================ */}
        {screen === 'revealing' && (
          <main className="flex-1 flex flex-col items-center justify-center px-6 py-10 text-center">
            <div className="w-full max-w-[360px] flex flex-col items-center">
              <h2
                className="text-[34px] sm:text-[38px] italic font-normal leading-tight"
                style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
              >
                Revelando...
              </h2>

              {/* Smooth <=3s progress bar */}
              <div className="mt-5 w-full h-1.5 rounded-full bg-[#E8DAC0] overflow-hidden">
                <div className="h-full w-full rounded-full bg-[#B38326] animate-cabine-reveal-bar" />
              </div>

              {/* White Polaroid Developing Card */}
              <div className="mt-7 w-full bg-white rounded-[20px] p-3.5 sm:p-4 shadow-[0_14px_38px_rgba(92,68,26,0.12)]">
                <div className="grid grid-cols-2 gap-2">
                  {Array.from({ length: TOTAL_PHOTOS }).map((_, idx) => {
                    const src = capturedPhotos[idx];
                    return (
                      <div
                        key={idx}
                        className="aspect-[479/668] rounded-[10px] overflow-hidden bg-[#E5DDD2] relative"
                      >
                        {src && (
                          <img
                            src={src}
                            alt={`Foto ${idx + 1}`}
                            className={`w-full h-full object-cover object-center transition-all duration-[2100ms] ease-out ${
                              revealProgressVisible
                                ? 'opacity-100 saturate-100'
                                : 'opacity-25 saturate-0'
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-4 pb-2 text-center opacity-70">
                  <div
                    className="text-[28px] leading-none"
                    style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
                  >
                    2027
                  </div>
                  <div className="mt-1.5 text-[11px] font-semibold text-[#1F1A14]">
                    {CABINE_VERSE_TEXT}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#6E6355]">
                    {CABINE_VERSE_REF} · {CABINE_CHURCH_NAME}
                  </div>
                </div>
              </div>
            </div>
          </main>
        )}

        {/* ============================================================
            TELA 4: PRONTA (SALVAR, COMPARTILHAR, IMPRIMIR, TIRAR OUTRA)
           ============================================================ */}
        {screen === 'ready' && (
          <main className="flex-1 flex flex-col items-center justify-center px-5 py-8 sm:py-10 text-center">
            <div className="w-full max-w-[360px] flex flex-col items-center">
              <h2
                className="text-[34px] sm:text-[38px] italic font-normal leading-tight"
                style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
              >
                {renderError ? 'Ops!' : 'Ficou linda!'}
              </h2>

              {renderError ? (
                <div className="mt-6 w-full rounded-[20px] bg-white p-6 shadow-[0_12px_32px_rgba(92,68,26,0.1)] space-y-4">
                  <p className="text-sm text-[#231E18] leading-relaxed">{renderError}</p>
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="w-full min-h-[50px] px-6 rounded-full bg-[#9B6E19] hover:bg-[#875F15] text-white font-semibold text-sm cursor-pointer"
                  >
                    Tirar outra
                  </button>
                </div>
              ) : (
                <>
                  {/* Final 1080x1920 image inside soft white card (also allows long-press saving on iOS) */}
                  {finalResult && (
                    <div className="mt-5 w-full rounded-[20px] overflow-hidden bg-white shadow-[0_16px_42px_rgba(92,68,26,0.15)]">
                      <img
                        src={finalResult.dataUrl}
                        alt="2027 Cabine da Virada — Até aqui nos ajudou o Senhor — IEADAM Petrópolis B"
                        className="w-full h-auto block select-none"
                      />
                    </div>
                  )}

                  {notice && (
                    <div
                      role="status"
                      className="mt-4 w-full rounded-2xl bg-[#F3E9D6] border border-[#D8C299] px-3.5 py-2.5 text-xs text-[#3A2F1E] flex items-center justify-between gap-2 text-left"
                    >
                      <span className="leading-snug">{notice}</span>
                      <button
                        type="button"
                        onClick={() => setNotice(null)}
                        aria-label="Fechar aviso"
                        className="p-1 text-[#63584A] hover:text-[#231E18] cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="mt-5 w-full space-y-3">
                    <button
                      type="button"
                      onClick={handleSavePhoto}
                      disabled={!finalResult}
                      className="w-full min-h-[52px] px-6 rounded-full bg-[#9B6E19] hover:bg-[#875F15] disabled:opacity-50 active:scale-[0.985] text-white font-semibold text-[15px] transition-all cursor-pointer whitespace-nowrap shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B6E19]"
                    >
                      Salvar foto
                    </button>

                    <button
                      type="button"
                      onClick={handleSharePhoto}
                      disabled={!finalResult || sharingBusy}
                      className="w-full min-h-[52px] px-6 rounded-full bg-transparent hover:bg-[#F3E9D6]/60 disabled:opacity-50 border-[1.5px] border-[#9B6E19] text-[#875E12] font-semibold text-[15px] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9B6E19]"
                    >
                      Compartilhar
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-center gap-2 text-[13px] text-[#63584A]">
                    <button
                      type="button"
                      onClick={handlePrintPhoto}
                      className="min-h-[44px] px-3 hover:text-[#231E18] font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Imprimir
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={handleRetake}
                      className="min-h-[44px] px-3 hover:text-[#231E18] font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Tirar outra
                    </button>
                  </div>
                </>
              )}
            </div>
          </main>
        )}
      </div>

      {/* iPhone fallback save modal (if native share sheet is blocked) */}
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
            className="max-h-[68dvh] w-auto rounded-2xl shadow-2xl"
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
