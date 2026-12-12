import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Image as ImageIcon,
  Lock,
  MousePointerClick,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext.js';
import { ConfraPhotoEventState, ConfraPhotoEventStatus } from '../../types.js';
import { api } from '../../services/api.js';
import {
  buildPublicUrl,
  copyTextSafely,
  isRunningOnDevPreviewOrigin,
} from '../../utils/publicUrl.js';
import {
  renderConfraPhotoDesign,
  triggerPngDownload,
} from '../../utils/confraPhotoRenderer.js';
import confraModelPhoto from '../../assets/images/confra_photo_model_1796334334652.jpg';

const STATUS_META: Record<
  ConfraPhotoEventStatus,
  { label: string; textClass: string }
> = {
  aberto: { label: 'Aberto ao público', textClass: 'text-emerald-400' },
  pausado: { label: 'Pausado', textClass: 'text-amber-400' },
  encerrado: { label: 'Encerrado', textClass: 'text-rose-400' },
};

export const ConfraPhotoAdminPanel: React.FC = () => {
  const { notify, requestConfirm } = useApp();

  const [eventState, setEventState] = useState<ConfraPhotoEventState>(() =>
    api.getDefaultConfraPhotoEventState()
  );
  const [loading, setLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Rendered model previews of Design 1, Design 2 and Design 3
  const [modelDesign1Url, setModelDesign1Url] = useState<string | null>(null);
  const [modelDesign2Url, setModelDesign2Url] = useState<string | null>(null);
  const [modelDesign3Url, setModelDesign3Url] = useState<string | null>(null);
  const [renderingModels, setRenderingModels] = useState(true);

  const publicLink = useMemo(() => buildPublicUrl('/?fotos=confrafire'), []);
  const runningOnDevPreview = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  useEffect(() => {
    setLoading(true);
    const unsub = api.subscribeConfraPhotoEventState((live) => {
      setEventState(live);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Render Design 1, Design 2 and Design 3 with the built-in studio model portrait
  useEffect(() => {
    let active = true;
    setRenderingModels(true);
    Promise.all([
      renderConfraPhotoDesign(confraModelPhoto, 'design1', 1080),
      renderConfraPhotoDesign(confraModelPhoto, 'design2', 1080),
      renderConfraPhotoDesign(confraModelPhoto, 'design3', 1080),
    ])
      .then(([art1, art2, art3]) => {
        if (!active) return;
        setModelDesign1Url(art1);
        setModelDesign2Url(art2);
        setModelDesign3Url(art3);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setRenderingModels(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(publicLink);
    if (ok) {
      setCopiedLink(true);
      notify('Link do Evento de Fotos copiado!', 'success');
      window.setTimeout(() => setCopiedLink(false), 3000);
    } else {
      notify(`Link: ${publicLink}`, 'info');
    }
  };

  const handleOpenLinkQr = async () => {
    try {
      const dataUrl = await QRCode.toDataURL(publicLink, {
        width: 400,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setQrDataUrl(dataUrl);
      setQrModalOpen(true);
    } catch {
      notify('Não foi possível gerar o QR Code do evento de fotos.', 'error');
    }
  };

  const handleStatusChange = async (newStatus: ConfraPhotoEventStatus) => {
    try {
      await api.updateConfraPhotoEventState({ status: newStatus });
      notify(
        `Evento de Fotos alterado para: ${STATUS_META[newStatus].label}`,
        'success'
      );
    } catch {
      notify('Erro ao atualizar status do Evento de Fotos.', 'error');
    }
  };

  const handleResetCounters = async () => {
    const confirmed = await requestConfirm({
      title: 'Zerar contadores do Evento de Fotos',
      message:
        'Deseja zerar a contagem de cliques em Iniciar e Downloads? Esta ação não pode ser desfeita.',
      confirmLabel: 'Zerar Contadores',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api.updateConfraPhotoEventState({
        startClicks: 0,
        downloadClicks: 0,
        design1Downloads: 0,
        design2Downloads: 0,
      });
      notify('Contadores do Evento de Fotos zerados.', 'info');
    } catch {
      notify('Erro ao zerar contadores.', 'error');
    }
  };

  const conversionRate =
    eventState.startClicks > 0
      ? Math.round((eventState.downloadClicks / eventState.startClicks) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* 1. Header & Public Link Controls */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-neutral-100">
                  Evento de Fotos — CONFRA FIRE #SomosFire2026
                </h2>
                <span
                  className={`text-xs font-semibold ${STATUS_META[eventState.status].textClass}`}
                >
                  · {STATUS_META[eventState.status].label}
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Cabine pública sem formulário · Feed Instagram (1080×1080) · Marca d&apos;água{' '}
                <span className="text-cyan-300 font-semibold">By PTB Mídia</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Buttons */}
            <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
              <button
                type="button"
                onClick={() => handleStatusChange('aberto')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  eventState.status === 'aberto'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Play className="w-3 h-3" />
                <span>Aberto</span>
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange('pausado')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  eventState.status === 'pausado'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Pause className="w-3 h-3" />
                <span>Pausar</span>
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange('encerrado')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  eventState.status === 'encerrado'
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Lock className="w-3 h-3" />
                <span>Fechar</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetCounters}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold rounded-xl border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
              title="Zerar contagem de cliques"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>Zerar Métricas</span>
            </button>
          </div>
        </div>

        {/* Public Link Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 bg-neutral-950 border border-neutral-800 rounded-xl">
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
              Link Público do Evento de Fotos (sem login / sem cadastro)
            </div>
            <div className="text-xs font-mono text-cyan-300 truncate mt-0.5 select-all">
              {publicLink}
            </div>
            {runningOnDevPreview && (
              <div className="text-[10px] text-amber-400 mt-0.5">
                Link ajustado automaticamente para acesso público no celular/WhatsApp.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3.5 min-h-[38px] bg-cyan-400 hover:bg-cyan-300 text-neutral-950 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copiado!' : 'Copiar Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.hash = '#fotos';
              }}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-orange-400" />
              <span>Abrir Cabine</span>
            </button>

            <button
              type="button"
              onClick={handleOpenLinkQr}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" />
              <span>QR Link</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Metrics Strip (Start Clicks & Download Clicks) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-800 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-cyan-400 flex items-center gap-1.5">
            <MousePointerClick className="w-3.5 h-3.5" />
            <span>Pessoas (Cliques em Iniciar)</span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-neutral-100 mt-1">
            {loading ? '—' : eventState.startClicks}
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">
            +1 a cada clique no botão Iniciar
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-emerald-400 flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />
            <span>Total de Downloads</span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
            {loading ? '—' : eventState.downloadClicks}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {conversionRate}% vs. cliques em Iniciar
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-orange-400 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5" />
            <span>Downloads Design 1</span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-orange-400 mt-1">
            {loading ? '—' : eventState.design1Downloads}
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">
            CONFRA FIRE · Status &amp; Perfil
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-amber-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Downloads Design 2</span>
          </div>
          <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-400 mt-1">
            {loading ? '—' : eventState.design2Downloads}
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">
            Polaroid #SomosFire2026
          </div>
        </div>
      </div>

      {/* 3. Visual Showcase of Design 1 and Design 2 with Model Photo */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-neutral-100 flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              <span>Prévia das Artes Oficiais com Modelo (Feed Instagram 1080×1080)</span>
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Visualização exata de como as duas opções ficam após o usuário tirar ou enviar a foto.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Model Preview: Design 1 */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-orange-400">
                  Design 1 · Status e Foto de Perfil
                </div>
                <div className="text-xs text-neutral-300 font-semibold">
                  CONFRA FIRE #SomosFire2026 (Pixel Fogo &amp; Emojis)
                </div>
              </div>
              {modelDesign1Url && (
                <button
                  type="button"
                  onClick={() =>
                    triggerPngDownload(modelDesign1Url, 'modelo_confrafire_design1.png')
                  }
                  className="px-2.5 min-h-[34px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-orange-400" />
                  <span>Baixar Modelo</span>
                </button>
              )}
            </div>

            <div className="aspect-square w-full max-w-md mx-auto rounded-xl overflow-hidden border border-neutral-800 bg-neutral-900 flex items-center justify-center">
              {renderingModels || !modelDesign1Url ? (
                <span className="text-xs text-neutral-500">Renderizando modelo...</span>
              ) : (
                <img
                  src={modelDesign1Url}
                  alt="Modelo Design 1 CONFRA FIRE #SomosFire2026"
                  className="w-full h-full object-contain"
                />
              )}
            </div>
          </div>

          {/* Model Preview: Design 2 Polaroid */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                  Design 2 · Polaroid para Status e Amigos
                </div>
                <div className="text-xs text-neutral-300 font-semibold">
                  Polaroid CONFRA FIRE #SomosFire2026 (Pixel Fogo &amp; Emojis)
                </div>
              </div>
              {modelDesign2Url && (
                <button
                  type="button"
                  onClick={() =>
                    triggerPngDownload(modelDesign2Url, 'modelo_confrafire_design2_polaroid.png')
                  }
                  className="px-2.5 min-h-[34px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Baixar Modelo</span>
                </button>
              )}
            </div>

            <div className="aspect-square w-full max-w-md mx-auto rounded-xl overflow-hidden border border-neutral-800 bg-neutral-900 flex items-center justify-center">
              {renderingModels || !modelDesign2Url ? (
                <span className="text-xs text-neutral-500">Renderizando modelo...</span>
              ) : (
                <img
                  src={modelDesign2Url}
                  alt="Modelo Design 2 Polaroid CONFRA FIRE #SomosFire2026"
                  className="w-full h-full object-contain"
                />
              )}
            </div>
          </div>

          {/* Model Preview: Design 3 Geração Fire Molde */}
          <div className="md:col-span-2 md:max-w-lg md:mx-auto w-full bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Design 3 · Molde Oficial Geração Fire (1080×1350)
                </div>
                <div className="text-xs text-neutral-300 font-semibold">
                  Edição 2026 · #SomosFire · Confra Fire • Petrópolis B
                </div>
              </div>
              {modelDesign3Url && (
                <button
                  type="button"
                  onClick={() =>
                    triggerPngDownload(modelDesign3Url, 'modelo_confrafire_design3_geracao_fire.png')
                  }
                  className="px-2.5 min-h-[34px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Baixar Modelo</span>
                </button>
              )}
            </div>

            <div className="aspect-[4/5] w-full max-w-md mx-auto rounded-xl overflow-hidden border border-neutral-800 bg-neutral-900 flex items-center justify-center">
              {renderingModels || !modelDesign3Url ? (
                <span className="text-xs text-neutral-500">Renderizando modelo...</span>
              ) : (
                <img
                  src={modelDesign3Url}
                  alt="Modelo Design 3 Geração Fire #SomosFire"
                  className="w-full h-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* QR Code Share Modal */}
      {qrModalOpen && qrDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-neutral-800">
              <h3 className="font-bold text-neutral-100 text-sm flex items-center gap-2">
                <QrCode className="w-4 h-4 text-cyan-400" />
                <span>QR Code — Evento de Fotos</span>
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="p-3 bg-white rounded-2xl inline-block">
                <img
                  src={qrDataUrl}
                  alt="QR Code Evento de Fotos CONFRA FIRE"
                  className="w-52 h-52 object-contain"
                />
              </div>
              <p className="text-xs text-neutral-400">
                Aponte a câmera do celular para acessar a cabine de fotos #SomosFire2026 sem login.
              </p>
              <button
                type="button"
                onClick={handleCopyLink}
                className="w-full min-h-[42px] bg-cyan-400 hover:bg-cyan-300 text-neutral-950 font-bold text-xs rounded-xl cursor-pointer"
              >
                Copiar Link Público
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
