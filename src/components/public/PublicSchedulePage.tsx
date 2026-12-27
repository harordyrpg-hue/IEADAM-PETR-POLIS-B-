import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PublicScheduleService,
  exportPublicDayScheduleImage,
  exportPublicDaySchedulePDF,
} from '../../utils/publicScheduleExport.js';

const WEEKDAY_STRIP = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey(new Date()));

  const dayCardRef = useRef<HTMLDivElement | null>(null);
  const stripButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch('/api/public/schedule', {
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error('Falha ao carregar escala');
        const data = await res.json();
        if (!active) return;
        const list: PublicScheduleService[] = Array.isArray(data?.services) ? data.services : [];
        setServices(list);

        const todayKey = toDateKey(new Date());
        const nextSvc = list.find((s) => s.date >= todayKey) || list[0] || null;
        if (nextSvc) {
          setSelectedDate(nextSvc.date);
        } else {
          setSelectedDate(todayKey);
        }
      } catch {
        if (active) setError('Não foi possível carregar a escala no momento.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  // Index services by date
  const servicesByDate = useMemo(() => {
    const map = new Map<string, PublicScheduleService[]>();
    for (const s of services) {
      const existing = map.get(s.date) || [];
      existing.push(s);
      map.set(s.date, existing);
    }
    return map;
  }, [services]);

  // Next upcoming service (or fallback to most recent if none upcoming)
  const nextService = useMemo(() => {
    const todayKey = toDateKey(new Date());
    return services.find((s) => s.date >= todayKey) || services[0] || null;
  }, [services]);

  // Horizontal scrollable strip of days (45 days starting from today or earliest upcoming)
  const stripDays = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    // If nextService is before today (only past data), include that date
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

  const selectedServices = useMemo(
    () => servicesByDate.get(selectedDate) || [],
    [servicesByDate, selectedDate]
  );

  const handleJumpToNext = () => {
    if (!nextService) return;
    setSelectedDate(nextService.date);
    setTimeout(() => {
      stripButtonRefs.current[nextService.date]?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
      dayCardRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 60);
  };

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#121317] text-[#f4f2ee] antialiased px-4 py-6 sm:py-10"
      style={{ fontFamily: "'Poppins', system-ui, -apple-system, sans-serif" }}
    >
      <main className="w-full max-w-[440px] mx-auto space-y-6">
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
                Nenhuma escala publicada ainda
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

        {/* Horizontal Scrollable Day Strip */}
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
                  onClick={() => setSelectedDate(day.key)}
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
                Arraste a barra acima para escolher outra data.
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
      </main>
    </div>
  );
};
