import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  Phone,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
import { MediaSurveyResponse, MediaSurveySettings } from '../../types.js';
import { api } from '../../services/api.js';
import {
  MediaSurveyAnimatedBackdrop,
  StudioAnimatedRibbon,
  StudioApertureIcon,
  StudioCameraIcon,
  StudioClapperIcon,
  StudioCreativeSparkIcon,
  StudioMicIcon,
} from './MediaSurveyVectorArt.js';
import { PixelPhotographerScene } from './PixelPhotographerScene.js';

const SESSION_KEY = 'ptb_media_survey_last_response_v1';

const DEFAULT_SURVEY_TITLE = 'Pesquisa para melhoria da equipe de mídia';
const DEFAULT_ORIENTATION_TEXT =
  'Esta pesquisa reúne perguntas rápidas para avaliarmos o trabalho do ministério e identificarmos oportunidades de evolução. Pedimos que você responda com sinceridade e compartilhe sugestões, críticas construtivas e novas ideias — cada contribuição é fundamental para fortalecermos e aprimorarmos ainda mais a equipe de mídia.';

function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function describePerformanceScore(score: number): string {
  if (score >= 9) return 'Excelente';
  if (score >= 7) return 'Muito bom';
  if (score >= 5) return 'Regular';
  if (score >= 3) return 'Precisa de atenção';
  return 'Crítico';
}

function describeImprovementScore(score: number): string {
  if (score >= 9) return 'Melhoria urgente';
  if (score >= 7) return 'Melhoria alta';
  if (score >= 5) return 'Melhoria moderada';
  if (score >= 3) return 'Ajustes pontuais';
  return 'Já está muito alinhada';
}

interface ScaleSelectorProps {
  id: string;
  value: number;
  onChange: (val: number) => void;
  minLabel: string;
  maxLabel: string;
  badgeLabel: string;
  accentColor: 'indigo' | 'amber';
}

