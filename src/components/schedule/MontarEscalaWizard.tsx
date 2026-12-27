import React, { useState } from 'react';
import { ChevronRight, Check } from 'lucide-react';
import { ChurchEvent, TeamTask, TeamTaskCategory, User as UserType } from '../../types.js';
import { api } from '../../services/api.js';
import { useApp } from '../../context/AppContext.js';
import { HubHeader } from '../ui/HubMenuRow.js';

interface MontarEscalaWizardProps {
  teamMembers: UserType[];
  existingEvents: ChurchEvent[];
  onClose: () => void;
  onSuccess: () => void;
}

interface WizardPost {
  id: string;
  label: string;
  category: TeamTaskCategory;
  defaultTitle: string;
  checklist: string[];
  assignedUid: string;
}

function getNextDateForDay(targetDayOfWeek: number): string {
  const now = new Date();
  let diff = (targetDayOfWeek - now.getDay() + 7) % 7;
  if (diff === 0 && now.getHours() >= 20) diff = 7;
  const d = new Date(now);
  d.setDate(now.getDate() + diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const SERVICE_PRESETS = [
  {
    key: 'domingo',
    title: 'Domingo',
    subtitle: 'Celebração · 18:00',
    eventName: 'Culto de Celebração',
    category: 'Culto de Domingo',
    time: '18:00',
    dow: 0,
  },
  {
    key: 'quarta',
    title: 'Quarta',
    subtitle: 'Ensino · 19:30',
    eventName: 'Culto de Ensino',
    category: 'Culto de Quarta',
    time: '19:30',
    dow: 3,
  },
  {
    key: 'sabado',
    title: 'Sábado',
    subtitle: 'Jovens · 19:30',
    eventName: 'Culto de Jovens',
    category: 'Evento de Jovens',
    time: '19:30',
    dow: 6,
  },
  {
    key: 'outro',
    title: 'Outro',
    subtitle: 'Personalizado',
    eventName: 'Culto Especial',
    category: 'Culto Especial',
    time: '19:00',
    dow: -1,
  },
];

const INITIAL_WIZARD_POSTS: WizardPost[] = [
  {
    id: 'transmissao',
    label: 'Transmissão',
    category: 'transmissao',
    defaultTitle: 'Transmissão ao vivo',
    checklist: ['Iniciar transmissão 15 min antes', 'Conferir áudio no feed', 'Encerrar e salvar gravação'],
    assignedUid: '',
  },
  {
    id: 'som',
    label: 'Som',
    category: 'som',
    defaultTitle: 'Operação de som',
    checklist: ['Chegar para passagem de som', 'Testar microfones e retornos', 'Desligar e cobrir mesa ao final'],
    assignedUid: '',
  },
  {
    id: 'projecao',
    label: 'Projeção',
    category: 'projecao',
    defaultTitle: 'Projeção e telão',
    checklist: ['Conferir letras dos hinos', 'Projetar versículos e avisos'],
    assignedUid: '',
  },
  {
    id: 'fotografia',
    label: 'Fotografia',
    category: 'fotografia',
    defaultTitle: 'Fotografia do culto',
    checklist: ['Registrar louvor e Palavra', 'Enviar fotos na Central após o culto'],
    assignedUid: '',
  },
  {
    id: 'video',
    label: 'Vídeo',
    category: 'video',
    defaultTitle: 'Captação de vídeo e reels',
    checklist: ['Checar foco e bateria', 'Gravar trechos verticais e stories'],
    assignedUid: '',
  },
  {
    id: 'iluminacao',
    label: 'Iluminação',
    category: 'iluminacao',
    defaultTitle: 'Iluminação e cenas',
    checklist: ['Ajustar cenas do culto', 'Desligar refletores ao final'],
    assignedUid: '',
  },
];

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function formatReviewDate(dateStr: string, timeStr: string): string {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return timeStr;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const dow = WEEKDAY_SHORT[d.getDay()];
  return `${dow}, ${m[3]}/${m[2]}${timeStr ? ` às ${timeStr}` : ''}`;
}

export const MontarEscalaWizard: React.FC<MontarEscalaWizardProps> = ({
  teamMembers,
  existingEvents,
  onClose,
  onSuccess,
}) => {
  const { user, createBatchTeamTasks, notify } = useApp();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [presetKey, setPresetKey] = useState<string>('domingo');
  const [eventName, setEventName] = useState<string>('Culto de Celebração');
  const [eventCategory, setEventCategory] = useState<string>('Culto de Domingo');
  const [eventDate, setEventDate] = useState<string>(() => getNextDateForDay(0));
  const [eventTime, setEventTime] = useState<string>('18:00');
  const [posts, setPosts] = useState<WizardPost[]>(INITIAL_WIZARD_POSTS);
  const [pickingPostId, setPickingPostId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSelectPreset = (key: string) => {
    const preset = SERVICE_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    setPresetKey(key);
    setEventName(preset.eventName);
    setEventCategory(preset.category);
    setEventTime(preset.time);
    if (preset.dow >= 0) {
      setEventDate(getNextDateForDay(preset.dow));
    }
  };

  const assignMember = (postId: string, uid: string) => {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, assignedUid: uid } : p))
    );
    setPickingPostId(null);
  };

  const getMemberName = (uid: string) => {
    if (!uid) return '';
    return teamMembers.find((m) => m.uid === uid || m.id === uid)?.name || '';
  };

  const assignedPosts = posts.filter((p) => Boolean(p.assignedUid));

  const handleBack = () => {
    if (pickingPostId) {
      setPickingPostId(null);
      return;
    }
    if (step > 1) {
      setStep((s) => (s - 1) as 1 | 2 | 3);
    } else {
      onClose();
    }
  };

  const handlePublish = async () => {
    if (!eventName.trim() || !eventDate) {
      notify('Preencha o nome e a data do culto.', 'error');
      return;
    }
    if (assignedPosts.length === 0) {
      notify('Escolha pelo menos uma pessoa para publicar a escala.', 'error');
      setStep(2);
      return;
    }

    try {
      setIsSubmitting(true);

      const assignedUsers = assignedPosts
        .map((p) => teamMembers.find((m) => m.uid === p.assignedUid || m.id === p.assignedUid))
        .filter(Boolean) as UserType[];
      const uniqueNames = Array.from(new Set(assignedUsers.map((u) => u.name)));

      let eventId: string | null = null;
      const existingMatch = existingEvents.find(
        (ev) =>
          ev.name.toLowerCase().trim() === eventName.toLowerCase().trim() &&
          ev.date === eventDate
      );

      if (existingMatch) {
        eventId = existingMatch.id;
        const merged = Array.from(new Set([...(existingMatch.responsibles || []), ...uniqueNames]));
        api.updateEvent(existingMatch.id, { responsibles: merged, time: eventTime }).catch(() => {});
      } else {
        const newEvt = await api.createEvent({
          name: eventName.trim(),
          date: eventDate,
          time: eventTime,
          category: eventCategory,
          responsibles: uniqueNames,
          description: `Escala técnica da equipe de mídia para o ${eventName.trim()}.`,
        });
        eventId = newEvt.id;
      }

      const payload: Partial<TeamTask>[] = assignedPosts.map((post) => {
        const member =
          teamMembers.find((m) => m.uid === post.assignedUid || m.id === post.assignedUid) || user;
        return {
          title: post.defaultTitle,
          description: `Posto escalado: ${post.label} — ${eventName.trim()}.`,
          category: post.category,
          eventId,
          eventName: eventName.trim(),
          assignedToUid: member?.uid || post.assignedUid,
          assignedToName: member?.name || 'Membro da Equipe',
          assignedToEmail: member?.email || '',
          assignedToAvatar: member?.avatar || '',
          dueDate: eventDate,
          dueTime: eventTime,
          priority: 'alta',
          status: 'pendente',
          isPrivate: false,
          checklist: post.checklist.map((text, idx) => ({
            id: `c_${Date.now()}_${idx}`,
            text,
            completed: false,
          })),
        };
      });

      await createBatchTeamTasks(payload);
      notify('Escala publicada com sucesso!', 'success');
      onSuccess();
    } catch {
      notify('Erro ao publicar a escala.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const titleByStep: Record<1 | 2 | 3, string> = {
    1: 'Montar escala',
    2: 'Escolher equipe',
    3: 'Revisar',
  };

  return (
    <div className="space-y-5 max-w-md mx-auto pb-4 animate-in fade-in duration-200">
      <HubHeader
        title={titleByStep[step]}
        backLabel={step === 1 ? 'Voltar para Agenda' : 'Voltar'}
        onBack={handleBack}
      />

      {/* Step Indicator Bar */}
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-1 rounded-full transition-colors ${
                idx <= step ? 'bg-[#f5b50a]' : 'bg-ptb-surface-hover'
              }`}
            />
          ))}
        </div>
        <p className="text-xs text-ptb-text-secondary">Passo {step} de 3</p>
      </div>

      {/* STEP 1: Qual culto? */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-2.5">
            <h2 className="text-sm font-bold text-ptb-text">Qual culto?</h2>
            <div className="space-y-2.5">
              {SERVICE_PRESETS.map((preset) => {
                const selected = presetKey === preset.key;
                return (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => handleSelectPreset(preset.key)}
                    className={`w-full ptb-card px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      selected ? 'border-[#f5b50a]/70' : 'hover:bg-ptb-surface'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-ptb-text">{preset.title}</div>
                      <div className="text-xs text-ptb-text-secondary mt-0.5">{preset.subtitle}</div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        selected ? 'border-[#f5b50a]' : 'border-ptb-border-strong'
                      }`}
                    >
                      {selected && <span className="w-2 h-2 rounded-full bg-[#f5b50a]" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {presetKey === 'outro' && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-ptb-text block">Nome do culto</label>
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="Ex: Culto de Natal"
                className="w-full min-h-[46px] px-4 ptb-card text-sm text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ptb-text block">Data</label>
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full min-h-[46px] px-4 ptb-card text-sm text-ptb-text focus:outline-none focus:border-[#f5b50a]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ptb-text block">Horário</label>
            <input
              type="time"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              className="w-full min-h-[46px] px-4 ptb-card text-sm text-ptb-text focus:outline-none focus:border-[#f5b50a]"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              if (!eventDate || !eventName.trim()) {
                notify('Informe o culto e a data para continuar.', 'error');
                return;
              }
              setStep(2);
            }}
            className="w-full min-h-[48px] mt-2 rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors cursor-pointer"
          >
            Continuar
          </button>
        </div>
      )}

      {/* STEP 2: Escolher equipe */}
      {step === 2 && (
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-ptb-text">Quem fica em cada posto?</h2>

          <div className="space-y-2.5">
            {posts.map((post) => {
              const memberName = getMemberName(post.assignedUid);
              const isOpen = pickingPostId === post.id;
              return (
                <div key={post.id} className="ptb-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setPickingPostId(isOpen ? null : post.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-ptb-text">{post.label}</div>
                      <div className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                        {memberName || 'Ninguém escolhido'}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-ptb-gold-text flex items-center gap-0.5 shrink-0">
                      <span>{memberName ? 'Trocar' : 'Escolher'}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </button>

                  {isOpen && (
                    <div className="border-t border-ptb-border bg-ptb-bg/60 divide-y divide-ptb-border max-h-60 overflow-y-auto">
                      <button
                        type="button"
                        onClick={() => assignMember(post.id, '')}
                        className="w-full px-4 py-2.5 text-left text-xs text-ptb-text-secondary hover:bg-ptb-surface cursor-pointer"
                      >
                        Deixar sem responsável
                      </button>
                      {teamMembers.map((member) => {
                        const isPicked = post.assignedUid === member.uid;
                        return (
                          <button
                            key={member.uid}
                            type="button"
                            onClick={() => assignMember(post.id, member.uid)}
                            className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left text-xs hover:bg-ptb-surface cursor-pointer"
                          >
                            <span className="font-semibold text-ptb-text truncate">{member.name}</span>
                            {isPicked && <Check className="w-4 h-4 text-[#f5b50a] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStep(3)}
            className="w-full min-h-[48px] mt-2 rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors cursor-pointer"
          >
            Continuar
          </button>
        </div>
      )}

      {/* STEP 3: Revisar */}
      {step === 3 && (
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-ptb-text">Confira antes de publicar</h2>

          <div className="ptb-highlight-card p-5 space-y-1">
            <div className="text-lg font-bold text-white">{eventName}</div>
            <div className="text-xs ptb-highlight-muted">
              {formatReviewDate(eventDate, eventTime)}
            </div>
          </div>

          <div className="space-y-2.5">
            {posts.map((post) => {
              const memberName = getMemberName(post.assignedUid);
              return (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => {
                    setPickingPostId(post.id);
                    setStep(2);
                  }}
                  className="w-full ptb-card px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-ptb-text">{post.label}</div>
                    <div className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                      {memberName || 'Ninguém escolhido'}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={isSubmitting || assignedPosts.length === 0}
            onClick={() => void handlePublish()}
            className="w-full min-h-[48px] mt-2 rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? 'Publicando...' : 'Publicar escala'}
          </button>
        </div>
      )}
    </div>
  );
};
