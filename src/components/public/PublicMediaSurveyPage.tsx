import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  Phone,
  Send,
  User,
} from 'lucide-react';
import { MediaSurveyResponse, MediaSurveySettings } from '../../types.js';
import { api } from '../../services/api.js';
import heroCameraImg from '../../assets/images/media_studio_camera_hero_1796326177508.jpg';
import { StudioApertureIcon, StudioCameraIcon } from './MediaSurveyVectorArt.js';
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
  accentHex: string;
}

const Scale1To10Track: React.FC<ScaleSelectorProps> = ({
  id,
  value,
  onChange,
  minLabel,
  maxLabel,
  badgeLabel,
  accentHex,
}) => {
  const pct = ((value - 1) / 9) * 100;

  return (
    <div className="pt-2 space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs text-zinc-500">
          Arraste o controle ou toque em um número de 1 a 10
        </span>
        <div className="flex items-baseline gap-1.5 shrink-0">
          <span className="font-mono-numbers text-2xl font-bold text-zinc-950">
            {value}
          </span>
          <span className="font-mono-numbers text-xs text-zinc-400">/ 10</span>
          <span className="text-xs font-semibold text-zinc-600 ml-1">
            · {badgeLabel}
          </span>
        </div>
      </div>

      {/* Draggable Range Bar */}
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
            background: `linear-gradient(to right, ${accentHex} 0%, ${accentHex} ${pct}%, #E4E4E7 ${pct}%, #E4E4E7 100%)`,
          }}
          className="studio-range w-full h-2 rounded-full appearance-none cursor-pointer focus:outline-none"
        />
        <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 mt-1.5">
          <span>1 — {minLabel}</span>
          <span>10 — {maxLabel}</span>
        </div>
      </div>

      {/* Touch-Friendly Number Grid */}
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
              style={
                isSelected ? { backgroundColor: accentHex, borderColor: accentHex } : undefined
              }
              className={`min-h-[44px] rounded-lg border font-mono-numbers text-sm font-semibold transition-all duration-150 cursor-pointer ${
                isSelected
                  ? 'text-white shadow-sm'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-700 hover:bg-zinc-100 hover:border-zinc-300'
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
  const [heroImgFailed, setHeroImgFailed] = useState(false);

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
      <div className="min-h-screen min-h-[100dvh] bg-[#FAFAFA] flex flex-col items-center justify-center p-6 text-zinc-900">
        <StudioApertureIcon className="w-11 h-11 mb-4 animate-spin" />
        <p className="text-sm font-medium text-zinc-600">
          Carregando pesquisa de mídia e criatividade...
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
      <div className="min-h-screen min-h-[100dvh] bg-[#FAFAFA] text-zinc-900 py-10 px-4 flex items-center justify-center">
        <div className="w-full max-w-md bg-white border border-zinc-200 rounded-2xl shadow-sm p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-zinc-100 text-zinc-700 flex items-center justify-center">
            {isPaused ? <Clock className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <h1 className="font-editorial text-2xl font-semibold text-zinc-950">
            {isPaused ? 'Pesquisa temporariamente pausada' : 'Pesquisa encerrada'}
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">
            {isPaused ? settings.pausedMessage : settings.closedMessage}
          </p>
          <div className="pt-4 border-t border-zinc-100 text-xs text-zinc-400">
            IEADAM PETRÓPOLIS B - Equipe de Mídia e Criatividade
          </div>
        </div>
      </div>
    );
  }

  const formTitle = settings.title || DEFAULT_SURVEY_TITLE;
  const formGuidance = settings.guidance || DEFAULT_ORIENTATION_TEXT;

  const stepHeaderText =
    step === 0
      ? 'Boas-vindas'
      : step === 1
      ? 'Etapa 01 de 02 · Identificação'
      : step === 2
      ? 'Etapa 02 de 02 · Perguntas'
      : 'Pesquisa Concluída';

  const progressWidth =
    step === 0 ? '25%' : step === 1 ? '55%' : step === 2 ? '100%' : '100%';

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#FAFAFA] text-zinc-900 flex flex-col">
      {/* Minimal Editorial Masthead */}
      <header className="border-b border-zinc-200/80 bg-white/85 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Camera className="w-4 h-4 text-blue-700 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold tracking-tight text-zinc-950 truncate">
              IEADAM PETRÓPOLIS B · Mídia e Criatividade
            </span>
          </div>

          <div className="text-xs font-medium text-zinc-500 whitespace-nowrap shrink-0">
            {stepHeaderText}
          </div>
        </div>
      </header>

      {/* Main Split Editorial Workspace */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-10 lg:py-12 pb-[max(3rem,env(safe-area-inset-bottom))]">
        {step === 3 && submittedResponse ? (
          /* ==========================================
             TELA 4 — AGRADECIMENTO COM ANIMAÇÃO PIXEL
             ========================================== */
          <div className="max-w-3xl mx-auto bg-white border border-zinc-200 rounded-2xl shadow-[0_20px_50px_-15px_rgba(15,23,42,0.08)] overflow-hidden">
            {/* Finely Detailed Pixel Scene: Person Waving & Photographer Taking DSLR Photo */}
            <PixelPhotographerScene className="w-full h-auto block" />

            <div className="p-6 sm:p-10 space-y-7">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-zinc-100">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Pesquisa registrada com sucesso</span>
                </div>
                <span className="font-mono-numbers text-xs font-medium text-zinc-500">
                  Protocolo {submittedResponse.responseCode}
                </span>
              </div>

              <div className="space-y-2.5">
                <h1 className="font-editorial text-2xl sm:text-4xl font-semibold text-zinc-950 tracking-tight leading-tight text-balance">
                  Muito obrigado pela sua sinceridade e contribuição!
                </h1>
                <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
                  Olá, <strong className="text-zinc-950">{submittedResponse.respondentName}</strong>.
                  Todas as suas respostas, avaliações e ideias foram recebidas e serão analisadas
                  com carinho por toda a equipe de mídia.
                </p>
              </div>

              {/* Clean Unboxed Quantitative Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-5 border-y border-zinc-200">
                <div>
                  <div className="text-xs font-medium text-zinc-500">
                    Desempenho nos últimos 4 meses
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono-numbers text-3xl font-bold text-zinc-950">
                      {submittedResponse.performanceScore}
                    </span>
                    <span className="font-mono-numbers text-sm text-zinc-400">/ 10</span>
                    <span className="text-xs font-medium text-blue-700 ml-1">
                      · {describePerformanceScore(submittedResponse.performanceScore)}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-medium text-zinc-500">
                    Quanto a equipe precisa melhorar
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-mono-numbers text-3xl font-bold text-zinc-950">
                      {submittedResponse.improvementNeedScore}
                    </span>
                    <span className="font-mono-numbers text-sm text-zinc-400">/ 10</span>
                    <span className="text-xs font-medium text-amber-700 ml-1">
                      · {describeImprovementScore(submittedResponse.improvementNeedScore)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="space-y-0.5 text-xs text-zinc-500">
                  <div className="font-medium text-zinc-700">
                    IEADAM PETRÓPOLIS B - Equipe de Mídia e Criatividade
                  </div>
                  <div>Formulário criado e programado por Pedro Henrique</div>
                </div>
                <button
                  type="button"
                  onClick={handleStartNewResponse}
                  className="text-sm font-semibold text-blue-700 hover:text-blue-900 underline underline-offset-4 cursor-pointer text-left sm:text-right min-h-[40px] shrink-0"
                >
                  Enviar nova resposta
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* ==========================================
             SPLIT EDITORIAL STAGE (TELAS 1, 2 E 3)
             ========================================== */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* LEFT EDITORIAL COLUMN — Studio Photography & Roadmap */}
            <aside className="lg:col-span-5 lg:sticky lg:top-8 space-y-6">
              <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-zinc-100 border border-zinc-200/80 shadow-sm">
                {!heroImgFailed ? (
                  <img
                    src={heroCameraImg}
                    alt="Câmera fotográfica e paleta de cores do Ministério de Mídia e Criatividade"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-zinc-100 to-zinc-200 flex items-center justify-center">
                    <StudioCameraIcon className="w-16 h-14" />
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <div className="text-xs font-medium text-zinc-500">
                  IEADAM PETRÓPOLIS B · Equipe de Mídia e Criatividade
                </div>

                <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-zinc-950 leading-[1.18] tracking-tight text-balance">
                  {formTitle}
                </h1>
              </div>

              {/* Clean 4-Step Editorial Index */}
              <nav
                aria-label="Etapas da pesquisa"
                className="hidden lg:block pt-4 border-t border-zinc-200 space-y-2.5"
              >
                {[
                  { num: '01', label: 'Boas-vindas e orientação', idx: 0 },
                  { num: '02', label: 'Identificação', idx: 1 },
                  { num: '03', label: 'Perguntas e sugestões (1 a 7)', idx: 2 },
                  { num: '04', label: 'Agradecimento', idx: 3 },
                ].map((item) => {
                  const isActive = step === item.idx;
                  const isDone = step > item.idx;
                  return (
                    <div
                      key={item.num}
                      className={`flex items-center gap-3 text-xs py-1 transition-colors ${
                        isActive
                          ? 'text-zinc-950 font-semibold'
                          : isDone
                          ? 'text-emerald-700 font-medium'
                          : 'text-zinc-400'
                      }`}
                    >
                      <span className="font-mono-numbers w-6">
                        {isDone ? <Check className="w-3.5 h-3.5 inline" /> : `${item.num}.`}
                      </span>
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </nav>
            </aside>

            {/* RIGHT STUDIO SHEET — Active Step */}
            <section className="lg:col-span-7 bg-white border border-zinc-200/90 rounded-2xl shadow-[0_20px_50px_-15px_rgba(15,23,42,0.08)] overflow-hidden">
              {/* Hairline Progress Bar */}
              <div className="h-1 w-full bg-zinc-100">
                <div
                  className="h-full bg-blue-700 transition-all duration-300"
                  style={{ width: progressWidth }}
                />
              </div>

              {step === 0 ? (
                /* ==========================================
                   TELA 1 — BOAS-VINDAS
                   ========================================== */
                <div className="p-6 sm:p-9 space-y-8">
                  <div className="space-y-2 border-b border-zinc-100 pb-6">
                    <div className="text-xs font-mono-numbers font-medium text-blue-700">
                      Boas-vindas
                    </div>
                    <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-zinc-950 tracking-tight leading-snug text-balance">
                      {formTitle}
                    </h2>
                  </div>

                  {/* Orientação */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                      Orientação
                    </h3>
                    <p className="text-sm sm:text-base text-zinc-700 leading-relaxed">
                      {formGuidance}
                    </p>
                  </div>

                  {/* Informações do formulário */}
                  <div className="pt-6 border-t border-zinc-100 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-500">
                      <Info className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      <span>Informações do formulário</span>
                    </div>
                    <div className="space-y-1 text-sm text-zinc-700">
                      <p className="font-semibold text-zinc-950">
                        IEADAM PETRÓPOLIS B - Equipe de Mídia e Criatividade
                      </p>
                      <p className="text-zinc-600">
                        Formulário criado e programado por Pedro Henrique
                      </p>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleStartToIdentification}
                      className="w-full min-h-[50px] py-3.5 px-6 bg-zinc-950 hover:bg-zinc-800 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Iniciar pesquisa</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : step === 1 ? (
                /* ==========================================
                   TELA 2 — IDENTIFICAÇÃO
                   ========================================== */
                <form onSubmit={handleNextToQuestions} className="p-6 sm:p-9 space-y-7">
                  <div className="space-y-1.5 border-b border-zinc-100 pb-5">
                    <div className="text-xs font-mono-numbers font-medium text-blue-700">
                      01 / Identificação
                    </div>
                    <h2 className="text-xl font-bold text-zinc-950 tracking-tight">
                      Identificação do participante
                    </h2>
                    <p className="text-xs sm:text-sm text-zinc-500">
                      Informe seu nome e número de WhatsApp para prosseguir às perguntas.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div>
                      <label
                        htmlFor="survey-name"
                        className="block text-sm font-semibold text-zinc-900 mb-2"
                      >
                        Nome *
                      </label>
                      <div className="relative">
                        <User className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="survey-name"
                          type="text"
                          required
                          maxLength={180}
                          value={respondentName}
                          onChange={(e) => setRespondentName(e.target.value)}
                          placeholder="Digite seu nome completo"
                          className="w-full min-h-[48px] pl-10 pr-4 py-3 bg-zinc-50/70 border border-zinc-300 rounded-xl text-zinc-950 placeholder-zinc-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-zinc-950 focus:ring-2 focus:ring-zinc-950/10 transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="survey-whatsapp"
                        className="block text-sm font-semibold text-zinc-900 mb-2"
                      >
                        Número de WhatsApp *
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="survey-whatsapp"
                          type="tel"
                          inputMode="tel"
                          required
                          maxLength={20}
                          value={whatsapp}
                          onChange={(e) => setWhatsapp(formatPhoneBR(e.target.value))}
                          placeholder="(92) 99999-9999"
                          className="w-full min-h-[48px] pl-10 pr-4 py-3 bg-zinc-50/70 border border-zinc-300 rounded-xl text-zinc-950 placeholder-zinc-400 text-base sm:text-sm font-mono-numbers focus:bg-white focus:outline-none focus:border-zinc-950 focus:ring-2 focus:ring-zinc-950/10 transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  {formError && (
                    <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-2 text-xs text-rose-800 font-medium">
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

                  <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setStep(0);
                        scrollToTop();
                      }}
                      className="sm:w-1/3 min-h-[50px] py-3 px-4 bg-white hover:bg-zinc-50 text-zinc-700 font-semibold text-sm rounded-xl border border-zinc-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Voltar</span>
                    </button>

                    <button
                      type="submit"
                      className="sm:flex-1 min-h-[50px] py-3.5 px-6 bg-zinc-950 hover:bg-zinc-800 text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Próxima página</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              ) : (
                /* ==========================================
                   TELA 3 — PERGUNTAS 1 A 7
                   ========================================== */
                <form onSubmit={handleSubmitSurvey} className="p-6 sm:p-9 space-y-8">
                  <div className="flex items-center justify-between gap-3 pb-5 border-b border-zinc-200 text-xs">
                    <div className="min-w-0 text-zinc-600 truncate">
                      Participante: <strong className="text-zinc-950">{respondentName}</strong>
                      <span className="mx-1.5 text-zinc-300">·</span>
                      <span className="font-mono-numbers text-zinc-500">{whatsapp}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setStep(1);
                        scrollToTop();
                      }}
                      className="font-semibold text-blue-700 hover:text-blue-900 underline underline-offset-4 shrink-0 cursor-pointer"
                    >
                      Editar
                    </button>
                  </div>

                  {/* Pergunta 1 */}
                  <div className="space-y-2">
                    <div className="text-xs font-mono-numbers font-medium text-blue-700">
                      Pergunta 01
                    </div>
                    <label
                      htmlFor="survey-q1"
                      className="block text-base font-semibold text-zinc-950 leading-snug"
                    >
                      Numa escala de 1 a 10, qual está sendo o desempenho da equipe de mídia nos últimos 4 meses?
                    </label>
                    <Scale1To10Track
                      id="survey-q1"
                      value={performanceScore}
                      onChange={setPerformanceScore}
                      minLabel="Muito baixo"
                      maxLabel="Excelente"
                      badgeLabel={describePerformanceScore(performanceScore)}
                      accentHex="#1D4ED8"
                    />
                  </div>

                  {/* Pergunta 2 */}
                  <div className="pt-6 border-t border-zinc-100 space-y-2">
                    <div className="text-xs font-mono-numbers font-medium text-amber-700">
                      Pergunta 02
                    </div>
                    <label
                      htmlFor="survey-q2"
                      className="block text-base font-semibold text-zinc-950 leading-snug"
                    >
                      Numa escala de 1 a 10, o quanto a equipe de mídia precisa melhorar?
                    </label>
                    <Scale1To10Track
                      id="survey-q2"
                      value={improvementNeedScore}
                      onChange={setImprovementNeedScore}
                      minLabel="Quase nada"
                      maxLabel="Muito urgente"
                      badgeLabel={describeImprovementScore(improvementNeedScore)}
                      accentHex="#D97706"
                    />
                  </div>

                  {/* Pergunta 3 */}
                  <div className="pt-6 border-t border-zinc-100 space-y-2.5">
                    <div className="text-xs font-mono-numbers font-medium text-zinc-500">
                      Pergunta 03
                    </div>
                    <label
                      htmlFor="survey-q3"
                      className="block text-base font-semibold text-zinc-950 leading-snug"
                    >
                      Qual foi o trabalho feito pela equipe de mídia que você gostou? *
                    </label>
                    <textarea
                      id="survey-q3"
                      required
                      rows={3}
                      maxLength={3000}
                      value={likedWork}
                      onChange={(e) => setLikedWork(e.target.value)}
                      placeholder="Ex.: cobertura fotográfica, vídeos, artes, projeção no telão, transmissão..."
                      className="w-full px-4 py-3 bg-zinc-50/70 border border-zinc-300 rounded-xl text-zinc-950 placeholder-zinc-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-zinc-950 focus:ring-2 focus:ring-zinc-950/10 transition-all resize-y"
                    />
                  </div>

                  {/* Pergunta 4 */}
                  <div className="pt-6 border-t border-zinc-100 space-y-2.5">
                    <div className="text-xs font-mono-numbers font-medium text-zinc-500">
                      Pergunta 04
                    </div>
                    <label
                      htmlFor="survey-q4"
                      className="block text-base font-semibold text-zinc-950 leading-snug"
                    >
                      Qual trabalho ou atividade você acha que a equipe de mídia pode fazer? *
                    </label>
                    <textarea
                      id="survey-q4"
                      required
                      rows={3}
                      maxLength={3000}
                      value={suggestedActivities}
                      onChange={(e) => setSuggestedActivities(e.target.value)}
                      placeholder="Compartilhe ideias de projetos, conteúdos, séries, reels ou ações..."
                      className="w-full px-4 py-3 bg-zinc-50/70 border border-zinc-300 rounded-xl text-zinc-950 placeholder-zinc-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-zinc-950 focus:ring-2 focus:ring-zinc-950/10 transition-all resize-y"
                    />
                  </div>

                  {/* Pergunta 5 */}
                  <div className="pt-6 border-t border-zinc-100 space-y-2.5">
                    <div className="text-xs font-mono-numbers font-medium text-zinc-500">
                      Pergunta 05
                    </div>
                    <label
                      htmlFor="survey-q5"
                      className="block text-base font-semibold text-zinc-950 leading-snug"
                    >
                      O que você acha que pode ser acrescentado na equipe? *
                    </label>
                    <textarea
                      id="survey-q5"
                      required
                      rows={3}
                      maxLength={3000}
                      value={whatToAdd}
                      onChange={(e) => setWhatToAdd(e.target.value)}
                      placeholder="Ex.: novos recursos, treinamentos, funções, criatividade..."
                      className="w-full px-4 py-3 bg-zinc-50/70 border border-zinc-300 rounded-xl text-zinc-950 placeholder-zinc-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-zinc-950 focus:ring-2 focus:ring-zinc-950/10 transition-all resize-y"
                    />
                  </div>

                  {/* Pergunta 6 */}
                  <div className="pt-6 border-t border-zinc-100 space-y-2.5">
                    <div className="text-xs font-mono-numbers font-medium text-zinc-500">
                      Pergunta 06
                    </div>
                    <label
                      htmlFor="survey-q6"
                      className="block text-base font-semibold text-zinc-950 leading-snug"
                    >
                      O que você acha que pode melhorar na equipe? *
                    </label>
                    <textarea
                      id="survey-q6"
                      required
                      rows={3}
                      maxLength={3000}
                      value={whatToImprove}
                      onChange={(e) => setWhatToImprove(e.target.value)}
                      placeholder="Responda com sinceridade o que podemos ajustar ou evoluir..."
                      className="w-full px-4 py-3 bg-zinc-50/70 border border-zinc-300 rounded-xl text-zinc-950 placeholder-zinc-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-zinc-950 focus:ring-2 focus:ring-zinc-950/10 transition-all resize-y"
                    />
                  </div>

                  {/* Pergunta 7 */}
                  <div className="pt-6 border-t border-zinc-100 space-y-2.5">
                    <div className="text-xs font-mono-numbers font-medium text-blue-700">
                      Pergunta 07
                    </div>
                    <label
                      htmlFor="survey-q7"
                      className="block text-base font-semibold text-zinc-950 leading-snug"
                    >
                      No campo abaixo, dê sua sugestão ou ideias para a equipe de mídia; todas as sugestões e ideias serão enviadas para a equipe. *
                    </label>
                    <textarea
                      id="survey-q7"
                      required
                      rows={4}
                      maxLength={4000}
                      value={suggestionsAndIdeas}
                      onChange={(e) => setSuggestionsAndIdeas(e.target.value)}
                      placeholder="Escreva suas sugestões e ideias livres para a equipe..."
                      className="w-full px-4 py-3 bg-zinc-50/70 border border-zinc-300 rounded-xl text-zinc-950 placeholder-zinc-400 text-base sm:text-sm focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/10 transition-all resize-y"
                    />
                  </div>

                  {formError && (
                    <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-2 text-xs text-rose-800 font-medium">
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

                  <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setFormError(null);
                        setStep(1);
                        scrollToTop();
                      }}
                      className="sm:w-1/3 min-h-[50px] py-3 px-4 bg-white hover:bg-zinc-50 text-zinc-700 font-semibold text-sm rounded-xl border border-zinc-300 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Voltar</span>
                    </button>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="sm:flex-1 min-h-[50px] py-3.5 px-6 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>{submitting ? 'Enviando...' : 'Finalizar'}</span>
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
