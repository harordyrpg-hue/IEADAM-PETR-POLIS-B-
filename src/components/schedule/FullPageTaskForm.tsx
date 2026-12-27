import React, { useState } from 'react';
import { Check, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  ChurchEvent,
  TeamTask,
  TeamTaskCategory,
  TeamTaskPriority,
  User as UserType,
} from '../../types.js';
import { useApp } from '../../context/AppContext.js';
import { HubHeader } from '../ui/HubMenuRow.js';

interface FullPageTaskFormProps {
  task?: TeamTask | null;
  teamMembers: UserType[];
  events: ChurchEvent[];
  defaultSelfPrivate?: boolean;
  canAssignOthers?: boolean;
  onClose: () => void;
  onSaveSingle: (data: Partial<TeamTask>) => Promise<void>;
  onSaveBatch: (batch: Partial<TeamTask>[]) => Promise<void>;
}

const PRIMARY_AREAS: { id: TeamTaskCategory; label: string }[] = [
  { id: 'som', label: 'Som' },
  { id: 'video', label: 'Vídeo' },
  { id: 'fotografia', label: 'Foto' },
  { id: 'projecao', label: 'Projeção' },
];

const EXTRA_AREAS: { id: TeamTaskCategory; label: string }[] = [
  { id: 'transmissao', label: 'Transmissão' },
  { id: 'design_redes', label: 'Design' },
  { id: 'iluminacao', label: 'Iluminação' },
  { id: 'outro', label: 'Outro' },
];

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const FullPageTaskForm: React.FC<FullPageTaskFormProps> = ({
  task,
  teamMembers,
  events,
  defaultSelfPrivate = false,
  canAssignOthers = true,
  onClose,
  onSaveSingle,
  onSaveBatch,
}) => {
  const { user, notify } = useApp();

  const [title, setTitle] = useState(task?.title || '');
  const [category, setCategory] = useState<TeamTaskCategory>(task?.category || 'som');
  const [showMoreAreas, setShowMoreAreas] = useState(
    Boolean(task?.category && EXTRA_AREAS.some((a) => a.id === task.category))
  );

  // People selection (single or multi when creating)
  const [selectedUids, setSelectedUids] = useState<string[]>(() => {
    if (task?.assignedToUid) return [task.assignedToUid];
    if (defaultSelfPrivate && user?.uid) return [user.uid];
    return [];
  });
  const [showMemberPicker, setShowMemberPicker] = useState(false);

  const [dueDate, setDueDate] = useState(task?.dueDate || todayStr());
  const [dueTime, setDueTime] = useState(task?.dueTime || '18:00');
  // Defaults to Toda a equipe (public) unless editing private task or creating private personal task
  const [isPrivate, setIsPrivate] = useState<boolean>(
    task ? Boolean(task.isPrivate) : defaultSelfPrivate
  );

  // Accordion extras
  const [showExtras, setShowExtras] = useState(
    Boolean(task?.description || (task?.checklist && task.checklist.length > 0))
  );
  const [description, setDescription] = useState(task?.description || '');
  const [priority, setPriority] = useState<TeamTaskPriority>(task?.priority || 'media');
  const [eventId, setEventId] = useState(task?.eventId || '');
  const [checklistText, setChecklistText] = useState('');
  const [checklist, setChecklist] = useState<{ id: string; text: string; completed: boolean }[]>(
    task?.checklist ? [...task.checklist] : []
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleMember = (uid: string) => {
    if (task) {
      setSelectedUids([uid]);
      setShowMemberPicker(false);
      return;
    }
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const selectedLabel = () => {
    if (selectedUids.length === 0) return 'Escolher pessoas';
    const names = selectedUids
      .map((uid) => {
        if (user && (uid === user.uid || uid === user.id)) return user.name;
        return teamMembers.find((m) => m.uid === uid || m.id === uid)?.name || '';
      })
      .filter(Boolean);
    if (names.length === 0) return 'Escolher pessoas';
    if (names.length === 1) return names[0];
    return `${names.length} pessoas escolhidas`;
  };

  const addChecklistItem = () => {
    if (!checklistText.trim()) return;
    setChecklist((prev) => [
      ...prev,
      { id: `chk_${Date.now()}_${prev.length}`, text: checklistText.trim(), completed: false },
    ]);
    setChecklistText('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify('Informe o que precisa ser feito.', 'error');
      return;
    }

    const targets = selectedUids.length > 0 ? selectedUids : user?.uid ? [user.uid] : [];
    if (targets.length === 0) {
      notify('Escolha pelo menos uma pessoa.', 'error');
      return;
    }

    const linkedEvent = eventId ? events.find((ev) => ev.id === eventId) || null : null;

    try {
      setIsSubmitting(true);
      if (task) {
        const uid = targets[0];
        const member =
          teamMembers.find((m) => m.uid === uid || m.id === uid) || user;
        await onSaveSingle({
          title: title.trim(),
          category,
          description: description.trim() || undefined,
          priority,
          dueDate,
          dueTime,
          isPrivate,
          eventId: linkedEvent?.id || null,
          eventName: linkedEvent?.name || null,
          assignedToUid: member?.uid || uid,
          assignedToName: member?.name || task.assignedToName,
          assignedToEmail: member?.email || task.assignedToEmail,
          assignedToAvatar: member?.avatar || task.assignedToAvatar,
          checklist,
        });
      } else if (targets.length === 1) {
        const uid = targets[0];
        const member =
          teamMembers.find((m) => m.uid === uid || m.id === uid) || user;
        await onSaveSingle({
          title: title.trim(),
          category,
          description: description.trim() || undefined,
          priority,
          dueDate,
          dueTime,
          status: 'pendente',
          isPrivate,
          eventId: linkedEvent?.id || null,
          eventName: linkedEvent?.name || null,
          assignedToUid: member?.uid || uid,
          assignedToName: member?.name || 'Membro da Equipe',
          assignedToEmail: member?.email || '',
          assignedToAvatar: member?.avatar || '',
          checklist,
        });
      } else {
        const batch: Partial<TeamTask>[] = targets.map((uid) => {
          const member = teamMembers.find((m) => m.uid === uid || m.id === uid) || user;
          return {
            title: title.trim(),
            category,
            description: description.trim() || undefined,
            priority,
            dueDate,
            dueTime,
            status: 'pendente',
            isPrivate,
            eventId: linkedEvent?.id || null,
            eventName: linkedEvent?.name || null,
            assignedToUid: member?.uid || uid,
            assignedToName: member?.name || 'Membro da Equipe',
            assignedToEmail: member?.email || '',
            assignedToAvatar: member?.avatar || '',
            checklist: checklist.map((c, idx) => ({ ...c, id: `chk_${Date.now()}_${idx}` })),
          };
        });
        await onSaveBatch(batch);
      }
      onClose();
    } catch {
      notify('Erro ao salvar a tarefa.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 max-w-md mx-auto pb-4 animate-in fade-in duration-200"
    >
      <HubHeader
        title={task ? 'Editar tarefa' : defaultSelfPrivate ? 'Novo afazer' : 'Nova tarefa'}
        backLabel="Voltar"
        onBack={onClose}
      />

      {/* O que fazer? */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-ptb-text block">O que fazer?</label>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex: operar a mesa de som"
          className="w-full min-h-[48px] px-4 ptb-card text-sm text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
        />
      </div>

      {/* Área */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-ptb-text block">Área</label>
        <div className="flex flex-wrap gap-2">
          {PRIMARY_AREAS.map((a) => {
            const active = category === a.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setCategory(a.id)}
                className={`px-3.5 min-h-[38px] rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#f5b50a] text-[#191b20]'
                    : 'ptb-card text-ptb-text hover:bg-ptb-surface'
                }`}
              >
                {a.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowMoreAreas((p) => !p)}
            className="px-3.5 min-h-[38px] rounded-[12px] ptb-card text-xs font-semibold text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface transition-colors cursor-pointer"
          >
            {showMoreAreas ? 'Menos' : 'Mais'}
          </button>
        </div>

        {showMoreAreas && (
          <div className="flex flex-wrap gap-2 pt-1">
            {EXTRA_AREAS.map((a) => {
              const active = category === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setCategory(a.id)}
                  className={`px-3.5 min-h-[36px] rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#f5b50a] text-[#191b20]'
                      : 'ptb-card text-ptb-text hover:bg-ptb-surface'
                  }`}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Quem? */}
      {canAssignOthers && (
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-ptb-text block">Quem?</label>
          <div className="ptb-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMemberPicker((p) => !p)}
              className="w-full min-h-[48px] px-4 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface transition-colors cursor-pointer"
            >
              <span
                className={`text-sm truncate ${
                  selectedUids.length > 0 ? 'text-ptb-text font-semibold' : 'text-ptb-text-muted'
                }`}
              >
                {selectedLabel()}
              </span>
              <ChevronRight
                className={`w-4 h-4 text-ptb-gold-text shrink-0 transition-transform ${
                  showMemberPicker ? 'rotate-90' : ''
                }`}
              />
            </button>

            {showMemberPicker && (
              <div className="border-t border-ptb-border bg-ptb-bg/60 divide-y divide-ptb-border max-h-56 overflow-y-auto">
                {teamMembers.map((member) => {
                  const isPicked = selectedUids.includes(member.uid);
                  return (
                    <button
                      key={member.uid}
                      type="button"
                      onClick={() => toggleMember(member.uid)}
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
        </div>
      )}

      {/* Quando? */}
      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-ptb-text block">Quando?</label>
        <div className="grid grid-cols-5 gap-2.5">
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="col-span-3 min-h-[48px] px-3.5 ptb-card text-sm text-ptb-text focus:outline-none focus:border-[#f5b50a]"
          />
          <input
            type="time"
            value={dueTime}
            onChange={(e) => setDueTime(e.target.value)}
            className="col-span-2 min-h-[48px] px-3 ptb-card text-sm text-ptb-text focus:outline-none focus:border-[#f5b50a]"
          />
        </div>
      </div>

      {/* Quem pode ver? */}
      <div className="space-y-2">
        <label className="text-xs font-semibold text-ptb-text block">Quem pode ver?</label>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setIsPrivate(false)}
            className={`min-h-[42px] px-3 rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
              !isPrivate
                ? 'bg-[#f5b50a] text-[#191b20]'
                : 'ptb-card text-ptb-text hover:bg-ptb-surface'
            }`}
          >
            Toda a equipe
          </button>
          <button
            type="button"
            onClick={() => setIsPrivate(true)}
            className={`min-h-[42px] px-3 rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
              isPrivate
                ? 'bg-[#f5b50a] text-[#191b20]'
                : 'ptb-card text-ptb-text hover:bg-ptb-surface'
            }`}
          >
            Só os envolvidos
          </button>
        </div>
      </div>

      {/* + Instruções e checklist (collapsed by default) */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setShowExtras((p) => !p)}
          className="text-xs font-semibold text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
        >
          {showExtras ? '− Ocultar instruções e checklist' : '+ Instruções e checklist'}
        </button>

        {showExtras && (
          <div className="ptb-card p-4 space-y-3.5 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-ptb-text-mid block">Instruções</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detalhes e orientações..."
                className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="font-semibold text-ptb-text-mid block">Prioridade</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TeamTaskPriority)}
                  className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border rounded-xl text-ptb-text focus:outline-none focus:border-[#f5b50a]"
                >
                  <option value="baixa">Baixa</option>
                  <option value="media">Média</option>
                  <option value="alta">Alta</option>
                  <option value="urgente">Urgente</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-ptb-text-mid block">Culto vinculado</label>
                <select
                  value={eventId}
                  onChange={(e) => setEventId(e.target.value)}
                  className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border rounded-xl text-ptb-text focus:outline-none focus:border-[#f5b50a]"
                >
                  <option value="">Nenhum</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="font-semibold text-ptb-text-mid block">Checklist</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={checklistText}
                  onChange={(e) => setChecklistText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addChecklistItem();
                    }
                  }}
                  placeholder="Adicionar item..."
                  className="flex-1 px-3 py-2 bg-ptb-bg border border-ptb-border rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
                />
                <button
                  type="button"
                  onClick={addChecklistItem}
                  className="px-3 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {checklist.length > 0 && (
                <div className="space-y-1.5">
                  {checklist.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-ptb-bg border border-ptb-border"
                    >
                      <span className="truncate text-ptb-text">{item.text}</span>
                      <button
                        type="button"
                        onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                        className="text-ptb-text-muted hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Save button */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full min-h-[48px] mt-2 rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
      >
        {isSubmitting ? 'Salvando...' : 'Salvar tarefa'}
      </button>
    </form>
  );
};
