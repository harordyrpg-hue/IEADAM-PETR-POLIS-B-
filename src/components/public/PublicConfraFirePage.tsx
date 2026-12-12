import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Lock,
  Clock,
  MessageCircle,
  Phone,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import QRCode from 'qrcode';
import { ConfraFireRegistration, ConfraFireSettings } from '../../types.js';
import { api } from '../../services/api.js';
import { copyTextSafely } from '../../utils/publicUrl.js';
import {
  exportConfraFireReceiptPDF,
  formatConfraDateBR,
} from '../../utils/confraFirePdf.js';
import {
  ConfraFirePixelBackdrop,
  PixelEmojiSmiley,
  PixelFlame,
  PixelGamepad,
  PixelPoolStrip,
  PixelSunglasses,
  PixelTrophy,
} from './ConfraFirePixelArt.js';

const SESSION_KEY = 'confra_fire_last_registration_id';

const CONFRA_CELL_OPTIONS = [
  'Noivas de Cristo',
  'Reformadores',
  'Filhas do Rei',
  'Conectados com a Palavra',
] as const;

const CONFRA_SCHEDULE_LABEL = 'Confra FIRE · Dia 12/12, Sábado às 15h';

function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function calculateAgeFromBirthDate(birthDateStr: string): number | null {
  if (!birthDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) return null;
  const [y, m, d] = birthDateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  if (age < 0 || age > 120) return null;
  return age;
}

function getVoucherCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const direct =
      params.get('codigo') || params.get('code') || params.get('id');
    if (direct && direct.trim()) return direct.trim();

    const confraParam = params.get('confrafire');
    if (
      confraParam &&
      confraParam !== 'inscricao' &&
      confraParam !== 'comprovante' &&
      confraParam.toUpperCase().startsWith('CF-')
    ) {
      return confraParam.trim();
    }

    const hash = window.location.hash || '';
    const qIdx = hash.indexOf('?');
    if (qIdx >= 0) {
      const hParams = new URLSearchParams(hash.slice(qIdx));
      const hCode = hParams.get('codigo') || hParams.get('code') || hParams.get('id');
      if (hCode && hCode.trim()) return hCode.trim();
    }
  } catch {}
  return null;
}

