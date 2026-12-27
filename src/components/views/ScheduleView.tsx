import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Edit2,
  FileDown,
  Globe,
  Lock,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  isNoteVisibleOnPersonalScreens,
  isNoteVisibleToUser,
  sortNotesPinnedFirst,
} from '../../utils/noteVisibility.js';
import { useApp } from '../../context/AppContext.js';
import {
  ChurchEvent,
  TeamNote,
  TeamTask,
  TeamTaskCategory,
  User as UserType,
} from '../../types.js';
import { api } from '../../services/api.js';
import {
  exportEventSchedulePDF,
  exportIndividualTaskPDF,
  exportUserSchedulePDF,
} from '../../utils/pdfGenerator.js';
import { getDefaultTabForUser } from '../../utils/accessControl.js';
import { GoldDateSquare, HubHeader } from '../ui/HubMenuRow.js';
import { CompactCalendarView } from '../schedule/CompactCalendarView.js';
import { MontarEscalaWizard } from '../schedule/MontarEscalaWizard.js';
import { FullPageTaskForm } from '../schedule/FullPageTaskForm.js';
import { FullPageNoteForm } from '../schedule/FullPageNoteForm.js';
import { EventModal } from '../events/EventModal.js';

type ScheduleScreen =
  | 'menu'
  | 'my_schedule'
  | 'calendar'
  | 'tasks'
  | 'events'
  | 'notes'
  | 'build_schedule'
  | 'new_task'
  | 'new_note';

const CATEGORY_LABELS: Record<TeamTaskCategory, string> = {
  transmissao: 'Transmissão',
  som: 'Som',
  projecao: 'Projeção',
  fotografia: 'Fotografia',
  video: 'Vídeo',
  design_redes: 'Design',
  iluminacao: 'Iluminação',
  outro: 'Apoio',
};

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function isTaskOverdue(dueDate?: string, dueTime?: string): boolean {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}/.test(dueDate)) return false;
  const now = new Date();
  const [y, m, d] = dueDate.slice(0, 10).split('-').map(Number);
  const timeMatch = (dueTime || '').trim().match(/^(\d{1,2}):(\d{2})/);
  const target = new Date(
    y,
    (m || 1) - 1,
    d || 1,
    timeMatch ? Number(timeMatch[1]) : 23,
    timeMatch ? Number(timeMatch[2]) : 59,
    59
  );
  return target.getTime() < now.getTime();
}

function formatCompactDate(dueDate?: string, dueTime?: string): string {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}/.test(dueDate)) return dueTime || '';
  const [y, m, d] = dueDate.slice(0, 10).split('-').map(Number);
  const obj = new Date(y, (m || 1) - 1, d || 1);
  const label = `${WEEKDAY_SHORT[obj.getDay()]}, ${d} ${MONTH_SHORT[obj.getMonth()]}`;
  return dueTime ? `${label} · ${dueTime}` : label;
}

function formatGroupDateHeading(dueDate?: string): string {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}/.test(dueDate)) return 'Sem data';
  const [y, m, d] = dueDate.slice(0, 10).split('-').map(Number);
  const obj = new Date(y, (m || 1) - 1, d || 1);
  return `${WEEKDAY_SHORT[obj.getDay()]}, ${d} ${MONTH_SHORT[obj.getMonth()]}`;
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

interface ScheduleViewProps {
  initialSubTab?: 'menu' | 'my_schedule';
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({ initialSubTab = 'menu' }) => {
  const {
    user,
    events,
    teamTasks,
    teamNotes,
    ensureTasksAndNotesLoaded,
    ensureMediaLoaded,
    createTeamTask,
    updateTeamTask,
    toggleTaskComplete,
    deleteTeamTask,
    createBatchTeamTasks,
    createTeamNote,
    updateTeamNote,
    deleteTeamNote,
    notify,
    requestConfirm,
    isTransmitting,
    toggleTransmission,
    setActiveTab,
  } = useApp();

  const [screen, setScreen] = useState<ScheduleScreen>(initialSubTab);
  const [returnScreen, setReturnScreen] = useState<ScheduleScreen>('menu');
  const [teamMembers, setTeamMembers] = useState<UserType[]>([]);

  // Form targets
  const [editingTask, setEditingTask] = useState<TeamTask | null>(null);
  const [newTaskSelfPrivate, setNewTaskSelfPrivate] = useState(false);
  const [editingNote, setEditingNote] = useState<TeamNote | null>(null);

  // Minha escala state
  const [myTab, setMyTab] = useState<'todo' | 'done'>('todo');
  const [onlyPrivateFilter, setOnlyPrivateFilter] = useState(false);
  const [mySearch, setMySearch] = useState('');
  const [showMySearch, setShowMySearch] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  // Escala da equipe state
  const [teamAreaFilter, setTeamAreaFilter] = useState<string>('all');
  const [expandedTeamTaskId, setExpandedTeamTaskId] = useState<string | null>(null);

  // Cultos state
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<ChurchEvent | null>(null);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  // Notas state
  const [notesTab, setNotesTab] = useState<'all' | 'pinned'>('all');
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);

