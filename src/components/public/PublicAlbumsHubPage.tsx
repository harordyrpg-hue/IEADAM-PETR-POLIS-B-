import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Images,
  Search,
  X,
} from 'lucide-react';
import {
  PublicGalleryAlbum,
  buildDirectDriveThumbUrl,
  formatAlbumDatePtBr,
  resolveAlbumEventDate,
} from '../../utils/driveFolderUtils.js';

const MONTH_NAMES_PT = [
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

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const KNOWN_ALBUM_COVERS: Record<string, string[]> = {
  'fire-midia': [
    buildDirectDriveThumbUrl('1ymu12QVKI1opscZpBazRL5jNvWyr86pl', 'photo'),
    buildDirectDriveThumbUrl('1apBHmFtuUVQoK_vCaKYVbV_CHYZxpFF1', 'photo'),
    buildDirectDriveThumbUrl('13w-aSR9K0rnXz9AiEigm4i_KHXztleNe', 'photo'),
  ],
  'culto-da-familia-27-12': [
    buildDirectDriveThumbUrl('1ya2z-g3GbAa3XHGjifXqYYMroKcztCFG', 'photo'),
    buildDirectDriveThumbUrl('1RqhabAGic7EvoXtJJYk-g79syj5ya4Cn', 'photo'),
    buildDirectDriveThumbUrl('1MNQOAeOOTstaIvHNqCnmknduFCguhpb4', 'photo'),
  ],
};

function extractDriveId(src: string): string | null {
  if (!src) return null;
  const lh3 = src.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,120})/i);
  if (lh3?.[1]) return lh3[1];
  const driveThumb = src.match(/[?&]id=([a-zA-Z0-9_-]{10,120})/i);
  if (driveThumb?.[1]) return driveThumb[1];
  const proxyThumb = src.match(/\/api\/gallery\/drive\/(?:thumb|media)\/([a-zA-Z0-9_-]{10,120})/i);
  if (proxyThumb?.[1]) return proxyThumb[1];
  return null;
}

const HubCoverImage: React.FC<{ src: string; alt: string; className?: string }> = ({
  src,
  alt,
  className = '',
}) => {
  const candidates = useMemo(() => {
    const list: string[] = [];
    if (src) list.push(src);
    const id = extractDriveId(src);
    if (id) {
      const t1 = `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1000`;
      const t2 = `/api/gallery/drive/thumb/${encodeURIComponent(id)}`;
      if (!list.includes(t1)) list.push(t1);
      if (!list.includes(t2)) list.push(t2);
    }
    return list;
  }, [src]);

  const [idx, setIdx] = useState(0);
  useEffect(() => setIdx(0), [src]);
  const url = candidates[idx] || '';

  if (!url) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#0d1f3d] via-[#091224] to-[#04070e] flex items-center justify-center text-sky-300/40">
        <Images className="w-8 h-8" />
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setIdx((i) => i + 1)}
      className={className}
    />
  );
};

interface PublicAlbumsHubPageProps {
  albums: PublicGalleryAlbum[];
  onSelectAlbum: (slug: string) => void;
}

