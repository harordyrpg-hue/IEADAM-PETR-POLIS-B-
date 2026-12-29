import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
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
  Plus,
  QrCode,
  Save,
  Search,
  Settings2,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { useApp } from '../../context/AppContext.js';
import {
  FutureSurveyFormStatus,
  FutureSurveyQuestion,
  FutureSurveyResponse,
  FutureSurveySettings,
} from '../../types.js';
import { api } from '../../services/api.js';
import {
  buildPublicUrl,
  copyTextSafely,
  isRunningOnDevPreviewOrigin,
} from '../../utils/publicUrl.js';
import { HubHeader, HubMenuRow } from '../ui/HubMenuRow.js';

type FutureSurveyScreen = 'menu' | 'responses' | 'charts' | 'reports' | 'config';

const STATUS_META: Record<
  FutureSurveyFormStatus,
  { label: string; highlightLabel: string; textClass: string }
> = {
  aberto: {
    label: 'Aberto',
    highlightLabel: 'Aberta para respostas',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  pausado: {
    label: 'Pausado',
    highlightLabel: 'Pausada',
    textClass: 'text-ptb-gold-text',
  },
  encerrado: {
    label: 'Encerrado',
    highlightLabel: 'Encerrada',
    textClass: 'text-rose-700 dark:text-rose-400',
  },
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

function buildWhatsAppUrl(phone: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${full}`;
}

interface FutureProjectsSurveyAdminViewProps {
  onBackToHub?: () => void;
}

export const FutureProjectsSurveyAdminView: React.FC<FutureProjectsSurveyAdminViewProps> = ({
  onBackToHub,
}) => {
  const { notify, requestConfirm } = useApp();

  const [screen, setScreen] = useState<FutureSurveyScreen>('menu');
  const [settings, setSettings] = useState<FutureSurveySettings>(() =>
    api.getDefaultFutureSurveySettings()
  );
  const [responses, setResponses] = useState<FutureSurveyResponse[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  // Share / QR
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Response modal
  const [selectedResponse, setSelectedResponse] = useState<FutureSurveyResponse | null>(
    null
  );

  // Editor drafts
  const [draftTitle, setDraftTitle] = useState('');
  const [draftGuidance, setDraftGuidance] = useState('');
  const [draftPausedMsg, setDraftPausedMsg] = useState('');
  const [draftClosedMsg, setDraftClosedMsg] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<FutureSurveyQuestion[]>([]);
  const [savingEditor, setSavingEditor] = useState(false);
  const [editorDirty, setEditorDirty] = useState(false);
  const editorDirtyRef = useRef(false);

  useEffect(() => {
    editorDirtyRef.current = editorDirty;
  }, [editorDirty]);

  const publicLink = useMemo(() => buildPublicUrl('/?pesquisa=louvor'), []);
  const runningOnDevPreview = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  useEffect(() => {
    setLoading(true);
    const unsubSettings = api.subscribeFutureSurveySettings((s) => {
      setSettings(s);
      if (!editorDirtyRef.current) {
        setDraftTitle(s.title);
        setDraftGuidance(s.guidance);
        setDraftPausedMsg(s.pausedMessage || '');
        setDraftClosedMsg(s.closedMessage || '');
        setDraftQuestions(s.questions.map((q, idx) => ({ ...q, order: idx })));
      }
    });
    const unsubResponses = api.subscribeFutureSurveyResponses((list) => {
      setResponses(list);
      setLoading(false);
    });
    return () => {
      unsubSettings();
      unsubResponses();
    };
  }, []);

  const roleStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of responses) {
      const label = (r.ministryRole || 'Não informado').trim();
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([role, count]) => ({ role, count }))
      .sort((a, b) => b.count - a.count);
  }, [responses]);

  const filteredResponses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return responses.filter((r) => {
      if (roleFilter !== 'all' && r.ministryRole.trim() !== roleFilter) return false;
      if (!q) return true;
      const inMeta =
        r.respondentName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.ministryRole.toLowerCase().includes(q) ||
        r.responseCode.toLowerCase().includes(q);
      const inAnswers = r.answers.some((a) =>
        (a.answer || '').toLowerCase().includes(q)
      );
      return inMeta || inAnswers;
    });
  }, [responses, searchQuery, roleFilter]);

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(publicLink);
    if (ok) {
      setCopiedLink(true);
      notify('Link do formulário copiado!', 'success');
      setTimeout(() => setCopiedLink(false), 2000);
    } else {
      notify('Não foi possível copiar o link.', 'error');
    }
  };

  const ensureShareModal = useCallback(async () => {
    setShareModalOpen(true);
    if (qrDataUrl) return;
    try {
      const url = await QRCode.toDataURL(publicLink, {
        width: 480,
        margin: 2,
        color: { dark: '#111827', light: '#FFFFFF' },
      });
      setQrDataUrl(url);
    } catch {
      setQrDataUrl(null);
    }
  }, [publicLink, qrDataUrl]);

  const handleChangeStatus = async (status: FutureSurveyFormStatus) => {
    try {
      await api.updateFutureSurveySettings({ status });
      notify(
        status === 'aberto'
          ? 'Formulário aberto para respostas.'
          : status === 'pausado'
          ? 'Formulário pausado.'
          : 'Formulário encerrado.',
        'success'
      );
    } catch (err: any) {
      notify(err?.message || 'Erro ao atualizar status.', 'error');
    }
  };

  const handleDeleteResponse = async (item: FutureSurveyResponse) => {
    const confirmed = await requestConfirm({
      title: 'Excluir resposta',
      message: `Tem certeza que deseja excluir a resposta de "${item.respondentName}" (${item.responseCode})?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api.deleteFutureSurveyResponse(item.id);
      if (selectedResponse?.id === item.id) setSelectedResponse(null);
      notify('Resposta excluída.', 'success');
    } catch (err: any) {
      notify(err?.message || 'Não foi possível excluir a resposta.', 'error');
    }
  };

  // Export Reports
  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(15);
    doc.text('Projetos Futuros · Ministério de Louvor', 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Gerado em ${new Date().toLocaleDateString('pt-BR')} · Total: ${responses.length} resposta(s)`,
      14,
      25
    );

    let y = 34;
    filteredResponses.forEach((resp, index) => {
      if (y > 268) {
        doc.addPage();
        y = 18;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(
        `${index + 1}. ${resp.respondentName} (${resp.ministryRole}) · ${resp.responseCode}`,
        14,
        y
      );
      y += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`WhatsApp: ${resp.phone} · ${formatDateTimeBR(resp.createdAt)}`, 14, y);
      y += 5;

      resp.answers.forEach((ans, aIdx) => {
        const questionLines = doc.splitTextToSize(`${aIdx + 1}) ${ans.questionText}`, 180);
        const answerLines = doc.splitTextToSize(ans.answer || '— Sem resposta —', 176);
        if (y + (questionLines.length + answerLines.length) * 4.2 > 280) {
          doc.addPage();
          y = 18;
        }
        doc.setFont('helvetica', 'bold');
        doc.text(questionLines, 14, y);
        y += questionLines.length * 4.2;
        doc.setFont('helvetica', 'normal');
        doc.text(answerLines, 18, y);
        y += answerLines.length * 4.2 + 2;
      });
      y += 4;
    });

    doc.save(`projetos_futuros_louvor_${new Date().toISOString().slice(0, 10)}.pdf`);
    notify('Relatório PDF exportado!', 'success');
  };

  const handleExportCSV = () => {
    const questionHeaders = settings.questions.map((q, idx) => `P${idx + 1}: ${q.text}`);
    const headers = ['Código', 'Nome', 'Cargo', 'WhatsApp', 'Data', ...questionHeaders];
    const esc = (val: string) => `"${(val || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;

    const rows = responses.map((r) => {
      const answerByQId = new Map(r.answers.map((a) => [a.questionId, a.answer]));
      const orderedAnswers = settings.questions.map((q) => esc(answerByQId.get(q.id) || ''));
      return [
        r.responseCode,
        esc(r.respondentName),
        esc(r.ministryRole),
        esc(r.phone),
        esc(formatDateTimeBR(r.createdAt)),
        ...orderedAnswers,
      ];
    });

    const csv =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.map(esc).join(','), ...rows.map((row) => row.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `projetos_futuros_louvor_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Editor handlers
  const handleAddQuestion = () => {
    if (draftQuestions.length >= 25) {
      notify('Limite máximo de 25 perguntas atingido.', 'info');
      return;
    }
    const newId = `q_${Date.now()}`;
    setDraftQuestions((prev) => [
      ...prev,
      { id: newId, text: '', required: true, order: prev.length },
    ]);
    setEditorDirty(true);
  };

  const handleUpdateQuestionText = (id: string, text: string) => {
    setDraftQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, text } : q)));
    setEditorDirty(true);
  };

  const handleToggleQuestionRequired = (id: string) => {
    setDraftQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, required: !q.required } : q))
    );
    setEditorDirty(true);
  };

  const handleMoveQuestion = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draftQuestions.length) return;
    setDraftQuestions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next.map((q, idx) => ({ ...q, order: idx }));
    });
    setEditorDirty(true);
  };

  const handleRemoveQuestion = (id: string) => {
    if (draftQuestions.length <= 1) {
      notify('O formulário precisa ter pelo menos uma pergunta.', 'info');
      return;
    }
    setDraftQuestions((prev) =>
      prev.filter((q) => q.id !== id).map((q, idx) => ({ ...q, order: idx }))
    );
    setEditorDirty(true);
  };

  const handleSaveEditor = async () => {
    const cleanedQuestions = draftQuestions
      .map((q, idx) => ({
        ...q,
        text: q.text.trim(),
        order: idx,
      }))
      .filter((q) => q.text.length > 0);

    if (!draftTitle.trim()) {
      notify('Informe o título do formulário.', 'info');
      return;
    }
    if (!draftGuidance.trim()) {
      notify('Informe o texto de orientação da página inicial.', 'info');
      return;
    }
    if (cleanedQuestions.length === 0) {
      notify('Adicione pelo menos uma pergunta com texto.', 'info');
      return;
    }

    try {
      setSavingEditor(true);
      await api.updateFutureSurveySettings({
        title: draftTitle,
        guidance: draftGuidance,
        pausedMessage: draftPausedMsg,
        closedMessage: draftClosedMsg,
        questions: cleanedQuestions,
      });
      setEditorDirty(false);
      notify('Perguntas e apresentação salvas!', 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao salvar configurações.', 'error');
    } finally {
      setSavingEditor(false);
    }
  };

  const handleResetEditorDraft = () => {
    setDraftTitle(settings.title);
    setDraftGuidance(settings.guidance);
    setDraftPausedMsg(settings.pausedMessage || '');
    setDraftClosedMsg(settings.closedMessage || '');
    setDraftQuestions(settings.questions.map((q, idx) => ({ ...q, order: idx })));
    setEditorDirty(false);
  };

  const statusMeta = STATUS_META[settings.status];

  const screenTitleMap: Record<FutureSurveyScreen, string> = {
    menu: 'Projetos Futuros',
    responses: 'Respostas',
    charts: 'Gráficos',
    reports: 'Relatórios',
    config: 'Configurar',
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-20 animate-in fade-in duration-200">
      <HubHeader
        title={screenTitleMap[screen]}
        backLabel={screen === 'menu' ? 'Voltar para Pesquisas' : 'Voltar para Projetos Futuros'}
        onBack={() => {
          if (screen === 'menu') {
            onBackToHub?.();
          } else {
            setScreen('menu');
          }
        }}
      />

      {/* MENU PRINCIPAL */}
      {screen === 'menu' && (
        <div className="space-y-4">
          <div className="ptb-highlight-card p-5 sm:p-6 space-y-3">
            <div className="text-xs sm:text-sm font-medium ptb-highlight-muted">
              Louvor · {statusMeta.highlightLabel}
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-white tracking-tight">
              {responses.length} {responses.length === 1 ? 'resposta' : 'respostas'}
            </div>
            <div className="text-xs sm:text-sm ptb-highlight-muted font-mono tabular-nums">
              {roleStats.length} cargo{roleStats.length === 1 ? '' : 's'} · {settings.questions.length} perguntas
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
              description="Buscar e filtrar por cargo"
              badge={responses.length > 0 ? responses.length : undefined}
              onClick={() => setScreen('responses')}
            />
            <HubMenuRow
              icon={BarChart3}
              title="Gráficos"
              description="Participação por cargo"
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
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ptb-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nome, telefone, cargo ou resposta..."
                className="w-full h-10 pl-10 pr-3 rounded-xl bg-ptb-card border border-ptb-border text-sm text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold-border"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-10 px-3 rounded-xl bg-ptb-card border border-ptb-border text-sm text-ptb-text-soft focus:outline-none focus:border-ptb-gold-border"
            >
              <option value="all">Todos os cargos</option>
              {roleStats.map((item) => (
                <option key={item.role} value={item.role}>
                  {item.role} ({item.count})
                </option>
              ))}
            </select>
          </div>

          <div className="ptb-card overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-ptb-text-muted">
                Carregando respostas...
              </div>
            ) : filteredResponses.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <MessageSquare className="w-8 h-8 text-ptb-text-muted mx-auto" />
                <p className="text-sm font-medium text-ptb-text-mid">
                  {responses.length === 0
                    ? 'Nenhuma resposta recebida ainda'
                    : 'Nenhuma resposta encontrada para esse filtro'}
                </p>
                <p className="text-xs text-ptb-text-muted">
                  Compartilhe o link com a equipe de louvor para começar a receber.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-ptb-border">
                {filteredResponses.map((item) => {
                  const waUrl = buildWhatsAppUrl(item.phone);
                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-ptb-surface/40 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-ptb-text truncate">
                            {item.respondentName}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-ptb-surface border border-ptb-border-strong text-[11px] text-ptb-text-mid">
                            {item.ministryRole}
                          </span>
                          <span className="text-[11px] font-mono text-ptb-text-muted">
                            {item.responseCode}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-ptb-text-secondary">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-emerald-800 dark:hover:text-emerald-400 transition-colors"
                            >
                              <Phone className="w-3 h-3" />
                              {item.phone}
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3" />
                              {item.phone}
                            </span>
                          )}
                          <span>{formatDateTimeBR(item.createdAt)}</span>
                          <span>{item.answers.length} respostas</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedResponse(item)}
                          className="min-h-[34px] px-3 py-1.5 rounded-lg bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Ver
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteResponse(item)}
                          className="min-h-[34px] w-[34px] rounded-lg bg-ptb-surface hover:bg-rose-500/20 text-ptb-text-secondary hover:text-rose-700 dark:hover:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                          title="Excluir resposta"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TELA 2: GRÁFICOS */}
      {screen === 'charts' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <div className="ptb-card p-4">
              <div className="flex items-center justify-between text-ptb-text-secondary text-xs mb-2">
                <span>Respostas</span>
                <Users className="w-4 h-4 text-ptb-gold-text" />
              </div>
              <p className="text-2xl font-bold text-ptb-text font-mono tabular-nums">
                {responses.length}
              </p>
            </div>
            <div className="ptb-card p-4">
              <div className="flex items-center justify-between text-ptb-text-secondary text-xs mb-2">
                <span>Cargos distintos</span>
                <BarChart3 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              </div>
              <p className="text-2xl font-bold text-ptb-text font-mono tabular-nums">
                {roleStats.length}
              </p>
            </div>
            <div className="ptb-card p-4">
              <div className="flex items-center justify-between text-ptb-text-secondary text-xs mb-2">
                <span>Perguntas ativas</span>
                <MessageSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              </div>
              <p className="text-2xl font-bold text-ptb-text font-mono tabular-nums">
                {settings.questions.length}
              </p>
            </div>
            <div className="ptb-card p-4">
              <div className="flex items-center justify-between text-ptb-text-secondary text-xs mb-2">
                <span>Obrigatórias</span>
                <Check className="w-4 h-4 text-violet-700 dark:text-violet-400" />
              </div>
              <p className="text-2xl font-bold text-ptb-text font-mono tabular-nums">
                {settings.questions.filter((q) => q.required).length}
              </p>
            </div>
          </div>

          {roleStats.length === 0 ? (
            <div className="ptb-card p-8 text-center text-xs text-ptb-text-muted">
              Aguardando respostas para exibir a distribuição por cargo.
            </div>
          ) : (
            <div className="ptb-card p-5 space-y-3">
              <h2 className="text-sm font-semibold text-ptb-text-soft">
                Participação por cargo no ministério
              </h2>
              <div className="space-y-3">
                {roleStats.map((item) => {
                  const pct =
                    responses.length > 0
                      ? Math.round((item.count / responses.length) * 100)
                      : 0;
                  return (
                    <div key={item.role} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-ptb-text-soft font-medium truncate pr-2">
                          {item.role}
                        </span>
                        <span className="text-ptb-text-secondary shrink-0 font-mono tabular-nums">
                          {item.count} ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-ptb-surface overflow-hidden">
                        <div
                          className="h-full bg-ptb-gold rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TELA 3: RELATÓRIOS */}
      {screen === 'reports' && (
        <div className="space-y-4">
          <div className="ptb-highlight-card p-5 space-y-2">
            <div className="text-xs font-medium ptb-highlight-muted">
              Projetos Futuros · Louvor
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-white">
              {responses.length} {responses.length === 1 ? 'resposta' : 'respostas'}
            </div>
            <div className="text-xs ptb-highlight-muted font-mono tabular-nums">
              {roleStats.length} cargo(s) · {settings.questions.length} pergunta(s)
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
              onClick={handleExportPDF}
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

      {/* TELA 4: CONFIGURAR (STATUS + PERGUNTAS & APRESENTAÇÃO) */}
      {screen === 'config' && (
        <div className="space-y-5">
          {/* Status controls */}
          <div className="ptb-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-bold text-ptb-text">Status do formulário</div>
              <span className={`text-xs font-bold ${statusMeta.textClass}`}>
                {statusMeta.highlightLabel}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleChangeStatus('aberto')}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'aberto'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                Abrir
              </button>
              <button
                type="button"
                onClick={() => handleChangeStatus('pausado')}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'pausado'
                    ? 'bg-ptb-gold text-ptb-on-gold'
                    : 'bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border'
                }`}
              >
                <Pause className="w-3.5 h-3.5" />
                Pausar
              </button>
              <button
                type="button"
                onClick={() => handleChangeStatus('encerrado')}
                className={`min-h-[42px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  settings.status === 'encerrado'
                    ? 'bg-rose-600 text-white'
                    : 'bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Encerrar
              </button>
            </div>
          </div>

          {/* Presentation settings */}
          <div className="ptb-card p-5 space-y-4">
            <h2 className="text-sm font-semibold text-ptb-text">
              Página de apresentação
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-ptb-text-secondary mb-1.5">
                  Título do formulário
                </label>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => {
                    setDraftTitle(e.target.value);
                    setEditorDirty(true);
                  }}
                  maxLength={200}
                  className="w-full h-10 px-3.5 rounded-xl bg-ptb-bg border border-ptb-border-strong text-sm text-ptb-text focus:outline-none focus:border-ptb-gold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ptb-text-secondary mb-1.5">
                  Orientação rápida da página inicial
                </label>
                <textarea
                  rows={3}
                  value={draftGuidance}
                  onChange={(e) => {
                    setDraftGuidance(e.target.value);
                    setEditorDirty(true);
                  }}
                  maxLength={1000}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-ptb-bg border border-ptb-border-strong text-sm text-ptb-text focus:outline-none focus:border-ptb-gold resize-y"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-ptb-text-secondary mb-1.5">
                    Mensagem quando pausado
                  </label>
                  <input
                    type="text"
                    value={draftPausedMsg}
                    onChange={(e) => {
                      setDraftPausedMsg(e.target.value);
                      setEditorDirty(true);
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-ptb-bg border border-ptb-border-strong text-xs text-ptb-text focus:outline-none focus:border-ptb-gold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ptb-text-secondary mb-1.5">
                    Mensagem quando encerrado
                  </label>
                  <input
                    type="text"
                    value={draftClosedMsg}
                    onChange={(e) => {
                      setDraftClosedMsg(e.target.value);
                      setEditorDirty(true);
                    }}
                    className="w-full h-10 px-3 rounded-xl bg-ptb-bg border border-ptb-border-strong text-xs text-ptb-text focus:outline-none focus:border-ptb-gold"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Questions editor */}
          <div className="ptb-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-ptb-text">
                  Perguntas do formulário ({draftQuestions.length}/25)
                </h2>
                <p className="text-xs text-ptb-text-muted">
                  Edite, adicione, exclua, reordene ou altere se cada pergunta é obrigatória.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddQuestion}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border-strong text-ptb-text text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar pergunta
              </button>
            </div>

            <div className="space-y-3">
              {draftQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="p-3.5 rounded-xl bg-ptb-bg border border-ptb-border space-y-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <span className="text-xs font-bold text-ptb-text-muted pt-2.5 w-6 shrink-0">
                      {idx + 1}.
                    </span>
                    <textarea
                      rows={2}
                      value={q.text}
                      onChange={(e) => handleUpdateQuestionText(q.id, e.target.value)}
                      placeholder="Digite o texto da pergunta..."
                      className="flex-1 px-3 py-2 rounded-lg bg-ptb-card border border-ptb-border-strong text-sm text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-ptb-gold resize-y"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pl-8">
                    <label className="inline-flex items-center gap-2 text-xs text-ptb-text-mid cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={() => handleToggleQuestionRequired(q.id)}
                        className="w-4 h-4 rounded accent-ptb-gold cursor-pointer"
                      />
                      Obrigatória
                    </label>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveQuestion(idx, -1)}
                        className="w-8 h-8 rounded-lg bg-ptb-card hover:bg-ptb-surface text-ptb-text-secondary hover:text-ptb-text inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        title="Mover para cima"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftQuestions.length - 1}
                        onClick={() => handleMoveQuestion(idx, 1)}
                        className="w-8 h-8 rounded-lg bg-ptb-card hover:bg-ptb-surface text-ptb-text-secondary hover:text-ptb-text inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                        title="Mover para baixo"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveQuestion(q.id)}
                        className="w-8 h-8 rounded-lg bg-ptb-card hover:bg-rose-500/20 text-ptb-text-secondary hover:text-rose-700 dark:hover:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                        title="Apagar pergunta"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5 border-t border-ptb-border">
              {editorDirty && (
                <button
                  type="button"
                  onClick={handleResetEditorDraft}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-ptb-border-strong bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft text-xs font-semibold cursor-pointer"
                >
                  Descartar alterações
                </button>
              )}
              <button
                type="button"
                disabled={savingEditor}
                onClick={handleSaveEditor}
                className="ptb-btn-gold min-h-[40px] px-5 py-2 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingEditor ? 'Salvando...' : 'Salvar alterações'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Response Detail Modal */}
      {selectedResponse && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setSelectedResponse(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] bg-ptb-card border border-ptb-border-strong rounded-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-ptb-border flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <h3 className="text-lg font-bold text-ptb-text truncate">
                  {selectedResponse.respondentName}
                </h3>
                <div className="flex flex-wrap items-center gap-2 text-xs text-ptb-text-secondary">
                  <span className="px-2 py-0.5 rounded-md bg-ptb-surface border border-ptb-border-strong text-ptb-text-soft">
                    {selectedResponse.ministryRole}
                  </span>
                  <span>{selectedResponse.phone}</span>
                  <span>·</span>
                  <span>{formatDateTimeBR(selectedResponse.createdAt)}</span>
                  <span className="font-mono text-ptb-text-muted">
                    {selectedResponse.responseCode}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedResponse(null)}
                className="w-8 h-8 rounded-lg hover:bg-ptb-surface text-ptb-text-secondary hover:text-ptb-text inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {selectedResponse.answers.map((ans, idx) => (
                <div
                  key={`${ans.questionId}_${idx}`}
                  className="p-3.5 rounded-xl bg-ptb-bg border border-ptb-border space-y-1.5"
                >
                  <p className="text-xs font-semibold text-ptb-gold-text">
                    {idx + 1}. {ans.questionText}
                  </p>
                  <p className="text-sm text-ptb-text-soft whitespace-pre-wrap leading-relaxed">
                    {ans.answer || '— Sem resposta —'}
                  </p>
                </div>
              ))}
            </div>

            <div className="px-5 py-3 border-t border-ptb-border flex items-center justify-between gap-2">
              {buildWhatsAppUrl(selectedResponse.phone) ? (
                <a
                  href={buildWhatsAppUrl(selectedResponse.phone)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Chamar no WhatsApp
                </a>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => handleDeleteResponse(selectedResponse)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Link & QR Code Modal */}
      {shareModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-ptb-card border border-ptb-border-strong rounded-2xl p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-ptb-text flex items-center gap-2">
                <QrCode className="w-4 h-4 text-ptb-gold-text" />
                <span>Compartilhar · Projetos Futuros</span>
              </h3>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-ptb-surface text-ptb-text-secondary hover:text-ptb-text inline-flex items-center justify-center cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {qrDataUrl && (
              <div className="bg-white rounded-xl p-3 inline-block border border-ptb-border">
                <img
                  src={qrDataUrl}
                  alt="QR Code Pesquisa Projetos Futuros"
                  className="w-52 h-52 mx-auto"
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
                onClick={() => void handleCopyLink()}
                className="ptb-btn-gold min-h-[42px] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copiado!' : 'Copiar link'}</span>
              </button>

              <a
                href={publicLink}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-3 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border text-ptb-text text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5 text-ptb-gold-text" />
                <span>Abrir</span>
              </a>
            </div>

            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download="qr-pesquisa-projetos-futuros.png"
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
