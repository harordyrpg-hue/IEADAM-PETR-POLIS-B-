import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Flame,
  Lock,
  MessageCircle,
  Pause,
  Phone,
  Play,
  QrCode,
  RotateCcw,
  ScanLine,
  Search,
  Settings2,
  Share2,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext.js';
import {
  ConfraFireFormStatus,
  ConfraFireRegistration,
  ConfraFireSettings,
} from '../../types.js';
import { api } from '../../services/api.js';
import {
  buildPublicUrl,
  copyTextSafely,
  isRunningOnDevPreviewOrigin,
} from '../../utils/publicUrl.js';
import {
  buildConfraVoucherUrl,
  buildConfraWhatsAppReceiptUrl,
  exportConfraFireAdminListPDF,
  exportConfraFireReceiptPDF,
  formatConfraDateBR,
  generateConfraQRCode,
} from '../../utils/confraFirePdf.js';
import { ConfraQrScannerModal } from '../events/ConfraQrScannerModal.js';

const STATUS_META: Record<
  ConfraFireFormStatus,
  { label: string; textClass: string }
> = {
  aberto: { label: 'Aberto para inscrições', textClass: 'text-emerald-400' },
  pausado: { label: 'Pausado', textClass: 'text-amber-400' },
  encerrado: { label: 'Encerrado', textClass: 'text-rose-400' },
};

