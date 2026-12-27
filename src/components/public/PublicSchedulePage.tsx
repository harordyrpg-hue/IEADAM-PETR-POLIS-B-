import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Filter, Pin, SlidersHorizontal, X } from 'lucide-react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../services/firebase.js';
import {
  PublicScheduleService,
  exportPublicDayScheduleImage,
  exportPublicDaySchedulePDF,
} from '../../utils/publicScheduleExport.js';

interface PublicScheduleNote {
  title: string;
  content: string;
  category: string;
  isPinned: boolean;
  updatedAt: string;
}

const WEEKDAY_STRIP = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const WEEKDAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAY_FULL = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];
const MONTH_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH_FULL_CAP = [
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
const MONTH_FULL = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKey(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatLongServiceDate(dateStr: string, time: string): string {
  const d = parseDateKey(dateStr);
  const label = `${WEEKDAY_FULL[d.getDay()]}, ${d.getDate()} de ${MONTH_FULL[d.getMonth()]}`;
  return time ? `${label} · ${time}` : label;
}

function formatShortServiceMeta(service: PublicScheduleService): string {
  const d = parseDateKey(service.date);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const parts = [`${WEEKDAY_SHORT[d.getDay()]}, ${dd}/${mm}`];
  if (service.time) parts.push(service.time);
  if (service.arriveTime) parts.push(`chegar ${service.arriveTime}`);
  return parts.join(' · ');
}

function formatStripRangeLabel(dates: Date[]): string {
  if (dates.length === 0) return '';
  const first = dates[0];
  const last = dates[dates.length - 1];
  const fMonth = MONTH_SHORT[first.getMonth()];
  const lMonth = MONTH_SHORT[last.getMonth()];
  const fCap = fMonth.charAt(0).toUpperCase() + fMonth.slice(1);

  if (first.getFullYear() === last.getFullYear()) {
    if (first.getMonth() === last.getMonth()) {
      return `${fCap} ${first.getFullYear()}`;
    }
    return `${fCap} e ${lMonth} ${last.getFullYear()}`;
  }
  return `${fCap} ${first.getFullYear()} e ${lMonth} ${last.getFullYear()}`;
}

export const PublicSchedulePage: React.FC = () => {
  const [services, setServices] = useState<PublicScheduleService[]>([]);
  const [notes, setNotes] = useState<PublicScheduleNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey(new Date()));

  // View mode: 'strip' (default draggable strip) | 'calendar' (full month calendar)
  const [viewMode, setViewMode] = useState<'strip' | 'calendar'>('strip');
  const [calYear, setCalYear] = useState<number>(() => new Date().getFullYear());
  const [calMonth, setCalMonth] = useState<number>(() => new Date().getMonth() + 1); // 1-12

  // Filters
  const [showFilters, setShowFilters] = useState(false);
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [personFilter, setPersonFilter] = useState<string>('all');

  const dayCardRef = useRef<HTMLDivElement | null>(null);
  const stripButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const loadSchedule = useCallback(async (isActiveRef?: { current: boolean }, showSpinner = true) => {
    const isActive = () => (isActiveRef ? isActiveRef.current : true);
    try {
      if (showSpinner) setLoading(true);
      setError(null);

      let loadedFromApi = false;
      let list: PublicScheduleService[] = [];
      let publicNotes: PublicScheduleNote[] = [];

      try {
        const res = await fetch(`/api/public/schedule?t=${Date.now()}`, {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          list = Array.isArray(data?.services) ? data.services : [];
          publicNotes = Array.isArray(data?.notes) ? data.notes : [];
          loadedFromApi = true;
        }
      } catch {
        loadedFromApi = false;
      }

      if (!loadedFromApi) {
        // Fallback: query ONLY non-private notes directly from Firestore if proxy intercepts /api
        const notesQuery = query(collection(db, 'team_notes'), where('isPrivate', '==', false));
        const notesSnap = await getDocs(notesQuery);
        publicNotes = notesSnap.docs
          .map((d) => (d.data() || {}) as Record<string, any>)
          .filter((n) => n.isPrivate !== true && n.isPrivate !== 'true')
          .map((n) => ({
            title: typeof n.title === 'string' ? n.title.trim().slice(0, 120) : '',
            content: typeof n.content === 'string' ? n.content.trim().slice(0, 1200) : '',
            category: typeof n.category === 'string' ? n.category.trim().slice(0, 40) : 'Alinhamento',
            isPinned: Boolean(n.isPinned),
            updatedAt:
              typeof n.updatedAt === 'string'
                ? n.updatedAt
                : typeof n.createdAt === 'string'
                ? n.createdAt
                : '',
          }))
          .filter((n) => n.title && n.content)
          .sort((a, b) => {
            const pinDiff = Number(b.isPinned) - Number(a.isPinned);
            if (pinDiff !== 0) return pinDiff;
            return String(b.updatedAt).localeCompare(String(a.updatedAt));
          })
          .slice(0, 30);
      }

      if (!isActive()) return;

      setServices(list);
      setNotes(publicNotes);

      if (showSpinner) {
        const todayKey = toDateKey(new Date());
        const nextSvc = list.find((s) => s.date >= todayKey) || list[0] || null;
        if (nextSvc) {
          setSelectedDate(nextSvc.date);
          const d = parseDateKey(nextSvc.date);
          setCalYear(d.getFullYear());
          setCalMonth(d.getMonth() + 1);
        } else {
          setSelectedDate(todayKey);
        }
      }
    } catch {
      if (isActive() && showSpinner) {
        setError('Não foi possível carregar a escala no momento.');
      }
    } finally {
      if (isActive() && showSpinner) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const activeRef = { current: true };
    void loadSchedule(activeRef, true);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void loadSchedule(activeRef, false);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      activeRef.current = false;
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [loadSchedule]);

  // Unique roles & people for filter dropdowns
  const availableRoles = useMemo(() => {
    const set = new Set<string>();
    for (const s of services) {
      for (const it of s.items) {
        if (it.role) set.add(it.role);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [services]);

  const availablePeople = useMemo(() => {
    const set = new Set<string>();
    for (const s of services) {
      for (const it of s.items) {
        if (it.name) set.add(it.name);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [services]);

  const hasActiveFilters = roleFilter !== 'all' || personFilter !== 'all';

  // Filtered services (retaining only matching items inside each service)
  const filteredServices = useMemo(() => {
    if (!hasActiveFilters) return services;
    return services
      .map((s) => ({
        ...s,
        items: s.items.filter((it) => {
          if (roleFilter !== 'all' && it.role !== roleFilter) return false;
          if (personFilter !== 'all' && it.name !== personFilter) return false;
          return true;
        }),
      }))
      .filter((s) => s.items.length > 0);
  }, [services, roleFilter, personFilter, hasActiveFilters]);

  // Index services by date
  const servicesByDate = useMemo(() => {
    const map = new Map<string, PublicScheduleService[]>();
    for (const s of filteredServices) {
      const existing = map.get(s.date) || [];
      existing.push(s);
      map.set(s.date, existing);
    }
    return map;
  }, [filteredServices]);

  // Next upcoming service (unfiltered for hero highlight, or filtered if filter active)
  const nextService = useMemo(() => {
    const pool = hasActiveFilters ? filteredServices : services;
    const todayKey = toDateKey(new Date());
    return pool.find((s) => s.date >= todayKey) || pool[0] || null;
  }, [services, filteredServices, hasActiveFilters]);

  // Horizontal scrollable strip of days (45 days)
  const stripDays = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    if (nextService) {
      const ns = parseDateKey(nextService.date);
      if (ns < start) {
        start.setTime(ns.getTime());
      }
    }
    const list: { key: string; date: Date; weekday: string; dayNum: number; hasSchedule: boolean }[] = [];
    for (let i = 0; i < 45; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const key = toDateKey(d);
      list.push({
        key,
        date: d,
        weekday: WEEKDAY_STRIP[d.getDay()],
        dayNum: d.getDate(),
        hasSchedule: servicesByDate.has(key),
      });
    }
    return list;
  }, [nextService, servicesByDate]);

  const stripRangeLabel = useMemo(
    () => formatStripRangeLabel(stripDays.map((d) => d.date)),
    [stripDays]
  );

  // Full month calendar cells
  const calendarCells = useMemo(() => {
    const firstDow = new Date(calYear, calMonth - 1, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth, 0).getDate();
    const list: ({ day: number; key: string; hasSchedule: boolean } | null)[] = [];
    for (let i = 0; i < firstDow; i++) list.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({ day: d, key, hasSchedule: servicesByDate.has(key) });
    }
    return list;
  }, [calYear, calMonth, servicesByDate]);

  const selectedServices = useMemo(
    () => servicesByDate.get(selectedDate) || [],
    [servicesByDate, selectedDate]
  );

  // Month summary ("Ver escala geral"): services belonging to the active month
  const activeMonthPrefix = useMemo(() => {
    if (viewMode === 'calendar') {
      return `${calYear}-${String(calMonth).padStart(2, '0')}`;
    }
    return selectedDate.slice(0, 7);
  }, [viewMode, calYear, calMonth, selectedDate]);

  const activeMonthLabel = useMemo(() => {
    const [y, m] = activeMonthPrefix.split('-').map(Number);
    if (!y || !m) return '';
    return `${MONTH_FULL_CAP[m - 1]} ${y}`;
  }, [activeMonthPrefix]);

  const monthSummaryServices = useMemo(
    () => filteredServices.filter((s) => s.date.startsWith(activeMonthPrefix)),
    [filteredServices, activeMonthPrefix]
  );

  const selectDateAndSync = (dateStr: string, shouldScroll = false) => {
    setSelectedDate(dateStr);
    const d = parseDateKey(dateStr);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth() + 1);
    if (shouldScroll) {
      setTimeout(() => {
        stripButtonRefs.current[dateStr]?.scrollIntoView({
          behavior: 'smooth',
          inline: 'center',
          block: 'nearest',
        });
        dayCardRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
        });
      }, 60);
    }
  };

  const handleJumpToNext = () => {
    if (!nextService) return;
    selectDateAndSync(nextService.date, true);
  };

  const handlePrevMonth = () => {
    if (calMonth === 1) {
      setCalMonth(12);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 12) {
      setCalMonth(1);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const clearFilters = () => {
    setRoleFilter('all');
    setPersonFilter('all');
  };

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#121317] text-[#f4f2ee] antialiased px-4 py-6 sm:py-10"
      style={{ fontFamily: "'Poppins', system-ui, -apple-system, sans-serif" }}
    >
      <main className="w-full max-w-[460px] mx-auto space-y-6">
        {/* Header */}
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[26px] font-bold text-[#f4f2ee] tracking-tight leading-tight">
              Escala de mídia
            </h1>
            <p className="text-[13px] text-[#989aa3] mt-0.5">
              IEADAM Petrópolis B
            </p>
          </div>
          <span className="text-lg font-extrabold tracking-tight text-[#f5b50a] shrink-0 pt-1">
            PTB
          </span>
        </header>

        {/* Highlight Card: Próxima escala */}
        <section className="relative rounded-[22px] bg-[#1a1c21] border border-[#272a31] overflow-hidden p-5 space-y-4">
          <div className="absolute top-0 inset-x-0 h-[3px] bg-[#f5b50a]" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#f5b50a]">Próxima escala</p>
            {loading ? (
              <div className="h-6 w-48 rounded bg-[#272a31] animate-pulse mt-1" />
            ) : nextService ? (
              <>
                <h2 className="text-xl font-bold text-[#f4f2ee] leading-snug">
                  {nextService.eventName}
                </h2>
                <p className="text-[13px] text-[#989aa3]">
                  {formatLongServiceDate(nextService.date, nextService.time)}
                </p>
              </>
            ) : (
              <h2 className="text-base font-semibold text-[#f4f2ee]">
                {hasActiveFilters
                  ? 'Nenhuma escala para este filtro'
                  : 'Nenhuma escala publicada ainda'}
              </h2>
            )}
          </div>

          {nextService && (
            <button
              type="button"
              onClick={handleJumpToNext}
              className="w-full min-h-[48px] rounded-[14px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-[15px] transition-colors active:scale-[0.99] cursor-pointer"
            >
              Ver escala do dia
            </button>
          )}
        </section>

        {/* Notas e avisos gerais / somente painel público (visíveis logo no topo!) */}
        {notes.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-[15px] font-bold text-[#f4f2ee] px-0.5">
              Avisos e notas
            </h2>
            <div className="space-y-2.5">
              {notes.map((note, idx) => (
                <div
                  key={`${note.title}-${idx}`}
                  className="rounded-[18px] bg-[#1a1c21] border border-[#272a31] border-l-[3px] border-l-[#f5b50a] p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14px] font-bold text-[#f4f2ee] leading-snug">
                      {note.title}
                    </h3>
                    {note.isPinned && (
                      <Pin className="w-3.5 h-3.5 text-[#f5b50a] shrink-0 fill-current" />
                    )}
                  </div>
                  <p className="text-[12px] text-[#989aa3] leading-relaxed whitespace-pre-wrap">
                    {note.content}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Controls: Arrastar / Calendário inteiro + Filtrar */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-[14px] bg-[#1a1c21] border border-[#272a31]">
              <button
                type="button"
                onClick={() => setViewMode('strip')}
                className={`px-3 min-h-[34px] rounded-[10px] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'strip'
                    ? 'bg-[#f5b50a] text-[#191b20]'
                    : 'text-[#989aa3] hover:text-[#f4f2ee]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Arrastar</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`px-3 min-h-[34px] rounded-[10px] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-[#f5b50a] text-[#191b20]'
                    : 'text-[#989aa3] hover:text-[#f4f2ee]'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                <span>Calendário</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((p) => !p)}
              className={`px-3.5 min-h-[42px] rounded-[14px] border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                showFilters || hasActiveFilters
                  ? 'bg-[#f5b50a]/15 border-[#f5b50a] text-[#f5b50a]'
                  : 'bg-[#1a1c21] border-[#272a31] text-[#f4f2ee] hover:border-[#f5b50a]/60'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filtrar{hasActiveFilters ? ' •' : ''}</span>
            </button>
          </div>

          {showFilters && (
            <div className="rounded-[18px] bg-[#1a1c21] border border-[#272a31] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#989aa3] block">Função</label>
                  <select
                    value={roleFilter}
                    onChange={(e) => setRoleFilter(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-[12px] bg-[#121317] border border-[#272a31] text-xs text-[#f4f2ee] focus:outline-none focus:border-[#f5b50a] cursor-pointer"
                  >
                    <option value="all">Todas as funções</option>
                    {availableRoles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#989aa3] block">Pessoa</label>
                  <select
                    value={personFilter}
                    onChange={(e) => setPersonFilter(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-[12px] bg-[#121317] border border-[#272a31] text-xs text-[#f4f2ee] focus:outline-none focus:border-[#f5b50a] cursor-pointer"
                  >
                    <option value="all">Todas as pessoas</option>
                    {availablePeople.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#f5b50a] hover:underline cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Limpar filtros</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* Date Picker: Default Strip OR Full Month Calendar */}
        {viewMode === 'strip' ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <h2 className="text-[15px] font-bold text-[#f4f2ee]">
                {stripRangeLabel}
              </h2>
              <span className="text-xs text-[#989aa3] shrink-0">arraste ↔</span>
            </div>

            <div
              className="flex items-stretch gap-2.5 overflow-x-auto pb-2 snap-x"
              style={{ scrollbarWidth: 'none' }}
            >
              {stripDays.map((day) => {
                const isSelected = day.key === selectedDate;
                return (
                  <button
                    key={day.key}
                    ref={(el) => {
                      stripButtonRefs.current[day.key] = el;
                    }}
                    type="button"
                    onClick={() => selectDateAndSync(day.key)}
                    className={`snap-start shrink-0 w-[62px] min-h-[82px] rounded-[18px] border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#f5b50a] border-[#f5b50a] text-[#191b20]'
                        : 'bg-[#1a1c21] border-[#272a31] text-[#f4f2ee] hover:border-[#f5b50a]/50'
                    }`}
                  >
                    <span
                      className={`text-[12px] font-medium leading-none ${
                        isSelected ? 'text-[#191b20]/80' : 'text-[#989aa3]'
                      }`}
                    >
                      {day.weekday}
                    </span>
                    <span className="text-[20px] font-bold leading-tight tabular-nums">
                      {day.dayNum}
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        day.hasSchedule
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
          </section>
        ) : (
          <section className="rounded-[22px] bg-[#1a1c21] border border-[#272a31] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Mês anterior"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[#989aa3] hover:text-[#f4f2ee] hover:bg-[#272a31] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <h2 className="text-[15px] font-bold text-[#f4f2ee]">
                {MONTH_FULL_CAP[calMonth - 1]} {calYear}
              </h2>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Próximo mês"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[#989aa3] hover:text-[#f4f2ee] hover:bg-[#272a31] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-[#989aa3]">
              {WEEKDAY_LETTERS.map((l, idx) => (
                <div key={idx} className="py-1">
                  {l}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-y-1.5 text-center">
              {calendarCells.map((cell, idx) => {
                if (!cell) return <div key={`empty-${idx}`} className="h-10" />;
                const isSelected = cell.key === selectedDate;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => selectDateAndSync(cell.key)}
                    className={`mx-auto w-10 h-10 rounded-[12px] flex flex-col items-center justify-center gap-0.5 text-xs font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#f5b50a] text-[#191b20]'
                        : 'text-[#f4f2ee] hover:bg-[#272a31]'
                    }`}
                  >
                    <span className="leading-none tabular-nums">{cell.day}</span>
                    <span
                      className={`w-1 h-1 rounded-full ${
                        cell.hasSchedule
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
          </section>
        )}

        {/* Selected Day Schedule Card */}
        <section ref={dayCardRef} className="space-y-4">
          {loading ? (
            <div className="rounded-[22px] bg-[#1a1c21] border border-[#272a31] p-6 space-y-3">
              <div className="h-5 w-40 rounded bg-[#272a31] animate-pulse" />
              <div className="h-4 w-56 rounded bg-[#272a31] animate-pulse" />
              <div className="pt-4 space-y-3">
                <div className="h-10 rounded bg-[#272a31]/60 animate-pulse" />
                <div className="h-10 rounded bg-[#272a31]/60 animate-pulse" />
              </div>
            </div>
          ) : error ? (
            <div className="rounded-[22px] bg-[#1a1c21] border border-[#272a31] p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[#f4f2ee]">{error}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="text-xs font-bold text-[#f5b50a] hover:underline cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : selectedServices.length === 0 ? (
            <div className="rounded-[22px] bg-[#1a1c21] border border-[#272a31] p-7 text-center">
              <p className="text-[15px] font-semibold text-[#f4f2ee]">
                Nenhuma escala neste dia
              </p>
              <p className="text-xs text-[#989aa3] mt-1">
                {hasActiveFilters
                  ? 'Tente limpar os filtros ou escolher outra data.'
                  : 'Escolha outra data acima ou veja o resumo do mês logo abaixo.'}
              </p>
            </div>
          ) : (
            selectedServices.map((service, idx) => (
              <div
                key={`${service.date}-${service.eventName}-${idx}`}
                className="rounded-[22px] bg-[#1a1c21] border border-[#272a31] p-5 space-y-5"
              >
                <div className="space-y-1">
                  <h3 className="text-[19px] font-bold text-[#f4f2ee] leading-snug">
                    {service.eventName}
                  </h3>
                  <p className="text-[13px] text-[#989aa3]">
                    {formatShortServiceMeta(service)}
                  </p>
                </div>

                <div className="divide-y divide-[#272a31] border-t border-b border-[#272a31]">
                  {service.items.map((item, itemIdx) => (
                    <div
                      key={`${item.role}-${item.name}-${itemIdx}`}
                      className="flex items-center justify-between gap-4 py-3.5 text-[14px]"
                    >
                      <span className="text-[#989aa3] font-medium shrink-0">
                        {item.role}
                      </span>
                      <span className="text-[#f4f2ee] font-bold text-right break-words">
                        {item.name}
                      </span>
                    </div>
                  ))}
                </div>

                {idx === selectedServices.length - 1 && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => exportPublicDaySchedulePDF(selectedDate, selectedServices)}
                      className="min-h-[46px] rounded-[14px] border border-[#f5b50a] text-[#f5b50a] hover:bg-[#f5b50a]/10 font-bold text-[14px] transition-colors cursor-pointer"
                    >
                      Baixar PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => exportPublicDayScheduleImage(selectedDate, selectedServices)}
                      className="min-h-[46px] rounded-[14px] border border-[#f5b50a] text-[#f5b50a] hover:bg-[#f5b50a]/10 font-bold text-[14px] transition-colors cursor-pointer"
                    >
                      Baixar imagem
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>

        {/* Ver escala geral: resumo do mês em bloquinhos de dias */}
        <section className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-[16px] font-bold text-[#f4f2ee]">
              Escala geral · {activeMonthLabel}
            </h2>
            <span className="text-xs font-semibold text-[#f5b50a] tabular-nums shrink-0">
              {monthSummaryServices.length}
            </span>
          </div>

          {monthSummaryServices.length === 0 ? (
            <div className="rounded-[18px] bg-[#1a1c21] border border-[#272a31] p-5 text-center text-xs text-[#989aa3]">
              Nenhum culto escalado neste mês{hasActiveFilters ? ' para este filtro' : ''}.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {monthSummaryServices.map((svc, idx) => {
                const d = parseDateKey(svc.date);
                const isActive = svc.date === selectedDate;
                return (
                  <button
                    key={`${svc.date}-${svc.eventName}-${idx}`}
                    type="button"
                    onClick={() => selectDateAndSync(svc.date, true)}
                    className={`rounded-[18px] bg-[#1a1c21] border p-4 text-left space-y-3 transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#f5b50a]'
                        : 'border-[#272a31] hover:border-[#f5b50a]/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-[12px] bg-[#f5b50a] text-[#191b20] flex flex-col items-center justify-center shrink-0">
                        <span className="text-[15px] font-extrabold leading-none tabular-nums">
                          {String(d.getDate()).padStart(2, '0')}
                        </span>
                        <span className="text-[9px] font-bold uppercase leading-tight">
                          {MONTH_SHORT[d.getMonth()]}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <h3 className="text-[13px] font-bold text-[#f4f2ee] leading-snug line-clamp-2">
                          {svc.eventName}
                        </h3>
                        <p className="text-[11px] text-[#989aa3] mt-0.5">
                          {WEEKDAY_SHORT[d.getDay()]}
                          {svc.time ? ` · ${svc.time}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1 pt-2 border-t border-[#272a31] text-[11px]">
                      {svc.items.slice(0, 4).map((it, i) => (
                        <div key={`${it.role}-${it.name}-${i}`} className="flex items-center justify-between gap-2">
                          <span className="text-[#989aa3] truncate">{it.role}</span>
                          <span className="text-[#f4f2ee] font-semibold truncate">{it.name}</span>
                        </div>
                      ))}
                      {svc.items.length > 4 && (
                        <p className="text-[10px] font-semibold text-[#f5b50a] pt-0.5">
                          +{svc.items.length - 4} mais
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