const Scale1To10Selector: React.FC<ScaleSelectorProps> = ({
  id,
  value,
  onChange,
  minLabel,
  maxLabel,
  badgeLabel,
  accentColor,
}) => {
  const pct = ((value - 1) / 9) * 100;
  const activeBarColor = accentColor === 'indigo' ? '#4F46E5' : '#D97706';
  const trackColor = '#E2E8F0';

  return (
    <div className="bg-sky-50/60 border-2 border-indigo-200 rounded-xl p-3.5 sm:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">
          Arraste o botão ou toque na nota (1 a 10)
        </span>
        <div
          className={`inline-flex items-baseline gap-1.5 px-3 py-1 rounded-lg border-2 font-mono-numbers shrink-0 ${
            accentColor === 'indigo'
              ? 'bg-indigo-50 border-indigo-300 text-indigo-900'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          <span className="text-lg font-extrabold">{value}</span>
          <span className="text-xs font-semibold opacity-70">/ 10</span>
          <span className="text-[11px] font-sans font-bold ml-1">· {badgeLabel}</span>
        </div>
      </div>

      <div>
        <input
          id={id}
          type="range"
          min={1}
          max={10}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={`Nota de 1 a 10 selecionada: ${value}`}
          style={{
            background: `linear-gradient(to right, ${activeBarColor} 0%, ${activeBarColor} ${pct}%, ${trackColor} ${pct}%, ${trackColor} 100%)`,
          }}
          className="studio-range w-full h-3 rounded-full appearance-none cursor-pointer focus:outline-none"
        />
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 mt-1.5">
          <span>1 · {minLabel}</span>
          <span>10 · {maxLabel}</span>
        </div>
      </div>

      <div
        className="grid grid-cols-5 sm:grid-cols-10 gap-1.5"
        role="radiogroup"
        aria-labelledby={id}
      >
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
          const isSelected = value === num;
          return (
            <button
              key={num}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(num)}
              className={`min-h-[42px] rounded-xl border-2 font-mono-numbers text-sm font-bold transition-all cursor-pointer ${
                isSelected
                  ? accentColor === 'indigo'
                    ? 'bg-indigo-600 border-indigo-700 text-white shadow-[2px_2px_0px_0px_#F59E0B]'
                    : 'bg-amber-500 border-amber-600 text-slate-950 shadow-[2px_2px_0px_0px_#4F46E5]'
                  : 'bg-white border-slate-300 text-slate-700 hover:border-indigo-400 hover:bg-indigo-50/50'
              }`}
            >
              {num}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const PublicMediaSurveyPage: React.FC = () => {
  const [settings, setSettings] = useState<MediaSurveySettings>(() =>
    api.getDefaultMediaSurveySettings()
  );
  const [loading, setLoading] = useState(true);

  // 0 = Boas-vindas, 1 = Identificação, 2 = Perguntas (1 a 7), 3 = Agradecimento
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);

  // Identification
  const [respondentName, setRespondentName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');

  // Questions 1 to 7
  const [performanceScore, setPerformanceScore] = useState<number>(8);
  const [improvementNeedScore, setImprovementNeedScore] = useState<number>(5);
  const [likedWork, setLikedWork] = useState('');
  const [suggestedActivities, setSuggestedActivities] = useState('');
  const [whatToAdd, setWhatToAdd] = useState('');
  const [whatToImprove, setWhatToImprove] = useState('');
  const [suggestionsAndIdeas, setSuggestionsAndIdeas] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedResponse, setSubmittedResponse] = useState<MediaSurveyResponse | null>(null);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 2200);

    api
      .getMediaSurveySettings()
      .then((res) => {
        if (active) {
          setSettings(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    const unsubSettings = api.subscribeMediaSurveySettings((live) => {
      if (active) {
        setSettings(live);
        setLoading(false);
      }
    });

    try {
      const savedRaw = sessionStorage.getItem(SESSION_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as MediaSurveyResponse;
        if (parsed?.respondentName) {
          setSubmittedResponse(parsed);
          setStep(3);
        }
      }
    } catch {}

    return () => {
      active = false;
      window.clearTimeout(timer);
      unsubSettings();
    };
  }, []);

  const scrollToTop = () => {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  };

  const handleStartToIdentification = () => {
    setFormError(null);
    setStep(1);
    scrollToTop();
  };

  const handleNextToQuestions = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!respondentName.trim()) {
      setFormError('Digite seu Nome para continuar.');
      return;
    }
    const digits = whatsapp.replace(/\D/g, '');
    if (digits.length < 10) {
      setFormError('Informe um número de WhatsApp válido com DDD.');
      return;
    }

    setStep(2);
    scrollToTop();
  };

  const handleSubmitSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!likedWork.trim()) {
      setFormError('Responda à Pergunta 3 para continuar.');
      return;
    }
    if (!suggestedActivities.trim()) {
      setFormError('Responda à Pergunta 4 para continuar.');
      return;
    }
    if (!whatToAdd.trim()) {
      setFormError('Responda à Pergunta 5 para continuar.');
      return;
    }
    if (!whatToImprove.trim()) {
      setFormError('Responda à Pergunta 6 para continuar.');
      return;
    }
    if (!suggestionsAndIdeas.trim()) {
      setFormError('Escreva sua sugestão ou ideia na Pergunta 7 para finalizar.');
      return;
    }

    try {
      setSubmitting(true);
      const created = await api.submitMediaSurveyResponse({
        respondentName,
        whatsapp,
        performanceScore,
        improvementNeedScore,
        likedWork,
        suggestedActivities,
        whatToAdd,
        whatToImprove,
        suggestionsAndIdeas,
      });
      setSubmittedResponse(created);
      setStep(3);
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(created));
      } catch {}
      scrollToTop();
    } catch (err: any) {
      setFormError(err?.message || 'Não foi possível enviar sua pesquisa. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartNewResponse = () => {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
    setSubmittedResponse(null);
    setRespondentName('');
    setWhatsapp('');
    setPerformanceScore(8);
    setImprovementNeedScore(5);
    setLikedWork('');
    setSuggestedActivities('');
    setWhatToAdd('');
    setWhatToImprove('');
    setSuggestionsAndIdeas('');
    setFormError(null);
    setStep(0);
    scrollToTop();
  };

  // ==========================================
  // 0. LOADING
  // ==========================================
  if (loading) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#EFF6FF] via-[#F5F3FF] to-[#FFFBEB] flex flex-col items-center justify-center p-6 text-slate-800">
        <div className="animate-studio-bob mb-4">
          <StudioCameraIcon className="w-14 h-12" />
        </div>
        <p className="text-sm font-extrabold text-indigo-700 tracking-wide">
          Carregando Pesquisa · Equipe de Mídia...
        </p>
      </div>
    );
  }

  // ==========================================
  // 1. PAUSED / CLOSED STATES
  // ==========================================
  if (!submittedResponse && (settings.status === 'pausado' || settings.status === 'encerrado')) {
    const isPaused = settings.status === 'pausado';
    return (
      <div className="relative min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#EFF6FF] via-[#F5F3FF] to-[#FFFBEB] text-slate-900 py-8 px-4 flex items-center justify-center overflow-x-hidden">
        <MediaSurveyAnimatedBackdrop />
        <div className="relative z-10 w-full max-w-lg bg-white border-2 border-indigo-600 rounded-2xl shadow-[6px_6px_0px_0px_#F59E0B] overflow-hidden">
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
            <h1 className="text-xl font-extrabold text-slate-900">
              {isPaused ? 'PESQUISA PAUSADA' : 'PESQUISA ENCERRADA'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isPaused ? settings.pausedMessage : settings.closedMessage}
            </p>
          </div>
          <StudioAnimatedRibbon className="w-full h-6" />
        </div>
      </div>
    );
  }

  const formTitle = settings.title || DEFAULT_SURVEY_TITLE;
  const formGuidance = settings.guidance || DEFAULT_ORIENTATION_TEXT;

  // ==========================================
  // 2. TELA DE AGRADECIMENTO (COM ANIMAÇÃO PIXEL)
  // ==========================================
  if (step === 3 && submittedResponse) {
    return (
      <div className="relative min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#EFF6FF] via-[#F5F3FF] to-[#FFFBEB] text-slate-900 pt-5 pb-[max(3rem,env(safe-area-inset-bottom))] sm:py-10 px-4 flex flex-col items-center justify-center overflow-x-hidden">
        <MediaSurveyAnimatedBackdrop />

        <div className="relative z-10 w-full max-w-xl bg-white border-2 border-indigo-600 rounded-2xl shadow-[6px_6px_0px_0px_#F59E0B] overflow-hidden">
          {/* Animated Media Header (same format as Confra Fire confirmation) */}
          <div className="bg-gradient-to-br from-[#FFFBEB] via-[#EEF2FF] to-[#E0F2FE] px-5 sm:px-7 pt-6 pb-5 border-b-2 border-indigo-200 text-center">
            <div className="flex items-center justify-center gap-4 mb-3">
              <div className="animate-studio-bob">
                <StudioCameraIcon className="w-11 h-9" />
              </div>
              <div className="animate-studio-float">
                <StudioApertureIcon className="w-12 h-12" />
              </div>
              <div className="animate-studio-bob" style={{ animationDelay: '0.5s' }}>
                <StudioClapperIcon className="w-10 h-10" />
              </div>
            </div>

            <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 mb-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Pesquisa enviada com sucesso</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug text-balance">
              Muito obrigado pela sua participação!
            </h1>

            <p className="text-sm text-indigo-800 mt-1.5 font-bold">
              {submittedResponse.respondentName}
            </p>
          </div>

          <StudioAnimatedRibbon className="w-full h-6" />

          {/* Pixel Art Animated Scene Requested by User (Waving Person + Photographer Taking Photo) */}
          <PixelPhotographerScene className="w-full h-auto block" />

          <div className="p-5 sm:p-7 space-y-5">
            {/* Summary Card */}
            <div className="bg-indigo-50/75 border-2 border-indigo-200 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-indigo-200 pb-2.5">
                <span className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider">
                  Protocolo da Pesquisa
                </span>
                <span className="font-mono-numbers text-sm font-extrabold text-amber-600">
                  {submittedResponse.responseCode}
                </span>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">
                Todas as suas sugestões, avaliações e ideias foram registradas e enviadas para a{' '}
                <strong className="text-slate-900">Equipe de Mídia e Criatividade</strong>.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div className="bg-white border-2 border-indigo-200 rounded-xl p-3">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Desempenho (4 meses)
                  </div>
                  <div className="font-mono-numbers text-xl font-extrabold text-indigo-700 mt-0.5">
                    {submittedResponse.performanceScore}{' '}
                    <span className="text-xs font-semibold text-slate-400">/ 10</span>
                  </div>
                </div>

                <div className="bg-white border-2 border-amber-200 rounded-xl p-3">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Necessidade de Melhoria
                  </div>
                  <div className="font-mono-numbers text-xl font-extrabold text-amber-600 mt-0.5">
                    {submittedResponse.improvementNeedScore}{' '}
                    <span className="text-xs font-semibold text-slate-400">/ 10</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer & Credits */}
            <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <div className="text-center sm:text-left">
                <div className="font-semibold text-slate-700">
                  IEADAM PETRÓPOLIS B - Equipe de Mídia e Criatividade
                </div>
                <div>Formulário criado e programado por Pedro Henrique</div>
              </div>
              <button
                type="button"
                onClick={handleStartNewResponse}
                className="text-indigo-700 hover:text-indigo-900 font-bold underline cursor-pointer min-h-[40px] px-2 shrink-0"
              >
                Enviar nova resposta
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // 3. FORMULÁRIO ANIMADO NO FORMATO CONFRA FIRE (BOAS-VINDAS / IDENTIFICAÇÃO / PERGUNTAS)
  // ==========================================
  const stageLabel =
    step === 0
      ? 'Boas-vindas'
      : step === 1
      ? 'Parte 1 de 2 · Identificação'
      : 'Parte 2 de 2 · Perguntas (1 a 7)';

  return (
    <div className="relative min-h-screen min-h-[100dvh] bg-gradient-to-b from-[#EFF6FF] via-[#F5F3FF] to-[#FFFBEB] text-slate-900 pt-5 pb-[max(3rem,env(safe-area-inset-bottom))] sm:py-10 px-4 flex flex-col items-center justify-center overflow-x-hidden">
      <MediaSurveyAnimatedBackdrop />

      <div className="relative z-10 w-full max-w-xl bg-white border-2 border-indigo-600 rounded-2xl shadow-[6px_6px_0px_0px_#F59E0B] overflow-hidden">
        {/* Animated Media Hero Header (Identical geometry & energy to Confra Fire, zero pixel) */}
        <div className="bg-gradient-to-br from-[#FFFBEB] via-[#EEF2FF] to-[#E0F2FE] px-5 sm:px-7 pt-6 pb-5 border-b-2 border-indigo-200">
          {/* Animated Media Icons Row */}
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="animate-studio-float">
                <StudioCameraIcon className="w-11 h-9" />
              </div>
              <div className="animate-studio-bob">
                <StudioApertureIcon className="w-9 h-9" />
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="animate-studio-bob" style={{ animationDelay: '0.4s' }}>
                <StudioClapperIcon className="w-9 h-9" />
              </div>
              <div className="animate-studio-float" style={{ animationDelay: '0.7s' }}>
                <StudioMicIcon className="w-8 h-8" />
              </div>
              <div className="animate-studio-bob" style={{ animationDelay: '1s' }}>
                <StudioCreativeSparkIcon className="w-8 h-8" />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs font-bold text-indigo-700 tracking-wide mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <Camera className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">IEADAM PETRÓPOLIS B · Mídia e Criatividade</span>
            </div>
            <span className="text-[11px] font-mono-numbers text-amber-700 shrink-0">
              {stageLabel}
            </span>
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight leading-snug text-balance">
            {formTitle}
          </h1>
        </div>

        {/* Animated Color Studio Ribbon Divider (Replaces PixelPoolStrip cleanly) */}
        <StudioAnimatedRibbon className="w-full h-6" />

        {step === 0 && (
          /* ==========================================
             TELA 1 — BOAS-VINDAS
             ========================================== */
          <div className="p-5 sm:p-7 space-y-5">
            {/* Orientação */}
            <div className="bg-indigo-50/80 border-2 border-indigo-200 rounded-xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-800 uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Orientação</span>
              </div>
              <p className="text-sm text-slate-700 leading-relaxed font-medium">
                {formGuidance}
              </p>
            </div>

            {/* Informações do formulário */}
            <div className="bg-amber-50/70 border-2 border-amber-300 rounded-xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 uppercase tracking-wider">
                <Info className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Informações do formulário</span>
              </div>
              <div className="space-y-1 text-sm text-slate-800">
                <p className="font-bold text-slate-900">
                  IEADAM PETRÓPOLIS B - Equipe de Mídia e Criatividade
                </p>
                <p className="text-slate-700 font-medium">
                  Formulário criado e programado por Pedro Henrique
                </p>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={handleStartToIdentification}
                className="w-full min-h-[50px] py-3.5 px-5 bg-[#F59E0B] hover:bg-[#fbbf24] text-slate-950 font-extrabold text-sm sm:text-base rounded-xl shadow-[4px_4px_0px_0px_#4F46E5] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Avançar para identificação</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="pt-3 border-t border-slate-200 text-center text-xs text-slate-500">
              IEADAM PETRÓPOLIS B - Equipe de Mídia e Criatividade
            </div>
          </div>
        )}

        {step === 1 && (
          /* ==========================================
             TELA 2 — IDENTIFICAÇÃO
             ========================================== */
          <form onSubmit={handleNextToQuestions} className="p-5 sm:p-7 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-1">
              <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">
                Identificação
              </span>
              <span className="text-xs font-semibold text-slate-500">
                Campos com * são obrigatórios
              </span>
            </div>

            <div>
              <label
                htmlFor="survey-name"
                className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5"
              >
                Nome *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-indigo-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="survey-name"
                  type="text"
                  required
                  maxLength={180}
                  value={respondentName}
                  onChange={(e) => setRespondentName(e.target.value)}
                  placeholder="Digite seu nome completo"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="survey-whatsapp"
                className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5"
              >
                Número de WhatsApp *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-indigo-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="survey-whatsapp"
                  type="tel"
                  inputMode="tel"
                  required
                  maxLength={20}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(formatPhoneBR(e.target.value))}
                  placeholder="(92) 99999-9999"
                  className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm font-mono-numbers focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors"
                />
              </div>
            </div>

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

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setStep(0);
                  scrollToTop();
                }}
                className="sm:w-1/3 min-h-[50px] py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl border-2 border-slate-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>

              <button
                type="submit"
                className="sm:flex-1 min-h-[50px] py-3.5 px-5 bg-[#F59E0B] hover:bg-[#fbbf24] text-slate-950 font-extrabold text-sm sm:text-base rounded-xl shadow-[4px_4px_0px_0px_#4F46E5] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Próxima página</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="pt-3 border-t border-slate-200 text-center text-xs text-slate-500">
              IEADAM PETRÓPOLIS B - Equipe de Mídia e Criatividade
            </div>
          </form>
        )}

        {step === 2 && (
          /* ==========================================
             TELA 3 — PERGUNTAS 1 A 7
             ========================================== */
          <form onSubmit={handleSubmitSurvey} className="p-5 sm:p-7 space-y-5">
            <div className="flex items-center justify-between gap-2 bg-sky-50/80 border-2 border-indigo-200 rounded-xl px-3.5 py-2.5 text-xs">
              <span className="text-slate-600 truncate">
                Respondendo como: <strong className="text-slate-900">{respondentName}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setStep(1);
                  scrollToTop();
                }}
                className="text-indigo-700 hover:text-indigo-900 font-bold shrink-0 cursor-pointer"
              >
                Alterar
              </button>
            </div>

            {/* Pergunta 1 */}
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold text-indigo-700 uppercase tracking-wider">
                Pergunta 1 *
              </div>
              <label
                htmlFor="survey-q1"
                className="block text-sm font-bold text-slate-900 leading-snug"
              >
                Numa escala de 1 a 10, qual está sendo o desempenho da equipe de mídia nos últimos 4 meses?
              </label>
              <Scale1To10Selector
                id="survey-q1"
                value={performanceScore}
                onChange={setPerformanceScore}
                minLabel="Muito baixo"
                maxLabel="Excelente"
                badgeLabel={describePerformanceScore(performanceScore)}
                accentColor="indigo"
              />
            </div>

            {/* Pergunta 2 */}
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold text-amber-700 uppercase tracking-wider">
                Pergunta 2 *
              </div>
              <label
                htmlFor="survey-q2"
                className="block text-sm font-bold text-slate-900 leading-snug"
              >
                Numa escala de 1 a 10, o quanto a equipe de mídia precisa melhorar?
              </label>
              <Scale1To10Selector
                id="survey-q2"
                value={improvementNeedScore}
                onChange={setImprovementNeedScore}
                minLabel="Quase nada"
                maxLabel="Muito urgente"
                badgeLabel={describeImprovementScore(improvementNeedScore)}
                accentColor="amber"
              />
            </div>

            {/* Pergunta 3 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-indigo-700 uppercase tracking-wider">
                Pergunta 3 *
              </div>
              <label
                htmlFor="survey-q3"
                className="block text-sm font-bold text-slate-900 leading-snug"
              >
                Qual foi o trabalho feito pela equipe de mídia que você gostou?
              </label>
              <textarea
                id="survey-q3"
                required
                rows={3}
                maxLength={3000}
                value={likedWork}
                onChange={(e) => setLikedWork(e.target.value)}
                placeholder="Ex.: cobertura fotográfica, vídeos, artes, projeção no telão, transmissão..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors resize-y"
              />
            </div>

            {/* Pergunta 4 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-indigo-700 uppercase tracking-wider">
                Pergunta 4 *
              </div>
              <label
                htmlFor="survey-q4"
                className="block text-sm font-bold text-slate-900 leading-snug"
              >
                Qual trabalho ou atividade você acha que a equipe de mídia pode fazer?
              </label>
              <textarea
                id="survey-q4"
                required
                rows={3}
                maxLength={3000}
                value={suggestedActivities}
                onChange={(e) => setSuggestedActivities(e.target.value)}
                placeholder="Compartilhe ideias de projetos, conteúdos, séries, reels ou ações..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors resize-y"
              />
            </div>

            {/* Pergunta 5 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-indigo-700 uppercase tracking-wider">
                Pergunta 5 *
              </div>
              <label
                htmlFor="survey-q5"
                className="block text-sm font-bold text-slate-900 leading-snug"
              >
                O que você acha que pode ser acrescentado na equipe?
              </label>
              <textarea
                id="survey-q5"
                required
                rows={3}
                maxLength={3000}
                value={whatToAdd}
                onChange={(e) => setWhatToAdd(e.target.value)}
                placeholder="Ex.: novos equipamentos, funções, treinamentos, criatividade..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors resize-y"
              />
            </div>

            {/* Pergunta 6 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-indigo-700 uppercase tracking-wider">
                Pergunta 6 *
              </div>
              <label
                htmlFor="survey-q6"
                className="block text-sm font-bold text-slate-900 leading-snug"
              >
                O que você acha que pode melhorar na equipe?
              </label>
              <textarea
                id="survey-q6"
                required
                rows={3}
                maxLength={3000}
                value={whatToImprove}
                onChange={(e) => setWhatToImprove(e.target.value)}
                placeholder="Responda com sinceridade o que podemos ajustar ou evoluir..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border-2 border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors resize-y"
              />
            </div>

            {/* Pergunta 7 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-amber-700 uppercase tracking-wider">
                Pergunta 7 *
              </div>
              <label
                htmlFor="survey-q7"
                className="block text-sm font-bold text-slate-900 leading-snug"
              >
                No campo abaixo, dê sua sugestão ou ideias para a equipe de mídia; todas as sugestões e ideias serão enviadas para a equipe.
              </label>
              <textarea
                id="survey-q7"
                required
                rows={4}
                maxLength={4000}
                value={suggestionsAndIdeas}
                onChange={(e) => setSuggestionsAndIdeas(e.target.value)}
                placeholder="Deixe aqui suas sugestões e ideias livres para a equipe de mídia..."
                className="w-full px-3.5 py-2.5 bg-amber-50/40 border-2 border-amber-300 rounded-xl text-slate-900 placeholder-slate-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-indigo-500 transition-colors resize-y"
              />
            </div>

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

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setStep(1);
                  scrollToTop();
                }}
                className="sm:w-1/3 min-h-[50px] py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl border-2 border-slate-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="sm:flex-1 min-h-[50px] py-3.5 px-5 bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-50 disabled:cursor-not-allowed text-white font-extrabold text-sm sm:text-base rounded-xl shadow-[4px_4px_0px_0px_#F59E0B] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Enviando...' : 'Finalizar'}</span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-200 text-center text-xs text-slate-500">
              Formulário criado e programado por Pedro Henrique
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