export const ConfraFireAdminPanel: React.FC = () => {
  const { user, canAccessFinances, createFinancialTransaction, notify, requestConfirm } = useApp();

  const [settings, setSettings] = useState<ConfraFireSettings>(() =>
    api.getDefaultConfraFireSettings()
  );
  const [registrations, setRegistrations] = useState<ConfraFireRegistration[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'pending' | 'paid' | 'minor' | 'checked_in'
  >('all');

  const [copiedLink, setCopiedLink] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  // Settings / Cashbox config panel
  const [configOpen, setConfigOpen] = useState(false);
  const [draftContribution, setDraftContribution] = useState('0');
  const [draftPixKey, setDraftPixKey] = useState('fireegeracao@gmail.com');
  const [draftEventDate, setDraftEventDate] = useState('');
  const [draftEventLocation, setDraftEventLocation] = useState('IEADAM Petrópolis B');
  const [savingConfig, setSavingConfig] = useState(false);

  // Payment confirmation modal (allows 1-click or custom R$ value)
  const [confirmingReg, setConfirmingReg] = useState<ConfraFireRegistration | null>(null);
  const [confirmAmountStr, setConfirmAmountStr] = useState('0');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [sendingToFinance, setSendingToFinance] = useState(false);

  // Quick QR/Code Check-In lookup & Live Camera Scanner
  const [quickCode, setQuickCode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  // Individual Participant QR & WhatsApp Modal
  const [personQrReg, setPersonQrReg] = useState<ConfraFireRegistration | null>(null);
  const [personQrDataUrl, setPersonQrDataUrl] = useState<string | null>(null);
  const [copiedVoucherLink, setCopiedVoucherLink] = useState(false);

  const publicLink = useMemo(() => buildPublicUrl('/?confrafire=inscricao'), []);
  const runningOnDevPreview = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  useEffect(() => {
    setLoading(true);
    const unsubSettings = api.subscribeConfraFireSettings((s) => {
      setSettings(s);
      setDraftContribution(String(s.contributionValue ?? 0));
      setDraftPixKey(s.pixKey || 'fireegeracao@gmail.com');
      setDraftEventDate(s.eventDate || '');
      setDraftEventLocation(s.eventLocation || 'IEADAM Petrópolis B');
    });
    const unsubRegs = api.subscribeConfraFireRegistrations((list) => {
      setRegistrations(list);
      setLoading(false);
    });
    return () => {
      unsubSettings();
      unsubRegs();
    };
  }, []);

  const stats = useMemo(() => {
    const total = registrations.length;
    const paidList = registrations.filter((r) => r.paymentStatus === 'paid');
    const pendingList = registrations.filter((r) => r.paymentStatus !== 'paid');
    const minors = registrations.filter((r) => r.isMinor).length;
    const adults = total - minors;
    const checkedIn = registrations.filter((r) => r.checkedIn).length;
    const cashboxTotal = paidList.reduce(
      (sum, r) => sum + (Number(r.paidAmount) || 0),
      0
    );
    const expectedIfConfigured =
      (Number(settings.contributionValue) || 0) * pendingList.length;

    return {
      total,
      paidCount: paidList.length,
      pendingCount: pendingList.length,
      minors,
      adults,
      checkedIn,
      cashboxTotal,
      expectedIfConfigured,
    };
  }, [registrations, settings.contributionValue]);

  const filteredRegistrations = useMemo(() => {
    return registrations.filter((r) => {
      if (filterMode === 'paid' && r.paymentStatus !== 'paid') return false;
      if (filterMode === 'pending' && r.paymentStatus === 'paid') return false;
      if (filterMode === 'minor' && !r.isMinor) return false;
      if (filterMode === 'checked_in' && !r.checkedIn) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          r.fullName.toLowerCase().includes(q) ||
          r.phone.toLowerCase().includes(q) ||
          r.registrationCode.toLowerCase().includes(q) ||
          (r.cellName || '').toLowerCase().includes(q) ||
          (r.guardianName || '').toLowerCase().includes(q) ||
          (r.guardianPhone || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [registrations, filterMode, searchQuery]);

  const handleCopyPublicLink = async () => {
    const ok = await copyTextSafely(publicLink);
    if (ok) {
      setCopiedLink(true);
      notify('Link público do CONFRA FIRE copiado!', 'success');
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
      notify('Não foi possível gerar o QR Code do formulário.', 'error');
    }
  };

  const handleOpenPersonQr = async (reg: ConfraFireRegistration) => {
    setPersonQrReg(reg);
    setPersonQrDataUrl(null);
    setCopiedVoucherLink(false);
    try {
      const url = await generateConfraQRCode(reg);
      setPersonQrDataUrl(url);
    } catch {
      notify('Não foi possível gerar o QR Code deste participante.', 'error');
    }
  };

  const handleShareQrImage = async (reg: ConfraFireRegistration, dataUrl: string) => {
    try {
      const base64 = dataUrl.split(',')[1] || '';
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const file = new File([bytes], `qrcode_${reg.registrationCode}.png`, {
        type: 'image/png',
      });
      const nav = navigator as Navigator & { canShare?: (d?: ShareData) => boolean };
      if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `Comprovante CONFRA FIRE · ${reg.fullName}`,
          text: `Comprovante CONFRA FIRE de ${reg.fullName} (${reg.registrationCode})\n${buildConfraVoucherUrl(reg.registrationCode)}`,
        });
        return;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
    const waUrl = buildConfraWhatsAppReceiptUrl(reg, settings);
    if (waUrl) {
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleStatusChange = async (newStatus: ConfraFireFormStatus) => {
    try {
      await api.updateConfraFireSettings({ status: newStatus });
      notify(`Formulário CONFRA FIRE alterado para: ${STATUS_META[newStatus].label}`, 'success');
    } catch {
      notify('Erro ao atualizar status do formulário.', 'error');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingConfig(true);
      await api.updateConfraFireSettings({
        contributionValue: Math.max(0, parseFloat(draftContribution) || 0),
        pixKey: draftPixKey.trim() || 'fireegeracao@gmail.com',
        eventDate: draftEventDate.trim(),
        eventLocation: draftEventLocation.trim(),
      });
      setConfigOpen(false);
      notify('Configurações do CONFRA FIRE atualizadas!', 'success');
    } catch {
      notify('Erro ao salvar configurações.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const openConfirmPayment = (reg: ConfraFireRegistration) => {
    const defaultVal = Number(settings.contributionValue) || 0;
    setConfirmingReg(reg);
    setConfirmAmountStr(defaultVal > 0 ? defaultVal.toFixed(2) : '0');
  };

  const handleConfirmPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmingReg) return;
    const val = Math.max(0, parseFloat(confirmAmountStr.replace(',', '.')) || 0);
    try {
      setProcessingId(confirmingReg.id);
      await api.confirmConfraFirePayment(
        confirmingReg.id,
        val,
        user ? { uid: user.uid, name: user.name } : undefined
      );
      notify(
        `Contribuição de ${confirmingReg.fullName} confirmada como PAGA${
          val > 0 ? ` (+R$ ${val.toFixed(2)} no caixa)` : ''
        }!`,
        'success'
      );
      setConfirmingReg(null);
    } catch {
      notify('Erro ao confirmar contribuição.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRevertPayment = async (reg: ConfraFireRegistration) => {
    const confirmed = await requestConfirm({
      title: 'Reverter para Contribuição Pendente',
      message: `Deseja reverter o pagamento de "${reg.fullName}" para PENDENTE?${
        reg.paidAmount > 0 ? ` Isso vai subtrair R$ ${reg.paidAmount.toFixed(2)} do caixa.` : ''
      }`,
      confirmLabel: 'Reverter',
      danger: true,
    });
    if (!confirmed) return;

    try {
      setProcessingId(reg.id);
      await api.revertConfraFirePayment(reg.id);
      notify(`Inscrição de ${reg.fullName} marcada como Pendente.`, 'info');
    } catch {
      notify('Erro ao reverter status.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleToggleCheckIn = async (reg: ConfraFireRegistration) => {
    try {
      setProcessingId(reg.id);
      const next = !reg.checkedIn;
      await api.toggleConfraFireCheckIn(
        reg.id,
        next,
        user ? { uid: user.uid, name: user.name } : undefined
      );
      notify(
        next
          ? `Check-in confirmado para ${reg.fullName}!`
          : `Check-in desmarcado para ${reg.fullName}.`,
        'success'
      );
    } catch {
      notify('Erro ao atualizar check-in.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleQuickCodeCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickCode.trim();
    if (!raw) return;

    let searchCode = raw;
    if (raw.startsWith('{') && raw.endsWith('}')) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed.codigo) searchCode = String(parsed.codigo);
      } catch {}
    }

    const found = registrations.find(
      (r) =>
        r.registrationCode.toLowerCase() === searchCode.toLowerCase() ||
        r.id.toLowerCase() === searchCode.toLowerCase()
    );

    if (!found) {
      notify(`Nenhuma inscrição encontrada com o código "${searchCode}".`, 'error');
      return;
    }

    if (!found.checkedIn) {
      await handleToggleCheckIn(found);
    } else {
      notify(
        `${found.fullName} já fez check-in · ${
          found.paymentStatus === 'paid' ? 'Contribuição Paga' : 'Contribuição Pendente'
        }`,
        'info'
      );
    }
    setQuickCode('');
  };

  const handleDeleteRegistration = async (reg: ConfraFireRegistration) => {
    const confirmed = await requestConfirm({
      title: 'Excluir inscrição CONFRA FIRE',
      message: `Remover a inscrição de "${reg.fullName}" (${reg.registrationCode})? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api.deleteConfraFireRegistration(reg.id, reg.fullName);
      notify(`Inscrição de ${reg.fullName} excluída.`, 'info');
    } catch {
      notify('Erro ao excluir inscrição.', 'error');
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Código',
      'Nome Completo',
      'Célula',
      'Telefone',
      'Data de Nascimento',
      'Idade',
      'Menor de 18',
      'Nome do Responsável',
      'Telefone do Responsável',
      'Status Contribuição',
      'Valor Pago (R$)',
      'Check-in',
      'Data Inscrição',
    ];
    const rows = registrations.map((r) => [
      r.registrationCode,
      `"${r.fullName.replace(/"/g, '""')}"`,
      `"${(r.cellName || '').replace(/"/g, '""')}"`,
      `"${r.phone}"`,
      formatConfraDateBR(r.birthDate),
      r.age,
      r.isMinor ? 'Sim' : 'Não',
      `"${(r.guardianName || '').replace(/"/g, '""')}"`,
      `"${r.guardianPhone || ''}"`,
      r.paymentStatus === 'paid' ? 'Contribuição Paga' : 'Contribuição Pendente',
      (Number(r.paidAmount) || 0).toFixed(2),
      r.checkedIn ? 'Presente' : 'Não',
      r.createdAt,
    ]);

    const csv =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `confra_fire_inscritos_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSendCashboxToGeneralFinance = async () => {
    if (!canAccessFinances) return;
    if (stats.cashboxTotal <= 0) {
      notify('O caixa do CONFRA FIRE está zerado. Confirme pagamentos com valor antes de lançar.', 'info');
      return;
    }

    const confirmed = await requestConfirm({
      title: 'Lançar Caixa CONFRA FIRE no Financeiro',
      message: `Lançar R$ ${stats.cashboxTotal.toFixed(2)} (${stats.paidCount} contribuição(ões) paga(s)) como ENTRADA no Livro Financeiro Geral?`,
      confirmLabel: 'Lançar Entrada',
      danger: false,
    });
    if (!confirmed) return;

    try {
      setSendingToFinance(true);
      await createFinancialTransaction({
        type: 'entrada',
        title: 'Caixa Evento: CONFRA FIRE',
        amount: Number(stats.cashboxTotal.toFixed(2)),
        date: new Date().toISOString().split('T')[0],
        category: 'eventos_especiais',
        description: `Contribuições confirmadas via Pix (${settings.pixKey}) no formulário CONFRA FIRE (${stats.paidCount} pago(s)).`,
        counterparty: 'Inscrições CONFRA FIRE',
        paymentMethod: 'pix',
        status: 'confirmado',
      });
      notify(`R$ ${stats.cashboxTotal.toFixed(2)} lançado no Financeiro Geral!`, 'success');
    } catch {
      notify('Erro ao lançar no Financeiro Geral.', 'error');
    } finally {
      setSendingToFinance(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. CONFRA FIRE Header & Public Link Controls */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-neutral-100">
                  CONFRA FIRE — Inscrições &amp; Caixa
                </h2>
                <span className={`text-xs font-semibold ${STATUS_META[settings.status].textClass}`}>
                  · {STATUS_META[settings.status].label}
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Dia 12/12, Sábado às 15h · Pix:{' '}
                <span className="font-mono text-cyan-400">{settings.pixKey}</span> · WhatsApp:{' '}
                <span className="text-emerald-400">{settings.leaderName}</span>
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
                  settings.status === 'aberto'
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
                  settings.status === 'pausado'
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
                  settings.status === 'encerrado'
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
              onClick={() => setConfigOpen((p) => !p)}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>Configurar Valor / Pix</span>
            </button>
          </div>
        </div>

        {/* Shareable Link Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-3 bg-neutral-950 border border-neutral-800 rounded-xl">
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
              Link Público do Formulário CONFRA FIRE (sem login)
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
              onClick={handleCopyPublicLink}
              className="px-3.5 min-h-[38px] bg-orange-500 hover:bg-orange-400 text-neutral-950 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copiado!' : 'Copiar Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.hash = '#confrafire';
              }}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-cyan-400" />
              <span>Abrir Formulário</span>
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

        {/* Expandable Settings Form */}
        {configOpen && (
          <form
            onSubmit={handleSaveConfig}
            className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                Valor Sugerido p/ Caixa (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={draftContribution}
                onChange={(e) => setDraftContribution(e.target.value)}
                className="w-full min-h-[40px] px-3 bg-neutral-900 border border-neutral-700 rounded-xl text-xs font-mono text-neutral-100 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                Chave Pix
              </label>
              <input
                type="text"
                value={draftPixKey}
                onChange={(e) => setDraftPixKey(e.target.value)}
                className="w-full min-h-[40px] px-3 bg-neutral-900 border border-neutral-700 rounded-xl text-xs font-mono text-neutral-100 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                Data do Evento (opcional)
              </label>
              <input
                type="date"
                value={draftEventDate}
                onChange={(e) => setDraftEventDate(e.target.value)}
                className="w-full min-h-[40px] px-3 bg-neutral-900 border border-neutral-700 rounded-xl text-xs font-mono text-neutral-100 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="flex gap-2">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                  Local (PDF)
                </label>
                <input
                  type="text"
                  value={draftEventLocation}
                  onChange={(e) => setDraftEventLocation(e.target.value)}
                  className="w-full min-h-[40px] px-3 bg-neutral-900 border border-neutral-700 rounded-xl text-xs text-neutral-100 focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                disabled={savingConfig}
                className="px-4 min-h-[40px] bg-cyan-400 hover:bg-cyan-300 text-neutral-950 font-bold text-xs rounded-xl cursor-pointer shrink-0"
              >
                {savingConfig ? '...' : 'Salvar'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 2. Metrics & Cashbox KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-neutral-800 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-neutral-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            <span>Total Inscritos</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-neutral-100 mt-1">
            {stats.total}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {stats.adults} maiores · {stats.minors} menores (&lt;18)
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-emerald-400 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5" />
            <span>Caixa Confirmado</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
            R$ {stats.cashboxTotal.toFixed(2)}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {stats.paidCount} contribuição(ões)
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Contribuição Paga</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
            {stats.paidCount}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {stats.total > 0 ? Math.round((stats.paidCount / stats.total) * 100) : 0}% do total
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-amber-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Contribuição Pendente</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
            {stats.pendingCount}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {stats.expectedIfConfigured > 0
              ? `Previsto: R$ ${stats.expectedIfConfigured.toFixed(2)}`
              : 'Aguardando confirmação'}
          </div>
        </div>

        <div className="p-4 bg-neutral-900 col-span-2 lg:col-span-1">
          <div className="text-xs text-cyan-400 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5" />
            <span>Check-in (Presentes)</span>
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-cyan-400 mt-1">
            {stats.checkedIn}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {stats.total > 0 ? Math.round((stats.checkedIn / stats.total) * 100) : 0}% presentes
          </div>
        </div>
      </div>

      {/* 3. Toolbar: Search, Filters, Quick Check-In, Exports */}
      <div className="p-3.5 bg-neutral-900 border border-neutral-800 rounded-2xl space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar nome, célula, telefone ou código..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 min-h-[38px] bg-neutral-950 border border-neutral-800 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <form onSubmit={handleQuickCodeCheckIn} className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder="Check-in rápido: código CF-..."
                value={quickCode}
                onChange={(e) => setQuickCode(e.target.value)}
                className="w-48 px-3 min-h-[38px] bg-neutral-950 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                className="px-3 min-h-[38px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
              >
                Check-in
              </button>
            </form>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-3.5 min-h-[38px] bg-cyan-400 hover:bg-cyan-300 text-neutral-950 text-xs font-extrabold rounded-xl flex items-center gap-1.5 cursor-pointer"
            >
              <ScanLine className="w-4 h-4 stroke-[2.4]" />
              <span>Abrir Leitor QR (Check-in)</span>
            </button>

            <button
              type="button"
              onClick={() => exportConfraFireAdminListPDF(registrations, settings)}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-rose-400" />
              <span>PDF Geral</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl border border-neutral-700 flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>CSV</span>
            </button>

            {canAccessFinances && (
              <button
                type="button"
                disabled={sendingToFinance || stats.cashboxTotal <= 0}
                onClick={handleSendCashboxToGeneralFinance}
                className="px-3 min-h-[38px] bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>{sendingToFinance ? 'Lançando...' : 'Lançar no Caixa Geral'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: `Todos (${stats.total})` },
            { id: 'pending', label: `Pendentes (${stats.pendingCount})` },
            { id: 'paid', label: `Pagos (${stats.paidCount})` },
            { id: 'minor', label: `Menores < 18 (${stats.minors})` },
            { id: 'checked_in', label: `Presentes (${stats.checkedIn})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterMode(tab.id as any)}
              className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                filterMode === tab.id
                  ? 'bg-cyan-400 text-neutral-950 font-bold'
                  : 'bg-neutral-950 text-neutral-300 border border-neutral-800 hover:border-neutral-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Registrations List */}
      {loading ? (
        <div className="p-10 text-center bg-neutral-900 border border-neutral-800 rounded-2xl text-xs text-neutral-400">
          Carregando inscritos do CONFRA FIRE...
        </div>
      ) : filteredRegistrations.length === 0 ? (
        <div className="p-10 text-center bg-neutral-900 border border-neutral-800 rounded-2xl space-y-2">
          <Users className="w-10 h-10 text-neutral-600 mx-auto" />
          <div className="text-sm font-semibold text-neutral-300">
            Nenhuma inscrição encontrada
          </div>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            Compartilhe o link público do CONFRA FIRE acima para receber inscrições dos jovens automaticamente aqui.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden divide-y divide-neutral-800">
            {filteredRegistrations.map((r) => {
              const isPaid = r.paymentStatus === 'paid';
              return (
                <div key={r.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-neutral-100 truncate">
                        {r.fullName}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-amber-400 mt-0.5">
                        {r.registrationCode} · {r.phone}
                      </div>
                      {r.cellName && (
                        <div className="text-[11px] text-cyan-300 font-medium mt-0.5">
                          Célula: {r.cellName}
                        </div>
                      )}
                      <div className="text-[11px] text-neutral-400 mt-0.5 font-mono tabular-nums">
                        Nasc: {formatConfraDateBR(r.birthDate)} · {r.age} anos
                        {r.isMinor ? ' (Menor de 18)' : ''}
                      </div>
                      {r.isMinor && (
                        <div className="text-[11px] text-amber-300 mt-1">
                          Resp: {r.guardianName} · {r.guardianPhone}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={processingId === r.id}
                      onClick={() => handleToggleCheckIn(r)}
                      className={`px-2.5 min-h-[34px] rounded-xl text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer ${
                        r.checkedIn
                          ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                          : 'bg-neutral-800 text-neutral-300'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{r.checkedIn ? 'Presente' : 'Check-in'}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      {isPaid ? (
                        <span className="text-xs font-bold text-emerald-400">
                          Contribuição Paga
                          {r.paidAmount > 0 ? ` · R$ ${r.paidAmount.toFixed(2)}` : ''}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-amber-400">
                          Contribuição Pendente
                        </span>
                      )}
                      {r.checkedIn && r.checkInAt && (
                        <div className="text-[11px] font-mono tabular-nums text-cyan-300 mt-0.5">
                          Chegou às{' '}
                          {new Date(r.checkInAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {!isPaid ? (
                        <button
                          type="button"
                          disabled={processingId === r.id}
                          onClick={() => openConfirmPayment(r)}
                          className="px-3 min-h-[34px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer"
                        >
                          Confirmar Pagou
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={processingId === r.id}
                          onClick={() => handleRevertPayment(r)}
                          className="px-2.5 min-h-[34px] bg-neutral-800 text-neutral-300 text-xs font-medium rounded-xl cursor-pointer"
                        >
                          Reverter
                        </button>
                      )}

                      {(() => {
                        const waReceiptUrl = buildConfraWhatsAppReceiptUrl(r, settings);
                        return waReceiptUrl ? (
                          <a
                            href={waReceiptUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 min-h-[34px] bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-bold rounded-xl flex items-center gap-1"
                            title="Enviar comprovante com QR no WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp QR</span>
                          </a>
                        ) : null;
                      })()}

                      <button
                        type="button"
                        onClick={() => handleOpenPersonQr(r)}
                        className="p-2 min-h-[34px] min-w-[34px] bg-neutral-800 text-cyan-400 rounded-xl cursor-pointer"
                        title="Ver QR Code individual"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => exportConfraFireReceiptPDF(r, settings)}
                        className="p-2 min-h-[34px] min-w-[34px] bg-neutral-800 text-amber-400 rounded-xl cursor-pointer"
                        title="Baixar PDF do inscrito"
                      >
                        <Download className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteRegistration(r)}
                        className="p-2 min-h-[34px] min-w-[34px] bg-neutral-800 text-neutral-400 hover:text-rose-400 rounded-xl cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto bg-neutral-900 border border-neutral-800 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-950/80 border-b border-neutral-800 font-semibold text-neutral-400">
                <tr>
                  <th className="p-3.5">Check-in</th>
                  <th className="p-3.5">Inscrito</th>
                  <th className="p-3.5">Célula</th>
                  <th className="p-3.5">Telefone</th>
                  <th className="p-3.5">Nascimento / Idade</th>
                  <th className="p-3.5">Responsável (&lt;18)</th>
                  <th className="p-3.5">Contribuição</th>
                  <th className="p-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {filteredRegistrations.map((r) => {
                  const isPaid = r.paymentStatus === 'paid';
                  const waDigits = r.phone.replace(/\D/g, '');
                  const respWaDigits = (r.guardianPhone || '').replace(/\D/g, '');

                  return (
                    <tr key={r.id} className="hover:bg-neutral-800/30 transition-colors">
                      <td className="p-3.5">
                        <button
                          type="button"
                          disabled={processingId === r.id}
                          onClick={() => handleToggleCheckIn(r)}
                          className={`px-2.5 min-h-[34px] rounded-lg flex items-center gap-1.5 font-semibold cursor-pointer ${
                            r.checkedIn
                              ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                              : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-400'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{r.checkedIn ? 'Presente' : 'Check-in'}</span>
                        </button>
                        {r.checkedIn && r.checkInAt && (
                          <div className="text-[10px] font-mono tabular-nums text-cyan-400/80 mt-1">
                            {new Date(r.checkInAt).toLocaleTimeString('pt-BR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        )}
                      </td>

                      <td className="p-3.5">
                        <div className="font-semibold text-neutral-100">{r.fullName}</div>
                        <div className="text-[11px] font-mono tabular-nums text-amber-400">
                          {r.registrationCode}
                        </div>
                      </td>

                      <td className="p-3.5 text-cyan-300 font-medium">
                        {r.cellName || <span className="text-neutral-500">—</span>}
                      </td>

                      <td className="p-3.5">
                        <div className="font-mono tabular-nums text-neutral-200">{r.phone}</div>
                        {(() => {
                          const waReceiptUrl = buildConfraWhatsAppReceiptUrl(r, settings);
                          return waReceiptUrl ? (
                            <a
                              href={waReceiptUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-emerald-400 hover:underline inline-flex items-center gap-1 mt-0.5 font-semibold"
                              title="Enviar comprovante com QR Code via WhatsApp"
                            >
                              <MessageCircle className="w-3 h-3" />
                              Enviar QR (wa.me)
                            </a>
                          ) : null;
                        })()}
                      </td>

                      <td className="p-3.5 font-mono tabular-nums">
                        <div className="text-neutral-200">{formatConfraDateBR(r.birthDate)}</div>
                        <div
                          className={`text-[11px] font-semibold ${
                            r.isMinor ? 'text-amber-400' : 'text-neutral-400'
                          }`}
                        >
                          {r.age} anos{r.isMinor ? ' · Menor' : ''}
                        </div>
                      </td>

                      <td className="p-3.5">
                        {r.isMinor ? (
                          <div>
                            <div className="text-amber-300 font-medium">
                              {r.guardianName || 'Não informado'}
                            </div>
                            {respWaDigits && (
                              <a
                                href={`https://wa.me/${
                                  respWaDigits.startsWith('55') ? respWaDigits : `55${respWaDigits}`
                                }`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] font-mono text-emerald-400 hover:underline"
                              >
                                {r.guardianPhone}
                              </a>
                            )}
                          </div>
                        ) : (
                          <span className="text-neutral-500">Maior de 18</span>
                        )}
                      </td>

                      <td className="p-3.5">
                        {isPaid ? (
                          <div>
                            <div className="font-bold text-emerald-400">Contribuição Paga</div>
                            {r.paidAmount > 0 && (
                              <div className="text-[11px] font-mono tabular-nums text-neutral-300">
                                R$ {r.paidAmount.toFixed(2)}
                              </div>
                            )}
                            {r.confirmedByAdminName && (
                              <div className="text-[10px] text-neutral-500">
                                por {r.confirmedByAdminName}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="font-semibold text-amber-400">
                            Contribuição Pendente
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {!isPaid ? (
                            <button
                              type="button"
                              disabled={processingId === r.id}
                              onClick={() => openConfirmPayment(r)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Confirmar Pagou</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={processingId === r.id}
                              onClick={() => handleRevertPayment(r)}
                              className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer"
                              title="Marcar novamente como Pendente"
                            >
                              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                              <span>Pendente</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenPersonQr(r)}
                            className="p-1.5 hover:bg-neutral-800 text-cyan-400 hover:text-cyan-300 rounded-lg transition-colors cursor-pointer"
                            title="Ver QR Code & Enviar no WhatsApp"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => exportConfraFireReceiptPDF(r, settings)}
                            className="p-1.5 hover:bg-neutral-800 text-neutral-400 hover:text-amber-400 rounded-lg transition-colors cursor-pointer"
                            title="Baixar PDF do comprovante"
                          >
                            <Download className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteRegistration(r)}
                            className="p-1.5 hover:bg-neutral-800 text-neutral-400 hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                            title="Excluir inscrição"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Modal: Confirm Payment & Cashbox Amount */}
      {confirmingReg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-700 rounded-2xl overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between p-4 border-b border-neutral-800">
              <h3 className="font-bold text-neutral-100 text-sm flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-400" />
                <span>Confirmar Contribuição Paga</span>
              </h3>
              <button
                type="button"
                onClick={() => setConfirmingReg(null)}
                className="text-neutral-400 hover:text-neutral-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPaymentSubmit} className="p-5 space-y-4">
              <div className="text-xs text-neutral-300 space-y-1">
                <div>
                  Inscrito: <strong className="text-white">{confirmingReg.fullName}</strong>
                </div>
                <div className="font-mono text-amber-400">{confirmingReg.registrationCode}</div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-neutral-300 uppercase mb-1">
                  Valor da Contribuição p/ o Caixa (R$)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-neutral-400">
                    R$
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={confirmAmountStr}
                    onChange={(e) => setConfirmAmountStr(e.target.value)}
                    placeholder="0.00"
                    className="w-full min-h-[44px] pl-9 pr-3 bg-neutral-950 border border-neutral-700 rounded-xl text-sm font-mono font-bold text-emerald-400 focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <p className="text-[11px] text-neutral-400 mt-1">
                  Deixe 0 se não quiser somar valor ou informe o valor exato recebido no Pix para contabilizar no caixa.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmingReg(null)}
                  className="px-4 min-h-[40px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={processingId === confirmingReg.id}
                  className="px-4 min-h-[40px] bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Confirmar Pagamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: QR Code of the Public Form Link */}
      {qrModalOpen && qrDataUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-5 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-neutral-100">
                QR Code — Formulário CONFRA FIRE
              </h3>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-white rounded-2xl inline-block">
              <img src={qrDataUrl} alt="QR Code CONFRA FIRE" className="w-56 h-56 mx-auto" />
            </div>

            <p className="text-xs text-neutral-400 break-all font-mono">{publicLink}</p>

            <a
              href={qrDataUrl}
              download="qrcode_formulario_confra_fire.png"
              className="w-full min-h-[42px] bg-orange-500 hover:bg-orange-400 text-neutral-950 font-bold text-xs rounded-xl flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Imagem QR Code</span>
            </a>
          </div>
        </div>
      )}

      {/* Modal: Individual Participant QR Code + Send via WhatsApp (wa.me) */}
      {personQrReg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl p-5 text-center space-y-4">
            <div className="flex items-start justify-between gap-2 text-left">
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-neutral-100 truncate">
                  {personQrReg.fullName}
                </h3>
                <div className="text-xs font-mono tabular-nums text-amber-400">
                  {personQrReg.registrationCode} · {personQrReg.phone}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPersonQrReg(null)}
                className="text-neutral-400 hover:text-neutral-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-white rounded-2xl inline-block">
              {personQrDataUrl ? (
                <img
                  src={personQrDataUrl}
                  alt={`QR Code ${personQrReg.fullName}`}
                  className="w-52 h-52 mx-auto"
                />
              ) : (
                <div className="w-52 h-52 flex items-center justify-center text-xs text-neutral-500">
                  Gerando QR...
                </div>
              )}
            </div>

            <div className="space-y-2">
              {(() => {
                const waUrl = buildConfraWhatsAppReceiptUrl(personQrReg, settings);
                return waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full min-h-[44px] px-4 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-extrabold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Enviar Comprovante c/ QR no WhatsApp</span>
                  </a>
                ) : null;
              })()}

              <div className="grid grid-cols-2 gap-2">
                {personQrDataUrl && (
                  <a
                    href={personQrDataUrl}
                    download={`qrcode_${personQrReg.registrationCode}.png`}
                    className="min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Baixar QR PNG</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => exportConfraFireReceiptPDF(personQrReg, settings)}
                  className="min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-100 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-400" />
                  <span>Baixar PDF</span>
                </button>
              </div>

              {personQrDataUrl && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleShareQrImage(personQrReg, personQrDataUrl)}
                    className="min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Compartilhar QR</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      const link = buildConfraVoucherUrl(personQrReg.registrationCode);
                      const ok = await copyTextSafely(link);
                      if (ok) {
                        setCopiedVoucherLink(true);
                        window.setTimeout(() => setCopiedVoucherLink(false), 2500);
                      }
                    }}
                    className="min-h-[40px] px-3 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedVoucherLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Link Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Copiar Link QR</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live QR Code Scanner Modal for CONFRA FIRE Check-In */}
      <ConfraQrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        registrations={registrations}
        settings={settings}
        onConfirmPaymentRequest={(reg) => {
          setScannerOpen(false);
          openConfirmPayment(reg);
        }}
      />
    </div>
  );
};
