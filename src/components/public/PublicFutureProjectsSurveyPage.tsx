import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lock,
  Phone,
  Send,
  User,
  Music,
} from 'lucide-react';
import { FutureSurveyResponse, FutureSurveySettings } from '../../types.js';
import { api } from '../../services/api.js';

const SESSION_KEY = 'ptb_future_projects_survey_last_response_v1';

const ROLE_SUGGESTIONS = [
  'Vocalista',
  'Guitarrista',
  'Baixista',
  'Baterista',
  'Tecladista',
  'Violão',
  'Sonoplasta',
  'Líder de Louvor',
  'Mídia / Projeção',
];

function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export const PublicFutureProjectsSurveyPage: React.FC = () => {
  const [settings, setSettings] = useState<FutureSurveySettings>(() =>
    api.getDefaultFutureSurveySettings()
  );
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);

  // Identification
  const [respondentName, setRespondentName] = useState('');
  const [phone, setPhone] = useState('');
  const [ministryRole, setMinistryRole] = useState('');

  // Dynamic answers keyed by question.id
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedResponse, setSubmittedResponse] = useState<FutureSurveyResponse | null>(null);

  const questions = useMemo(
    () =>
      [...(settings.questions || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    [settings.questions]
  );

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as FutureSurveyResponse;
        if (parsed?.id && parsed?.responseCode) {
          setSubmittedResponse(parsed);
          setStep(3);
        }
      }
    } catch {}

    let active = true;
    api
      .getFutureSurveySettings()
      .then((loaded) => {
        if (!active) return;
        setSettings(loaded);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsub = api.subscribeFutureSurveySettings((live) => {
      if (!active) return;
      setSettings(live);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const scrollToTop = () => {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const handleGoToIdentification = () => {
    setFormError(null);
    setStep(1);
    scrollToTop();
  };

  const handleGoToQuestions = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (respondentName.trim().length < 2) {
      setFormError('Informe seu nome completo.');
      return;
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setFormError('Informe um número de telefone válido com DDD.');
      return;
    }
    if (ministryRole.trim().length < 2) {
      setFormError('Informe seu cargo no ministério.');
      return;
    }

    setStep(2);
    scrollToTop();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      const val = (answersMap[q.id] || '').trim();
      if (q.required && !val) {
        setFormError(`Responda à pergunta ${i + 1} para continuar.`);
        const el = document.getElementById(`future-q-${q.id}`);
        el?.focus();
        return;
      }
    }

    try {
      setSubmitting(true);
      const formattedAnswers = questions.map((q) => ({
        questionId: q.id,
        questionText: q.text,
        answer: (answersMap[q.id] || '').trim(),
      }));

      const created = await api.submitFutureSurveyResponse({
        respondentName,
        phone,
        ministryRole,
        answers: formattedAnswers,
      });

      setSubmittedResponse(created);
      setStep(3);
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(created));
      } catch {}
      scrollToTop();
    } catch (err: any) {
      setFormError(err?.message || 'Não foi possível enviar suas respostas. Tente novamente.');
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
    setPhone('');
    setMinistryRole('');
    setAnswersMap({});
    setFormError(null);
    setStep(0);
    scrollToTop();
  };

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen min-h-[100dvh] bg-neutral-50 text-neutral-700 flex flex-col items-center justify-center p-6">
        <div className="w-10 h-10 rounded-xl bg-amber-500 text-neutral-950 font-bold text-sm flex items-center justify-center mb-3 animate-pulse">
          PTB
        </div>
        <p className="text-sm font-medium text-neutral-500">Carregando formulário...</p>
      </div>
    );
  }

  // Paused / Closed state
  if (!submittedResponse && (settings.status === 'pausado' || settings.status === 'encerrado')) {
    const isPaused = settings.status === 'pausado';
    return (
      <div className="min-h-screen min-h-[100dvh] bg-neutral-50 text-neutral-900 flex flex-col">
        <header className="w-full bg-white border-b border-neutral-200">
          <div className="max-w-2xl mx-auto px-4 h-14 flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-neutral-900 text-amber-400 font-bold text-xs flex items-center justify-center">
              PTB
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-neutral-900 truncate">PT-B Mídia</p>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-neutral-200 rounded-2xl shadow-sm p-6 sm:p-8 text-center space-y-4">
            <div
              className={`w-12 h-12 rounded-xl mx-auto flex items-center justify-center ${
                isPaused ? 'bg-amber-50 text-amber-600' : 'bg-rose-50 text-rose-600'
              }`}
            >
              {isPaused ? <Clock className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
            </div>
            <h1 className="text-lg font-bold text-neutral-900">
              {isPaused ? 'Formulário pausado' : 'Formulário encerrado'}
            </h1>
            <p className="text-sm text-neutral-600 leading-relaxed">
              {isPaused ? settings.pausedMessage : settings.closedMessage}
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-[100dvh] bg-neutral-50 text-neutral-900 flex flex-col">
      {/* Clean standard site header */}
      <header className="w-full bg-white border-b border-neutral-200">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-neutral-900 text-amber-400 font-bold text-xs flex items-center justify-center shrink-0">
              PTB
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-neutral-900 truncate">
                Mídia PTB · Projetos Futuros
              </p>
            </div>
          </div>
          {step < 3 && (
            <span className="text-xs font-medium text-neutral-500 shrink-0">
              Etapa {step + 1} de 3
            </span>
          )}
        </div>
        {step < 3 && (
          <div className="w-full h-1 bg-neutral-100">
            <div
              className="h-full bg-amber-500 transition-all duration-300"
              style={{ width: `${((step + 1) / 3) * 100}%` }}
            />
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 py-8 sm:py-10">
        {/* STEP 0: Presentation */}
        {step === 0 && (
          <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">
                Ministério de Louvor · Uso Interno
              </p>
              <h1 className="text-2xl sm:text-[26px] font-bold text-neutral-900 leading-tight">
                {settings.title}
              </h1>
              <p className="text-sm sm:text-[15px] text-neutral-600 leading-relaxed">
                {settings.guidance}
              </p>
            </div>

            <div className="border-t border-neutral-100 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500">
              <span>{questions.length} perguntas rápidas</span>
              <span>Identificação: nome, telefone e cargo</span>
            </div>

            <button
              type="button"
              onClick={handleGoToIdentification}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              Iniciar Pesquisa
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 1: Identification */}
        {step === 1 && (
          <form
            onSubmit={handleGoToQuestions}
            className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-neutral-900">Seus dados</h2>
              <p className="text-sm text-neutral-500">
                Preencha sua identificação antes de responder às perguntas.
              </p>
            </div>

            {formError && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="future-name"
                  className="block text-sm font-medium text-neutral-800 mb-1.5"
                >
                  Nome <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="future-name"
                    type="text"
                    required
                    value={respondentName}
                    onChange={(e) => setRespondentName(e.target.value)}
                    placeholder="Seu nome completo"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="future-phone"
                  className="block text-sm font-medium text-neutral-800 mb-1.5"
                >
                  Número de telefone <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="future-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                    placeholder="(92) 99999-9999"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="future-role"
                  className="block text-sm font-medium text-neutral-800 mb-1.5"
                >
                  Cargo no ministério <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Music className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="future-role"
                    type="text"
                    required
                    value={ministryRole}
                    onChange={(e) => setMinistryRole(e.target.value)}
                    placeholder="Ex: vocalista, baterista, sonoplasta..."
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {ROLE_SUGGESTIONS.map((role) => {
                    const selected =
                      ministryRole.trim().toLowerCase() === role.toLowerCase();
                    return (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setMinistryRole(role)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-neutral-900 border-neutral-900 text-white'
                            : 'bg-neutral-50 border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                        }`}
                      >
                        {role}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setStep(0);
                  scrollToTop();
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 font-medium text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Continuar
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* STEP 2: Questions */}
        {step === 2 && (
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-neutral-900">Perguntas</h2>
              <p className="text-sm text-neutral-500">
                Campos marcados com <span className="text-rose-500">*</span> são obrigatórios.
              </p>
            </div>

            {formError && (
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-5">
              {questions.map((q, index) => (
                <div key={q.id} className="space-y-1.5">
                  <label
                    htmlFor={`future-q-${q.id}`}
                    className="block text-sm font-semibold text-neutral-800 leading-snug"
                  >
                    <span className="text-neutral-400 font-medium mr-1.5">{index + 1}.</span>
                    {q.text}
                    {q.required ? (
                      <span className="text-rose-500 ml-1">*</span>
                    ) : (
                      <span className="text-xs font-normal text-neutral-400 ml-1.5">
                        (opcional)
                      </span>
                    )}
                  </label>
                  <textarea
                    id={`future-q-${q.id}`}
                    rows={3}
                    required={q.required}
                    value={answersMap[q.id] || ''}
                    onChange={(e) =>
                      setAnswersMap((prev) => ({ ...prev, [q.id]: e.target.value }))
                    }
                    placeholder="Escreva sua resposta..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500 resize-y min-h-[84px]"
                  />
                </div>
              ))}
            </div>

            <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setFormError(null);
                  setStep(1);
                  scrollToTop();
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 font-medium text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" />
                Voltar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  'Enviando...'
                ) : (
                  <>
                    Finalizar Formulário
                    <Send className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: Confirmation / Thank you */}
        {step === 3 && (
          <div className="bg-white border border-neutral-200 rounded-2xl shadow-sm p-6 sm:p-10 text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-neutral-900">
                Formulário enviado com sucesso!
              </h2>
              <p className="text-sm text-neutral-600 max-w-md mx-auto leading-relaxed">
                Obrigado por compartilhar sua opinião. Suas respostas já foram encaminhadas para a equipe de criatividade da Mídia PTB.
              </p>
            </div>

            {submittedResponse?.responseCode && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-neutral-100 text-neutral-700 text-xs font-medium">
                Protocolo: <strong className="font-mono text-neutral-900">{submittedResponse.responseCode}</strong>
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={handleStartNewResponse}
                className="min-h-[42px] px-5 py-2 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 font-medium text-sm cursor-pointer"
              >
                Enviar nova resposta
              </button>
            </div>
          </div>
        )}
      </main>

      <footer className="py-5 text-center text-xs text-neutral-400">
        IEADAM Petrópolis B · Mídia PTB
      </footer>
    </div>
  );
};
