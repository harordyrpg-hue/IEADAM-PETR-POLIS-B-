import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import { ConfraPhotoDesignId, ConfraPhotoEventState } from '../../types.js';
import { api } from '../../services/api.js';
import {
  renderConfraPhotoDesign,
  triggerPngDownload,
} from '../../utils/confraPhotoRenderer.js';
import {
  ConfraPhotoExpandedBackdrop,
  PixelCamera,
  PixelEmojiSmiley,
  PixelFlame,
  PixelGamepad,
  PixelHeart,
  PixelPoolStrip,
  PixelSpark,
  PixelStar,
  PixelSunglasses,
  PixelTrophy,
} from './ConfraFirePixelArt.js';

type BoothStep = 'intro' | 'capture' | 'preview';

export const PublicConfraPhotoPage: React.FC = () => {
  const [eventState, setEventState] = useState<ConfraPhotoEventState>(() =>
    api.getDefaultConfraPhotoEventState()
  );
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<BoothStep>('intro');

  // Photo source & rendered Instagram Feed outputs
  const [sourcePhotoUrl, setSourcePhotoUrl] = useState<string | null>(null);
  const [design1Url, setDesign1Url] = useState<string | null>(null);
  const [design2Url, setDesign2Url] = useState<string | null>(null);
  const [design3Url, setDesign3Url] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [downloadedNotice, setDownloadedNotice] = useState<string | null>(null);

  // Live Camera modal state
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Hidden file inputs (gallery & mobile camera fallback)
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCameraInputRef = useRef<HTMLInputElement | null>(null);

  // Zoom inspection modal
  const [zoomedDesign, setZoomedDesign] = useState<{
    id: ConfraPhotoDesignId;
    title: string;
    url: string;
  } | null>(null);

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

  // Cleanup camera stream & object URLs on unmount
  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
  };

  const startLiveCamera = async (mode: 'user' | 'environment') => {
    stopCameraStream();
    setCameraError(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      // Fallback to native device camera input
      setCameraModalOpen(false);
      mobileCameraInputRef.current?.click();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: mode,
          width: { ideal: 1280 },
          height: { ideal: 1280 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      setCameraError(
        'Não foi possível abrir a câmera no navegador. Use o botão abaixo para abrir a câmera do celular ou enviar uma foto da galeria.'
      );
    }
  };

  const handleOpenCamera = () => {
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

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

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

    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    stopCameraStream();
    setCameraModalOpen(false);
    processSelectedPhoto(dataUrl);
  };

  const processSelectedPhoto = async (photoUrl: string) => {
    setSourcePhotoUrl(photoUrl);
    setStep('preview');
    setRendering(true);
    setRenderError(null);
    setDownloadedNotice(null);

    try {
      const [art1, art2, art3] = await Promise.all([
        renderConfraPhotoDesign(photoUrl, 'design1', 1080),
        renderConfraPhotoDesign(photoUrl, 'design2', 1080),
        renderConfraPhotoDesign(photoUrl, 'design3', 1080),
      ]);
      setDesign1Url(art1);
      setDesign2Url(art2);
      setDesign3Url(art3);
    } catch (err: any) {
      setRenderError(
        err?.message || 'Não foi possível processar esta imagem. Tente outra foto.'
      );
    } finally {
      setRendering(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        stopCameraStream();
        setCameraModalOpen(false);
        processSelectedPhoto(reader.result);
      }
    };
    reader.onerror = () => {
      setRenderError('Erro ao ler a foto selecionada. Tente novamente.');
    };
    reader.readAsDataURL(file);
  };

  // Every click on "Iniciar" increments startClicks by +1
  const handleStartClick = () => {
    api.recordConfraPhotoStartClick().catch(() => {});
    setStep('capture');
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  // Every click on Download increments downloadClicks (+ design counter) by +1
  const handleDownloadDesign = (design: ConfraPhotoDesignId) => {
    const targetUrl =
      design === 'design1' ? design1Url : design === 'design2' ? design2Url : design3Url;
    if (!targetUrl) return;

    const filename =
      design === 'design1'
        ? 'confra_fire_2026_somosfire_feed.png'
        : design === 'design2'
        ? 'confra_fire_2026_polaroid_feed.png'
        : 'confra_fire_2026_geracao_fire_molde.png';

    triggerPngDownload(targetUrl, filename);
    api.recordConfraPhotoDownloadClick(design).catch(() => {});

    setDownloadedNotice(
      design === 'design1'
        ? 'Design 1 (#SomosFire2026) baixado em formato Feed Instagram (1080×1080)!'
        : design === 'design2'
        ? 'Design 2 (Polaroid #SomosFire2026) baixado em formato Feed Instagram (1080×1080)!'
        : 'Design 3 (Molde Geração Fire #SomosFire) baixado em formato Feed Instagram (1080×1350)!'
    );
  };

  const handleChangePhoto = () => {
    setStep('capture');
    setDownloadedNotice(null);
    setRenderError(null);
  };

  // ==========================================
  // 0. LOADING
  // ==========================================
  if (loading) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#ECFEFF] via-[#F0F9FF] to-[#E0F2FE] flex flex-col items-center justify-center p-6 text-slate-800">
        <div className="flex items-center gap-3 mb-4 animate-confra-bob">
          <PixelCamera className="w-12 h-10" />
          <PixelFlame className="w-10 h-12" />
        </div>
        <p className="font-pixel text-sm text-orange-600 tracking-wider text-center">
          CARREGANDO CABINE DE FOTOS FIRE...
        </p>
      </div>
    );
  }

  // ==========================================
  // 1. PAUSED / CLOSED STATES
  // ==========================================
  if (eventState.status === 'pausado' || eventState.status === 'encerrado') {
    const isPaused = eventState.status === 'pausado';
    return (
      <div className="relative min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#ECFEFF] via-[#F0F9FF] to-[#E0F2FE] text-slate-900 py-8 px-4 flex items-center justify-center overflow-x-hidden">
        <ConfraPhotoExpandedBackdrop />
        <div className="relative z-10 w-full max-w-lg bg-white border-2 border-cyan-600 rounded-2xl shadow-[6px_6px_0px_0px_#FF6B1A] overflow-hidden">
          <div className="p-6 sm:p-8 text-center space-y-4">
            <div
              className={`w-16 h-16 mx-auto rounded-xl border-2 flex items-center justify-center ${
                isPaused
                  ? 'bg-amber-50 border-amber-300 text-amber-600'
                  : 'bg-rose-50 border-rose-300 text-rose-600'
              }`}
            >
              {isPaused ? <Clock className="w-8 h-8" /> : <Lock className="w-8 h-8" />}
            </div>
            <h1 className="font-pixel text-xl text-slate-900">
              {isPaused ? 'EVENTO DE FOTOS PAUSADO' : 'EVENTO DE FOTOS ENCERRADO'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isPaused ? eventState.pausedMessage : eventState.closedMessage}
            </p>
          </div>
          <PixelPoolStrip className="w-full h-7" />
        </div>
      </div>
    );
  }

  // ==========================================
  // MAIN PUBLIC PHOTO BOOTH EXPERIENCE
  // ==========================================
  const stepNumber = step === 'intro' ? 1 : step === 'capture' ? 2 : 3;

  return (
    <div className="relative min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#ECFEFF] via-[#F0F9FF] to-[#E0F2FE] text-slate-900 pt-5 pb-[max(3rem,env(safe-area-inset-bottom))] sm:py-10 px-4 flex flex-col items-center justify-center overflow-x-hidden">
      <ConfraPhotoExpandedBackdrop />

      {/* Hidden Native File Inputs */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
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

      <div className="relative z-10 w-full max-w-2xl bg-white border-2 border-cyan-600 rounded-2xl shadow-[6px_6px_0px_0px_#FF6B1A] overflow-hidden">
        {/* Top CONFRA FIRE Arcade Header (More Pixel Icons!) */}
        <div className="bg-gradient-to-br from-[#FFF7ED] via-[#ECFEFF] to-[#E0F2FE] px-5 sm:px-7 pt-5 pb-5 border-b-2 border-cyan-200">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="animate-confra-float">
                <PixelCamera className="w-9 h-7 sm:w-10 sm:h-8" />
              </div>
              <div className="animate-confra-bob">
                <PixelFlame className="w-7 h-8 sm:w-8 sm:h-9" />
              </div>
              <div className="animate-confra-float" style={{ animationDelay: '0.35s' }}>
                <PixelStar className="w-6 h-6 sm:w-7 sm:h-7" />
              </div>
              <div className="hidden xs:block animate-confra-bob" style={{ animationDelay: '0.6s' }}>
                <PixelSunglasses className="w-10 h-5" />
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="hidden sm:block animate-confra-float" style={{ animationDelay: '0.25s' }}>
                <PixelHeart className="w-7 h-6" />
              </div>
              <div className="animate-confra-bob" style={{ animationDelay: '0.4s' }}>
                <PixelGamepad className="w-9 h-6 sm:w-10 sm:h-7" />
              </div>
              <div className="animate-confra-float" style={{ animationDelay: '0.7s' }}>
                <PixelEmojiSmiley className="w-8 h-8" />
              </div>
              <div className="animate-confra-bob" style={{ animationDelay: '0.9s' }}>
                <PixelSpark className="w-6 h-7" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-cyan-700 tracking-wide">
                IEADAM Petrópolis B · Evento de Fotos
              </div>
              <h1 className="font-pixel text-xl sm:text-3xl text-slate-900 tracking-wide leading-tight mt-0.5 text-balance">
                CONFRA FIRE FOTOS
              </h1>
            </div>

            <div className="px-3 py-1.5 bg-slate-900 text-amber-300 font-pixel text-xs rounded-lg border-2 border-cyan-400 shadow-[2px_2px_0px_0px_#FF6B1A]">
              #SomosFire2026
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 mt-2 font-medium">
            Monte sua foto oficial do CONFRA FIRE em formato Feed do Instagram sem precisar de cadastro.
          </p>

          {/* Compact 3-Step Indicator */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { n: 1, label: 'Instruções' },
              { n: 2, label: 'Sua Foto' },
              { n: 3, label: 'Escolher & Baixar' },
            ].map((item) => {
              const active = stepNumber === item.n;
              const done = stepNumber > item.n;
              return (
                <div
                  key={item.n}
                  className={`px-2.5 py-2 rounded-xl border-2 text-center transition-colors ${
                    active
                      ? 'bg-orange-50 border-orange-500 text-orange-900 shadow-[2px_2px_0px_0px_#0891B2]'
                      : done
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                      : 'bg-white/75 border-cyan-200 text-slate-500'
                  }`}
                >
                  <div className="font-pixel text-[10px] sm:text-[11px]">
                    PASSO 0{item.n}
                  </div>
                  <div className="text-[11px] sm:text-xs font-bold truncate mt-0.5">
                    {item.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pixel Pool Animated Strip */}
        <div className="animate-confra-pool overflow-hidden">
          <PixelPoolStrip className="w-full h-6" />
        </div>

        {/* ============================================================
            PASSO 1 — TELA DE APRESENTAÇÃO E INSTRUÇÕES
            ============================================================ */}
        {step === 'intro' && (
          <div className="p-5 sm:p-7 space-y-5">
            <div className="flex items-center gap-3 p-4 bg-sky-50 border-2 border-cyan-300 rounded-xl">
              <div className="shrink-0 animate-confra-bob">
                <PixelTrophy className="w-10 h-10" />
              </div>
              <div className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                <strong className="text-slate-900 block">
                  Bem-vindo à Cabine Oficial #SomosFire2026!
                </strong>
                Em poucos segundos você cria duas artes exclusivas em pixel para postar no status, feed ou foto de perfil — direto do celular, sem formulário.
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="font-pixel text-xs sm:text-sm text-cyan-800 tracking-wide">
                COMO FAZER SUA FOTO PASSO A PASSO:
              </h2>

              <div className="space-y-2.5">
                <div className="flex items-start gap-3 p-3.5 bg-slate-50 border-2 border-slate-200 rounded-xl">
                  <div className="w-8 h-8 rounded-lg bg-[#FF6B1A] text-slate-950 font-pixel text-xs flex items-center justify-center shrink-0 border border-slate-900">
                    1
                  </div>
                  <div className="text-xs sm:text-sm text-slate-700">
                    <strong className="text-slate-900 block">Clique em Iniciar</strong>
                    Toque no botão abaixo para abrir a cabine interativa de fotos.
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 bg-slate-50 border-2 border-slate-200 rounded-xl">
                  <div className="w-8 h-8 rounded-lg bg-cyan-400 text-slate-950 font-pixel text-xs flex items-center justify-center shrink-0 border border-slate-900">
                    2
                  </div>
                  <div className="text-xs sm:text-sm text-slate-700">
                    <strong className="text-slate-900 block">Tire uma foto ou envie da galeria</strong>
                    Você pode usar a câmera na hora ou escolher uma foto sua já salva no aparelho.
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3.5 bg-slate-50 border-2 border-slate-200 rounded-xl">
                  <div className="w-8 h-8 rounded-lg bg-amber-300 text-slate-950 font-pixel text-xs flex items-center justify-center shrink-0 border border-slate-900">
                    3
                  </div>
                  <div className="text-xs sm:text-sm text-slate-700">
                    <strong className="text-slate-900 block">Veja os 3 designs e baixe o seu favorito</strong>
                    Geramos automaticamente a <strong>Opção 1 (Status / Perfil)</strong>, a{' '}
                    <strong>Opção 2 (Polaroid #SomosFire2026)</strong> e a{' '}
                    <strong>Opção 3 (Molde Geração Fire #SomosFire)</strong>. Escolha e baixe quantas quiser!
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartClick}
              className="w-full min-h-[54px] py-3.5 px-6 bg-[#FF6B1A] hover:bg-[#ff7f38] text-slate-950 font-pixel text-sm sm:text-base rounded-xl shadow-[4px_4px_0px_0px_#0891B2] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all flex items-center justify-center gap-3 cursor-pointer"
            >
              <PixelCamera className="w-7 h-6" />
              <span>INICIAR AGORA</span>
              <PixelFlame className="w-5 h-6" />
            </button>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>#SomosFire2026 · CONFRA FIRE</span>
              <span className="font-semibold text-cyan-700">By PTB Mídia</span>
            </div>
          </div>
        )}

        {/* ============================================================
            PASSO 2 — TIRAR FOTO OU FAZER UPLOAD
            ============================================================ */}
        {step === 'capture' && (
          <div className="p-5 sm:p-7 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setStep('intro')}
                className="min-h-[40px] px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Instruções</span>
              </button>

              <span className="text-xs font-bold text-cyan-700">
                Escolha como enviar sua foto
              </span>
            </div>

            <div className="text-center space-y-1.5">
              <h2 className="font-pixel text-lg sm:text-xl text-slate-900">
                HORA DO CLIQUE!
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Dica: fotos com o rosto bem centralizado e iluminado ficam ainda melhores nas molduras.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Option A: Take Photo with Camera */}
              <button
                type="button"
                onClick={handleOpenCamera}
                className="group p-5 bg-gradient-to-br from-orange-50 to-amber-50 hover:from-orange-100 hover:to-amber-100 border-2 border-orange-500 rounded-2xl shadow-[4px_4px_0px_0px_#0891B2] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all text-center space-y-3 cursor-pointer"
              >
                <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FF6B1A] text-slate-950 flex items-center justify-center border-2 border-slate-900 group-hover:scale-105 transition-transform">
                  <Camera className="w-7 h-7 stroke-[2.2]" />
                </div>
                <div>
                  <div className="font-pixel text-sm text-slate-900">
                    TIRAR FOTO AGORA
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Abrir a câmera para tirar uma selfie ou foto na hora.
                  </p>
                </div>
              </button>

              {/* Option B: Upload from Gallery */}
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="group p-5 bg-gradient-to-br from-cyan-50 to-sky-50 hover:from-cyan-100 hover:to-sky-100 border-2 border-cyan-600 rounded-2xl shadow-[4px_4px_0px_0px_#FF6B1A] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all text-center space-y-3 cursor-pointer"
              >
                <div className="w-14 h-14 mx-auto rounded-2xl bg-cyan-400 text-slate-950 flex items-center justify-center border-2 border-slate-900 group-hover:scale-105 transition-transform">
                  <Upload className="w-7 h-7 stroke-[2.2]" />
                </div>
                <div>
                  <div className="font-pixel text-sm text-slate-900">
                    ESCOLHER DA GALERIA
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Fazer upload de uma foto já salva no seu celular ou PC.
                  </p>
                </div>
              </button>
            </div>

            {sourcePhotoUrl && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setStep('preview')}
                  className="min-h-[42px] px-4 text-xs font-bold text-cyan-800 hover:text-cyan-950 underline cursor-pointer"
                >
                  Voltar para as artes da foto anterior
                </button>
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            PASSO 3 — PRÉ-VISUALIZAR OS 2 DESIGNS E BAIXAR (FEED 1080×1080)
            ============================================================ */}
        {step === 'preview' && (
          <div className="p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleChangePhoto}
                className="min-h-[42px] px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl border border-slate-300 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 text-cyan-700" />
                <span>Trocar / Tirar Outra Foto</span>
              </button>

              <div className="text-xs font-bold text-orange-600 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4" />
                <span>Feed Instagram · 1080×1080px</span>
              </div>
            </div>

            {renderError && (
              <div className="p-3.5 bg-rose-50 border-2 border-rose-300 rounded-xl flex items-start gap-2 text-xs text-rose-800 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{renderError}</span>
              </div>
            )}

            {downloadedNotice && (
              <div className="p-3.5 bg-emerald-50 border-2 border-emerald-400 rounded-xl flex items-start gap-2 text-xs text-emerald-900 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{downloadedNotice}</span>
              </div>
            )}

            {rendering ? (
              <div className="py-12 text-center space-y-3 bg-sky-50 border-2 border-cyan-200 rounded-2xl">
                <div className="flex items-center justify-center gap-3 animate-confra-bob">
                  <PixelFlame className="w-8 h-9" />
                  <PixelEmojiSmiley className="w-9 h-9" />
                </div>
                <p className="font-pixel text-xs sm:text-sm text-cyan-800">
                  MONTANDO SUAS DUAS ARTES #SomosFire2026...
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* DESIGN 1 — Status / Foto de Perfil */}
                <div className="bg-sky-50/70 border-2 border-cyan-500 rounded-2xl p-4 flex flex-col gap-3 shadow-[4px_4px_0px_0px_#FF6B1A]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-pixel text-xs text-orange-600">
                        OPÇÃO 01
                      </div>
                      <h3 className="font-bold text-sm text-slate-900">
                        CONFRA FIRE · Status &amp; Perfil
                      </h3>
                    </div>
                    <PixelFlame className="w-6 h-7 shrink-0" />
                  </div>

                  {design1Url ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedDesign({
                          id: 'design1',
                          title: 'Opção 01 · CONFRA FIRE #SomosFire2026',
                          url: design1Url,
                        })
                      }
                      className="relative aspect-square w-full rounded-xl overflow-hidden border-2 border-slate-900 bg-slate-900 cursor-zoom-in group"
                      title="Toque para ampliar"
                    >
                      <img
                        src={design1Url}
                        alt="Design 1 CONFRA FIRE #SomosFire2026"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                      />
                    </button>
                  ) : (
                    <div className="aspect-square w-full rounded-xl bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                      Prévia indisponível
                    </div>
                  )}

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Moldura gamer com fogo e emojis em pixel e <strong>#SomosFire2026</strong>, ideal para Status ou Foto de Perfil.
                  </p>

                  <button
                    type="button"
                    disabled={!design1Url}
                    onClick={() => handleDownloadDesign('design1')}
                    className="mt-auto w-full min-h-[48px] py-3 px-4 bg-[#FF6B1A] hover:bg-[#ff7f38] disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[3px_3px_0px_0px_#0891B2] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Baixar Opção 1 (Feed)</span>
                  </button>
                </div>

                {/* DESIGN 2 — Polaroid */}
                <div className="bg-orange-50/60 border-2 border-orange-500 rounded-2xl p-4 flex flex-col gap-3 shadow-[4px_4px_0px_0px_#0891B2]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-pixel text-xs text-cyan-700">
                        OPÇÃO 02
                      </div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Polaroid #SomosFire2026
                      </h3>
                    </div>
                    <PixelEmojiSmiley className="w-7 h-7 shrink-0" />
                  </div>

                  {design2Url ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedDesign({
                          id: 'design2',
                          title: 'Opção 02 · Polaroid #SomosFire2026',
                          url: design2Url,
                        })
                      }
                      className="relative aspect-square w-full rounded-xl overflow-hidden border-2 border-slate-900 bg-sky-100 cursor-zoom-in group"
                      title="Toque para ampliar"
                    >
                      <img
                        src={design2Url}
                        alt="Design 2 Polaroid CONFRA FIRE #SomosFire2026"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                      />
                    </button>
                  ) : (
                    <div className="aspect-square w-full rounded-xl bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                      Prévia indisponível
                    </div>
                  )}

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Polaroid temática do CONFRA FIRE com fogo e emojis em pixel, pronta para postar ou compartilhar com amigos.
                  </p>

                  <button
                    type="button"
                    disabled={!design2Url}
                    onClick={() => handleDownloadDesign('design2')}
                    className="mt-auto w-full min-h-[48px] py-3 px-4 bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[3px_3px_0px_0px_#FF6B1A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Baixar Opção 2 Polaroid</span>
                  </button>
                </div>

                {/* DESIGN 3 — Molde Oficial Geração Fire (#SomosFire · Edição 2026) */}
                <div className="md:col-span-2 md:max-w-sm md:mx-auto w-full bg-amber-50/70 border-2 border-amber-500 rounded-2xl p-4 flex flex-col gap-3 shadow-[4px_4px_0px_0px_#0F172A]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-pixel text-xs text-amber-700">
                        OPÇÃO 03
                      </div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Molde Geração Fire · #SomosFire
                      </h3>
                    </div>
                    <PixelFlame className="w-6 h-7 shrink-0" />
                  </div>

                  {design3Url ? (
                    <button
                      type="button"
                      onClick={() =>
                        setZoomedDesign({
                          id: 'design3',
                          title: 'Opção 03 · Molde Geração Fire #SomosFire (1080×1350)',
                          url: design3Url,
                        })
                      }
                      className="relative aspect-[4/5] w-full rounded-xl overflow-hidden border-2 border-slate-900 bg-neutral-950 cursor-zoom-in group"
                      title="Toque para ampliar"
                    >
                      <img
                        src={design3Url}
                        alt="Design 3 Molde Geração Fire #SomosFire"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                      />
                    </button>
                  ) : (
                    <div className="aspect-[4/5] w-full rounded-xl bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                      Prévia indisponível
                    </div>
                  )}

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Moldura oficial <strong>Edição 2026 · Geração Fire</strong> com sua foto no centro (formato retrato Feed 1080×1350).
                  </p>

                  <button
                    type="button"
                    disabled={!design3Url}
                    onClick={() => handleDownloadDesign('design3')}
                    className="mt-auto w-full min-h-[48px] py-3 px-4 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[3px_3px_0px_0px_#0F172A] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition-all cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>Baixar Opção 3 (Geração Fire)</span>
                  </button>
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>Toque em qualquer imagem para visualizar em tamanho maior.</span>
              <span className="font-bold text-cyan-700">By PTB Mídia</span>
            </div>
          </div>
        )}
      </div>

      {/* ============================================================
          LIVE CAMERA CAPTURE MODAL
          ============================================================ */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border-2 border-cyan-500 rounded-2xl shadow-[6px_6px_0px_0px_#FF6B1A] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-cyan-50 to-orange-50 border-b-2 border-cyan-200">
              <div className="flex items-center gap-2">
                <PixelCamera className="w-6 h-5" />
                <span className="font-pixel text-xs text-slate-900">
                  CÂMERA CONFRA FIRE
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraModalOpen(false);
                }}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 flex items-center justify-center cursor-pointer"
                aria-label="Fechar câmera"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {cameraError ? (
                <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-xl text-xs text-amber-900 space-y-3 text-center">
                  <p className="font-medium leading-relaxed">{cameraError}</p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => mobileCameraInputRef.current?.click()}
                      className="w-full min-h-[44px] px-4 py-2.5 bg-[#FF6B1A] text-slate-950 font-bold rounded-xl cursor-pointer"
                    >
                      Usar Câmera Nativa do Celular
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCameraModalOpen(false);
                        galleryInputRef.current?.click();
                      }}
                      className="w-full min-h-[44px] px-4 py-2.5 bg-cyan-400 text-slate-950 font-bold rounded-xl cursor-pointer"
                    >
                      Escolher da Galeria
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-slate-900 border-2 border-slate-900">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className={`w-full h-full object-cover ${
                        facingMode === 'user' ? 'scale-x-[-1]' : ''
                      }`}
                    />
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      className="min-h-[48px] px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border-2 border-slate-300 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer"
                    >
                      <SwitchCamera className="w-4 h-4" />
                      <span>Virar</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCaptureFrame}
                      className="flex-1 min-h-[48px] px-5 bg-[#FF6B1A] hover:bg-[#ff7f38] text-slate-950 font-pixel text-xs sm:text-sm rounded-xl shadow-[3px_3px_0px_0px_#0891B2] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4 stroke-[2.5]" />
                      <span>TIRAR FOTO</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          ZOOM PREVIEW MODAL
          ============================================================ */}
      {zoomedDesign && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomedDesign(null)}
        >
          <div
            className="w-full max-w-lg bg-white border-2 border-cyan-500 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <span className="font-bold text-xs sm:text-sm text-slate-900 truncate">
                {zoomedDesign.title}
              </span>
              <button
                type="button"
                onClick={() => setZoomedDesign(null)}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                aria-label="Fechar ampliação"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-100">
              <img
                src={zoomedDesign.url}
                alt={zoomedDesign.title}
                className={`w-full ${
                  zoomedDesign.id === 'design3' ? 'aspect-[4/5] max-h-[68vh]' : 'aspect-square'
                } object-contain rounded-xl border border-slate-300`}
              />
            </div>
            <div className="p-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadDesign(zoomedDesign.id)}
                className="flex-1 min-h-[46px] bg-[#FF6B1A] hover:bg-[#ff7f38] text-slate-950 font-bold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {zoomedDesign.id === 'design3'
                    ? 'Baixar Formato Feed (1080×1350)'
                    : 'Baixar Formato Feed (1080×1080)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
