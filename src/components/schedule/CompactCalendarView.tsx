import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown, Image as ImageIcon } from 'lucide-react';
import { ChurchEvent, TeamTask } from '../../types.js';
import { getHolidaysForYear } from '../../utils/holidays.js';
import { exportMonthCalendarPDF } from '../../utils/calendarPdfGenerator.js';
import { exportMonthCalendarImage } from '../../utils/calendarImageGenerator.js';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WEEKDAY_NAMES_FULL = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface CompactCalendarViewProps {
  events: ChurchEvent[];
  tasks: TeamTask[];
  onExportSuccess?: (msg: string) => void;
}

export const CompactCalendarView: React.FC<CompactCalendarViewProps> = ({
  events,
  tasks,
  onExportSuccess,
}) => {
  const today = new Date();
  const [year, setYear] = useState<number>(today.getFullYear());
  const [month, setMonth] = useState<number>(today.getMonth() + 1); // 1-12
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => toDateKey(today));
  const [showExportChoices, setShowExportChoices] = useState(false);

  const holidays = useMemo(() => getHolidaysForYear(year), [year]);

  const markedDates = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      if (ev.date) set.add(ev.date.slice(0, 10));
    }
    for (const t of tasks) {
      if (t.dueDate) set.add(t.dueDate.slice(0, 10));
    }
    return set;
  }, [events, tasks]);

  const cells = useMemo(() => {
    const firstDow = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const list: ({ day: number; dateStr: string; hasMarker: boolean } | null)[] = [];
    for (let i = 0; i < firstDow; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({
        day: d,
        dateStr,
        hasMarker: markedDates.has(dateStr),
      });
    }
    return list;
  }, [year, month, markedDates]);

  const selectedEvents = useMemo(
    () => events.filter((ev) => (ev.date || '').slice(0, 10) === selectedDateStr),
    [events, selectedDateStr]
  );

  const selectedTasks = useMemo(
    () => tasks.filter((t) => (t.dueDate || '').slice(0, 10) === selectedDateStr),
    [tasks, selectedDateStr]
  );

  const selectedDayTitle = useMemo(() => {
    const [y, m, d] = selectedDateStr.split('-').map(Number);
    if (!y || !m || !d) return selectedDateStr;
    const dow = new Date(y, m - 1, d).getDay();
    return `${WEEKDAY_NAMES_FULL[dow]}, ${d}`;
  }, [selectedDateStr]);

  const handlePrevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const handleExportPDF = () => {
    const publicTasks = tasks.filter((t) => !t.isPrivate);
    exportMonthCalendarPDF(year, month, events, publicTasks, holidays);
    setShowExportChoices(false);
    onExportSuccess?.('PDF do calendário mensal gerado!');
  };

  const handleExportImage = () => {
    const publicTasks = tasks.filter((t) => !t.isPrivate);
    exportMonthCalendarImage(year, month, events, publicTasks, holidays);
    setShowExportChoices(false);
    onExportSuccess?.('Imagem do calendário mensal gerada!');
  };

  return (
    <div className="space-y-5 max-w-md mx-auto">
      {/* Compact Month Grid Card */}
      <div className="ptb-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Mês anterior"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <h2 className="text-base font-bold text-ptb-text">
            {MONTH_NAMES[month - 1]} {year}
          </h2>

          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Próximo mês"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Weekday headers */}
        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-ptb-text-secondary">
          {WEEKDAY_LETTERS.map((l, idx) => (
            <div key={idx} className="py-1">
              {l}
            </div>
          ))}
        </div>

        {/* Days */}
        <div className="grid grid-cols-7 gap-y-1.5 text-center">
          {cells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="h-10" />;
            const isSelected = cell.dateStr === selectedDateStr;
            return (
              <button
                key={cell.dateStr}
                type="button"
                onClick={() => setSelectedDateStr(cell.dateStr)}
                className={`mx-auto w-10 h-10 rounded-[12px] flex flex-col items-center justify-center gap-0.5 text-xs font-bold transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#f5b50a] text-[#191b20]'
                    : 'text-ptb-text hover:bg-ptb-surface'
                }`}
              >
                <span className="leading-none tabular-nums">{cell.day}</span>
                <span
                  className={`w-1 h-1 rounded-full ${
                    cell.hasMarker
                      ? isSelected
                        ? 'bg-[#191b20]'
                        : 'bg-[#f5b50a]'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Panel */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-ptb-text px-0.5">
          {selectedDayTitle}
        </h3>

        {selectedEvents.length === 0 && selectedTasks.length === 0 ? (
          <div className="ptb-card px-5 py-4 text-xs text-ptb-text-secondary">
            Nada marcado neste dia.
          </div>
        ) : (
          <div className="ptb-card divide-y divide-ptb-border overflow-hidden">
            {selectedEvents.map((ev) => (
              <div key={ev.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ptb-text leading-snug truncate">
                    {ev.name}
                  </p>
                  <p className="text-xs text-ptb-text-secondary mt-0.5">
                    {ev.time ? `${ev.time} · ` : ''}
                    {ev.category}
                  </p>
                </div>
                <span className="w-2 h-2 rounded-full bg-[#f5b50a] shrink-0" />
              </div>
            ))}

            {selectedTasks.map((task) => (
              <div key={task.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ptb-text leading-snug truncate">
                    {task.title}
                  </p>
                  <p className="text-xs text-ptb-text-secondary mt-0.5">
                    {[task.assignedToName, task.dueTime].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <span
                  className={`text-[11px] font-semibold shrink-0 ${
                    task.status === 'concluido'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-ptb-gold-text'
                  }`}
                >
                  {task.status === 'concluido' ? 'Concluída' : 'Pendente'}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Export month button */}
        {!showExportChoices ? (
          <button
            type="button"
            onClick={() => setShowExportChoices(true)}
            className="w-full min-h-[48px] ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border text-ptb-text font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Baixar o mês (PDF ou imagem)
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportPDF}
              className="min-h-[46px] rounded-[14px] border border-[#f5b50a] text-ptb-gold-text hover:bg-ptb-gold-soft font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>Baixar PDF</span>
            </button>
            <button
              type="button"
              onClick={handleExportImage}
              className="min-h-[46px] rounded-[14px] border border-[#f5b50a] text-ptb-gold-text hover:bg-ptb-gold-soft font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
              <span>Baixar imagem</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