export const PublicAlbumsHubPage: React.FC<PublicAlbumsHubPageProps> = ({
  albums,
  onSelectAlbum,
}) => {
  const calendarSectionRef = useRef<HTMLElement | null>(null);
  const recentSectionRef = useRef<HTMLElement | null>(null);

  const sortedAlbums = useMemo(() => {
    return [...albums]
      .map((album) => ({
        album,
        isoDate: resolveAlbumEventDate(album),
      }))
      .sort((a, b) => b.isoDate.localeCompare(a.isoDate));
  }, [albums]);

  const newestEntry = sortedAlbums[0];

  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const refIso = newestEntry?.isoDate || '2026-12-27';
    const m = refIso.match(/^(\d{4})-(\d{2})-/);
    if (m) return { year: Number(m[1]), month: Number(m[2]) - 1 };
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [selectedDate, setSelectedDate] = useState<string | null>(
    newestEntry?.isoDate || null
  );
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = 'PTB MÍDIA - ÁLBUNS';
  }, []);

  // Group albums by YYYY-MM-DD for calendar highlighting
  const albumsByDate = useMemo(() => {
    const map = new Map<string, typeof sortedAlbums>();
    for (const entry of sortedAlbums) {
      const list = map.get(entry.isoDate) || [];
      list.push(entry);
      map.set(entry.isoDate, list);
    }
    return map;
  }, [sortedAlbums]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(calendarMonth.year, calendarMonth.month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(calendarMonth.year, calendarMonth.month + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calendarMonth.year}-${String(calendarMonth.month + 1).padStart(
        2,
        '0'
      )}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, iso: null });
    }
    return cells;
  }, [calendarMonth]);

  const filteredRecentAlbums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedAlbums;
    return sortedAlbums.filter(
      ({ album, isoDate }) =>
        album.title.toLowerCase().includes(q) ||
        (album.subtitle || '').toLowerCase().includes(q) ||
        (album.responsible || '').toLowerCase().includes(q) ||
        formatAlbumDatePtBr(isoDate).includes(q)
    );
  }, [sortedAlbums, searchQuery]);

  const selectedDayAlbums = useMemo(() => {
    if (!selectedDate) return sortedAlbums;
    return albumsByDate.get(selectedDate) || [];
  }, [selectedDate, albumsByDate, sortedAlbums]);

  const shiftMonth = (delta: number) => {
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#02050c] bg-[linear-gradient(158deg,#0a2147_0%,#07152e_36%,#040914_72%,#020307_100%)] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#050d1d]/85 backdrop-blur-md border-b border-sky-300/15">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: "'Outfit', sans-serif" }}
          >
            PTB MÍDIA - ÁLBUNS
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() =>
                recentSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
              }
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Álbuns recentes
            </button>
            <button
              type="button"
              onClick={() =>
                calendarSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
              }
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Por data
            </button>
          </nav>

          {newestEntry && (
            <button
              type="button"
              onClick={() => onSelectAlbum(newestEntry.album.slug)}
              className="py-2 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Último álbum
            </button>
          )}
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-8 sm:pt-14 sm:pb-10">
          <div className="max-w-3xl space-y-4">
            <h1
              className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08]"
              style={{ fontFamily: "'Outfit', sans-serif", textWrap: 'balance' }}
            >
              PTB MÍDIA - ÁLBUNS
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
              Central oficial de fotos e vídeos do Ministério de Mídia do Petrópolis B. Escolha uma data no calendário ou acesse os álbuns recentes.
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-400 font-mono tabular-nums">
              <span>
                {albums.length} {albums.length === 1 ? 'álbum publicado' : 'álbuns publicados'}
              </span>
              {newestEntry && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span>Atualizado em {formatAlbumDatePtBr(newestEntry.isoDate)}</span>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Calendar + Selected Date Albums */}
        <section
          ref={calendarSectionRef}
          id="calendario"
          className="max-w-6xl mx-auto px-5 sm:px-8 pb-12 sm:pb-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Monthly Calendar */}
            <div className="lg:col-span-5 bg-[#09152b]/90 border border-sky-300/15 rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="w-4 h-4 text-sky-400" />
                    <h2
                      className="text-base sm:text-lg font-bold text-white"
                      style={{ fontFamily: "'Outfit', sans-serif" }}
                    >
                      Escolher por data
                    </h2>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => shiftMonth(-1)}
                      aria-label="Mês anterior"
                      className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-semibold text-slate-200 px-2 min-w-[110px] text-center">
                      {MONTH_NAMES_PT[calendarMonth.month]} {calendarMonth.year}
                    </span>
                    <button
                      type="button"
                      onClick={() => shiftMonth(1)}
                      aria-label="Próximo mês"
                      className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS_PT.map((wd) => (
                    <div
                      key={wd}
                      className="text-[11px] font-semibold text-slate-400 py-1.5"
                    >
                      {wd}
                    </div>
                  ))}
                  {calendarDays.map((cell, idx) => {
                    if (!cell.day || !cell.iso) {
                      return <div key={`empty-${idx}`} className="h-10" />;
                    }
                    const dayAlbums = albumsByDate.get(cell.iso) || [];
                    const hasAlbum = dayAlbums.length > 0;
                    const isSelected = selectedDate === cell.iso;

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => setSelectedDate(cell.iso)}
                        className={`relative h-10 rounded-xl text-xs font-semibold font-mono tabular-nums transition-all flex flex-col items-center justify-center cursor-pointer ${
                          isSelected
                            ? 'bg-sky-400 text-slate-950 font-bold shadow-lg shadow-sky-500/20'
                            : hasAlbum
                            ? 'bg-sky-400/15 border border-sky-300/35 text-white hover:bg-sky-400/25'
                            : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                        }`}
                      >
                        <span>{cell.day}</span>
                        {hasAlbum && (
                          <span
                            className={`text-[9px] leading-none mt-0.5 ${
                              isSelected ? 'text-slate-950/80' : 'text-sky-300'
                            }`}
                          >
                            {dayAlbums.length} {dayAlbums.length === 1 ? 'álbum' : 'álbuns'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">
                  {selectedDate
                    ? `Dia selecionado: ${formatAlbumDatePtBr(selectedDate)}`
                    : 'Mostrando todas as datas'}
                </span>
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    className="text-sky-300 hover:text-sky-200 font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Ver todos
                  </button>
                )}
              </div>
            </div>

            {/* Selected Day Albums Detail Panel */}
            <div className="lg:col-span-7 bg-[#071022]/85 border border-sky-300/15 rounded-2xl p-5 sm:p-6 flex flex-col">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h2
                    className="text-lg font-bold text-white"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    {selectedDate
                      ? `Álbuns de ${formatAlbumDatePtBr(selectedDate)}`
                      : 'Todos os álbuns por data'}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Toque em qualquer álbum para visualizar fotos e vídeos em qualidade original.
                  </p>
                </div>
              </div>

              {selectedDayAlbums.length === 0 ? (
                <div className="flex-1 min-h-[200px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-sky-300/15 rounded-xl space-y-2.5">
                  <CalendarIcon className="w-7 h-7 text-slate-500" />
                  <p className="text-sm font-semibold text-slate-200">
                    Nenhum álbum nesta data
                  </p>
                  <p className="text-xs text-slate-400 max-w-xs">
                    Escolha uma das datas destacadas no calendário ao lado ou veja os álbuns recentes abaixo.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    className="mt-1 h-9 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Mostrar todos os álbuns
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 flex-1">
                  {selectedDayAlbums.map(({ album, isoDate }) => {
                    const coverUrl =
                      KNOWN_ALBUM_COVERS[album.slug]?.[0] || '';
                    const isSoftYellow = album.themeColor === 'soft-yellow';

                    return (
                      <button
                        key={album.slug}
                        type="button"
                        onClick={() => onSelectAlbum(album.slug)}
                        className={`group text-left rounded-xl overflow-hidden border transition-all flex flex-col sm:flex-row items-stretch cursor-pointer ${
                          isSoftYellow
                            ? 'bg-[#FEFBEB]/95 border-[#EAB308]/35 hover:border-[#CA8A04] text-stone-900'
                            : 'bg-[#0b1830] border-sky-300/20 hover:border-sky-300/55 text-white'
                        }`}
                      >
                        <div className="sm:w-44 aspect-[16/10] sm:aspect-auto shrink-0 bg-slate-900 overflow-hidden">
                          <HubCoverImage
                            src={coverUrl}
                            alt={album.title}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="flex-1 p-4 sm:p-5 flex items-center justify-between gap-4 min-w-0">
                          <div className="min-w-0 space-y-1.5">
                            <div
                              className={`text-xs font-mono tabular-nums ${
                                isSoftYellow ? 'text-stone-600' : 'text-sky-300/90'
                              }`}
                            >
                              {formatAlbumDatePtBr(isoDate)}
                              {album.responsible ? ` · Por ${album.responsible}` : ''}
                            </div>
                            <h3
                              className={`text-base sm:text-lg font-bold truncate ${
                                isSoftYellow ? 'text-stone-900' : 'text-white'
                              }`}
                            >
                              {album.title}
                            </h3>
                            <p
                              className={`text-xs line-clamp-2 ${
                                isSoftYellow ? 'text-stone-600' : 'text-slate-300'
                              }`}
                            >
                              {album.subtitle || 'Fotos e vídeos oficiais'}
                            </p>
                            <div
                              className={`text-xs font-mono tabular-nums pt-0.5 ${
                                isSoftYellow ? 'text-stone-500' : 'text-slate-400'
                              }`}
                            >
                              {album.driveFolders.length}{' '}
                              {album.driveFolders.length === 1 ? 'pasta' : 'pastas'}
                            </div>
                          </div>
                          <span
                            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                              isSoftYellow
                                ? 'bg-amber-200/80 text-stone-900 group-hover:bg-amber-300'
                                : 'bg-white/10 text-white group-hover:bg-sky-400 group-hover:text-slate-950'
                            }`}
                          >
                            <ArrowRight className="w-4 h-4" />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Recent Albums Section */}
        <section
          ref={recentSectionRef}
          id="recentes"
          className="max-w-6xl mx-auto px-5 sm:px-8 py-12 sm:py-16 border-t border-sky-300/15"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div className="space-y-1">
              <h2
                className="text-2xl sm:text-3xl font-bold tracking-tight text-white"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                Álbuns recentes
              </h2>
              <p className="text-sm text-slate-300">
                Todos os álbuns publicados em ordem cronológica dos cultos e eventos.
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar álbum ou data..."
                className="w-full h-10 pl-9 pr-8 rounded-xl bg-[#09152b] border border-sky-300/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredRecentAlbums.length === 0 ? (
            <div className="rounded-2xl bg-[#081326] border border-sky-300/15 p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-white">Nenhum álbum encontrado</p>
              <p className="text-xs text-slate-400">Tente buscar por outro nome ou data.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredRecentAlbums.map(({ album, isoDate }) => {
                const covers = KNOWN_ALBUM_COVERS[album.slug] || [];
                const isSoftYellow = album.themeColor === 'soft-yellow';

                return (
                  <button
                    key={album.slug}
                    type="button"
                    onClick={() => onSelectAlbum(album.slug)}
                    className={`group text-left rounded-2xl overflow-hidden border transition-all flex flex-col cursor-pointer ${
                      isSoftYellow
                        ? 'bg-[#FEFBEB] border-[#EAB308]/40 hover:border-[#CA8A04] text-stone-900'
                        : 'bg-[#09152b] border-sky-300/20 hover:border-sky-300/55 text-white'
                    }`}
                  >
                    <div className="relative aspect-[16/9] w-full bg-slate-900 overflow-hidden">
                      <HubCoverImage
                        src={covers[0] || ''}
                        alt={album.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                        <span className="text-xs font-mono tabular-nums text-white/90">
                          {formatAlbumDatePtBr(isoDate)}
                          {album.responsible ? ` · Por ${album.responsible}` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 sm:p-6 flex items-center justify-between gap-4">
                      <div className="min-w-0 space-y-1">
                        <h3
                          className={`text-lg sm:text-xl font-bold truncate ${
                            isSoftYellow ? 'text-stone-900' : 'text-white'
                          }`}
                        >
                          {album.title}
                        </h3>
                        <p
                          className={`text-xs sm:text-sm line-clamp-2 ${
                            isSoftYellow ? 'text-stone-600' : 'text-slate-300'
                          }`}
                        >
                          {album.subtitle || 'Fotos e vídeos oficiais'}
                        </p>
                        <p
                          className={`text-xs font-mono tabular-nums pt-1 ${
                            isSoftYellow ? 'text-stone-500' : 'text-slate-400'
                          }`}
                        >
                          {album.driveFolders.length}{' '}
                          {album.driveFolders.length === 1 ? 'pasta' : 'pastas'}
                          {album.responsible ? ` · Por ${album.responsible}` : ''}
                        </p>
                      </div>

                      <span
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          isSoftYellow
                            ? 'bg-amber-200 text-stone-900 group-hover:bg-amber-300'
                            : 'bg-white/10 text-white group-hover:bg-sky-400 group-hover:text-slate-950'
                        }`}
                      >
                        <ChevronRight className="w-5 h-5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-sky-300/15 py-8 px-5 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>PTB MÍDIA - ÁLBUNS · Ministério de Mídia do Petrópolis B</span>
          <span>IEADAM Petrópolis B</span>
        </div>
      </footer>
    </div>
  );
};
