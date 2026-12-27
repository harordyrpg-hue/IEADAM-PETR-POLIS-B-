import React, { useState } from 'react';
import { Check, ChevronRight, Globe, Lock } from 'lucide-react';
import { TeamNote, User as UserType } from '../../types.js';
import { HubHeader } from '../ui/HubMenuRow.js';

interface FullPageNoteFormProps {
  note?: TeamNote | null;
  teamMembers?: UserType[];
  onClose: () => void;
  onSave: (data: Partial<TeamNote>) => Promise<void>;
}

const NOTE_TYPES = ['Alinhamento', 'Lembrete', 'Ata'];
const NOTE_COLORS: { id: 'amber' | 'emerald' | 'sky' | 'rose' | 'purple' | 'stone'; dot: string }[] = [
  { id: 'amber', dot: 'bg-[#f5b50a]' },
  { id: 'emerald', dot: 'bg-emerald-500' },
  { id: 'sky', dot: 'bg-sky-500' },
  { id: 'rose', dot: 'bg-rose-500' },
  { id: 'purple', dot: 'bg-purple-500' },
  { id: 'stone', dot: 'bg-ptb-border-strong' },
];

export const FullPageNoteForm: React.FC<FullPageNoteFormProps> = ({
  note,
  teamMembers = [],
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(note?.title || '');
  const [content, setContent] = useState(note?.content || '');
  const [category, setCategory] = useState(note?.category || 'Alinhamento');
  const [visibility, setVisibility] = useState<'general' | 'private' | 'public_only'>(() => {
    if (note?.isPrivate) return 'private';
    if (note?.publicOnly) return 'public_only';
    return 'general';
  });
  const [selectedUids, setSelectedUids] = useState<string[]>(
    Array.isArray(note?.targetUids) ? note.targetUids : []
  );
  const [showMemberPicker, setShowMemberPicker] = useState(false);
  const [isPinned, setIsPinned] = useState<boolean>(Boolean(note?.isPinned));
  const [showExtras, setShowExtras] = useState(false);
  const [color, setColor] = useState<'amber' | 'emerald' | 'sky' | 'rose' | 'purple' | 'stone'>(
    note?.color || 'amber'
  );
  const [tagsInput, setTagsInput] = useState(note?.tags ? note.tags.join(', ') : '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const toggleMember = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const selectedLabel = () => {
    if (selectedUids.length === 0) return 'Marcar usuários (opcional)';
    const names = selectedUids
      .map((uid) => teamMembers.find((m) => m.uid === uid || m.id === uid)?.name || '')
      .filter(Boolean);
    if (names.length === 0) return `${selectedUids.length} selecionado(s)`;
    if (names.length <= 2) return names.join(', ');
    return `${names.length} usuários marcados`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    try {
      setIsSubmitting(true);
      const tags = tagsInput
        .split(',')
        .map((t) => t.trim().replace(/^#/, ''))
        .filter(Boolean);

      const isPrivate = visibility === 'private';
      const publicOnly = visibility === 'public_only';
      const targetUids = isPrivate ? selectedUids : [];
      const targetNames = isPrivate
        ? selectedUids
            .map((uid) => teamMembers.find((m) => m.uid === uid || m.id === uid)?.name || '')
            .filter(Boolean)
        : [];

      await onSave({
        title: title.trim(),
        content: content.trim(),
        category,
        color,
        isPinned,
        isPrivate,
        publicOnly,
        targetUids,
        targetNames,
        tags,
      });
      onClose();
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
        title={note ? 'Editar nota' : 'Nova nota'}
        backLabel="Voltar"
        onBack={onClose}
      />

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-ptb-text block">Título</label>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex: alinhamento de domingo"
          className="w-full min-h-[48px] px-4 ptb-card text-sm text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-ptb-text block">Aviso</label>
        <textarea
          rows={5}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Escreva aqui..."
          className="w-full px-4 py-3 ptb-card text-sm text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a] resize-none"
        />
      </div>

      <div className="space-y-2">
        <label className="text-xs font-semibold text-ptb-text block">Tipo</label>
        <div className="flex flex-wrap gap-2">
          {NOTE_TYPES.map((t) => {
            const active = category === t;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setCategory(t)}
                className={`px-4 min-h-[38px] rounded-[12px] text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#f5b50a] text-[#191b20]'
                    : 'ptb-card text-ptb-text hover:bg-ptb-surface'
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>
      </div>

      {/* Visibilidade: Geral vs Privada vs Somente painel público */}
      <div className="space-y-2.5">
        <label className="text-xs font-semibold text-ptb-text block">Quem pode ver?</label>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setVisibility('general');
              setShowMemberPicker(false);
            }}
            className={`min-h-[44px] px-3 rounded-[12px] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              visibility === 'general'
                ? 'bg-[#f5b50a] text-[#191b20]'
                : 'ptb-card text-ptb-text hover:bg-ptb-surface'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Geral</span>
          </button>

          <button
            type="button"
            onClick={() => setVisibility('private')}
            className={`min-h-[44px] px-3 rounded-[12px] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              visibility === 'private'
                ? 'bg-[#f5b50a] text-[#191b20]'
                : 'ptb-card text-ptb-text hover:bg-ptb-surface'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Privada</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setVisibility('public_only');
            setShowMemberPicker(false);
          }}
          className={`w-full min-h-[44px] px-3.5 rounded-[12px] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
            visibility === 'public_only'
              ? 'bg-[#f5b50a] text-[#191b20]'
              : 'ptb-card text-ptb-text hover:bg-ptb-surface'
          }`}
        >
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span>Postar somente no painel público da escala</span>
        </button>

        <p className="text-[11px] text-ptb-text-secondary px-0.5 leading-snug">
          {visibility === 'private'
            ? 'Visível apenas para você e os usuários marcados abaixo. Nunca aparece no painel público.'
            : visibility === 'public_only'
            ? 'Aparece apenas no link público da escala (/?escala=1). Não aparece no Início, Perfil nem Minha escala.'
            : 'Visível para todos os membros, no Início, no Perfil, na Minha escala e no painel público.'}
        </p>

        {visibility === 'private' && (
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
                {teamMembers.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-ptb-text-secondary">
                    Nenhum usuário carregado.
                  </p>
                ) : (
                  teamMembers.map((member) => {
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
                  })
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => setIsPinned((p) => !p)}
        className={`w-full ptb-card px-4 py-3.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
          isPinned ? 'border-[#f5b50a]/70' : 'hover:bg-ptb-surface'
        }`}
      >
        <div className="min-w-0">
          <div className="text-sm font-bold text-ptb-text">Fixar no topo</div>
          <div className="text-xs text-ptb-text-secondary mt-0.5">
            Aparece primeiro no mural
          </div>
        </div>
        <span
          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
            isPinned ? 'border-[#f5b50a]' : 'border-ptb-border-strong'
          }`}
        >
          {isPinned && <span className="w-2 h-2 rounded-full bg-[#f5b50a]" />}
        </span>
      </button>

      <div className="space-y-3">
        <button
          type="button"
          onClick={() => setShowExtras((p) => !p)}
          className="text-xs font-semibold text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
        >
          {showExtras ? '− Ocultar cor e tags' : '+ Cor e tags'}
        </button>

        {showExtras && (
          <div className="ptb-card p-4 space-y-3.5 text-xs">
            <div className="space-y-2">
              <label className="font-semibold text-ptb-text-mid block">Cor de destaque</label>
              <div className="flex items-center gap-2.5">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.id)}
                    aria-label={c.id}
                    className={`w-7 h-7 rounded-full ${c.dot} border-2 transition-transform cursor-pointer ${
                      color === c.id ? 'scale-115 border-white' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-ptb-text-mid block">Tags (separadas por vírgula)</label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="Equipe, Som, Live"
                className="w-full px-3 py-2 bg-ptb-bg border border-ptb-border rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
              />
            </div>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full min-h-[48px] mt-2 rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors cursor-pointer disabled:opacity-50"
      >
        {isSubmitting ? 'Publicando...' : note ? 'Salvar nota' : 'Publicar aviso'}
      </button>
    </form>
  );
};
