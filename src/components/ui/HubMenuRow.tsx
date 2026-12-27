import React from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';

interface HubHeaderProps {
  title: string;
  onBack: () => void;
  backLabel?: string;
  rightSlot?: React.ReactNode;
}

export const HubHeader: React.FC<HubHeaderProps> = ({
  title,
  onBack,
  backLabel = 'Voltar',
  rightSlot,
}) => (
  <div className="flex items-center justify-between gap-3">
    <div className="flex items-center gap-3 min-w-0">
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        title={backLabel}
        className="w-10 h-10 rounded-full ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border flex items-center justify-center text-ptb-text transition-colors cursor-pointer shrink-0 active:scale-95"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <h1 className="text-xl sm:text-2xl font-bold text-ptb-text tracking-tight truncate">
        {title}
      </h1>
    </div>
    {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
  </div>
);

interface HubMenuRowProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  onClick: () => void;
  badge?: string | number;
  tone?: 'gold' | 'danger' | 'live';
  disabled?: boolean;
  loading?: boolean;
}

export const HubMenuRow: React.FC<HubMenuRowProps> = ({
  icon: Icon,
  title,
  description,
  onClick,
  badge,
  tone = 'gold',
  disabled = false,
  loading = false,
}) => {
  const iconBoxClass =
    tone === 'danger'
      ? 'bg-rose-500/12 text-rose-700 dark:text-rose-400 border border-rose-500/25'
      : tone === 'live'
      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/35'
      : 'ptb-icon-gold';

  const titleClass =
    tone === 'danger'
      ? 'text-rose-700 dark:text-rose-300'
      : tone === 'live'
      ? 'text-rose-700 dark:text-rose-300'
      : 'text-ptb-text';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-center justify-between gap-3 px-4 py-3.5 min-h-[68px] ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <span
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBoxClass}`}
        >
          <Icon className={`w-4.5 h-4.5 ${loading ? 'animate-spin' : ''}`} />
        </span>
        <div className="min-w-0 flex-1">
          <div className={`text-sm font-bold leading-snug ${titleClass}`}>{title}</div>
          <div className="text-xs text-ptb-text-secondary leading-snug mt-0.5">{description}</div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {badge !== undefined && badge !== null && badge !== '' && badge !== 0 && (
          <span className="text-[11px] font-mono tabular-nums font-semibold px-2 py-0.5 rounded-lg bg-ptb-surface text-ptb-text-mid border border-ptb-border">
            {badge}
          </span>
        )}
        <ChevronRight className="w-4 h-4 text-ptb-text-muted" />
      </div>
    </button>
  );
};

const SHORT_MONTHS_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

export function parseTaskDateParts(dateStr?: string): { day: string; month: string } | null {
  if (!dateStr) return null;
  const isoMatch = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const day = parseInt(isoMatch[3], 10);
    const monthIdx = parseInt(isoMatch[2], 10) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      return { day: String(day).padStart(2, '0'), month: SHORT_MONTHS_PT[monthIdx] };
    }
  }
  const brMatch = dateStr.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    const day = parseInt(brMatch[1], 10);
    const monthIdx = parseInt(brMatch[2], 10) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      return { day: String(day).padStart(2, '0'), month: SHORT_MONTHS_PT[monthIdx] };
    }
  }
  const d = new Date(dateStr);
  if (!Number.isNaN(d.getTime())) {
    return {
      day: String(d.getDate()).padStart(2, '0'),
      month: SHORT_MONTHS_PT[d.getMonth()],
    };
  }
  return null;
}

export function formatLongDatePtBR(date: Date = new Date()): string {
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatRelativeScheduleTime(dueDate?: string, dueTime?: string): string {
  const timePart = dueTime ? `às ${dueTime}` : '';
  if (!dueDate) return timePart ? `Sem data · ${timePart}` : 'Sem data definida';

  const isoMatch = dueDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const today = new Date();
    const taskDate = new Date(
      parseInt(isoMatch[1], 10),
      parseInt(isoMatch[2], 10) - 1,
      parseInt(isoMatch[3], 10)
    );
    const todayMid = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const diffDays = Math.round((taskDate.getTime() - todayMid.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return timePart ? `Hoje ${timePart}` : 'Hoje';
    if (diffDays === 1) return timePart ? `Amanhã ${timePart}` : 'Amanhã';
    if (diffDays === -1) return timePart ? `Ontem ${timePart}` : 'Ontem';
    const parts = parseTaskDateParts(dueDate);
    if (parts) {
      return timePart ? `${parts.day} ${parts.month} ${timePart}` : `${parts.day} ${parts.month}`;
    }
  }
  return timePart ? `${dueDate} ${timePart}` : dueDate;
}

export const GoldDateSquare: React.FC<{ date?: string; size?: 'md' | 'lg' }> = ({
  date,
  size = 'lg',
}) => {
  const parts = parseTaskDateParts(date);
  const dimClass = size === 'md' ? 'w-12 h-12 rounded-xl' : 'w-14 h-14 rounded-2xl';
  return (
    <div
      className={`${dimClass} bg-[#f5b50a] text-[#191b20] flex flex-col items-center justify-center shrink-0 leading-none select-none`}
    >
      {parts ? (
        <>
          <span className="text-lg font-extrabold font-mono tabular-nums">{parts.day}</span>
          <span className="text-[11px] font-semibold mt-0.5 lowercase">{parts.month}</span>
        </>
      ) : (
        <Calendar className="w-5 h-5" />
      )}
    </div>
  );
};
