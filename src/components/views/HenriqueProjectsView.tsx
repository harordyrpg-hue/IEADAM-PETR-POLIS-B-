import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Lock,
  Mic,
  Pause,
  Play,
  QrCode,
  Search,
  Settings2,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext.js';
import {
  ChristmasAnimationSettings,
  ChristmasAnimationStatus,
  ChristmasAnimationViewRecord,
} from '../../types.js';
import { api } from '../../services/api.js';
import {
  buildPublicUrl,
  copyTextSafely,
  isRunningOnDevPreviewOrigin,
} from '../../utils/publicUrl.js';
import { NARRATION_TRACK_CATALOG } from '../public/christmas/storyData.js';
import desktopArtUrl from '../../assets/images/david_dream_epic_desktop_1796497061195.jpg';
import { renderDavidDreamCinematicVfx } from '../public/david/davidDreamScene.js';

const STATUS_META: Record<ChristmasAnimationStatus, { label: string; textClass: string }> = {
  aberto: { label: 'Aberto ao público', textClass: 'text-emerald-400' },
  pausado: { label: 'Pausado', textClass: 'text-amber-400' },
  encerrado: { label: 'Encerrado', textClass: 'text-rose-400' },
};

function formatDateTimeBR(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const DavidDreamPreviewCanvas: React.FC = () => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;

    const syncSize = () => {
      const rect = box.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.round(rect.width * dpr));
      const nextH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(box);

    let rafId = 0;
    const startTime = performance.now();

    const loop = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = canvas.width / dpr;
        const cssH = canvas.height / dpr;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderDavidDreamCinematicVfx(ctx, cssW, cssH, (now - startTime) / 1000, false);
        ctx.restore();
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      ro.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={boxRef}
      className="relative overflow-hidden bg-[#040710] rounded-2xl border border-amber-300/25 aspect-[16/9] w-full shadow-2xl"
    >
      <img
        src={desktopArtUrl}
        alt="Pré-visualização Eduardo e Pedro — Retrato do sonho de David"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover object-center animate-david-breathe"
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#03050c]/95 via-[#040712]/65 to-transparent"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-3 px-4 flex justify-center">
        <div
          className="p-[1.5px] bg-gradient-to-r from-amber-500/40 via-amber-300/90 to-amber-500/40"
          style={{
            clipPath:
              'polygon(14px 0%, calc(100% - 14px) 0%, 100% 50%, calc(100% - 14px) 100%, 14px 100%, 0% 50%)',
          }}
        >
          <div
            className="bg-[#060914]/92 backdrop-blur-md px-6 py-2 text-center"
            style={{
              clipPath:
                'polygon(13px 0%, calc(100% - 13px) 0%, 100% 50%, calc(100% - 13px) 100%, 13px 100%, 0% 50%)',
            }}
          >
            <div className="font-gamer-display text-xs sm:text-sm font-bold tracking-[0.12em] uppercase text-amber-100">
              Eduardo e Pedro
            </div>
            <div className="text-[10px] sm:text-xs font-semibold tracking-[0.08em] text-emerald-300">
              Retrato do sonho de David
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HenriqueProjectsView: React.FC = () => {
  const { notify, requestConfirm } = useApp();

  const [activeProject, setActiveProject] = useState<'natal' | 'david'>('natal');

  const [settings, setSettings] = useState<ChristmasAnimationSettings>(() =>
    api.getDefaultChristmasAnimationSettings()
  );
  const [views, setViews] = useState<ChristmasAnimationViewRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'completed' | 'in_progress' | 'feminino' | 'masculino'
  >('all');

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedDavidLink, setCopiedDavidLink] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrModalMeta, setQrModalMeta] = useState<{
    title: string;
    description: string;
    filename: string;
  }>({
    title: 'QR Code · Animação de Natal',
    description: 'Escaneie para assistir à história interativa "A História de Jesus" sem login.',
    filename: 'qrcode_animacao_natal_jesus.png',
  });

  // Settings drawer
  const [configOpen, setConfigOpen] = useState(false);
  const [draftEventName, setDraftEventName] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftPausedMsg, setDraftPausedMsg] = useState('');
  const [draftClosedMsg, setDraftClosedMsg] = useState('');
  const [draftAudioBaseUrl, setDraftAudioBaseUrl] = useState('/audio/natal');
  const [savingConfig, setSavingConfig] = useState(false);

  // Collapsible narration track guide
  const [tracksOpen, setTracksOpen] = useState(false);

  const publicLink = useMemo(() => buildPublicUrl('/?natal=jesus'), []);
  const davidPublicLink = useMemo(() => buildPublicUrl('/?sonho=david'), []);
  const runningOnDevPreview = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  useEffect(() => {
    setLoading(true);
    const unsubSettings = api.subscribeChristmasAnimationSettings((s) => {
      setSettings(s);
      setDraftEventName(s.eventName);
      setDraftSubtitle(s.subtitle || '');
      setDraftPausedMsg(s.pausedMessage || '');
      setDraftClosedMsg(s.closedMessage || '');
      setDraftAudioBaseUrl(s.narrationAudioBaseUrl || '/audio/natal');
    });
    const unsubViews = api.subscribeChristmasAnimationViews((list) => {
      setViews(list);
      setLoading(false);
    });
    return () => {
      unsubSettings();
      unsubViews();
    };
  }, []);

  const stats = useMemo(() => {
    const total = views.length;
    const completed = views.filter((v) => v.completed).length;
    const feminino = views.filter((v) => v.avatarGender === 'feminino').length;
    const masculino = views.filter((v) => v.avatarGender === 'masculino').length;
    return { total, completed, feminino, masculino };
  }, [views]);

  const filteredViews = useMemo(() => {
    return views.filter((v) => {
      if (statusFilter === 'completed' && !v.completed) return false;
      if (statusFilter === 'in_progress' && v.completed) return false;
      if (statusFilter === 'feminino' && v.avatarGender !== 'feminino') return false;
      if (statusFilter === 'masculino' && v.avatarGender !== 'masculino') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          v.viewerName.toLowerCase().includes(q) ||
          (v.currentChapter || '').toLowerCase().includes(q) ||
          (v.currentSceneTitle || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [views, statusFilter, searchQuery]);

  const handleCopyPublicLink = async () => {
    const ok = await copyTextSafely(publicLink);
    if (ok) {
      setCopiedLink(true);
      notify('Link público da Animação de Natal copiado!', 'success');
      window.setTimeout(() => setCopiedLink(false), 3000);
    } else {
      notify(`Link: ${publicLink}`, 'info');
    }
  };

  const handleCopyDavidPublicLink = async () => {
    const ok = await copyTextSafely(davidPublicLink);
    if (ok) {
      setCopiedDavidLink(true);
      notify('Link público de Sonho do David copiado!', 'success');
      window.setTimeout(() => setCopiedDavidLink(false), 3000);
    } else {
      notify(`Link: ${davidPublicLink}`, 'info');
    }
  };

  const handleOpenLinkQr = async (target: 'natal' | 'david' = 'natal') => {
    const url = target === 'david' ? davidPublicLink : publicLink;
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 420,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setQrModalMeta(
        target === 'david'
          ? {
      title: 'QR Code · Sonho do David',
      description:
        'Escaneie para abrir a cena animada "Eduardo e Pedro — Retrato do sonho de David" em tela cheia sem login.',
      filename: 'qrcode_sonho_do_david.png',
            }
          : {
              title: 'QR Code · Animação de Natal',
              description:
                'Escaneie para assistir à história interativa "A História de Jesus" sem login.',
              filename: 'qrcode_animacao_natal_jesus.png',
            }
      );
      setQrDataUrl(dataUrl);
      setQrModalOpen(true);
    } catch {
      notify('Não foi possível gerar o QR Code da animação.', 'error');
    }
  };

  const handleStatusChange = async (newStatus: ChristmasAnimationStatus) => {
    try {
      await api.updateChristmasAnimationSettings({ status: newStatus });
      notify(`Animação de Natal alterada para: ${STATUS_META[newStatus].label}`, 'success');
    } catch {
      notify('Erro ao atualizar status da animação.', 'error');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      await api.updateChristmasAnimationSettings({
        eventName: draftEventName.trim() || api.getDefaultChristmasAnimationSettings().eventName,
        subtitle: draftSubtitle.trim(),
        pausedMessage: draftPausedMsg.trim(),
        closedMessage: draftClosedMsg.trim(),
        narrationAudioBaseUrl: draftAudioBaseUrl.trim() || '/audio/natal',
      });
      setConfigOpen(false);
      notify('Configurações do projeto atualizadas!', 'success');
    } catch {
      notify('Erro ao salvar configurações.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDeleteView = async (item: ChristmasAnimationViewRecord) => {
    const confirmed = await requestConfirm({
      title: 'Excluir registro de visualização',
      message: `Remover o registro de "${item.viewerName}" da lista de quem assistiu à Animação de Natal?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api.deleteChristmasAnimationView(item.id, item.viewerName);
      notify(`Registro de ${item.viewerName} removido.`, 'info');
    } catch {
      notify('Erro ao remover registro.', 'error');
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Nome do Visitante',
      'Personagem',
      'Capítulo Alcançado',
      'Cena Atual',
      'Progresso (%)',
      'Status',
      'Início',
      'Conclusão',
    ];
    const esc = (val: string) => `"${(val || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
    const rows = views.map((v) => [
      esc(v.viewerName),
      v.avatarGender === 'feminino' ? 'Feminino' : 'Masculino',
      esc(v.currentChapter),
      esc(v.currentSceneTitle),
      v.progressPercent,
      v.completed ? 'Concluída' : 'Em andamento',
      formatDateTimeBR(v.startedAt),
      formatDateTimeBR(v.completedAt),
    ]);

    const csv =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `animacao_natal_visualizacoes_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Project Switcher within Projetos do Henrique */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveProject('natal')}
          className={`flex-1 min-w-[200px] min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeProject === 'natal'
              ? 'bg-amber-400 text-neutral-950'
              : 'bg-neutral-950/60 text-neutral-300 hover:bg-neutral-800 border border-neutral-800'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>Animação de Natal — A História de Jesus</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveProject('david')}
          className={`flex-1 min-w-[200px] min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            activeProject === 'david'
              ? 'bg-emerald-400 text-neutral-950'
              : 'bg-neutral-950/60 text-neutral-300 hover:bg-neutral-800 border border-neutral-800'
          }`}
        >
          <Eye className="w-4 h-4 shrink-0" />
          <span>Eduardo e Pedro — Sonho do David</span>
        </button>
      </div>

      {activeProject === 'david' ? (
        <div className="space-y-5">
          {/* Sonho do David Header & Public Share Card */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      Projetos do Henrique
                    </span>
                    <span className="text-neutral-600">·</span>
                    <span className="text-xs font-semibold text-emerald-300">
                      Arte Gamer Animada · Link público
                    </span>
                  </div>
                  <h1 className="text-base sm:text-lg font-bold text-neutral-100 mt-0.5">
                    Eduardo e Pedro — Retrato do sonho de David
                  </h1>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Cena animada em arte gamer semi-realista em tela cheia para celular e link público sem login.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-neutral-950/90 border border-neutral-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-neutral-400 mb-0.5">
                  Link Público de Sonho do David (Sem necessidade de login)
                </div>
                <div className="font-mono text-xs text-emerald-300 truncate select-all">
                  {davidPublicLink}
                </div>
                {runningOnDevPreview && (
                  <p className="text-[11px] text-emerald-400/80 mt-1">
                    Link configurado para abertura em tela cheia no celular e WhatsApp.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyDavidPublicLink}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    copiedDavidLink
                      ? 'bg-emerald-500 text-neutral-950'
                      : 'bg-indigo-500 hover:bg-indigo-400 text-white'
                  }`}
                >
                  {copiedDavidLink ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedDavidLink ? 'Copiado!' : 'Copiar Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenLinkQr('david')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR Code</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    window.location.hash = '#sonho';
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-neutral-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Abrir Animação</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Gamer Art Preview Card */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <h2 className="text-sm font-bold text-neutral-100">
                  Pré-visualização em Tempo Real (Estilo Gamer Animado)
                </h2>
                <p className="text-xs text-neutral-400">
                  Eduardo à esquerda e Pedro à direita com roupas atuais observando o jardim com leão manso, árvore com cordeiro, pássaros e Trono de Deus nos céus.
                </p>
              </div>
            </div>

            <div className="max-w-3xl mx-auto">
              <DavidDreamPreviewCanvas />
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* 1. Section Header & Public Event Card */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                  Projetos do Henrique
                </span>
                <span className="text-neutral-600">·</span>
                <span className={`text-xs font-semibold ${STATUS_META[settings.status].textClass}`}>
                  {STATUS_META[settings.status].label}
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-neutral-100 mt-0.5">
                {settings.eventName}
              </h1>
              <p className="text-xs text-neutral-400 mt-0.5">
                {settings.subtitle ||
                  'Experiência interativa 2D em Pixel Art · Link público sem necessidade de login.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
              <button
                type="button"
                onClick={() => handleStatusChange('aberto')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'aberto'
                    ? 'bg-emerald-500 text-neutral-950 font-bold'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Abrir</span>
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange('pausado')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'pausado'
                    ? 'bg-amber-400 text-neutral-950 font-bold'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pausar</span>
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange('encerrado')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'encerrado'
                    ? 'bg-rose-500 text-white font-bold'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Encerrar</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setConfigOpen((v) => !v)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Configurar</span>
            </button>
          </div>
        </div>

        {/* Public Share URL Bar */}
        <div className="bg-neutral-950/90 border border-neutral-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-neutral-400 mb-0.5">
              Link Público da Animação de Natal (Sem necessidade de login)
            </div>
            <div className="font-mono text-xs text-amber-300 truncate select-all">
              {publicLink}
            </div>
            {runningOnDevPreview && (
              <p className="text-[11px] text-amber-400/80 mt-1">
                Link configurado para abertura direta em celulares, tablets e WhatsApp.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyPublicLink}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                copiedLink
                  ? 'bg-emerald-500 text-neutral-950'
                  : 'bg-indigo-500 hover:bg-indigo-400 text-white'
              }`}
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copiado!' : 'Copiar Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenLinkQr('natal')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR Code</span>
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.hash = '#natal';
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Animação</span>
            </button>
          </div>
        </div>

        {/* Settings Drawer */}
        {configOpen && (
          <form
            onSubmit={handleSaveConfig}
            className="bg-neutral-950 border border-neutral-800 rounded-xl p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                  Nome do Evento
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={draftEventName}
                  onChange={(e) => setDraftEventName(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-xs text-neutral-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                  Subtítulo
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={draftSubtitle}
                  onChange={(e) => setDraftSubtitle(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-xs text-neutral-100 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                  Mensagem quando Pausada
                </label>
                <input
                  type="text"
                  maxLength={1000}
                  value={draftPausedMsg}
                  onChange={(e) => setDraftPausedMsg(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-xs text-neutral-100 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                  Mensagem quando Encerrada
                </label>
                <input
                  type="text"
                  maxLength={1000}
                  value={draftClosedMsg}
                  onChange={(e) => setDraftClosedMsg(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-xs text-neutral-100 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                Pasta Base de Arquivos MP3 de Narração (opcional)
              </label>
              <input
                type="text"
                maxLength={500}
                value={draftAudioBaseUrl}
                onChange={(e) => setDraftAudioBaseUrl(e.target.value)}
                placeholder="/audio/natal"
                className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-xs font-mono text-neutral-100 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingConfig}
                className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold cursor-pointer"
              >
                {savingConfig ? 'Salvando...' : 'Salvar Configurações'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2. Viewer KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-neutral-400 mb-1.5">
            <span>Pessoas que Viram</span>
            <Users className="w-4 h-4 text-amber-400" />
          </div>
          <div className="font-mono-numbers text-2xl font-bold text-neutral-100">
            {stats.total}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Visitantes que iniciaram a história
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-neutral-400 mb-1.5">
            <span>Concluíram a História</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="font-mono-numbers text-2xl font-bold text-emerald-400">
            {stats.completed}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Chegaram até os agradecimentos finais
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-neutral-400 mb-1.5">
            <span>Personagem Feminino</span>
            <UserCheck className="w-4 h-4 text-rose-400" />
          </div>
          <div className="font-mono-numbers text-2xl font-bold text-rose-300">
            {stats.feminino}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Visitantes com avatar feminino
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-neutral-400 mb-1.5">
            <span>Personagem Masculino</span>
            <Star className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="font-mono-numbers text-2xl font-bold text-indigo-300">
            {stats.masculino}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">
            Visitantes com avatar masculino
          </div>
        </div>
      </div>

      {/* 3. Lista de Métrica de Quem Viu a Animação */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-neutral-100">
              Lista de Quem Viu a Animação
            </h2>
            <p className="text-xs text-neutral-400">
              Registro nominal dos visitantes que iniciaram e acompanharam "A História de Jesus".
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            disabled={views.length === 0}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-200 border border-neutral-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer self-start md:self-auto"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar pelo nome do visitante ou cena..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 bg-neutral-950 border border-neutral-800 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'completed', label: 'Concluíram' },
                { id: 'in_progress', label: 'Em andamento' },
                { id: 'feminino', label: 'Feminino' },
                { id: 'masculino', label: 'Masculino' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-amber-400 text-neutral-950 font-bold'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-neutral-500">
            Carregando lista de visualizações...
          </div>
        ) : filteredViews.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-neutral-800 rounded-xl">
            <Users className="w-8 h-8 text-neutral-600 mx-auto" />
            <p className="text-sm font-semibold text-neutral-300">
              {views.length === 0
                ? 'Nenhuma visualização registrada ainda'
                : 'Nenhum registro corresponde aos filtros atuais'}
            </p>
            <p className="text-xs text-neutral-500">
              Compartilhe o link público acima para acompanhar os nomes de quem assistiu à história.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredViews.map((item) => (
              <div
                key={item.id}
                className="bg-neutral-950/85 border border-neutral-800 hover:border-neutral-700 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-neutral-100 truncate">
                      {item.viewerName}
                    </h3>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                        item.avatarGender === 'feminino'
                          ? 'bg-rose-500/10 text-rose-300 border-rose-500/25'
                          : 'bg-indigo-500/10 text-indigo-300 border-indigo-500/25'
                      }`}
                    >
                      {item.avatarGender === 'feminino' ? 'Feminino' : 'Masculino'}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border flex items-center gap-1 ${
                        item.completed
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                      }`}
                    >
                      {item.completed ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{item.completed ? 'Concluída' : 'Em andamento'}</span>
                    </span>
                  </div>

                  <p className="text-xs text-neutral-400 truncate">
                    {item.currentChapter} · {item.currentSceneTitle}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-numbers text-neutral-500">
                    <span>Início: {formatDateTimeBR(item.startedAt)}</span>
                    {item.completedAt && (
                      <>
                        <span>·</span>
                        <span className="text-emerald-400/90">
                          Concluída em: {formatDateTimeBR(item.completedAt)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="w-28 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono-numbers text-neutral-400">
                      <span>Progresso</span>
                      <span className="text-amber-300 font-bold">{item.progressPercent}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          item.completed ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                        style={{ width: `${Math.max(5, Math.min(100, item.progressPercent))}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteView(item)}
                    className="p-2 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title="Excluir registro"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Guia de Faixas de Narração em MP3 (Opcional) */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden">
        <button
          type="button"
          onClick={() => setTracksOpen((v) => !v)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-800/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Mic className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <div className="text-xs font-bold text-neutral-200">
                Catálogo de Faixas para Narração em Áudio (.mp3 opcional)
              </div>
              <div className="text-[11px] text-neutral-400">
                Enquanto não houver arquivos MP3 em{' '}
                <span className="font-mono text-amber-300">
                  {settings.narrationAudioBaseUrl || '/audio/natal'}
                </span>
                , o visitante pode usar o modo texto ou voz sintetizada em Português do navegador.
              </div>
            </div>
          </div>
          {tracksOpen ? (
            <ChevronUp className="w-4 h-4 text-neutral-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-neutral-400 shrink-0" />
          )}
        </button>

        {tracksOpen && (
          <div className="border-t border-neutral-800 p-4 max-h-96 overflow-y-auto space-y-2">
            {NARRATION_TRACK_CATALOG.map((item) => (
              <div
                key={item.trackId}
                className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-neutral-200">{item.sceneTitle}</div>
                  <div className="text-[11px] text-neutral-400 line-clamp-2">
                    <span className="text-amber-300 font-semibold">{item.speaker}:</span>{' '}
                    {item.previewText}
                  </div>
                </div>
                <span className="font-mono text-[11px] text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 px-2.5 py-1 rounded shrink-0 self-start sm:self-center">
                  {item.trackId}.mp3
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
        </>
      )}

      {/* 5. QR Code Modal */}
      {qrModalOpen && qrDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQrModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-100">{qrModalMeta.title}</h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white cursor-pointer"
                aria-label="Fechar QR Code"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white p-3 rounded-xl inline-block">
              <img
                src={qrDataUrl}
                alt={qrModalMeta.title}
                className="w-56 h-56 object-contain"
              />
            </div>
            <p className="text-xs text-neutral-400">{qrModalMeta.description}</p>
            <a
              href={qrDataUrl}
              download={qrModalMeta.filename}
              className="w-full min-h-[40px] py-2 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Imagem QR Code</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
