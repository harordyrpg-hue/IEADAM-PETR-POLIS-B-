import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderOpen,
  HardDrive,
  CalendarDays,
  Square,
  Tv,
  ClipboardCheck,
  QrCode,
  Briefcase,
  DollarSign,
  Images,
  Camera,
  ShoppingBag,
  ClipboardList,
  Church,
  Users,
  ShieldAlert,
  Settings,
  History,
  User as UserIcon,
  Sun,
  Moon,
  Menu,
  Globe,
  Lock,
  Pin,
  Palette,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { ViewTab } from '../../types.js';
import { isTabAllowedForUser } from '../../utils/accessControl.js';
import {
  formatShortNoteDate,
  isNoteVisibleOnPersonalScreens,
  sortNotesPinnedFirst,
} from '../../utils/noteVisibility.js';
import { formatLongDatePtBR } from '../ui/HubMenuRow.js';

interface DashboardViewProps {
  onNewFolderClick: () => void;
  onOpenMySchedule?: () => void;
}

interface AccessCardItem {
  id: ViewTab;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_SHORT_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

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

function formatCompactScheduleDate(dueDate?: string, dueTime?: string): string {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}/.test(dueDate)) return dueTime || '';
  const [y, m, d] = dueDate.slice(0, 10).split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  const dayLabel = `${WEEKDAY_SHORT_PT[dateObj.getDay()]}, ${d} ${MONTH_SHORT_PT[dateObj.getMonth()]}`;
  return dueTime ? `${dayLabel} · ${dueTime}` : dayLabel;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onOpenMySchedule,
}) => {
  const {
    user,
    storageStats,
    setActiveTab,
    ensureMediaLoaded,
    ensureTasksAndNotesLoaded,
    teamTasks,
    teamNotes,
    isTransmitting,
    toggleTransmission,
    canAccessFinances,
    theme,
    toggleTheme,
    setMobileMenuOpen,
    myDrive,
    myAlbumsCount,
    openDriveSection,
    clearDriveTarget,
  } = useApp();

  useEffect(() => {
    ensureMediaLoaded();
    ensureTasksAndNotesLoaded();
  }, [ensureMediaLoaded, ensureTasksAndNotesLoaded]);

  const [avatarError, setAvatarError] = useState(false);
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);

  const visibleNotes = useMemo(
    () => sortNotesPinnedFirst(teamNotes.filter((n) => isNoteVisibleOnPersonalScreens(n, user))),
    [teamNotes, user]
  );

  const usedPercent = storageStats?.usedPercentage || 0;
  const firstName = user?.name?.split(' ')[0] || 'Membro';
  const initials = (user?.name || 'PT')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  const todayLabel = useMemo(() => formatLongDatePtBR(new Date()), []);

  const isSuperAdmin = user?.role === 'super_admin';
  const canManageChurch = isSuperAdmin || user?.canManageChurchPage === true;

  // Strictly the logged-in user's pending tasks, earliest first
  const myPendingTasks = useMemo(() => {
    if (!user) return [];
    const uid = user.uid;
    const id = user.id;
    const emailLower = user.email?.trim().toLowerCase();
    const nameLower = user.name?.trim().toLowerCase();

    return teamTasks
      .filter((t) => {
        if (t.status === 'concluido') return false;
        const uidMatch = Boolean(t.assignedToUid && (t.assignedToUid === uid || t.assignedToUid === id));
        const emailMatch = Boolean(
          emailLower && t.assignedToEmail && t.assignedToEmail.trim().toLowerCase() === emailLower
        );
        const nameMatch = Boolean(
          nameLower && t.assignedToName && t.assignedToName.trim().toLowerCase() === nameLower
        );
        return uidMatch || emailMatch || nameMatch;
      })
      .sort((a, b) => {
        const aKey = `${a.dueDate || '9999-99-99'} ${a.dueTime || '99:99'}`;
        const bKey = `${b.dueDate || '9999-99-99'} ${b.dueTime || '99:99'}`;
        return aKey.localeCompare(bKey);
      });
  }, [teamTasks, user]);

  const nextTask = myPendingTasks[0] || null;
  const nextTaskOverdue = nextTask ? isTaskOverdue(nextTask.dueDate, nextTask.dueTime) : false;

  const handleGoMySchedule = () => {
    if (onOpenMySchedule) {
      onOpenMySchedule();
    } else {
      setActiveTab('schedule');
    }
  };

  // All role-permitted access cards — existing icons, zero truncated names
  const accessCards = useMemo<AccessCardItem[]>(() => {
    const candidates: (AccessCardItem & { visible: boolean })[] = [
      {
        id: 'schedule',
        title: 'Agenda',
        subtitle: 'Escalas e cultos',
        icon: CalendarDays,
        visible: isTabAllowedForUser('schedule', user),
      },
      {
        id: 'attendance',
        title: 'Chamada',
        subtitle: 'Presenças',
        icon: ClipboardCheck,
        visible: isTabAllowedForUser('attendance', user),
      },
      {
        id: 'secretariat',
        title: 'Secretaria',
        subtitle: 'Membros',
        icon: Briefcase,
        visible: isTabAllowedForUser('secretariat', user),
      },
      {
        id: 'finances',
        title: 'Tesouraria',
        subtitle: 'Caixa',
        icon: DollarSign,
        visible: isTabAllowedForUser('finances', user) && canAccessFinances,
      },
      {
        id: 'files',
        title: 'Drive da Mídia',
        subtitle: 'Equipe',
        icon: FolderOpen,
        visible: isTabAllowedForUser('files', user),
      },
      {
        id: 'registrations',
        title: 'Eventos',
        subtitle: 'Inscrições',
        icon: QrCode,
        visible: isTabAllowedForUser('registrations', user),
      },
      {
        id: 'albums',
        title: 'Álbuns',
        subtitle: 'Galeria pública',
        icon: Images,
        visible: isTabAllowedForUser('albums', user),
      },
      {
        id: 'album_studio',
        title: 'Estúdio de Álbuns',
        subtitle: 'Criar e publicar',
        icon: Palette,
        visible: isTabAllowedForUser('album_studio', user),
      },
      {
        id: 'transmission',
        title: 'Transmissão',
        subtitle: isTransmitting ? 'No ar agora' : 'Telão e projeção',
        icon: Tv,
        visible: isTabAllowedForUser('transmission', user),
      },
      {
        id: 'photo_booth',
        title: 'Cabine de Fotos',
        subtitle: 'Fotos do evento',
        icon: Camera,
        visible: isTabAllowedForUser('photo_booth', user),
      },
      {
        id: 'store',
        title: 'Loja',
        subtitle: 'MIDIA FIRE',
        icon: ShoppingBag,
        visible: isTabAllowedForUser('store', user),
      },
      {
        id: 'survey',
        title: 'Pesquisas',
        subtitle: 'E projetos',
        icon: ClipboardList,
        visible: isTabAllowedForUser('survey', user),
      },
      {
        id: 'church',
        title: 'Página da Igreja',
        subtitle: 'Site público',
        icon: Church,
        visible: isTabAllowedForUser('church', user) && canManageChurch,
      },
      {
        id: 'storage',
        title: 'Armazenamento',
        subtitle: `${usedPercent.toFixed(0)}% usado`,
        icon: HardDrive,
        visible: isTabAllowedForUser('storage', user) && isSuperAdmin,
      },
      {
        id: 'users',
        title: 'Equipe',
        subtitle: 'Cargos e acessos',
        icon: Users,
        visible: isTabAllowedForUser('users', user) && isSuperAdmin,
      },
      {
        id: 'admin',
        title: 'Painel Geral',
        subtitle: 'Administração',
        icon: ShieldAlert,
        visible: isTabAllowedForUser('admin', user) && isSuperAdmin,
      },
      {
        id: 'settings',
        title: 'Configurações',
        subtitle: 'Ajustes do app',
        icon: Settings,
        visible: isTabAllowedForUser('settings', user) && isSuperAdmin,
      },
      {
        id: 'history',
        title: 'Histórico',
        subtitle: 'Ações recentes',
        icon: History,
        visible: isTabAllowedForUser('history', user) && isSuperAdmin,
      },
      {
        id: 'profile',
        title: 'Meu Perfil',
        subtitle: 'Seus dados',
        icon: UserIcon,
        visible: isTabAllowedForUser('profile', user),
      },
    ];
    return candidates
      .filter((c) => c.visible)
      .map(({ visible: _v, ...rest }) => rest);
  }, [user, canAccessFinances, canManageChurch, isSuperAdmin, isTransmitting, usedPercent]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200 max-w-5xl mx-auto">
      {/* 1. CABEÇALHO: Foto com anel dourado, data, saudação, sol/lua e menu */}
      <header className="flex items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            title="Abrir meu perfil"
            aria-label="Abrir meu perfil"
            className="w-13 h-13 sm:w-14 sm:h-14 rounded-full p-[2px] border-2 border-[#f5b50a] bg-ptb-card overflow-hidden shrink-0 cursor-pointer flex items-center justify-center transition-transform active:scale-95"
          >
            {user?.avatar && !avatarError ? (
              <img
                src={user.avatar}
                alt={user?.name || 'Perfil'}
                onError={() => setAvatarError(true)}
                referrerPolicy="no-referrer"
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              <span className="text-sm sm:text-base font-extrabold text-ptb-text">{initials}</span>
            )}
          </button>

          <div className="min-w-0">
            <p className="text-xs text-ptb-text-secondary font-medium leading-tight">
              {todayLabel}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-ptb-text tracking-tight leading-tight mt-0.5 break-words">
              Olá, {firstName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
            title={theme === 'dark' ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
            className="w-10 h-10 rounded-full flex items-center justify-center ptb-card hover:bg-ptb-surface text-ptb-text transition-colors cursor-pointer shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#f5b50a]" /> : <Moon className="w-4 h-4 text-ptb-gold-text" />}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menu lateral"
            title="Menu"
            className="w-10 h-10 rounded-full flex items-center justify-center ptb-card hover:bg-ptb-surface text-ptb-text transition-colors cursor-pointer shrink-0 md:hidden"
          >
            <Menu className="w-4.5 h-4.5" />
          </button>
        </div>
      </header>

      {/* 2. PRÓXIMA ESCALA: aviso se atrasada + botão cheio "Ver minha escala" */}
      <section className="ptb-highlight-card p-5 sm:p-6 space-y-4">
        {nextTask ? (
          <>
            <div className="space-y-1">
              <p
                className={`text-xs sm:text-sm font-medium ${
                  nextTaskOverdue ? 'text-[#f5b50a]' : 'ptb-highlight-muted'
                }`}
              >
                {nextTaskOverdue ? 'Sua próxima escala · atrasada' : 'Sua próxima escala'}
              </p>
              <h2 className="text-lg sm:text-xl font-bold text-white leading-snug break-words">
                {nextTask.title}
              </h2>
              <p className="text-xs sm:text-sm ptb-highlight-muted">
                {formatCompactScheduleDate(nextTask.dueDate, nextTask.dueTime)}
              </p>
            </div>

            <button
              type="button"
              onClick={handleGoMySchedule}
              className="w-full min-h-[46px] rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors active:scale-[0.99] cursor-pointer"
            >
              Ver minha escala
            </button>
          </>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1">
              <p className="text-xs sm:text-sm font-medium ptb-highlight-muted">
                Sua próxima escala
              </p>
              <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
                Nenhuma escala marcada
              </h2>
            </div>

            <button
              type="button"
              onClick={handleGoMySchedule}
              className="w-full min-h-[46px] rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors active:scale-[0.99] cursor-pointer"
            >
              Ver minha escala
            </button>
          </div>
        )}
      </section>

      {/* TELÃO: aparece no Início apenas quando estiver transmitindo, com botão para parar */}
      {isTransmitting && (
        <section className="rounded-[18px] bg-rose-500/12 border border-rose-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-500 flex items-center justify-center shrink-0">
              <Tv className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ptb-text leading-snug">
                Telão transmitindo agora
              </p>
              <p className="text-xs text-ptb-text-secondary">
                A projeção ao vivo está ativa.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleTransmission()}
            className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Parar transmissão</span>
          </button>
        </section>
      )}

      {/* MEU ESPAÇO: visível somente para quem tem drive vinculado */}
      {myDrive && (
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-bold text-ptb-text tracking-tight">
            Meu espaço
          </h2>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => openDriveSection('home', myDrive.id)}
              className="p-4 ptb-card border border-[#f5b50a] hover:bg-ptb-surface transition-colors text-left cursor-pointer active:scale-[0.98]"
            >
              <div className="text-sm sm:text-[15px] font-bold text-ptb-text leading-snug">
                Meu drive
              </div>
              <div className="text-xs text-ptb-text-secondary mt-0.5">
                Particular
              </div>
            </button>

            <button
              type="button"
              onClick={() => openDriveSection('albums', myDrive.id)}
              className="p-4 ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors text-left cursor-pointer active:scale-[0.98]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm sm:text-[15px] font-bold text-ptb-text leading-snug">
                  Meus álbuns
                </span>
                {myAlbumsCount > 0 && (
                  <span className="text-[11px] font-mono tabular-nums text-ptb-gold-text font-semibold">
                    {myAlbumsCount}
                  </span>
                )}
              </div>
              <div className="text-xs text-ptb-text-secondary mt-0.5">
                Criados por mim
              </div>
            </button>
          </div>
        </section>
      )}

      {/* NOTAS E AVISOS: gerais e privadas marcadas para o usuário */}
      {visibleNotes.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-bold text-ptb-text tracking-tight">
              Notas e avisos
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('schedule')}
              className="text-xs font-semibold text-ptb-gold-text hover:underline cursor-pointer"
            >
              Ver todas ({visibleNotes.length})
            </button>
          </div>

          <div className="space-y-2.5">
            {visibleNotes.slice(0, 5).map((note) => {
              const isExpanded = expandedNoteId === note.id;
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setExpandedNoteId(isExpanded ? null : note.id)}
                  className="w-full ptb-card border-l-[3px] border-l-[#f5b50a] px-4 py-3.5 text-left space-y-1.5 hover:bg-ptb-surface transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {note.isPinned && (
                        <Pin className="w-3 h-3 text-[#f5b50a] shrink-0 fill-current" />
                      )}
                      <span className="text-sm font-bold text-ptb-text truncate">
                        {note.title}
                      </span>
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

                  {isExpanded && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-ptb-border text-[10px] text-ptb-text-muted">
                      <span>Por {note.authorName}</span>
                      <span>{formatShortNoteDate(note.updatedAt || note.createdAt)}</span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. SEUS ACESSOS: somente o que o cargo permite, ícones atuais, sem cortar nomes */}
      <section className="space-y-3">
        <h2 className="text-base sm:text-lg font-bold text-ptb-text tracking-tight">
          Seus acessos
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {accessCards.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'files') clearDriveTarget();
                  setActiveTab(item.id);
                }}
                className="p-4 ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors text-left cursor-pointer flex flex-col items-start gap-3 active:scale-[0.98]"
              >
                <span className="w-10 h-10 rounded-xl ptb-icon-gold flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0 w-full">
                  <div className="text-sm font-bold text-ptb-text leading-snug break-words">
                    {item.title}
                  </div>
                  <div className="text-xs text-ptb-text-secondary leading-snug mt-0.5 break-words">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
