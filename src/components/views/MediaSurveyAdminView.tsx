import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Camera,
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

const STATUS_META: Record<
  MediaSurveyFormStatus,
  { label: string; textClass: string }
> = {
  aberto: { label: 'Aberto para respostas', textClass: 'text-emerald-700 dark:text-emerald-400' },
  pausado: { label: 'Pausado', textClass: 'text-ptb-gold-text' },
  encerrado: { label: 'Encerrado', textClass: 'text-rose-700 dark:text-rose-400' },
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

export const MediaSurveyAdminView: React.FC = () => {
  const { notify, requestConfirm } = useApp();

  const [settings, setSettings] = useState<MediaSurveySettings>(() =>
    api.getDefaultMediaSurveySettings()
  );
  const [responses, setResponses] = useState<MediaSurveyResponse[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [scoreFilter, setScoreFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');

  const [copiedLink, setCopiedLink] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Settings drawer
  const [configOpen, setConfigOpen] = useState(false);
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

  const handleOpenLinkQr = async () => {
    try {
      const dataUrl = await QRCode.toDataURL(publicLink, {
        width: 420,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setQrDataUrl(dataUrl);
      setQrModalOpen(true);
    } catch {
      notify('Não foi possível gerar o QR Code da pesquisa.', 'error');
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
      setConfigOpen(false);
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

  return (
    <div className="space-y-5 pb-10">
      {/* 1. Header & Public Link Controls */}
      <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-ptb-text">
                  Pesquisa · Ministério de Mídia e Criatividade
                </h1>
                <span className={`text-xs font-semibold ${STATUS_META[settings.status].textClass}`}>
                  · {STATUS_META[settings.status].label}
                </span>
              </div>
              <p className="text-xs text-ptb-text-secondary mt-0.5">
                Painel de métricas, notas de desempenho e sugestões enviadas pelo link público.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Buttons */}
            <div className="flex items-center gap-1 p-1 bg-ptb-bg border border-ptb-border rounded-xl">
              <button
                type="button"
                onClick={() => handleStatusChange('aberto')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'aberto'
                    ? 'bg-emerald-500 text-ptb-on-gold font-bold'
                    : 'text-ptb-text-secondary hover:text-ptb-text-soft'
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
                    ? 'bg-ptb-gold text-ptb-on-gold font-bold'
                    : 'text-ptb-text-secondary hover:text-ptb-text-soft'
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
                    : 'text-ptb-text-secondary hover:text-ptb-text-soft'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Encerrar</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setConfigOpen((v) => !v)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border-strong text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Configurar</span>
            </button>
          </div>
        </div>

        {/* Public Share URL Bar */}
        <div className="bg-ptb-bg/90 border border-ptb-border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-ptb-text-secondary mb-0.5">
              Link Público da Pesquisa (Sem necessidade de login)
            </div>
            <div className="font-mono text-xs text-indigo-700 dark:text-indigo-400 truncate select-all">
              {publicLink}
            </div>
            {runningOnDevPreview && (
              <p className="text-[11px] text-ptb-gold-text/90 mt-1">
                Link ajustado automaticamente para acesso público externo em celulares e WhatsApp.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyPublicLink}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                copiedLink
                  ? 'bg-emerald-500 text-ptb-on-gold'
                  : 'bg-indigo-500 hover:bg-indigo-400 text-white'
              }`}
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copiado!' : 'Copiar Link'}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenLinkQr}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border-strong text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR Code</span>
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.hash = '#pesquisa';
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Formulário</span>
            </button>
          </div>
        </div>

        {/* Optional Config Panel */}
        {configOpen && (
          <form
            onSubmit={handleSaveConfig}
            className="bg-ptb-bg border border-ptb-border rounded-xl p-4 space-y-3"
          >
            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-secondary mb-1">
                  Título do Formulário
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-ptb-card border border-ptb-border-strong rounded-lg text-xs text-ptb-text focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-ptb-text-secondary mb-1">
                  Texto de Orientação (Parte 1)
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={draftGuidance}
                  onChange={(e) => setDraftGuidance(e.target.value)}
                  className="w-full px-3 py-2 bg-ptb-card border border-ptb-border-strong rounded-lg text-xs text-ptb-text focus:outline-none focus:border-indigo-500"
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
                    className="w-full px-3 py-2 bg-ptb-card border border-ptb-border-strong rounded-lg text-xs text-ptb-text focus:outline-none focus:border-indigo-500"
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
                    className="w-full px-3 py-2 bg-ptb-card border border-ptb-border-strong rounded-lg text-xs text-ptb-text focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfigOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingConfig}
                className="px-4 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold cursor-pointer"
              >
                {savingConfig ? 'Salvando...' : 'Salvar Configurações'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2. KPI Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4">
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

        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-ptb-text-secondary mb-1.5">
            <span>Média Desempenho (4 meses)</span>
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

        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4">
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

        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4">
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

      {/* 3. Score Distribution Bars (P1 & P2) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 space-y-3">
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

          <div className="grid grid-cols-10 gap-1.5 items-end h-28 pt-2">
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
                        b.count > 0 ? 'bg-indigo-500' : 'bg-ptb-surface'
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

        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 space-y-3">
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

          <div className="grid grid-cols-10 gap-1.5 items-end h-28 pt-2">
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

      {/* 4. Search, Filter & Export Toolbar */}
      <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-ptb-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome, WhatsApp, código ou palavra nas respostas..."
              className="w-full min-h-[40px] pl-9 pr-3 py-2 bg-ptb-bg border border-ptb-border rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-ptb-bg border border-ptb-border rounded-xl">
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
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    scoreFilter === tab.id
                      ? 'bg-indigo-500 text-white'
                      : 'text-ptb-text-secondary hover:text-ptb-text-soft'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => exportMediaSurveyReportPDF(filteredResponses)}
              disabled={filteredResponses.length === 0}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover disabled:opacity-40 text-ptb-text-soft border border-ptb-border-strong text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={responses.length === 0}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover disabled:opacity-40 text-ptb-text-soft border border-ptb-border-strong text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Respondents List */}
        {loading ? (
          <div className="py-12 text-center text-xs text-ptb-text-muted">
            Carregando respostas da pesquisa...
          </div>
        ) : filteredResponses.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-ptb-border rounded-xl">
            <MessageSquare className="w-8 h-8 text-ptb-text-muted mx-auto" />
            <p className="text-sm font-semibold text-ptb-text-mid">
              {responses.length === 0
                ? 'Nenhuma resposta recebida ainda'
                : 'Nenhuma resposta corresponde aos filtros atuais'}
            </p>
            <p className="text-xs text-ptb-text-muted">
              Compartilhe o link público acima para receber sugestões da igreja e equipe.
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
                  className="bg-ptb-bg/80 border border-ptb-border hover:border-ptb-border-strong rounded-xl p-4 space-y-3 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-ptb-text truncate">
                          {item.respondentName}
                        </h3>
                        <span className="font-mono-numbers text-[11px] text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2 py-0.5 rounded">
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
                          <span className="font-mono-numbers">{item.whatsapp}</span>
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
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Ver Respostas</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteResponse(item)}
                        className="p-2 rounded-lg text-ptb-text-muted hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        title="Excluir resposta"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Quick Highlight of P3 & P7 */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-ptb-card/90 border border-ptb-border/80 rounded-lg p-2.5">
                      <div className="text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider mb-0.5">
                        3. O que mais gostou
                      </div>
                      <p className="text-ptb-text-mid line-clamp-2">{item.likedWork || '—'}</p>
                    </div>

                    <div className="bg-ptb-card/90 border border-ptb-border/80 rounded-lg p-2.5">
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

      {/* 5. Respondent Full Detail Modal */}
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
              {/* Quantitative Scores */}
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

              {/* Qualitative Answers P3..P7 */}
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

      {/* 6. QR Code Modal */}
      {qrModalOpen && qrDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQrModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-ptb-card border border-ptb-border-strong rounded-2xl p-6 text-center space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ptb-text">
                QR Code · Pesquisa de Mídia
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="p-1.5 rounded-lg text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
                aria-label="Fechar QR Code"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-white p-3 rounded-xl inline-block">
              <img
                src={qrDataUrl}
                alt="QR Code Pesquisa Mídia"
                className="w-56 h-56 object-contain"
              />
            </div>
            <p className="text-xs text-ptb-text-secondary">
              Aponte a câmera para responder à pesquisa sem precisar de login.
            </p>
            <a
              href={qrDataUrl}
              download="qrcode_pesquisa_midia.png"
              className="w-full min-h-[40px] py-2 px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold flex items-center justify-center gap-2"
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