export const PublicConfraFirePage: React.FC = () => {
  const [settings, setSettings] = useState<ConfraFireSettings>(() =>
    api.getDefaultConfraFireSettings()
  );
  const [loading, setLoading] = useState(true);
  const [voucherCodeFromUrl] = useState<string | null>(() => getVoucherCodeFromUrl());
  const [voucherNotFound, setVoucherNotFound] = useState(false);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [cellName, setCellName] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<ConfraFireRegistration | null>(null);
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
  const [pixCopied, setPixCopied] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Load settings & restore active confirmation session or URL voucher
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 2500);

    api
      .getConfraFireSettings()
      .then((res) => {
        if (active) {
          setSettings(res);
          if (!voucherCodeFromUrl) setLoading(false);
        }
      })
      .catch(() => {
        if (active && !voucherCodeFromUrl) setLoading(false);
      });

    const unsubSettings = api.subscribeConfraFireSettings((live) => {
      if (active) {
        setSettings(live);
        if (!voucherCodeFromUrl) setLoading(false);
      }
    });

    if (voucherCodeFromUrl) {
      api
        .getConfraFireRegistrationByCode(voucherCodeFromUrl)
        .then((found) => {
          if (!active) return;
          if (found) {
            setSubmittedRecord(found);
            setVoucherNotFound(false);
            try {
              sessionStorage.setItem(SESSION_KEY, found.id);
            } catch {}
          } else {
            setVoucherNotFound(true);
          }
          setLoading(false);
        })
        .catch(() => {
          if (active) {
            setVoucherNotFound(true);
            setLoading(false);
          }
        });
    } else {
      try {
        const savedId = sessionStorage.getItem(SESSION_KEY);
        if (savedId) {
          setSubmittedRecord((prev) =>
            prev || ({ id: savedId, registrationCode: savedId } as ConfraFireRegistration)
          );
        }
      } catch {}
    }

    return () => {
      active = false;
      window.clearTimeout(timer);
      unsubSettings();
    };
  }, [voucherCodeFromUrl]);

  // Keep live registration synced silently (payment status + entrance check-in status)
  const activeRegId = submittedRecord?.id || voucherCodeFromUrl;
  useEffect(() => {
    if (!activeRegId) return;
    const unsub = api.subscribeSingleConfraFireRegistration(activeRegId, (liveReg) => {
      if (liveReg) {
        setSubmittedRecord(liveReg);
        setVoucherNotFound(false);
        setLoading(false);
      }
    });
    return () => unsub();
  }, [activeRegId]);

  // Generate QR Code preview whenever submittedRecord is ready
  useEffect(() => {
    if (!submittedRecord?.fullName) {
      setQrCodeUrl(null);
      return;
    }
    const payload =
      submittedRecord.qrCodeData ||
      JSON.stringify({
        codigo: submittedRecord.registrationCode,
        evento: 'CONFRA FIRE',
        nome: submittedRecord.fullName,
      });

    QRCode.toDataURL(payload, {
      width: 320,
      margin: 1.5,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setQrCodeUrl)
      .catch(() => setQrCodeUrl(null));
  }, [submittedRecord]);

  const computedAge = useMemo(() => calculateAgeFromBirthDate(birthDate), [birthDate]);
  const isMinor = computedAge !== null && computedAge < 18;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim()) {
      setFormError('Digite seu Nome Completo para continuar.');
      return;
    }
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      setFormError('Informe um número de telefone / WhatsApp válido com DDD.');
      return;
    }
    if (!birthDate || computedAge === null) {
      setFormError('Selecione uma Data de Nascimento válida.');
      return;
    }
    if (!cellName.trim()) {
      setFormError('Selecione a sua célula para continuar.');
      return;
    }
    if (isMinor) {
      if (!guardianName.trim()) {
        setFormError('Para menores de 18 anos, informe o Nome do Responsável.');
        return;
      }
      if (guardianPhone.replace(/\D/g, '').length < 10) {
        setFormError('Informe um telefone válido do Responsável com DDD.');
        return;
      }
    }

    try {
      setSubmitting(true);
      const created = await api.submitConfraFireRegistration({
        fullName,
        phone,
        birthDate,
        age: computedAge,
        cellName,
        isMinor,
        guardianName: isMinor ? guardianName : '',
        guardianPhone: isMinor ? guardianPhone : '',
      });
      setSubmittedRecord(created);
      try {
        sessionStorage.setItem(SESSION_KEY, created.id);
      } catch {}
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        window.scrollTo(0, 0);
      }
    } catch (err: any) {
      setFormError(err?.message || 'Não foi possível finalizar sua inscrição. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPix = async () => {
    const pix = settings.pixKey || 'fireegeracao@gmail.com';
    const copied = await copyTextSafely(pix);
    if (copied) {
      setPixCopied(true);
      window.setTimeout(() => setPixCopied(false), 3500);
    }
  };

  const handleDownloadPdf = async () => {
    if (!submittedRecord?.fullName) return;
    try {
      setDownloadingPdf(true);
      await exportConfraFireReceiptPDF(submittedRecord, settings);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleNewRegistration = () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
    setSubmittedRecord(null);
    setQrCodeUrl(null);
    setFullName('');
    setPhone('');
    setBirthDate('');
    setCellName('');
    setGuardianName('');
    setGuardianPhone('');
    setFormError(null);
    setPixCopied(false);
  };

  // ==========================================
  // 0. LOADING
  // ==========================================
  if (loading) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#ECFEFF] via-[#F0F9FF] to-[#E0F2FE] flex flex-col items-center justify-center p-6 text-slate-800">
        <div className="animate-confra-bob mb-4">
          <PixelFlame className="w-12 h-14" />
        </div>
        <p className="font-pixel text-sm text-orange-600 tracking-wider">CARREGANDO CONFRA FIRE...</p>
      </div>
    );
  }

  // ==========================================
  // 1. PAUSED / CLOSED STATES
  // ==========================================
  if (!submittedRecord && (settings.status === 'pausado' || settings.status === 'encerrado')) {
    const isPaused = settings.status === 'pausado';
    return (
      <div className="relative min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#ECFEFF] via-[#F0F9FF] to-[#E0F2FE] text-slate-900 py-8 px-4 flex items-center justify-center overflow-x-hidden">
        <ConfraFirePixelBackdrop />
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
              {isPaused ? 'INSCRIÇÕES PAUSADAS' : 'INSCRIÇÕES ENCERRADAS'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isPaused ? settings.pausedMessage : settings.closedMessage}
            </p>
          </div>
          <PixelPoolStrip className="w-full h-7" />
        </div>
      </div>
    );
  }

  // ==========================================
  // 2. CONFIRMATION SCREEN (BRIGHT PIXEL YOUTH STYLE)
  // ==========================================
  if (submittedRecord && submittedRecord.fullName) {
    const pixKey = settings.pixKey || 'fireegeracao@gmail.com';
    const waDigits = (settings.whatsappNumber || '559294472324').replace(/\D/g, '');
    const waLeader = settings.leaderName || 'Líder Rayssa';
    const waText = encodeURIComponent(
      `Olá ${waLeader}! Fiz minha inscrição no evento CONFRA FIRE.\nNome: ${submittedRecord.fullName}\nCódigo: ${submittedRecord.registrationCode}\nSegue o comprovante da minha contribuição!`
    );
    const waHref = `https://wa.me/${waDigits}?text=${waText}`;

    return (
      <div className="relative min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#ECFEFF] via-[#F0F9FF] to-[#E0F2FE] text-slate-900 pt-5 pb-[max(3rem,env(safe-area-inset-bottom))] sm:py-10 px-4 flex flex-col items-center justify-center overflow-x-hidden">
        <ConfraFirePixelBackdrop />

        <div className="relative z-10 w-full max-w-xl bg-white border-2 border-cyan-600 rounded-2xl shadow-[6px_6px_0px_0px_#FF6B1A] overflow-hidden">
          {/* Animated Pixel Hero Header */}
          <div className="bg-gradient-to-br from-[#FFF7ED] via-[#ECFEFF] to-[#E0F2FE] px-5 sm:px-7 pt-6 pb-5 border-b-2 border-cyan-200 text-center">
            <div className="flex items-center justify-center gap-4 mb-3">
              <div className="animate-confra-bob">
                <PixelGamepad className="w-10 h-7" />
              </div>
              <div className="animate-confra-float">
                <PixelTrophy className="w-12 h-12" />
              </div>
              <div className="animate-confra-bob" style={{ animationDelay: '0.5s' }}>
                <PixelSunglasses className="w-12 h-6" />
              </div>
            </div>

            <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 mb-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Cadastro confirmado</span>
            </div>

            <h1 className="font-pixel text-xl sm:text-2xl text-slate-900 leading-snug text-balance">
              Você está inscrito no evento CONFRA FIRE
            </h1>

            <p className="text-sm text-cyan-800 mt-1.5 font-bold">
              {submittedRecord.fullName}
            </p>

            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs font-bold text-orange-600">
              <span>{CONFRA_SCHEDULE_LABEL}</span>
              {settings.eventLocation && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-600 font-semibold">{settings.eventLocation}</span>
                </>
              )}
            </div>
          </div>

          {/* Pixel Pool Divider */}
          <div className="animate-confra-pool overflow-hidden">
            <PixelPoolStrip className="w-full h-6" />
          </div>

          <div className="p-5 sm:p-7 space-y-5">
            {/* Registration Summary & QR Code */}
            <div className="bg-sky-50/80 border-2 border-cyan-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4">
              {qrCodeUrl && (
                <div className="p-2.5 bg-white rounded-xl shrink-0 border-2 border-cyan-500 shadow-sm">
                  <img
                    src={qrCodeUrl}
                    alt={`QR Code ${submittedRecord.registrationCode}`}
                    className="w-32 h-32 object-contain"
                  />
                </div>
              )}

              <div className="flex-1 min-w-0 w-full space-y-1.5 text-center sm:text-left">
                <div className="text-[11px] font-bold text-cyan-700 uppercase tracking-wider">
                  Código do Inscrito
                </div>
                <div className="font-pixel text-lg text-orange-600 tracking-wide">
                  {submittedRecord.registrationCode}
                </div>
                <div className="text-xs text-slate-700 space-y-1 pt-1">
                  <div>
                    <span className="text-slate-500">Evento:</span>{' '}
                    <strong className="text-slate-900">{CONFRA_SCHEDULE_LABEL}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Telefone:</span>{' '}
                    <span className="font-mono-numbers font-medium">{submittedRecord.phone}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Nascimento:</span>{' '}
                    <span className="font-mono-numbers font-medium">
                      {formatConfraDateBR(submittedRecord.birthDate)}
                    </span>{' '}
                    · <strong>{submittedRecord.age} anos</strong>
                  </div>
                  {submittedRecord.cellName && (
                    <div>
                      <span className="text-slate-500">Célula:</span>{' '}
                      <strong className="text-cyan-800">{submittedRecord.cellName}</strong>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500">Contribuição:</span>{' '}
                    <strong
                      className={
                        submittedRecord.paymentStatus === 'paid'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }
                    >
                      {submittedRecord.paymentStatus === 'paid'
                        ? 'Paga ✓'
                        : 'Pendente'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Entrada (Check-in):</span>{' '}
                    <strong
                      className={
                        submittedRecord.checkedIn ? 'text-cyan-700' : 'text-slate-700'
                      }
                    >
                      {submittedRecord.checkedIn ? 'Presença Confirmada ✓' : 'Apresente o QR na entrada'}
                    </strong>
                  </div>
                  {submittedRecord.isMinor && submittedRecord.guardianName && (
                    <div className="text-amber-800 font-medium">
                      <span className="text-slate-500 font-normal">Responsável:</span>{' '}
                      {submittedRecord.guardianName} ({submittedRecord.guardianPhone})
                    </div>
                  )}
                </div>
              </div>
            </div>

            {voucherNotFound && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-800">
                Comprovante não localizado.
              </div>
            )}

            {/* 1. Download PDF & QR Image Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                className="w-full min-h-[48px] py-3 px-4 bg-[#FF6B1A] hover:bg-[#ff7f38] text-slate-950 font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-[4px_4px_0px_0px_#0891B2] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {downloadingPdf ? 'Gerando PDF...' : 'Baixar PDF Comprovante'}
                </span>
              </button>

              {qrCodeUrl && (
                <a
                  href={qrCodeUrl}
                  download={`qrcode_${submittedRecord.registrationCode}.png`}
                  className="w-full min-h-[48px] py-3 px-4 bg-white hover:bg-sky-50 border-2 border-cyan-600 text-cyan-900 font-bold rounded-xl text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  <span>Salvar Imagem QR</span>
                </a>
              )}
            </div>

            {/* 2. Pix Contribution Section */}
            <div className="bg-cyan-50/70 border-2 border-cyan-300 rounded-xl p-4 sm:p-5 space-y-3 text-center">
              <div className="flex items-center justify-center gap-2">
                <PixelFlame className="w-5 h-6" />
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Envie sua contribuição para o Pix abaixo
                </h2>
              </div>

              <div className="py-2.5 px-3 bg-white border-2 border-cyan-300 rounded-lg font-mono text-sm sm:text-base font-bold text-cyan-800 break-all select-all">
                {pixKey}
              </div>

              <button
                type="button"
                onClick={handleCopyPix}
                className={`w-full min-h-[46px] py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  pixCopied
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                }`}
              >
                {pixCopied ? (
                  <>
                    <Check className="w-4 h-4 stroke-[2.5]" />
                    <span>Pix Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 stroke-[2.5]" />
                    <span>Copiar Pix</span>
                  </>
                )}
              </button>
            </div>

            {/* 3. WhatsApp Proof Button */}
            <div className="space-y-2">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] py-3 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-sm flex items-center justify-center gap-2 shadow-[4px_4px_0px_0px_#047857] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all"
              >
                <MessageCircle className="w-4 h-4 stroke-[2.5]" />
                <span>Enviar Comprovante no WhatsApp</span>
              </a>
              <div className="text-center text-xs text-slate-600 font-medium">
                {waLeader} ·{' '}
                <span className="font-mono-numbers">+55 92 9447-2324</span>
              </div>
            </div>

            {/* Footer & New Registration */}
            <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <span>CONFRA FIRE · IEADAM Petrópolis B</span>
              <button
                type="button"
                onClick={handleNewRegistration}
                className="text-cyan-700 hover:text-cyan-900 font-semibold underline cursor-pointer min-h-[40px] px-2"
              >
                Fazer nova inscrição
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // 3. PUBLIC REGISTRATION FORM (BRIGHT GAMER & POOL PIXEL STYLE)
  // ==========================================
  return (
    <div className="relative min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#ECFEFF] via-[#F0F9FF] to-[#E0F2FE] text-slate-900 pt-5 pb-[max(3rem,env(safe-area-inset-bottom))] sm:py-10 px-4 flex flex-col items-center justify-center overflow-x-hidden">
      <ConfraFirePixelBackdrop />

      <div className="relative z-10 w-full max-w-xl bg-white border-2 border-cyan-600 rounded-2xl shadow-[6px_6px_0px_0px_#FF6B1A] overflow-hidden">
        {/* Animated Pixel Youth Header */}
        <div className="bg-gradient-to-br from-[#FFF7ED] via-[#ECFEFF] to-[#E0F2FE] px-5 sm:px-7 pt-6 pb-5 border-b-2 border-cyan-200">
          {/* Pixel Icon Arcade Row */}
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="animate-confra-float">
                <PixelFlame className="w-8 h-9" />
              </div>
              <div className="animate-confra-bob">
                <PixelSunglasses className="w-11 h-5" />
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="animate-confra-bob" style={{ animationDelay: '0.4s' }}>
                <PixelGamepad className="w-10 h-7" />
              </div>
              <div className="animate-confra-float" style={{ animationDelay: '0.7s' }}>
                <PixelEmojiSmiley className="w-8 h-8" />
              </div>
            </div>
          </div>

          <div className="text-xs font-bold text-cyan-700 tracking-wide mb-1">
            IEADAM Petrópolis B · Inscrição Oficial
          </div>
          <h1 className="font-pixel text-2xl sm:text-3xl text-slate-900 tracking-wide leading-tight text-balance">
            CONFRA FIRE
          </h1>
          <p className="text-sm text-slate-700 mt-1.5 font-medium">
            {settings.subtitle || 'Confraternização de Jovens · Geração Fire'}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-bold text-orange-600">
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>{CONFRA_SCHEDULE_LABEL}</span>
            {settings.eventLocation && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-600 font-semibold">{settings.eventLocation}</span>
              </>
            )}
          </div>
        </div>

        {/* Pixel Swimming Pool Animated Edge */}
        <div className="animate-confra-pool overflow-hidden">
          <PixelPoolStrip className="w-full h-6" />
        </div>

        {/* Simple, Easy-to-Fill Form */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-4">
          <p className="text-xs font-semibold text-cyan-700">
            Todos os campos marcados com * são obrigatórios.
          </p>

          <div>
            <label
              htmlFor="confra-fullname"
              className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5"
            >
              Nome completo *
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-cyan-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="confra-fullname"
                type="text"
                required
                maxLength={180}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Digite seu nome completo"
                className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-cyan-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="confra-phone"
              className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5"
            >
              Número de Telefone *
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-cyan-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="confra-phone"
                type="tel"
                inputMode="tel"
                required
                maxLength={20}
                value={phone}
                onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                placeholder="(92) 99999-9999"
                className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm font-mono-numbers focus:bg-white focus:outline-none focus:border-cyan-500 transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-7">
              <label
                htmlFor="confra-birthdate"
                className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5"
              >
                Data de Nascimento *
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-cyan-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="confra-birthdate"
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full min-h-[46px] appearance-none pl-10 pr-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 text-base sm:text-sm font-mono-numbers focus:bg-white focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="confra-age"
                className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5"
              >
                Idade *
              </label>
              <input
                id="confra-age"
                type="text"
                readOnly
                required
                value={computedAge !== null ? `${computedAge} anos` : ''}
                placeholder="—"
                aria-live="polite"
                className={`w-full min-h-[46px] px-3.5 py-2.5 border-2 rounded-xl text-base sm:text-sm font-bold font-mono-numbers placeholder-slate-400 focus:outline-none ${
                  computedAge !== null
                    ? isMinor
                      ? 'bg-amber-50 border-amber-500 text-amber-800'
                      : 'bg-emerald-50 border-emerald-500 text-emerald-800'
                    : 'bg-slate-50 border-slate-300 text-slate-400 font-normal'
                }`}
              />
            </div>
          </div>

          {/* Mandatory Multiple-Choice Question: Cell */}
          <div>
            <span
              id="confra-cell-label"
              className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-2"
            >
              Qual sua célula? *
            </span>
            <div
              role="radiogroup"
              aria-labelledby="confra-cell-label"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              {CONFRA_CELL_OPTIONS.map((option) => {
                const isSelected = cellName === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setCellName(option)}
                    className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border-2 text-left text-sm font-semibold flex items-center gap-3 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-50 border-cyan-600 text-cyan-950 shadow-[2px_2px_0px_0px_#FF6B1A]'
                        : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-white hover:border-cyan-400'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        isSelected ? 'border-cyan-600 bg-cyan-600' : 'border-slate-400 bg-white'
                      }`}
                    >
                      {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <span className="leading-snug">{option}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conditional Fields if < 18 years old */}
          {isMinor && (
            <div className="p-4 bg-amber-50/90 border-2 border-amber-400 rounded-xl space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-800">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Menor de 18 anos — Preencha os dados do responsável</span>
              </div>

              <div>
                <label
                  htmlFor="confra-guardian-name"
                  className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5"
                >
                  Nome do responsável *
                </label>
                <div className="relative">
                  <Users className="w-4 h-4 text-amber-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="confra-guardian-name"
                    type="text"
                    required={isMinor}
                    maxLength={180}
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    placeholder="Nome completo do pai, mãe ou responsável"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-white border-2 border-amber-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm focus:outline-none focus:border-amber-500 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="confra-guardian-phone"
                  className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5"
                >
                  Número do telefone do responsável *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-amber-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="confra-guardian-phone"
                    type="tel"
                    inputMode="tel"
                    required={isMinor}
                    maxLength={20}
                    value={guardianPhone}
                    onChange={(e) => setGuardianPhone(formatPhoneBR(e.target.value))}
                    placeholder="(92) 99999-9999"
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-white border-2 border-amber-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm font-mono-numbers focus:outline-none focus:border-amber-500 transition-colors"
                  />
                </div>
              </div>
            </div>
          )}

          {formError && (
            <div className="p-3.5 bg-rose-50 border-2 border-rose-300 rounded-xl flex items-start justify-between gap-2 text-xs text-rose-800 font-medium">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
              <button
                type="button"
                onClick={() => setFormError(null)}
                className="text-rose-700 hover:text-rose-950 font-bold px-1 cursor-pointer"
                aria-label="Fechar aviso"
              >
                ×
              </button>
            </div>
          )}

          <div className="pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[50px] py-3.5 px-5 bg-[#FF6B1A] hover:bg-[#ff7f38] disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-pixel text-sm sm:text-base rounded-xl shadow-[4px_4px_0px_0px_#0891B2] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all cursor-pointer"
            >
              {submitting ? 'FINALIZANDO...' : 'FINALIZAR INSCRIÇÃO'}
            </button>
          </div>

          <div className="pt-3 border-t border-slate-200 text-center text-xs text-slate-500">
            CONFRA FIRE · IEADAM Petrópolis B
          </div>
        </form>
      </div>
    </div>
  );
};
