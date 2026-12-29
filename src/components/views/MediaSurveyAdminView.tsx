import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Lock,
  MessageSquare,
  Pause,
  Phone,
  Play,
  QrCode,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext.js';
import {
  MediaSurveyFormStatus,
  MediaSurveyResponse,
  MediaSurveySettings,
} from '../../types.js';
import { api } from '../../services/api.js';
import {
  buildPublicUrl,
  copyTextSafely,
  isRunningOnDevPreviewOrigin,
} from '../../utils/publicUrl.js';
import { exportMediaSurveyReportPDF } from '../../utils/mediaSurveyPdf.js';
import { HubHeader, HubMenuRow } from '../ui/HubMenuRow.js';

type MediaSurveyScreen = 'menu' | 'responses' | 'charts' | 'reports' | 'config';

const STATUS_META: Record<
  MediaSurveyFormStatus,
  { label: string; textClass: string }
> = {
  aberto: { label: 'Aberta para respostas', textClass: 'text-emerald-700 dark:text-emerald-400' },
  pausado: { label: 'Pausada', textClass: 'text-ptb-gold-text' },
  encerrado: { label: 'Encerrada', textClass: 'text-rose-700 dark:text-rose-400' },
};

function formatDateTimeBR(iso?: string): string {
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

function getScoreToneClass(score: number): string {
  if (score >= 8) return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
  if (score >= 5) return 'bg-ptb-gold-soft text-ptb-gold-text border-ptb-gold-border';
  return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
}

interface MediaSurveyAdminViewProps {
  onBackToHub?: () => void;
}

export const MediaSurveyAdminView: React.FC<MediaSurveyAdminViewProps> = ({
  onBackToHub,
}) => {
  const { notify, requestConfirm } = useApp();

  const [screen, setScreen] = useState<MediaSurveyScreen>('menu');
  const [settings, setSettings] = useState<MediaSurveySettings>(() =>
    api.getDefaultMediaSurveySettings()
  );
  const [responses, setResponses] = useState<MediaSurveyResponse[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [scoreFilter, setScoreFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  const [copiedLink, setCopiedLink] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Settings drafts
  const [draftTitle, setDraftTitle] = useState('');
  const [draftGuidance, setDraftGuidance] = useState('');
  const [draftPausedMsg, setDraftPausedMsg] = useState('');
  const [draftClosedMsg, setDraftClosedMsg] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  // Detail modal
  const [selectedResponse, setSelectedResponse] = useState<MediaSurveyResponse | null>(null);

  const publicLink = useMemo(() => buildPublicUrl('/?pesquisa=midia'), []);
  const runningOnDevPreview = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  useEffect(() => {
    setLoading(true);
    const unsubSettings = api.subscribeMediaSurveySettings((s) => {
      setSettings(s);
      setDraftTitle(s.title);
      setDraftGuidance(s.guidance);
      setDraftPausedMsg(s.pausedMessage || '');
      setDraftClosedMsg(s.closedMessage || '');
    });
    const unsubResponses = api.subscribeMediaSurveyResponses((list) => {
      setResponses(list);
      setLoading(false);
    });
    return () => {
      unsubSettings();
      unsubResponses();
    };
  }, []);

  const ensureShareModal = useCallback(async () => {
    setShareModalOpen(true);
    if (qrDataUrl) return;
    try {
      const dataUrl = await QRCode.toDataURL(publicLink, {
        width: 420,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setQrDataUrl(dataUrl);
    } catch {
      // QR optional fallback if canvas fails
    }
  }, [publicLink, qrDataUrl]);

  const stats = useMemo(() => {
    const total = responses.length;
    const avgPerformance =
      total > 0
        ? responses.reduce((sum, r) => sum + (Number(r.performanceScore) || 0), 0) / total
        : 0;
    const avgImprovement =
      total > 0
        ? responses.reduce((sum, r) => sum + (Number(r.improvementNeedScore) || 0), 0) / total
        : 0;
    const withSuggestions = responses.filter(
      (r) => (r.suggestionsAndIdeas || '').trim().length > 0
    ).length;

    const perfDistribution = Array.from({ length: 10 }, (_, idx) => {
      const score = idx + 1;
      return {
        score,
        count: responses.filter((r) => Math.round(r.performanceScore) === score).length,
      };
    });

    const improveDistribution = Array.from({ length: 10 }, (_, idx) => {
      const score = idx + 1;
      return {
        score,
        count: responses.filter((r) => Math.round(r.improvementNeedScore) === score).length,
      };
    });

    const maxPerfBucket = Math.max(1, ...perfDistribution.map((d) => d.count));
    const maxImproveBucket = Math.max(1, ...improveDistribution.map((d) => d.count));

    return {
      total,
      avgPerformance,
      avgImprovement,
      withSuggestions,
      perfDistribution,
      improveDistribution,
      maxPerfBucket,
      maxImproveBucket,
    };
  }, [responses]);

  const filteredResponses = useMemo(() => {
    return responses.filter((r) => {
      if (scoreFilter === 'high' && r.performanceScore < 8) return false;
      if (
        scoreFilter === 'medium' &&
        (r.performanceScore < 5 || r.performanceScore > 7)
      ) {
        return false;
      }
      if (scoreFilter === 'low' && r.performanceScore > 4) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          r.respondentName.toLowerCase().includes(q) ||
          r.whatsapp.toLowerCase().includes(q) ||
          r.responseCode.toLowerCase().includes(q) ||
          (r.likedWork || '').toLowerCase().includes(q) ||
          (r.suggestedActivities || '').toLowerCase().includes(q) ||
          (r.whatToAdd || '').toLowerCase().includes(q) ||
          (r.whatToImprove || '').toLowerCase().includes(q) ||
          (r.suggestionsAndIdeas || '').toLowerCase().includes(q);
        if (!hit) return false;
      }

      return true;
    });
  }, [responses, scoreFilter, searchQuery]);

  const handleCopyPublicLink = async () => {
    const ok = await copyTextSafely(publicLink);
    if (ok) {
      setCopiedLink(true);
      notify('Link público da Pesquisa copiado!', 'success');
      window.setTimeout(() => setCopiedLink(false), 3000);
    } else {
      notify(`Link: ${publicLink}`, 'info');
    }
  };

  const handleStatusChange = async (newStatus: MediaSurveyFormStatus) => {
    try {
      await api.updateMediaSurveySettings({ status: newStatus });
      notify(`Pesquisa alterada para: ${STATUS_META[newStatus].label}`, 'success');
    } catch {
      notify('Erro ao atualizar status da pesquisa.', 'error');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      await api.updateMediaSurveySettings({
        title: draftTitle.trim() || api.getDefaultMediaSurveySettings().title,
        guidance: draftGuidance.trim() || api.getDefaultMediaSurveySettings().guidance,
        pausedMessage: draftPausedMsg.trim(),
        closedMessage: draftClosedMsg.trim(),
      });
      notify('Configurações da pesquisa atualizadas!', 'success');
    } catch {
      notify('Erro ao salvar configurações.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleDeleteResponse = async (item: MediaSurveyResponse) => {
    const confirmed = await requestConfirm({
      title: 'Excluir resposta da pesquisa',
      message: `Remover a resposta de "${item.respondentName}" (${item.responseCode})? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api.deleteMediaSurveyResponse(item.id, item.respondentName);
      if (selectedResponse?.id === item.id) {
        setSelectedResponse(null);
      }
      notify(`Resposta de ${item.respondentName} removida.`, 'info');
    } catch {
      notify('Erro ao excluir resposta.', 'error');
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Código',
      'Nome',
      'WhatsApp',
      'Nota Desempenho (1-10)',
      'Nota Melhoria (1-10)',
      'P3 - Trabalho que gostou',
      'P4 - Atividades sugeridas',
      'P5 - O que acrescentar',
      'P6 - O que melhorar',
      'P7 - Sugestões e ideias',
      'Data de Envio',
    ];
    const esc = (val: string) => `"${(val || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
    const rows = responses.map((r) => [
      r.responseCode,
      esc(r.respondentName),
      esc(r.whatsapp),
      r.performanceScore,
      r.improvementNeedScore,
      esc(r.likedWork),
      esc(r.suggestedActivities),
      esc(r.whatToAdd),
      esc(r.whatToImprove),
      esc(r.suggestionsAndIdeas),
      formatDateTimeBR(r.createdAt),
    ]);

    const csv =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `pesquisa_midia_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const screenTitleMap: Record<MediaSurveyScreen, string> = {
    menu: 'Pesquisa de Mídia',
    responses: 'Respostas',
    charts: 'Gráficos',
    reports: 'Relatórios',
    config: 'Configurar',
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-20 animate-in fade-in duration-200">
      <HubHeader
        title={screenTitleMap[screen]}
        backLabel={screen === 'menu' ? 'Voltar para Pesquisas' : 'Voltar para Pesquisa de Mídia'}
        onBack={() => {
          if (screen === 'menu') {
            onBackToHub?.();
          } else {
            setScreen('menu');
          }
        }}
      />

      {/* MENU PRINCIPAL DA PESQUISA DE MÍDIA */}
      {screen === 'menu' && (
        <div className="space-y-4">
          <div className="ptb-highlight-card p-5 sm:p-6 space-y-3">
            <div className="text-xs sm:text-sm font-medium ptb-highlight-muted">
              {STATUS_META[settings.status].label}
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-white tracking-tight">
              {stats.total} {stats.total === 1 ? 'resposta' : 'respostas'}
            </div>
            <div className="text-xs sm:text-sm ptb-highlight-muted font-mono tabular-nums">
              Desempenho {stats.avgPerformance.toFixed(1)} · Melhoria {stats.avgImprovement.toFixed(1)}
            </div>
            <button
              type="button"
              onClick={() => void ensureShareModal()}
              className="ptb-btn-gold w-full min-h-[48px] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              <Share2 className="w-4 h-4" />
              <span>Compartilhar link</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <HubMenuRow
              icon={MessageSquare}
              title="Respostas"
              description="Buscar e filtrar por nota"
              badge={responses.length > 0 ? responses.length : undefined}
              onClick={() => setScreen('responses')}
            />
            <HubMenuRow
              icon={BarChart3}
              title="Gráficos"
              description="Distribuição de notas"
              onClick={() => setScreen('charts')}
            />
            <HubMenuRow
              icon={Download}
              title="Relatórios"
              description="PDF ou CSV"
              onClick={() => setScreen('reports')}
            />
            <HubMenuRow
              icon={Settings2}
              title="Configurar"
              description="Abrir, pausar, encerrar"
              onClick={() => setScreen('config')}
            />
          </div>
        </div>
      )}

      {/* TELA 1: RESPOSTAS */}
      {screen === 'responses' && (
        <div className="space-y-4">
          <div className="ptb-card p-3.5 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-ptb-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nome, WhatsApp, código ou palavra nas respostas..."
                className="w-full min-h-[40px] pl-9 pr-3 py-2 bg-ptb-bg border border-ptb-border rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'high', label: 'Nota 8–10' },
                  { id: 'medium', label: 'Nota 5–7' },
                  { id: 'low', label: 'Nota 1–4' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScoreFilter(tab.id)}
                  className={`px-3 min-h-[34px] rounded-full text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    scoreFilter === tab.id
                      ? 'bg-ptb-gold text-ptb-on-gold'
                      : 'bg-ptb-surface text-ptb-text-secondary hover:text-ptb-text'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-12 ptb-card text-center text-xs text-ptb-text-muted">
              Carregando respostas da pesquisa...
            </div>
          ) : filteredResponses.length === 0 ? (
            <div className="py-12 px-6 ptb-card text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-ptb-text-muted mx-auto" />
              <p className="text-sm font-semibold text-ptb-text-mid">
                {responses.length === 0
                  ? 'Nenhuma resposta recebida ainda'
                  : 'Nenhuma resposta corresponde aos filtros atuais'}
              </p>
              <p className="text-xs text-ptb-text-muted">
                Compartilhe o link público para receber sugestões da igreja e equipe.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredResponses.map((item) => {
                const waDigits = item.whatsapp.replace(/\D/g, '');
                const waLink = waDigits
                  ? `https://wa.me/${waDigits.startsWith('55') ? waDigits : `55${waDigits}`}`
                  : null;

                return (
                  <div
                    key={item.id}
                    className="ptb-card p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold text-ptb-text truncate">
                            {item.respondentName}
                          </h3>
                          <span className="font-mono-numbers text-[11px] text-indigo-700 dark:text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded">
                            {item.responseCode}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ptb-text-secondary mt-1">
                          {waLink ? (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline font-mono-numbers"
                            >
                              <Phone className="w-3 h-3" />
                              <span>{item.whatsapp}</span>
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-mono-numbers">
                              {item.whatsapp}
                            </span>
                          )}
                          <span>·</span>
                          <span className="font-mono-numbers text-[11px] text-ptb-text-muted">
                            {formatDateTimeBR(item.createdAt)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-lg border text-xs font-mono-numbers font-bold ${getScoreToneClass(
                            item.performanceScore
                          )}`}
                        >
                          Desempenho: {item.performanceScore}/10
                        </span>
                        <span className="px-2.5 py-1 rounded-lg border bg-ptb-gold-soft text-ptb-gold-text border-ptb-gold-border text-xs font-mono-numbers font-bold">
                          Melhoria: {item.improvementNeedScore}/10
                        </span>

                        <button
                          type="button"
                          onClick={() => setSelectedResponse(item)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ver Respostas</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteResponse(item)}
                          className="p-2 rounded-lg text-ptb-text-muted hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          title="Excluir resposta"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                      <div className="bg-ptb-bg border border-ptb-border/80 rounded-lg p-2.5">
                        <div className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider mb-0.5">
                          3. O que mais gostou
                        </div>
                        <p className="text-ptb-text-mid line-clamp-2">{item.likedWork || '—'}</p>
                      </div>

                      <div className="bg-ptb-bg border border-ptb-border/80 rounded-lg p-2.5">
                        <div className="text-[10px] font-bold text-ptb-gold-text uppercase tracking-wider mb-0.5">
                          7. Sugestões e ideias
                        </div>
                        <p className="text-ptb-text-mid line-clamp-2">
                          {item.suggestionsAndIdeas || '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TELA 2: GRÁFICOS */}
      {screen === 'charts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <div className="ptb-card p-4">
              <div className="flex items-center justify-between text-xs text-ptb-text-secondary mb-1.5">
                <span>Total de Respostas</span>
                <Users className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              </div>
              <div className="font-mono-numbers text-2xl font-bold text-ptb-text">
                {stats.total}
              </div>
              <div className="text-[11px] text-ptb-text-muted mt-1">
                Pessoas identificadas com WhatsApp
              </div>
            </div>

            <div className="ptb-card p-4">
              <div className="flex items-center justify-between text-xs text-ptb-text-secondary mb-1.5">
                <span>Média Desempenho</span>
                <TrendingUp className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              </div>
              <div className="font-mono-numbers text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                {stats.avgPerformance.toFixed(1)}{' '}
                <span className="text-xs font-normal text-ptb-text-muted">/ 10</span>
              </div>
              <div className="text-[11px] text-ptb-text-muted mt-1">
                Pergunta 1 · Avaliação geral
              </div>
            </div>

            <div className="ptb-card p-4">
              <div className="flex items-center justify-between text-xs text-ptb-text-secondary mb-1.5">
                <span>Necessidade de Melhoria</span>
                <BarChart3 className="w-4 h-4 text-ptb-gold-text" />
              </div>
              <div className="font-mono-numbers text-2xl font-bold text-ptb-gold-text">
                {stats.avgImprovement.toFixed(1)}{' '}
                <span className="text-xs font-normal text-ptb-text-muted">/ 10</span>
              </div>
              <div className="text-[11px] text-ptb-text-muted mt-1">
                Pergunta 2 · Quanto precisa evoluir
              </div>
            </div>

            <div className="ptb-card p-4">
              <div className="flex items-center justify-between text-xs text-ptb-text-secondary mb-1.5">
                <span>Sugestões Enviadas</span>
                <Sparkles className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              </div>
              <div className="font-mono-numbers text-2xl font-bold text-sky-700 dark:text-sky-400">
                {stats.withSuggestions}
              </div>
              <div className="text-[11px] text-ptb-text-muted mt-1">
                Ideias registradas para a equipe
              </div>
            </div>
          </div>

          <div className="ptb-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold text-ptb-text-soft">
                  Distribuição de Notas — Desempenho (P1)
                </h2>
                <p className="text-[11px] text-ptb-text-muted">
                  Desempenho da equipe nos últimos 4 meses (1 a 10)
                </p>
              </div>
              <span className="font-mono-numbers text-xs font-bold text-indigo-700 dark:text-indigo-400">
                Média {stats.avgPerformance.toFixed(1)}
              </span>
            </div>

            <div className="grid grid-cols-10 gap-1.5 items-end h-32 pt-2">
              {stats.perfDistribution.map((b) => {
                const heightPct = b.count > 0 ? Math.max(14, (b.count / stats.maxPerfBucket) * 100) : 6;
                return (
                  <div key={b.score} className="flex flex-col items-center justify-end h-full gap-1">
                    <span className="font-mono-numbers text-[10px] text-ptb-text-secondary">
                      {b.count > 0 ? b.count : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          b.count > 0 ? 'bg-indigo-600 dark:bg-indigo-500' : 'bg-ptb-surface'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`Nota ${b.score}: ${b.count} voto(s)`}
                      />
                    </div>
                    <span className="font-mono-numbers text-[11px] font-semibold text-ptb-text-secondary">
                      {b.score}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ptb-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold text-ptb-text-soft">
                  Distribuição de Notas — Melhoria (P2)
                </h2>
                <p className="text-[11px] text-ptb-text-muted">
                  O quanto a equipe precisa melhorar (1 a 10)
                </p>
              </div>
              <span className="font-mono-numbers text-xs font-bold text-ptb-gold-text">
                Média {stats.avgImprovement.toFixed(1)}
              </span>
            </div>

            <div className="grid grid-cols-10 gap-1.5 items-end h-32 pt-2">
              {stats.improveDistribution.map((b) => {
                const heightPct =
                  b.count > 0 ? Math.max(14, (b.count / stats.maxImproveBucket) * 100) : 6;
                return (
                  <div key={b.score} className="flex flex-col items-center justify-end h-full gap-1">
                    <span className="font-mono-numbers text-[10px] text-ptb-text-secondary">
                      {b.count > 0 ? b.count : ''}
                    </span>
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          b.count > 0 ? 'bg-ptb-gold' : 'bg-ptb-surface'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`Nota ${b.score}: ${b.count} voto(s)`}
                      />
                    </div>
                    <span className="font-mono-numbers text-[11px] font-semibold text-ptb-text-secondary">
                      {b.score}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TELA 3: RELATÓRIOS */}
      {screen === 'reports' && (
        <div className="space-y-4">
          <div className="ptb-highlight-card p-5 space-y-2">
            <div className="text-xs font-medium ptb-highlight-muted">
              Pesquisa de Mídia
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-white">
              {responses.length} {responses.length === 1 ? 'resposta' : 'respostas'}
            </div>
            <div className="text-xs ptb-highlight-muted font-mono tabular-nums">
              Média Desempenho {stats.avgPerformance.toFixed(1)} · Melhoria {stats.avgImprovement.toFixed(1)}
            </div>
          </div>

          <div className="space-y-2.5">
            <HubMenuRow
              icon={Download}
              title="Exportar relatório em PDF"
              description={
                filteredResponses.length > 0
                  ? `${filteredResponses.length} resposta(s) pronta(s) para impressão`
                  : 'Nenhuma resposta disponível'
              }
              disabled={filteredResponses.length === 0}
              onClick={() => exportMediaSurveyReportPDF(filteredResponses)}
            />

            <HubMenuRow
              icon={FileSpreadsheet}
              title="Exportar planilha em CSV"
              description={
                responses.length > 0
                  ? `${responses.length} resposta(s) em formato Excel / Planilhas`
                  : 'Nenhuma resposta disponível'
              }
              disabled={responses.length === 0}
              onClick={handleExportCSV}
            />
          </div>
        </div>
      )}

      {/* TELA 4: CONFIGURAR */}
      {screen === 'config' && (
        <div className="space-y-4">
          <div className="ptb-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-ptb-text">Status do formulário</div>
              <span className={`text-xs font-bold ${STATUS_META[settings.status].textClass}`}>
                {STATUS_META[settings.status].label}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleStatusChange('aberto')}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'aberto'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>Abrir</span>
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange('pausado')}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'pausado'
                    ? 'bg-ptb-gold text-ptb-on-gold'
                    : 'bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border'
                }`}
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pausar</span>
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange('encerrado')}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'encerrado'
                    ? 'bg-rose-600 text-white'
                    : 'bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Encerrar</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleSaveConfig} className="ptb-card p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-bold text-ptb-text">Textos do formulário</h3>

            <div>
              <label className="block text-[11px] font-semibold text-ptb-text-secondary mb-1">
                Título do Formulário
              </label>
              <input
                type="text"
                maxLength={200}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-xs text-ptb-text focus:outline-none focus:border-ptb-gold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-ptb-text-secondary mb-1">
                Texto de Orientação (Parte 1)
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={draftGuidance}
                onChange={(e) => setDraftGuidance(e.target.value)}
                className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-xs text-ptb-text focus:outline-none focus:border-ptb-gold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-secondary mb-1">
                  Mensagem quando Pausada
                </label>
                <input
                  type="text"
                  maxLength={1000}
                  value={draftPausedMsg}
                  onChange={(e) => setDraftPausedMsg(e.target.value)}
                  className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-xs text-ptb-text focus:outline-none focus:border-ptb-gold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-secondary mb-1">
                  Mensagem quando Encerrada
                </label>
                <input
                  type="text"
                  maxLength={1000}
                  value={draftClosedMsg}
                  onChange={(e) => setDraftClosedMsg(e.target.value)}
                  className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border-strong rounded-xl text-xs text-ptb-text focus:outline-none focus:border-ptb-gold"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingConfig}
                className="ptb-btn-gold px-5 min-h-[42px] text-xs font-bold cursor-pointer"
              >
                {savingConfig ? 'Salvando...' : 'Salvar configurações'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Respondent Full Detail Modal */}
      {selectedResponse && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedResponse(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] bg-ptb-card border border-ptb-border-strong rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-ptb-border flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base font-bold text-ptb-text truncate">
                    {selectedResponse.respondentName}
                  </h2>
                  <span className="font-mono-numbers text-xs text-indigo-700 dark:text-indigo-400">
                    {selectedResponse.responseCode}
                  </span>
                </div>
                <p className="text-xs text-ptb-text-secondary mt-0.5 font-mono-numbers">
                  WhatsApp: {selectedResponse.whatsapp} · {formatDateTimeBR(selectedResponse.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedResponse(null)}
                className="p-2 rounded-lg text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface cursor-pointer"
                aria-label="Fechar detalhes"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-ptb-bg border border-ptb-border rounded-xl p-3.5">
                  <div className="text-[11px] font-semibold text-ptb-text-secondary">
                    1. Desempenho nos últimos 4 meses
                  </div>
                  <div className="font-mono-numbers text-2xl font-extrabold text-indigo-700 dark:text-indigo-400 mt-1">
                    {selectedResponse.performanceScore}{' '}
                    <span className="text-xs font-normal text-ptb-text-muted">/ 10</span>
                  </div>
                </div>
                <div className="bg-ptb-bg border border-ptb-border rounded-xl p-3.5">
                  <div className="text-[11px] font-semibold text-ptb-text-secondary">
                    2. Quanto a equipe precisa melhorar
                  </div>
                  <div className="font-mono-numbers text-2xl font-extrabold text-ptb-gold-text mt-1">
                    {selectedResponse.improvementNeedScore}{' '}
                    <span className="text-xs font-normal text-ptb-text-muted">/ 10</span>
                  </div>
                </div>
              </div>

              {[
                {
                  q: '3. Qual foi o trabalho feito pela equipe de mídia que você gostou?',
                  a: selectedResponse.likedWork,
                },
                {
                  q: '4. Qual trabalho ou atividade você acha que a equipe de mídia pode fazer?',
                  a: selectedResponse.suggestedActivities,
                },
                {
                  q: '5. O que você acha que pode ser acrescentado na equipe?',
                  a: selectedResponse.whatToAdd,
                },
                {
                  q: '6. O que você acha que pode melhorar na equipe?',
                  a: selectedResponse.whatToImprove,
                },
                {
                  q: '7. Sugestões e ideias para a equipe de mídia',
                  a: selectedResponse.suggestionsAndIdeas,
                },
              ].map((block) => (
                <div
                  key={block.q}
                  className="bg-ptb-bg border border-ptb-border rounded-xl p-3.5 space-y-1.5"
                >
                  <div className="text-xs font-bold text-indigo-700 dark:text-indigo-300">{block.q}</div>
                  <p className="text-xs sm:text-sm text-ptb-text-soft whitespace-pre-wrap leading-relaxed">
                    {block.a || '—'}
                  </p>
                </div>
              ))}
            </div>

            <div className="px-5 py-3 border-t border-ptb-border flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedResponse(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Link & QR Code Modal */}
      {shareModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-ptb-card border border-ptb-border-strong rounded-2xl p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ptb-text flex items-center gap-2">
                <QrCode className="w-4 h-4 text-ptb-gold-text" />
                <span>Compartilhar · Pesquisa de Mídia</span>
              </h3>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="p-1.5 rounded-lg text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {qrDataUrl && (
              <div className="bg-white p-3 rounded-xl inline-block border border-ptb-border">
                <img
                  src={qrDataUrl}
                  alt="QR Code Pesquisa de Mídia"
                  className="w-52 h-52 object-contain"
                />
              </div>
            )}

            <div className="p-3 bg-ptb-bg border border-ptb-border rounded-xl text-left">
              <div className="text-[11px] font-medium text-ptb-text-muted">Link público</div>
              <div className="text-xs font-mono text-ptb-text truncate mt-0.5 select-all">{publicLink}</div>
              {runningOnDevPreview && (
                <p className="text-[11px] text-ptb-gold-text mt-1">
                  Link ajustado para acesso externo sem login.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyPublicLink()}
                className="ptb-btn-gold min-h-[42px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copiado!' : 'Copiar link'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShareModalOpen(false);
                  window.location.hash = '#pesquisa';
                }}
                className="min-h-[42px] px-3 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border text-ptb-text text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 text-ptb-gold-text" />
                <span>Abrir</span>
              </button>
            </div>

            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download="qrcode_pesquisa_midia.png"
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-ptb-gold-text hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar imagem QR Code</span>
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