  useEffect(() => {
    setScreen(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    ensureTasksAndNotesLoaded();
    ensureMediaLoaded();
    api
      .getUsers()
      .then((users) => setTeamMembers(users))
      .catch(() => {});
  }, [ensureTasksAndNotesLoaded, ensureMediaLoaded]);

  // Leadership check strictly matching app's existing leadership roles
  const isSuperAdmin = user?.role === 'super_admin';
  const canLeadSchedule = user?.role === 'super_admin' || user?.role === 'media_admin';
  const canManageCultos =
    user?.role === 'super_admin' ||
    user?.role === 'media_admin' ||
    user?.role === 'secretaria';

  // Tasks belonging to logged-in user
  const myTasks = useMemo(() => {
    if (!user) return [];
    const uid = user.uid;
    const id = user.id;
    const emailLower = user.email?.trim().toLowerCase();
    const nameLower = user.name?.trim().toLowerCase();

    return teamTasks
      .filter((t) => {
        const uidMatch = Boolean(t.assignedToUid && (t.assignedToUid === uid || t.assignedToUid === id));
        const emailMatch = Boolean(
          emailLower && t.assignedToEmail && t.assignedToEmail.trim().toLowerCase() === emailLower
        );
        const nameMatch = Boolean(
          nameLower && t.assignedToName && t.assignedToName.trim().toLowerCase() === nameLower
        );
        return uidMatch || emailMatch || nameMatch;
      })
      .sort((a, b) =>
        `${a.dueDate || '9999-99-99'} ${a.dueTime || '99:99'}`.localeCompare(
          `${b.dueDate || '9999-99-99'} ${b.dueTime || '99:99'}`
        )
      );
  }, [teamTasks, user]);

  const myPendingTasks = useMemo(
    () => myTasks.filter((t) => t.status !== 'concluido'),
    [myTasks]
  );

  const myNextTask = myPendingTasks[0] || null;
  const myNextTaskOverdue = myNextTask ? isTaskOverdue(myNextTask.dueDate, myNextTask.dueTime) : false;

  const filteredMyTasks = useMemo(() => {
    return myTasks.filter((t) => {
      if (myTab === 'todo' && t.status === 'concluido') return false;
      if (myTab === 'done' && t.status !== 'concluido') return false;
      if (onlyPrivateFilter && !t.isPrivate) return false;
      if (mySearch.trim()) {
        const q = mySearch.trim().toLowerCase();
        const hay = `${t.title} ${t.description || ''} ${t.eventName || ''} ${CATEGORY_LABELS[t.category] || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [myTasks, myTab, onlyPrivateFilter, mySearch]);

  const overdueMyTasks = useMemo(
    () =>
      myTab === 'todo'
        ? filteredMyTasks.filter((t) => isTaskOverdue(t.dueDate, t.dueTime))
        : [],
    [filteredMyTasks, myTab]
  );

  const upcomingMyTasks = useMemo(
    () =>
      myTab === 'todo'
        ? filteredMyTasks.filter((t) => !isTaskOverdue(t.dueDate, t.dueTime))
        : [],
    [filteredMyTasks, myTab]
  );

  const myPrivateCount = useMemo(
    () => myTasks.filter((t) => t.isPrivate === true).length,
    [myTasks]
  );

  // Team tasks respecting strict privacy rules
  const visibleTeamTasks = useMemo(() => {
    return teamTasks
      .filter((task) => {
        if (task.isPrivate) {
          const isAssignee =
            Boolean(task.assignedToUid && (task.assignedToUid === user?.uid || task.assignedToUid === user?.id)) ||
            Boolean(user?.email && task.assignedToEmail?.trim().toLowerCase() === user.email.trim().toLowerCase()) ||
            Boolean(user?.name && task.assignedToName?.trim().toLowerCase() === user.name.trim().toLowerCase());
          const isCreator =
            Boolean(task.createdByUid && (task.createdByUid === user?.uid || task.createdByUid === user?.id)) ||
            Boolean(user?.name && task.createdByName?.trim().toLowerCase() === user.name.trim().toLowerCase());
          if (!isSuperAdmin && !isAssignee && !isCreator) return false;
        }
        return true;
      })
      .sort((a, b) =>
        `${a.dueDate || '9999-99-99'} ${a.dueTime || '99:99'}`.localeCompare(
          `${b.dueDate || '9999-99-99'} ${b.dueTime || '99:99'}`
        )
      );
  }, [teamTasks, user, isSuperAdmin]);

  const filteredTeamTasks = useMemo(() => {
    if (teamAreaFilter === 'all') return visibleTeamTasks;
    return visibleTeamTasks.filter((t) => t.category === teamAreaFilter);
  }, [visibleTeamTasks, teamAreaFilter]);

  const groupedTeamTasks = useMemo(() => {
    const map = new Map<string, TeamTask[]>();
    for (const t of filteredTeamTasks) {
      const key = (t.dueDate || 'sem-data').slice(0, 10);
      const list = map.get(key) || [];
      list.push(t);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [filteredTeamTasks]);

  const sortedEvents = useMemo(
    () =>
      [...events].sort((a, b) =>
        `${a.date || '9999-99-99'} ${a.time || '99:99'}`.localeCompare(
          `${b.date || '9999-99-99'} ${b.time || '99:99'}`
        )
      ),
    [events]
  );

  const allPersonalNotes = useMemo(
    () => sortNotesPinnedFirst(teamNotes.filter((n) => isNoteVisibleOnPersonalScreens(n, user))),
    [teamNotes, user]
  );

  const allVisibleNotes = useMemo(
    () => sortNotesPinnedFirst(teamNotes.filter((n) => isNoteVisibleToUser(n, user))),
    [teamNotes, user]
  );

  const visibleNotes = useMemo(
    () => (notesTab === 'pinned' ? allVisibleNotes.filter((n) => n.isPinned) : allVisibleNotes),
    [allVisibleNotes, notesTab]
  );

  const handleSharePublicSchedule = async () => {
    const url = `${window.location.origin}/?escala=1`;
    const copied = await copyTextSafely(url);
    if (copied) {
      notify('Link público da escala copiado!', 'success');
    } else {
      notify(`Link da escala: ${url}`, 'info');
    }
  };

  const handleToggleChecklistItem = async (task: TeamTask, itemId: string) => {
    const nextChecklist = (task.checklist || []).map((c) =>
      c.id === itemId ? { ...c, completed: !c.completed } : c
    );
    await updateTeamTask(task.id, { checklist: nextChecklist });
  };

  const handleDeleteTask = async (task: TeamTask) => {
    const ok = await requestConfirm({
      title: 'Excluir tarefa',
      message: `Deseja excluir "${task.title}"?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (ok) {
      await deleteTeamTask(task.id);
    }
  };

  const handleDeleteNote = async (note: TeamNote) => {
    const ok = await requestConfirm({
      title: 'Excluir nota',
      message: `Deseja excluir "${note.title}"?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (ok) {
      await deleteTeamNote(note.id);
    }
  };

  const handleExportMySchedulePDF = () => {
    if (!user) return;
    if (myTasks.length === 0) {
      notify('Você não possui tarefas na sua escala no momento.', 'info');
      return;
    }
    exportUserSchedulePDF(
      { name: user.name, email: user.email, roleLabel: user.roleLabel },
      myTasks,
      events
    );
    notify('PDF da sua escala gerado!', 'success');
  };

  const openFullTaskForm = (opts: {
    task?: TeamTask | null;
    selfPrivate?: boolean;
    from: ScheduleScreen;
  }) => {
    setEditingTask(opts.task || null);
    setNewTaskSelfPrivate(Boolean(opts.selfPrivate));
    setReturnScreen(opts.from);
    setScreen('new_task');
  };

  const openFullNoteForm = (note: TeamNote | null, from: ScheduleScreen) => {
    setEditingNote(note);
    setReturnScreen(from);
    setScreen('new_note');
  };

  // ==========================================
  // FULL-PAGE CREATION FLOWS (NO DOUBLE SCROLL)
  // ==========================================
  if (screen === 'build_schedule') {
    return (
      <MontarEscalaWizard
        teamMembers={teamMembers}
        existingEvents={events}
        onClose={() => setScreen('menu')}
        onSuccess={() => setScreen('tasks')}
      />
    );
  }

  if (screen === 'new_task') {
    return (
      <FullPageTaskForm
        task={editingTask}
        teamMembers={teamMembers}
        events={events}
        defaultSelfPrivate={newTaskSelfPrivate}
        canAssignOthers={canLeadSchedule || Boolean(editingTask)}
        onClose={() => {
          setEditingTask(null);
          setScreen(returnScreen);
        }}
        onSaveSingle={async (data) => {
          if (editingTask) {
            await updateTeamTask(editingTask.id, data);
          } else {
            await createTeamTask(data);
          }
        }}
        onSaveBatch={async (batch) => {
          await createBatchTeamTasks(batch);
        }}
      />
    );
  }

  if (screen === 'new_note') {
    return (
      <FullPageNoteForm
        note={editingNote}
        teamMembers={teamMembers}
        onClose={() => {
          setEditingNote(null);
          setScreen(returnScreen);
        }}
        onSave={async (data) => {
          if (editingNote) {
            await updateTeamNote(editingNote.id, data);
          } else {
            await createTeamNote(data);
          }
        }}
      />
    );
  }

  // Helper to render compact task card in Minha escala
  const renderMyTaskCard = (task: TeamTask) => {
    const isExpanded = expandedTaskId === task.id;
    const isDone = task.status === 'concluido';
    const relatedEvent = task.eventId
      ? events.find((e) => e.id === task.eventId)
      : null;

    return (
      <div key={task.id} className="ptb-card p-4 space-y-3.5">
        <div className="flex items-start gap-3.5">
          <GoldDateSquare date={task.dueDate} size="md" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-bold text-ptb-text leading-snug break-words">
                {task.title}
              </h3>
              {task.isPrivate && (
                <span
                  title="Afazer privado (só os envolvidos veem)"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-ptb-surface text-ptb-text-secondary text-[10px] font-semibold shrink-0"
                >
                  <Lock className="w-3 h-3" />
                  <span>Privado</span>
                </span>
              )}
            </div>
            <p className="text-xs text-ptb-text-secondary">
              {[task.dueTime || null, CATEGORY_LABELS[task.category] || 'Apoio']
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void toggleTaskComplete(task.id, task.status)}
          className={`w-full min-h-[44px] rounded-[12px] font-bold text-sm transition-colors cursor-pointer ${
            isDone
              ? 'bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border-strong'
              : 'bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20]'
          }`}
        >
          {isDone ? 'Reabrir tarefa' : 'Concluir'}
        </button>

        <div className="text-center">
          <button
            type="button"
            onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
            className="text-xs font-semibold text-ptb-gold-text hover:underline cursor-pointer"
          >
            {isExpanded ? 'Ocultar detalhes' : 'Ver detalhes'}
          </button>
        </div>

        {isExpanded && (
          <div className="pt-3 border-t border-ptb-border space-y-3 text-xs">
            {task.eventName && (
              <p className="text-ptb-text-secondary">
                Culto: <span className="font-semibold text-ptb-text">{task.eventName}</span>
              </p>
            )}
            {task.createdByName && (
              <p className="text-ptb-text-secondary">
                Solicitado por:{' '}
                <span className="font-semibold text-ptb-text">{task.createdByName}</span>
              </p>
            )}
            {task.description && (
              <p className="text-ptb-text-mid leading-relaxed whitespace-pre-wrap">
                {task.description}
              </p>
            )}

            {task.checklist && task.checklist.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-ptb-text">Checklist</p>
                {task.checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleToggleChecklistItem(task, item.id)}
                    className="w-full flex items-center gap-2.5 py-1.5 text-left cursor-pointer"
                  >
                    <span
                      className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        item.completed
                          ? 'bg-[#f5b50a] border-[#f5b50a] text-[#191b20]'
                          : 'border-ptb-border-strong'
                      }`}
                    >
                      {item.completed && <Check className="w-3 h-3" />}
                    </span>
                    <span
                      className={
                        item.completed
                          ? 'line-through text-ptb-text-muted'
                          : 'text-ptb-text-mid'
                      }
                    >
                      {item.text}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  exportIndividualTaskPDF(task, relatedEvent || null);
                  notify('PDF da tarefa gerado!', 'success');
                }}
                className="px-3 py-1.5 rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-ptb-gold-text" />
                <span>PDF</span>
              </button>

              {(canLeadSchedule || task.isPrivate || task.createdByUid === user?.uid) && (
                <>
                  <button
                    type="button"
                    onClick={() => openFullTaskForm({ task, from: 'my_schedule' })}
                    className="px-3 py-1.5 rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit2 className="w-3.5 h-3.5 text-ptb-gold-text" />
                    <span>Editar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDeleteTask(task)}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 dark:text-rose-400 font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Menu row helper matching exact agenda-nova_30651fd2.png style
  const renderMenuRow = (opts: {
    title: string;
    description: string;
    badge?: number;
    onClick: () => void;
    tone?: 'default' | 'live';
  }) => (
    <button
      type="button"
      onClick={opts.onClick}
      className={`w-full ptb-card px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
        opts.tone === 'live'
          ? 'border-rose-500/50 bg-rose-500/10 hover:bg-rose-500/15'
          : 'hover:bg-ptb-surface hover:border-ptb-gold-border'
      }`}
    >
      <div className="min-w-0">
        <div className="text-[15px] font-bold text-ptb-text leading-snug">
          {opts.title}
        </div>
        <div className="text-xs text-ptb-text-secondary mt-0.5 leading-snug">
          {opts.description}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {typeof opts.badge === 'number' && opts.badge > 0 && (
          <span className="text-xs font-bold text-ptb-gold-text tabular-nums">
            {opts.badge}
          </span>
        )}
        <ChevronRight className="w-4 h-4 text-ptb-gold-text" />
      </div>
    </button>
  );

  const screenTitles: Record<Exclude<ScheduleScreen, 'build_schedule' | 'new_task' | 'new_note'>, string> = {
    menu: 'Agenda',
    my_schedule: 'Minha escala',
    calendar: 'Calendário',
    tasks: 'Escala da equipe',
    events: 'Cultos',
    notes: 'Notas',
  };

  return (
    <div className="space-y-5 max-w-md mx-auto pb-4 animate-in fade-in duration-200">
      <HubHeader
        title={screenTitles[screen]}
        backLabel={screen === 'menu' ? 'Voltar para o início' : 'Voltar para Agenda'}
        onBack={() => {
          if (screen === 'menu') {
            setActiveTab(getDefaultTabForUser(user));
          } else {
            setScreen('menu');
          }
        }}
      />

      {/* ==========================================
          1. MENU DA AGENDA
         ========================================== */}
      {screen === 'menu' && (
        <div className="space-y-5">
          {/* Top highlight card: Próxima escala */}
          <button
            type="button"
            onClick={() => {
              setMyTab('todo');
              setScreen('my_schedule');
            }}
            className="w-full ptb-highlight-card p-5 text-left cursor-pointer hover:opacity-95 transition-opacity block space-y-1"
          >
            <p className="text-xs font-semibold text-[#f5b50a]">Próxima escala</p>
            {myNextTask ? (
              <>
                <h2 className="text-lg font-bold text-white leading-snug break-words">
                  {myNextTask.title}
                </h2>
                <p className="text-xs ptb-highlight-muted">
                  {formatCompactDate(myNextTask.dueDate, myNextTask.dueTime)}
                  {myNextTaskOverdue ? ' · atrasada' : ''}
                </p>
              </>
            ) : (
              <>
                <h2 className="text-base font-bold text-white">Nenhuma escala marcada</h2>
                <p className="text-xs ptb-highlight-muted">Toque para abrir sua escala</p>
              </>
            )}
          </button>

          {/* Group: Minha agenda */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-ptb-text px-0.5">Minha agenda</h3>
            <div className="space-y-2.5">
              {renderMenuRow({
                title: 'Minha escala',
                description: 'Suas tarefas',
                badge: myPendingTasks.length,
                onClick: () => {
                  setMyTab('todo');
                  setScreen('my_schedule');
                },
              })}
              {renderMenuRow({
                title: 'Calendário',
                description: 'Mês e dia',
                onClick: () => setScreen('calendar'),
              })}
            </div>
          </section>

          {/* Group: Equipe */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-ptb-text px-0.5">Equipe</h3>
            <div className="space-y-2.5">
              {renderMenuRow({
                title: 'Escala da equipe',
                description: 'Tarefas de todos',
                badge: visibleTeamTasks.length,
                onClick: () => setScreen('tasks'),
              })}
              {renderMenuRow({
                title: 'Cultos',
                description: 'Programação',
                onClick: () => setScreen('events'),
              })}
              {renderMenuRow({
                title: 'Notas',
                description: 'Mural de avisos',
                onClick: () => setScreen('notes'),
              })}
              {renderMenuRow({
                title: 'Compartilhar escala',
                description: 'Copiar link público',
                onClick: () => void handleSharePublicSchedule(),
              })}
              {renderMenuRow({
                title: isTransmitting ? 'Parar transmissão' : 'Transmitir',
                description: isTransmitting ? 'Telão no ar agora' : 'Enviar para o telão',
                tone: isTransmitting ? 'live' : 'default',
                onClick: () => toggleTransmission(),
              })}
            </div>
          </section>

          {/* Group: Liderança (ONLY for leaders) */}
          {canLeadSchedule && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-bold text-ptb-text px-0.5">Liderança</h3>
              <div className="space-y-2.5">
                {renderMenuRow({
                  title: 'Montar escala',
                  description: 'Culto completo em 3 passos',
                  onClick: () => setScreen('build_schedule'),
                })}
                {renderMenuRow({
                  title: 'Nova tarefa',
                  description: 'Para uma ou mais pessoas',
                  onClick: () =>
                    openFullTaskForm({ task: null, selfPrivate: false, from: 'menu' }),
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ==========================================
          2. MINHA ESCALA (com afazeres privados movidos do Perfil)
         ========================================== */}
      {screen === 'my_schedule' && (
        <div className="space-y-4">
          {/* Tabs: A fazer (X) | Concluídas */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMyTab('todo')}
              className={`px-4 min-h-[38px] rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
                myTab === 'todo'
                  ? 'bg-[#f5b50a] text-[#191b20]'
                  : 'ptb-card text-ptb-text hover:bg-ptb-surface'
              }`}
            >
              A fazer ({myPendingTasks.length})
            </button>

            <button
              type="button"
              onClick={() => setMyTab('done')}
              className={`px-4 min-h-[38px] rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
                myTab === 'done'
                  ? 'bg-[#f5b50a] text-[#191b20]'
                  : 'ptb-card text-ptb-text hover:bg-ptb-surface'
              }`}
            >
              Concluídas
            </button>
          </div>

          {/* Secondary compact controls for moved private tasks & PDF */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                openFullTaskForm({ task: null, selfPrivate: true, from: 'my_schedule' })
              }
              className="px-3 min-h-[34px] rounded-[10px] ptb-card hover:border-ptb-gold-border text-xs font-semibold text-ptb-text flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-ptb-gold-text" />
              <span>Novo afazer</span>
            </button>

            <button
              type="button"
              onClick={() => setOnlyPrivateFilter((p) => !p)}
              className={`px-3 min-h-[34px] rounded-[10px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                onlyPrivateFilter
                  ? 'bg-ptb-gold-soft border border-ptb-gold-border text-ptb-gold-text'
                  : 'ptb-card text-ptb-text-secondary hover:text-ptb-text'
              }`}
            >
              <Lock className="w-3 h-3" />
              <span>Privados{myPrivateCount > 0 ? ` (${myPrivateCount})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowMySearch((p) => !p)}
              className={`px-3 min-h-[34px] rounded-[10px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                showMySearch
                  ? 'bg-ptb-gold-soft border border-ptb-gold-border text-ptb-gold-text'
                  : 'ptb-card text-ptb-text-secondary hover:text-ptb-text'
              }`}
            >
              <Search className="w-3 h-3" />
              <span>Buscar</span>
            </button>

            <button
              type="button"
              onClick={handleExportMySchedulePDF}
              className="px-3 min-h-[34px] rounded-[10px] ptb-card hover:border-ptb-gold-border text-xs font-semibold text-ptb-text-secondary hover:text-ptb-text flex items-center gap-1.5 cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5 text-ptb-gold-text" />
              <span>PDF</span>
            </button>
          </div>

          {showMySearch && (
            <input
              type="text"
              value={mySearch}
              onChange={(e) => setMySearch(e.target.value)}
              placeholder="Buscar tarefa ou culto..."
              className="w-full min-h-[42px] px-4 ptb-card text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
            />
          )}

          {myTab === 'todo' ? (
            <div className="space-y-5">
              {/* Atrasadas */}
              {overdueMyTasks.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-sm font-bold text-ptb-text px-0.5">Atrasadas</h3>
                  <div className="space-y-3">{overdueMyTasks.map(renderMyTaskCard)}</div>
                </section>
              )}

              {/* Próximas */}
              <section className="space-y-2.5">
                <h3 className="text-sm font-bold text-ptb-text px-0.5">Próximas</h3>
                {upcomingMyTasks.length > 0 ? (
                  <div className="space-y-3">{upcomingMyTasks.map(renderMyTaskCard)}</div>
                ) : (
                  <div className="ptb-card px-4 py-3.5 text-xs text-ptb-text-secondary">
                    Nenhuma outra escala marcada.
                  </div>
                )}
              </section>

              {/* Notas e avisos visíveis na Minha escala */}
              {allPersonalNotes.length > 0 && (
                <section className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between px-0.5">
                    <h3 className="text-sm font-bold text-ptb-text">Notas</h3>
                    <button
                      type="button"
                      onClick={() => openFullNoteForm(null, 'my_schedule')}
                      className="text-xs font-semibold text-ptb-gold-text hover:underline cursor-pointer"
                    >
                      + Nova nota
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {allPersonalNotes.slice(0, 5).map((note) => {
                      const isExpanded = expandedNoteId === note.id;
                      return (
                        <div
                          key={note.id}
                          className="ptb-card border-l-[3px] border-l-[#f5b50a] p-4 space-y-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedNoteId(isExpanded ? null : note.id)}
                            className="w-full text-left cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {note.isPinned && (
                                  <Pin className="w-3 h-3 text-[#f5b50a] shrink-0 fill-current" />
                                )}
                                <h4 className="text-sm font-bold text-ptb-text truncate">
                                  {note.title}
                                </h4>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                                  note.isPrivate
                                    ? 'bg-ptb-surface text-ptb-text-secondary'
                                    : 'bg-ptb-gold-soft text-ptb-gold-text'
                                }`}
                              >
                                {note.isPrivate ? (
                                  <>
                                    <Lock className="w-2.5 h-2.5" />
                                    <span>Privada</span>
                                  </>
                                ) : (
                                  <>
                                    <Globe className="w-2.5 h-2.5" />
                                    <span>Geral</span>
                                  </>
                                )}
                              </span>
                            </div>
                            <p
                              className={`text-xs text-ptb-text-secondary leading-relaxed whitespace-pre-wrap ${
                                isExpanded ? '' : 'line-clamp-2'
                              }`}
                            >
                              {note.content}
                            </p>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredMyTasks.length > 0 ? (
                filteredMyTasks.map(renderMyTaskCard)
              ) : (
                <div className="ptb-card p-6 text-center space-y-1.5">
                  <CheckCircle2 className="w-8 h-8 text-ptb-text-muted mx-auto" />
                  <p className="text-sm font-semibold text-ptb-text">Nenhuma tarefa concluída</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==========================================
          3. CALENDÁRIO
         ========================================== */}
      {screen === 'calendar' && (
        <CompactCalendarView
          events={events}
          tasks={visibleTeamTasks}
          onExportSuccess={(msg) => notify(msg, 'success')}
        />
      )}

      {/* ==========================================
          4. ESCALA DA EQUIPE
         ========================================== */}
      {screen === 'tasks' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ptb-text block">Mostrar</label>
            <select
              value={teamAreaFilter}
              onChange={(e) => setTeamAreaFilter(e.target.value)}
              className="w-full min-h-[46px] px-4 ptb-card text-sm text-ptb-text focus:outline-none focus:border-[#f5b50a] cursor-pointer"
            >
              <option value="all">Todas as áreas</option>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {groupedTeamTasks.length === 0 ? (
            <div className="ptb-card p-6 text-center text-xs text-ptb-text-secondary">
              Nenhuma tarefa encontrada.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedTeamTasks.map(([dateKey, items]) => (
                <section key={dateKey} className="space-y-2">
                  <h3 className="text-sm font-bold text-ptb-text px-0.5">
                    {dateKey === 'sem-data' ? 'Sem data' : formatGroupDateHeading(dateKey)}
                  </h3>
                  <div className="ptb-card divide-y divide-ptb-border overflow-hidden">
                    {items.map((task) => {
                      const overdue =
                        task.status !== 'concluido' && isTaskOverdue(task.dueDate, task.dueTime);
                      const isExpanded = expandedTeamTaskId === task.id;
                      return (
                        <div key={task.id} className="px-4 py-3.5 space-y-2.5">
                          <button
                            type="button"
                            onClick={() => setExpandedTeamTaskId(isExpanded ? null : task.id)}
                            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-bold text-ptb-text truncate">
                                  {task.title}
                                </span>
                                {task.isPrivate && (
                                  <Lock className="w-3 h-3 text-ptb-text-muted shrink-0" />
                                )}
                              </div>
                              <p className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                                {[task.assignedToName, task.dueTime].filter(Boolean).join(' · ')}
                              </p>
                            </div>

                            <span
                              className={`text-xs font-bold shrink-0 ${
                                task.status === 'concluido'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : overdue
                                  ? 'text-ptb-gold-text'
                                  : 'text-ptb-gold-text/80'
                              }`}
                            >
                              {task.status === 'concluido'
                                ? 'Concluída'
                                : overdue
                                ? 'Atrasada'
                                : 'Pendente'}
                            </span>
                          </button>

                          {isExpanded && (
                            <div className="pt-2 border-t border-ptb-border flex flex-wrap items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={() => void toggleTaskComplete(task.id, task.status)}
                                className="px-3 py-1.5 rounded-lg bg-[#f5b50a] text-[#191b20] font-bold cursor-pointer"
                              >
                                {task.status === 'concluido' ? 'Reabrir' : 'Concluir'}
                              </button>
                              <button
                                type="button"
                                onClick={() => exportIndividualTaskPDF(task, null)}
                                className="px-3 py-1.5 rounded-lg bg-ptb-surface text-ptb-text font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <FileDown className="w-3.5 h-3.5 text-ptb-gold-text" />
                                <span>PDF</span>
                              </button>
                              {(canLeadSchedule || task.createdByUid === user?.uid) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openFullTaskForm({ task, from: 'tasks' })}
                                    className="px-3 py-1.5 rounded-lg bg-ptb-surface text-ptb-text font-semibold cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteTask(task)}
                                    className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 dark:text-rose-400 font-semibold cursor-pointer"
                                  >
                                    Excluir
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {canLeadSchedule && (
            <button
              type="button"
              onClick={() =>
                openFullTaskForm({ task: null, selfPrivate: false, from: 'tasks' })
              }
              className="w-full min-h-[48px] rounded-[14px] ptb-card hover:border-ptb-gold-border text-ptb-text font-bold text-sm cursor-pointer"
            >
              Nova tarefa
            </button>
          )}
        </div>
      )}

      {/* ==========================================
          5. CULTOS
         ========================================== */}
      {screen === 'events' && (
        <div className="space-y-4">
          <h3 className="text-sm font-bold text-ptb-text px-0.5">Próximos cultos</h3>

          {sortedEvents.length === 0 ? (
            <div className="ptb-card p-6 text-center text-xs text-ptb-text-secondary">
              Nenhum culto cadastrado ainda.
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedEvents.map((ev) => {
                const isExpanded = expandedEventId === ev.id;
                const related = visibleTeamTasks.filter(
                  (t) => t.eventId === ev.id || (t.eventName && t.eventName === ev.name)
                );
                return (
                  <div key={ev.id} className="ptb-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedEventId(isExpanded ? null : ev.id)}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-ptb-text truncate">{ev.name}</div>
                        <div className="text-xs text-ptb-text-secondary mt-0.5">
                          {formatCompactDate(ev.date, ev.time)}
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-3.5 pt-2.5 border-t border-ptb-border flex flex-wrap items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            exportEventSchedulePDF(ev, related);
                            notify('PDF do culto gerado!', 'success');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-ptb-surface text-ptb-text font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5 text-ptb-gold-text" />
                          <span>PDF da escala</span>
                        </button>
                        {canManageCultos && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEvent(ev);
                              setIsEventModalOpen(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-ptb-surface text-ptb-text font-semibold cursor-pointer"
                          >
                            Editar culto
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canManageCultos && (
            <button
              type="button"
              onClick={() => {
                setEditingEvent(null);
                setIsEventModalOpen(true);
              }}
              className="w-full min-h-[48px] ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border text-ptb-text font-bold text-sm transition-colors cursor-pointer"
            >
              Cadastrar culto
            </button>
          )}
        </div>
      )}

      {/* ==========================================
          6. NOTAS
         ========================================== */}
      {screen === 'notes' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotesTab('all')}
              className={`px-4 min-h-[38px] rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
                notesTab === 'all'
                  ? 'bg-[#f5b50a] text-[#191b20]'
                  : 'ptb-card text-ptb-text hover:bg-ptb-surface'
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() => setNotesTab('pinned')}
              className={`px-4 min-h-[38px] rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
                notesTab === 'pinned'
                  ? 'bg-[#f5b50a] text-[#191b20]'
                  : 'ptb-card text-ptb-text hover:bg-ptb-surface'
              }`}
            >
              Fixadas
            </button>
          </div>

          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-ptb-text px-0.5">Mural</h3>

            {visibleNotes.length === 0 ? (
              <div className="ptb-card p-6 text-center text-xs text-ptb-text-secondary">
                {notesTab === 'pinned' ? 'Nenhuma nota fixada.' : 'Nenhum aviso publicado ainda.'}
              </div>
            ) : (
              <div className="space-y-3">
                {visibleNotes.map((note) => {
                  const isExpanded = expandedNoteId === note.id;
                  return (
                    <div
                      key={note.id}
                      className="ptb-card border-l-[3px] border-l-[#f5b50a] p-4 space-y-2"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedNoteId(isExpanded ? null : note.id)}
                        className="w-full text-left cursor-pointer space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {note.isPinned && (
                              <Pin className="w-3.5 h-3.5 text-[#f5b50a] shrink-0 fill-current" />
                            )}
                            <h4 className="text-sm font-bold text-ptb-text leading-snug truncate">
                              {note.title}
                            </h4>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                              note.isPrivate
                                ? 'bg-ptb-surface text-ptb-text-secondary'
                                : 'bg-ptb-gold-soft text-ptb-gold-text'
                            }`}
                          >
                            {note.isPrivate ? (
                              <>
                                <Lock className="w-2.5 h-2.5" />
                                <span>Privada</span>
                              </>
                            ) : note.publicOnly ? (
                              <>
                                <Globe className="w-2.5 h-2.5" />
                                <span>Só público</span>
                              </>
                            ) : (
                              <>
                                <Globe className="w-2.5 h-2.5" />
                                <span>Geral</span>
                              </>
                            )}
                          </span>
                        </div>
                        <p
                          className={`text-xs text-ptb-text-secondary leading-relaxed whitespace-pre-wrap ${
                            isExpanded ? '' : 'line-clamp-2'
                          }`}
                        >
                          {note.content}
                        </p>
                        {note.isPrivate && note.targetNames && note.targetNames.length > 0 && (
                          <p className="text-[10px] text-ptb-text-muted pt-0.5">
                            Visível para: {note.targetNames.join(', ')}
                          </p>
                        )}
                      </button>

                      {isExpanded && (
                        <div className="pt-2.5 border-t border-ptb-border flex flex-wrap items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              void updateTeamNote(note.id, { isPinned: !note.isPinned })
                            }
                            className="px-3 py-1.5 rounded-lg bg-ptb-surface text-ptb-text font-semibold cursor-pointer"
                          >
                            {note.isPinned ? 'Desafixar' : 'Fixar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openFullNoteForm(note, 'notes')}
                            className="px-3 py-1.5 rounded-lg bg-ptb-surface text-ptb-text font-semibold cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteNote(note)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-500 dark:text-rose-400 font-semibold cursor-pointer"
                          >
                            Excluir
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <button
            type="button"
            onClick={() => openFullNoteForm(null, 'notes')}
            className="w-full min-h-[48px] mt-2 rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors cursor-pointer"
          >
            Nova nota
          </button>
        </div>
      )}

      {/* Existing EventModal for Cultos create/edit */}
      <EventModal
        isOpen={isEventModalOpen}
        event={editingEvent}
        onClose={() => {
          setIsEventModalOpen(false);
          setEditingEvent(null);
        }}
        onSuccess={() => {}}
      />
    </div>
  );
};
