import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Images,
  Search,
  X,
} from 'lucide-react';
import {
  PublicGalleryAlbum,
  buildAlbumPublicPath,
  buildDirectDriveThumbUrl,
  fetchDriveFolderMedia,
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

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

// Instant first-paint covers for known built-in albums (new albums auto-load from Drive)
const KNOWN_ALBUM_COVERS: Record<string, string> = {
  'fire-midia': buildDirectDriveThumbUrl('1ymu12QVKI1opscZpBazRL5jNvWyr86pl', 'photo'),
  'culto-da-familia-27-12': buildDirectDriveThumbUrl(
    '1ya2z-g3GbAa3XHGjifXqYYMroKcztCFG',
    'photo'
  ),
  'feliz-2027': buildDirectDriveThumbUrl(
    '1FRAF0tEK7baC4n3PcPqJj4EWQv9j8J5I',
    'photo'
  ),
};

function formatShortDayPtBr(isoDate: string): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  const day = Number(m[3]);
  const monthIdx = Number(m[2]) - 1;
  const shortMonth = SHORT_MONTHS_PT[monthIdx] || m[2];
  return `${day} ${shortMonth}`;
}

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

const HubCoverImage: React.FC<{
  src: string;
  alt: string;
  variant?: 'featured' | 'card';
  themeColor?: 'default' | 'soft-yellow' | 'ano-novo-2027';
  className?: string;
}> = ({ src, alt, variant = 'card', themeColor, className = '' }) => {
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
    if (themeColor === 'ano-novo-2027') {
      return (
        <div
          aria-label={alt}
          className="relative w-full h-full flex items-center justify-center overflow-hidden"
          style={{
            background:
              'linear-gradient(145deg, #0D1025 0%, #24174E 50%, #4E2276 88%, #1A133D 100%)',
          }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 65% 50% at 50% 38%, rgba(246, 220, 107, 0.18) 0%, transparent 72%)',
            }}
          />
          <span
            aria-hidden="true"
            className={`font-bold text-[#F6DC6B]/95 tracking-tight -translate-y-6 select-none ${
              variant === 'featured' ? 'text-5xl sm:text-6xl' : 'text-2xl'
            }`}
            style={{ fontFamily: "'Lora', Georgia, serif" }}
          >
            2027
          </span>
        </div>
      );
    }
    if (variant === 'featured') {
      return (
        <div
          aria-label={alt}
          className="w-full h-full bg-[linear-gradient(145deg,#9f5f72_0%,#8c2444_52%,#541529_100%)] flex items-center justify-center"
        >
          <Images className="w-10 h-10 text-white/25 -translate-y-4" />
        </div>
      );
    }
    return (
      <div
        aria-label={alt}
        className="w-full h-full bg-[linear-gradient(145deg,#9b868b_0%,#7d656c_55%,#5a444b_100%)] flex items-center justify-center"
      >
        <Images className="w-7 h-7 text-white/35" />
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      loading={variant === 'featured' ? 'eager' : 'lazy'}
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
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fetchedCoversRef = useRef<Set<string>>(new Set());

  const [dynamicCovers, setDynamicCovers] = useState<Record<string, string>>({});
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const sortedAlbums = useMemo(() => {
    return [...albums]
      .filter((album) => !album.isStudioAlbum || album.status === 'published')
      .map((album) => ({
        album,
        isoDate: resolveAlbumEventDate(album),
      }))
      .sort((a, b) => {
        const byDate = b.isoDate.localeCompare(a.isoDate);
        if (byDate !== 0) return byDate;
        return (b.album.createdAt || '').localeCompare(a.album.createdAt || '');
      });
  }, [albums]);

  const newestEntry = sortedAlbums[0];

  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const refIso = newestEntry?.isoDate || '2026-12-27';
    const m = refIso.match(/^(\d{4})-(\d{2})-/);
    if (m) return { year: Number(m[1]), month: Number(m[2]) - 1 };
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  // Update calendar initial month when albums load asynchronously
  useEffect(() => {
    if (!newestEntry?.isoDate) return;
    const m = newestEntry.isoDate.match(/^(\d{4})-(\d{2})-/);
    if (m) {
      setCalendarMonth((prev) => {
        if (prev.year === Number(m[1]) && prev.month === Number(m[2]) - 1) return prev;
        return { year: Number(m[1]), month: Number(m[2]) - 1 };
      });
    }
  }, [newestEntry?.isoDate]);

  // Enforce page title & isolate from app dark mode (overscroll & root background)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevTitle = document.title;
    document.title = 'Álbuns · PTB Mídia';

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlBg = html.style.backgroundColor;
    const prevHtmlScheme = html.style.colorScheme;
    const prevBodyBg = body.style.backgroundColor;
    const prevBodyColor = body.style.color;

    html.style.backgroundColor = '#faf9f8';
    html.style.colorScheme = 'light';
    body.style.backgroundColor = '#faf9f8';
    body.style.color = '#211a1d';

    return () => {
      document.title = prevTitle;
      html.style.backgroundColor = prevHtmlBg;
      html.style.colorScheme = prevHtmlScheme;
      body.style.backgroundColor = prevBodyBg;
      body.style.color = prevBodyColor;
    };
  }, []);

  // Automatically fetch covers for newly created albums that don't have a static cover yet
  useEffect(() => {
    let active = true;
    for (const { album } of sortedAlbums) {
      if (
        (album.studio?.coverImages && album.studio.coverImages.length > 0) ||
        KNOWN_ALBUM_COVERS[album.slug] ||
        fetchedCoversRef.current.has(album.slug)
      ) {
        continue;
      }
      if (!album.driveFolders || album.driveFolders.length === 0) continue;
      fetchedCoversRef.current.add(album.slug);

      (async () => {
        for (const folder of album.driveFolders) {
          try {
            const res = await fetchDriveFolderMedia(folder.folderId);
            const firstPhoto =
              res.items.find((item) => item.mediaType !== 'video') || res.items[0];
            if (firstPhoto?.thumbnailUrl && active) {
              setDynamicCovers((prev) => ({
                ...prev,
                [album.slug]: firstPhoto.thumbnailUrl,
              }));
              break;
            }
          } catch {
            // Keep checking next folder; fallback gradient displays if unavailable
          }
        }
      })();
    }
    return () => {
      active = false;
    };
  }, [sortedAlbums]);

  // Unique days that have at least one album (for horizontal chips & calendar dots)
  const availableDates = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const entry of sortedAlbums) {
      if (!seen.has(entry.isoDate)) {
        seen.add(entry.isoDate);
        list.push(entry.isoDate);
      }
    }
    return list;
  }, [sortedAlbums]);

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

  const isFiltering = Boolean(selectedDate || searchQuery.trim());

  const filteredAlbums = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedAlbums.filter(({ album, isoDate }) => {
      if (selectedDate && isoDate !== selectedDate) return false;
      if (!q) return true;
      const brDate = formatAlbumDatePtBr(isoDate).toLowerCase();
      const shortDate = formatShortDayPtBr(isoDate).toLowerCase();
      const brDayMonth = brDate.slice(0, 5);
      return (
        album.title.toLowerCase().includes(q) ||
        (album.subtitle || '').toLowerCase().includes(q) ||
        (album.responsible || '').toLowerCase().includes(q) ||
        brDate.includes(q) ||
        brDayMonth.includes(q) ||
        shortDate.includes(q) ||
        isoDate.includes(q)
      );
    });
  }, [sortedAlbums, selectedDate, searchQuery]);

  const getAlbumCover = (album: PublicGalleryAlbum): string => {
    if (album.studio?.coverImages && album.studio.coverImages.length > 0) {
      return album.studio.coverImages[0];
    }
    return KNOWN_ALBUM_COVERS[album.slug] || dynamicCovers[album.slug] || '';
  };

  const shiftMonth = (delta: number) => {
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const toggleSearch = () => {
    setSearchOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      } else {
        setSearchQuery('');
      }
      return next;
    });
  };

  const toggleCalendar = () => {
    setCalendarOpen((prev) => !prev);
  };

  const handleOpenAlbum = (
    e: React.MouseEvent<HTMLAnchorElement>,
    slug: string
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onSelectAlbum(slug);
  };

  const featuredEntry = !isFiltering ? sortedAlbums[0] : undefined;
  const moreAlbums = !isFiltering ? sortedAlbums.slice(1) : [];

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#faf9f8] text-[#211a1d] flex flex-col"
      style={{
        fontFamily: "'Poppins', system-ui, -apple-system, sans-serif",
        colorScheme: 'light',
      }}
    >
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-12 sm:pt-7 sm:pb-16 flex-1 space-y-5">
        {/* 1. Topo: "Álbuns", "PTB Mídia · Petrópolis B" + ícones de busca e calendário */}
        <header className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#211a1d] leading-tight">
              Álbuns
            </h1>
            <p className="text-xs sm:text-sm text-[#776c70] mt-0.5 truncate">
              PTB Mídia · Petrópolis B
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleSearch}
              aria-label="Buscar álbum por nome ou data"
              aria-expanded={searchOpen}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                searchOpen || searchQuery.trim()
                  ? 'bg-[#8c2444] border-[#8c2444] text-white'
                  : 'bg-[#ffffff] border-[#e9e4e5] text-[#211a1d] hover:border-[#8c2444]/40'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleCalendar}
              aria-label="Abrir calendário de datas"
              aria-expanded={calendarOpen}
              className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                calendarOpen || selectedDate
                  ? 'bg-[#8c2444] border-[#8c2444] text-white'
                  : 'bg-[#ffffff] border-[#e9e4e5] text-[#211a1d] hover:border-[#8c2444]/40'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Barra de busca expansível */}
        {searchOpen && (
          <div className="relative">
            <Search className="w-4 h-4 text-[#776c70] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome ou data (ex: 27 dez, 26/12)..."
              className="w-full h-11 pl-10 pr-10 rounded-full bg-[#ffffff] border border-[#e9e4e5] focus:border-[#8c2444] text-sm text-[#211a1d] placeholder:text-[#776c70] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#776c70] hover:text-[#211a1d] hover:bg-[#faf9f8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* 2. Datas em botões que rolam para os lados, começando por "Todos", só com dias que têm álbum */}
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
          style={{ scrollbarWidth: 'none' }}
          role="tablist"
          aria-label="Filtrar álbuns por data"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedDate === null}
            onClick={() => setSelectedDate(null)}
            className={`shrink-0 px-4 py-2 rounded-full text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
              selectedDate === null
                ? 'bg-[#8c2444] border-[#8c2444] text-white'
                : 'bg-[#ffffff] border-[#e9e4e5] text-[#211a1d] hover:border-[#8c2444]/40'
            }`}
          >
            Todos
          </button>

          {availableDates.map((isoDate) => {
            const isActive = selectedDate === isoDate;
            return (
              <button
                key={isoDate}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedDate(isActive ? null : isoDate)}
                className={`shrink-0 px-4 py-2 rounded-full text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#8c2444] border-[#8c2444] text-white'
                    : 'bg-[#ffffff] border-[#e9e4e5] text-[#211a1d] hover:border-[#8c2444]/40'
                }`}
              >
                {formatShortDayPtBr(isoDate)}
              </button>
            );
          })}
        </div>

        {/* Calendário mensal (fechado por padrão, abre ao tocar no ícone do topo) */}
        {calendarOpen && (
          <section
            aria-label="Calendário de álbuns"
            className="bg-[#ffffff] border border-[#e9e4e5] rounded-[22px] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[#211a1d]">
                {MONTH_NAMES_PT[calendarMonth.month]} {calendarMonth.year}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => shiftMonth(-1)}
                  aria-label="Mês anterior"
                  className="w-8 h-8 rounded-full border border-[#e9e4e5] bg-[#faf9f8] hover:border-[#8c2444]/40 text-[#211a1d] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => shiftMonth(1)}
                  aria-label="Próximo mês"
                  className="w-8 h-8 rounded-full border border-[#e9e4e5] bg-[#faf9f8] hover:border-[#8c2444]/40 text-[#211a1d] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_PT.map((wd) => (
                <div
                  key={wd}
                  className="text-[11px] font-medium text-[#776c70] py-1"
                >
                  {wd}
                </div>
              ))}

              {calendarDays.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return <div key={`empty-${idx}`} className="h-9" />;
                }
                const dayAlbums = albumsByDate.get(cell.iso) || [];
                const hasAlbum = dayAlbums.length > 0;
                const isSelected = selectedDate === cell.iso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      setSelectedDate(isSelected ? null : cell.iso);
                    }}
                    className={`relative h-9 rounded-xl text-xs font-medium tabular-nums transition-colors flex flex-col items-center justify-center cursor-pointer ${
                      isSelected
                        ? 'bg-[#8c2444] text-white font-semibold'
                        : hasAlbum
                        ? 'bg-[#8c2444]/10 text-[#8c2444] border border-[#8c2444]/25 font-semibold hover:bg-[#8c2444]/15'
                        : 'text-[#776c70] hover:bg-[#faf9f8]'
                    }`}
                  >
                    <span>{cell.day}</span>
                    {hasAlbum && !isSelected && (
                      <span className="w-1 h-1 rounded-full bg-[#8c2444] mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-2.5 border-t border-[#e9e4e5] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#776c70]">
                {selectedDate
                  ? `Filtrando: ${formatShortDayPtBr(selectedDate)}`
                  : 'Dias destacados têm álbum'}
              </span>
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="text-[#8c2444] font-semibold hover:underline cursor-pointer"
                >
                  Ver todos
                </button>
              )}
            </div>
          </section>
        )}

        {/* MODO PADRÃO: Último álbum em capa grande + Mais álbuns em 2 colunas */}
        {!isFiltering ? (
          <>
            {featuredEntry ? (
              <a
                href={buildAlbumPublicPath(
                  featuredEntry.album.slug,
                  featuredEntry.album.isStudioAlbum
                )}
                onClick={(e) => handleOpenAlbum(e, featuredEntry.album.slug)}
                className="group relative block w-full aspect-[4/3] sm:aspect-[16/10] rounded-[24px] overflow-hidden border border-[#e9e4e5] bg-[#ffffff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c2444]"
              >
                <HubCoverImage
                  src={getAlbumCover(featuredEntry.album)}
                  alt={featuredEntry.album.title}
                  variant="featured"
                  themeColor={featuredEntry.album.themeColor}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />

                {/* Escurecimento suave na parte inferior para leitura */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6 flex items-end justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] sm:text-xs font-medium tracking-wider uppercase text-white/85 truncate">
                      ÚLTIMO ÁLBUM · {formatShortDayPtBr(featuredEntry.isoDate).toUpperCase()}
                    </p>
                    <h2 className="text-xl sm:text-2xl font-bold text-white leading-tight line-clamp-2">
                      {featuredEntry.album.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-white/85 truncate">
                      {featuredEntry.album.driveFolders.length > 0
                        ? `${featuredEntry.album.driveFolders.length} ${
                            featuredEntry.album.driveFolders.length === 1 ? 'pasta' : 'pastas'
                          }`
                        : 'Em breve'}
                      {featuredEntry.album.responsible
                        ? ` · Por ${featuredEntry.album.responsible}`
                        : ''}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 inline-flex items-center gap-1 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                      featuredEntry.album.themeColor === 'ano-novo-2027'
                        ? 'bg-[#F6DC6B] group-hover:bg-[#F2D14F] text-[#1D1504]'
                        : 'bg-[#8c2444] group-hover:bg-[#751d38] text-white'
                    }`}
                  >
                    <span>Abrir</span>
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </div>
              </a>
            ) : (
              <div className="bg-[#ffffff] border border-[#e9e4e5] rounded-[22px] p-10 text-center">
                <p className="text-sm font-semibold text-[#211a1d]">
                  Nenhum álbum encontrado
                </p>
              </div>
            )}

            {moreAlbums.length > 0 && (
              <section className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg sm:text-xl font-bold text-[#211a1d]">
                    Mais álbuns
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  {moreAlbums.map(({ album, isoDate }) => (
                    <a
                      key={album.slug}
                      href={buildAlbumPublicPath(album.slug, album.isStudioAlbum)}
                      onClick={(e) => handleOpenAlbum(e, album.slug)}
                      className="group bg-[#ffffff] border border-[#e9e4e5] hover:border-[#8c2444]/40 rounded-[20px] p-2 sm:p-2.5 flex flex-col text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c2444]"
                    >
                      <div className="aspect-[4/3] w-full rounded-[14px] overflow-hidden bg-[#f2eff0] mb-2.5">
                        <HubCoverImage
                          src={getAlbumCover(album)}
                          alt={album.title}
                          variant="card"
                          themeColor={album.themeColor}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      </div>

                      <div className="px-1 pb-1 space-y-1 min-w-0">
                        <h3 className="text-xs sm:text-sm font-semibold text-[#211a1d] leading-snug line-clamp-2">
                          {album.title}
                        </h3>
                        <p className="text-[11px] sm:text-xs text-[#776c70] truncate tabular-nums">
                          {formatShortDayPtBr(isoDate)} ·{' '}
                          {album.driveFolders.length > 0
                            ? `${album.driveFolders.length} ${
                                album.driveFolders.length === 1 ? 'pasta' : 'pastas'
                              }`
                            : 'Em breve'}
                          {album.responsible ? ` · Por ${album.responsible}` : ''}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          /* MODO FILTRADO / BUSCA: Resultados sem duplicar destaque */
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-bold text-[#211a1d]">
                {selectedDate
                  ? `Álbuns de ${formatShortDayPtBr(selectedDate)}`
                  : 'Resultados da busca'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(null);
                  setSearchQuery('');
                }}
                className="text-xs font-semibold text-[#8c2444] hover:underline cursor-pointer whitespace-nowrap"
              >
                Limpar filtros
              </button>
            </div>

            {filteredAlbums.length === 0 ? (
              <div className="bg-[#ffffff] border border-[#e9e4e5] rounded-[22px] p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-[#211a1d]">
                  Nenhum álbum encontrado
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(null);
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 rounded-full bg-[#8c2444] text-white text-xs font-semibold hover:bg-[#751d38] transition-colors cursor-pointer"
                >
                  Ver todos os álbuns
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                {filteredAlbums.map(({ album, isoDate }) => (
                  <a
                    key={album.slug}
                    href={buildAlbumPublicPath(album.slug, album.isStudioAlbum)}
                    onClick={(e) => handleOpenAlbum(e, album.slug)}
                    className="group bg-[#ffffff] border border-[#e9e4e5] hover:border-[#8c2444]/40 rounded-[20px] p-2 sm:p-2.5 flex flex-col text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8c2444]"
                  >
                    <div className="aspect-[4/3] w-full rounded-[14px] overflow-hidden bg-[#f2eff0] mb-2.5">
                      <HubCoverImage
                        src={getAlbumCover(album)}
                        alt={album.title}
                        variant="card"
                        themeColor={album.themeColor}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </div>

                    <div className="px-1 pb-1 space-y-1 min-w-0">
                      <h3 className="text-xs sm:text-sm font-semibold text-[#211a1d] leading-snug line-clamp-2">
                        {album.title}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-[#776c70] truncate tabular-nums">
                        {formatShortDayPtBr(isoDate)} ·{' '}
                        {album.driveFolders.length > 0
                          ? `${album.driveFolders.length} ${
                              album.driveFolders.length === 1 ? 'pasta' : 'pastas'
                            }`
                          : 'Em breve'}
                        {album.responsible ? ` · Por ${album.responsible}` : ''}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
