import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Images,
  Play,
  Video,
} from 'lucide-react';
import type { ConfraGalleryPhoto } from '../../types.js';
import {
  GalleryDriveFolder,
  PublicGalleryAlbum,
  buildDirectDriveThumbUrl,
} from '../../utils/driveFolderUtils.js';
import { navigateToPublicRoute } from '../../utils/publicUrl.js';

const SERIF_FONT = "'Lora', Georgia, serif";
const SANS_FONT = "'Poppins', system-ui, -apple-system, sans-serif";

const VIRADA_PRESENTATIONS = [
  {
    id: 'THfmLcXl8IY',
    title: 'Jogral Fire 2026',
    subtitle: 'Apresentação completa',
    watchUrl: 'https://youtu.be/THfmLcXl8IY?is=_7DnwyzSuZsXV3ho',
    thumbnailUrl: 'https://i.ytimg.com/vi/THfmLcXl8IY/maxresdefault.jpg',
    fallbackThumbUrl: 'https://i.ytimg.com/vi/THfmLcXl8IY/hqdefault.jpg',
  },
  {
    id: 'HZWv5cl1-Tg',
    title: 'Coral Geração Homens & Mulheres',
    subtitle: 'Apresentação completa',
    watchUrl: 'https://youtu.be/HZWv5cl1-Tg?is=j0OAboPTu9mqgCGm',
    thumbnailUrl: 'https://i.ytimg.com/vi/HZWv5cl1-Tg/maxresdefault.jpg',
    fallbackThumbUrl: 'https://i.ytimg.com/vi/HZWv5cl1-Tg/hqdefault.jpg',
  },
];

// Instant first-paint cover thumbnails from the official Drive folders
const INSTANT_VIRADA_COVERS: Record<string, string> = {
  '105cfue6HrxymslXPNimGfxjFV14tz-3f': buildDirectDriveThumbUrl(
    '1FRAF0tEK7baC4n3PcPqJj4EWQv9j8J5I',
    'photo'
  ),
  '1_yLJAXDyeOxy_FyaFdToKHS9274H5M2y': buildDirectDriveThumbUrl(
    '1xp_WSHhQdUa237rN0kzHCSKIPPAdLe2K',
    'video'
  ),
};

/**
 * Discrete 4-point gold stars placed purely in the background (pointer-events-none)
 * to echo the New Year's Eve reference without hurting contrast or touch targets.
 */
const STAR_POINTS: Array<{
  top: string;
  left: string;
  size: number;
  opacity: number;
  kind: 'spark' | 'dot';
}> = [
  { top: '2.5%', left: '38%', size: 12, opacity: 0.42, kind: 'spark' },
  { top: '4%', left: '47%', size: 14, opacity: 0.55, kind: 'spark' },
  { top: '6.5%', left: '32%', size: 16, opacity: 0.5, kind: 'spark' },
  { top: '7.8%', left: '54%', size: 11, opacity: 0.36, kind: 'spark' },
  { top: '29%', left: '49%', size: 18, opacity: 0.45, kind: 'spark' },
  { top: '31.5%', left: '27%', size: 8, opacity: 0.45, kind: 'spark' },
  { top: '32.2%', left: '81%', size: 10, opacity: 0.42, kind: 'spark' },
  { top: '35.5%', left: '16%', size: 7, opacity: 0.3, kind: 'dot' },
  { top: '36.8%', left: '78%', size: 9, opacity: 0.38, kind: 'spark' },
  { top: '38.5%', left: '11%', size: 14, opacity: 0.38, kind: 'spark' },
  { top: '41%', left: '8.5%', size: 18, opacity: 0.42, kind: 'spark' },
  { top: '42.8%', left: '28%', size: 18, opacity: 0.46, kind: 'spark' },
  { top: '43.5%', left: '66%', size: 8, opacity: 0.28, kind: 'dot' },
  { top: '49%', left: '68%', size: 11, opacity: 0.34, kind: 'spark' },
  { top: '53%', left: '55%', size: 12, opacity: 0.3, kind: 'spark' },
  { top: '66%', left: '88%', size: 10, opacity: 0.28, kind: 'spark' },
  { top: '86%', left: '12%', size: 9, opacity: 0.28, kind: 'spark' },
  { top: '91%', left: '82%', size: 12, opacity: 0.32, kind: 'spark' },
];

const StarField: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none select-none absolute inset-0 overflow-hidden"
  >
    {/* Subtle midnight/purple/gold ambient glow */}
    <div
      className="absolute inset-x-0 top-[28%] h-[340px]"
      style={{
        background:
          'radial-gradient(ellipse 68% 58% at 50% 45%, rgba(154, 92, 214, 0.20) 0%, rgba(246, 220, 107, 0.06) 45%, transparent 78%)',
      }}
    />
    {STAR_POINTS.map((s, i) =>
      s.kind === 'dot' ? (
        <span
          key={i}
          className="absolute rounded-full bg-[#F6DC6B]"
          style={{
            top: s.top,
            left: s.left,
            width: `${s.size}px`,
            height: `${s.size}px`,
            opacity: s.opacity * 0.65,
          }}
        />
      ) : (
        <svg
          key={i}
          viewBox="0 0 24 24"
          className="absolute text-[#F6DC6B]"
          style={{
            top: s.top,
            left: s.left,
            width: `${s.size}px`,
            height: `${s.size}px`,
            opacity: s.opacity,
          }}
          fill="currentColor"
        >
          <path d="M12 0L14.4 9.6L24 12L14.4 14.4L12 24L9.6 14.4L0 12L9.6 9.6L12 0Z" />
        </svg>
      )
    )}
  </div>
);

interface MosaicSlot {
  key: 'fotos' | 'videos' | 'virada';
  defaultTitle: string;
  isVideo: boolean;
  folder: GalleryDriveFolder | null;
}

function resolveMosaicSlots(folders: GalleryDriveFolder[]): {
  slots: [MosaicSlot, MosaicSlot, MosaicSlot];
  extraFolders: GalleryDriveFolder[];
} {
  const used = new Set<string>();

  const pickByMatch = (predicate: (nameLower: string) => boolean): GalleryDriveFolder | null => {
    const found = folders.find(
      (f) => !used.has(f.folderId) && predicate((f.name || '').toLowerCase())
    );
    if (found) used.add(found.folderId);
    return found || null;
  };

  const videosFolder = pickByMatch((n) => n.includes('vídeo') || n.includes('video'));
  const viradaFolder = pickByMatch(
    (n) => n.includes('virada') || n.includes('parte 2')
  );
  const fotosFolder = pickByMatch(
    (n) => n.includes('parte 1') || n.includes('culto') || n.includes('foto')
  );

  const remaining = () => folders.filter((f) => !used.has(f.folderId));
  const assignFallback = (current: GalleryDriveFolder | null): GalleryDriveFolder | null => {
    if (current) return current;
    const next = remaining()[0] || null;
    if (next) used.add(next.folderId);
    return next;
  };

  const slotFotos = assignFallback(fotosFolder);
  const slotVideos = assignFallback(videosFolder);
  const slotVirada = assignFallback(viradaFolder);

  return {
    slots: [
      {
        key: 'fotos',
        defaultTitle: 'Fotos do culto',
        isVideo: false,
        folder: slotFotos,
      },
      {
        key: 'videos',
        defaultTitle: 'Vídeos',
        isVideo: true,
        folder: slotVideos,
      },
      {
        key: 'virada',
        defaultTitle: 'Virada',
        isVideo: false,
        folder: slotVirada,
      },
    ],
    extraFolders: remaining(),
  };
}

interface PublicFeliz2027AlbumViewProps {
  album: PublicGalleryAlbum;
  driveFolders: GalleryDriveFolder[];
  mediaByFolder: Record<string, ConfraGalleryPhoto[]>;
  totalPhotos: number;
  totalVideos: number;
  loading: boolean;
  onBackToHub: () => void;
  onOpenFolder: (folderId: string, filter?: 'all' | 'photo' | 'video') => void;
  onNotify: (message: string) => void;
}

export const PublicFeliz2027AlbumView: React.FC<PublicFeliz2027AlbumViewProps> = ({
  album,
  driveFolders,
  mediaByFolder,
  totalPhotos,
  totalVideos,
  loading,
  onBackToHub,
  onOpenFolder,
  onNotify,
}) => {
  const mosaicSectionRef = useRef<HTMLElement | null>(null);
  const presentationsSectionRef = useRef<HTMLElement | null>(null);
  const [playingYoutubeId, setPlayingYoutubeId] = useState<string | null>(null);

  const { slots, extraFolders } = useMemo(
    () => resolveMosaicSlots(driveFolders),
    [driveFolders]
  );

  const [slotFotos, slotVideos, slotVirada] = slots;

  const scrollToMosaic = () => {
    mosaicSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToPresentations = () => {
    presentationsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOpenStore = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateToPublicRoute('loja-midia-fire');
  };

  const handleOpenBooth = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigateToPublicRoute('cabine-natal');
  };

  const handleViewPhotosTop = () => {
    const firstWithFolder = slotFotos.folder || driveFolders[0];
    if (firstWithFolder) {
      onOpenFolder(firstWithFolder.folderId, 'all');
      return;
    }
    scrollToMosaic();
    onNotify('As fotos deste culto serão disponibilizadas em breve.');
  };

  const renderTile = (slot: MosaicSlot, tall: boolean) => {
    const folder = slot.folder;
    const items = folder ? mediaByFolder[folder.folderId] : undefined;
    const coverSrc =
      items?.[0]?.thumbnailDataUrl ||
      (folder ? INSTANT_VIRADA_COVERS[folder.folderId] || '' : '');
    const title = folder?.name || slot.defaultTitle;
    const hasLink = Boolean(folder?.folderId);
    const isLoadedEmpty = Boolean(items && items.length === 0);

    const subtitle = !hasLink
      ? 'Em breve'
      : isLoadedEmpty
      ? 'Em breve'
      : items
      ? slot.isVideo
        ? `${items.length} ${items.length === 1 ? 'vídeo' : 'vídeos'}`
        : `${items.length} ${items.length === 1 ? 'foto' : 'fotos'}`
      : loading
      ? 'Carregando...'
      : slot.isVideo
      ? 'Ver vídeos'
      : 'Ver fotos';

    return (
      <button
        key={slot.key}
        type="button"
        onClick={() => {
          if (folder?.folderId) {
            onOpenFolder(folder.folderId, 'all');
          } else {
            onNotify(`${slot.defaultTitle} · Em breve!`);
          }
        }}
        className={`group relative overflow-hidden rounded-[22px] border border-white/20 text-left transition-transform active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6DC6B] cursor-pointer ${
          tall
            ? 'row-span-2 min-h-[280px] sm:min-h-[380px]'
            : 'min-h-[134px] sm:min-h-[182px]'
        }`}
        style={{
          background: coverSrc
            ? '#1E163B'
            : 'linear-gradient(155deg, rgba(143, 134, 174, 0.44) 0%, rgba(89, 80, 118, 0.48) 100%)',
        }}
      >
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={title}
            loading={tall ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center pb-6">
            {slot.isVideo ? (
              <Video className="w-7 h-7 sm:w-8 sm:h-8 text-white/25" />
            ) : (
              <Images className="w-7 h-7 sm:w-8 sm:h-8 text-white/25" />
            )}
          </div>
        )}

        {/* Legibility scrim */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 ${
            coverSrc
              ? 'bg-gradient-to-t from-[#0D0A1D]/88 via-[#0D0A1D]/22 to-transparent'
              : 'bg-gradient-to-t from-[#1B1434]/55 via-transparent to-transparent'
          }`}
        />

        {/* Video badge when a video folder is linked */}
        {slot.isVideo && hasLink && (
          <span className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/55 backdrop-blur-sm border border-white/20 flex items-center justify-center text-[#F6DC6B]">
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[14px] sm:text-[16px] font-bold text-white leading-snug truncate">
              {title}
            </h3>
            <p
              className={`text-[11px] sm:text-xs mt-0.5 font-medium tabular-nums truncate ${
                hasLink && !isLoadedEmpty ? 'text-white/80' : 'text-[#F6DC6B]/95'
              }`}
            >
              {subtitle}
            </p>
          </div>
          {hasLink && !isLoadedEmpty && (
            <ChevronRight className="w-4 h-4 text-white/75 shrink-0 transition-transform group-hover:translate-x-0.5" />
          )}
        </div>
      </button>
    );
  };

  const creatorName = (album.responsible || 'Francirema').trim();

  return (
    <div
      className="relative min-h-screen min-h-[100dvh] w-full flex flex-col text-white overflow-x-clip"
      style={{
        fontFamily: SANS_FONT,
        background:
          'linear-gradient(180deg, #0D1025 0%, #1B133D 28%, #2E1552 56%, #1E133D 82%, #110F26 100%)',
        colorScheme: 'dark',
      }}
    >
      <StarField />

      {/* 1. Cabeçalho: "← Álbuns" e "Ver fotos" */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#0D1025]/82 border-b border-white/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToHub}
            className="min-h-[44px] -ml-1 px-2 inline-flex items-center gap-1.5 text-[15px] sm:text-base font-semibold text-white hover:text-[#F6DC6B] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            <span>Álbuns</span>
          </button>

          <button
            type="button"
            onClick={handleViewPhotosTop}
            className="min-h-[38px] px-4 sm:px-5 rounded-full bg-[#F6DC6B] hover:bg-[#F1D052] active:scale-[0.97] text-[#1D1504] text-[13px] sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap shadow-sm"
          >
            Ver fotos
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-12 sm:pt-7 sm:pb-16 flex flex-col gap-5 sm:gap-6">
        {/* 2. Banner dourado: Loja de Ano Novo · Quadro + 5 fotos · R$ 20 */}
        <a
          href="/?loja=midia-fire"
          onClick={handleOpenStore}
          className="group block w-full rounded-[24px] p-5 sm:p-7 text-left shadow-[0_14px_34px_rgba(0,0,0,0.28)] transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6DC6B]"
          style={{
            background:
              'linear-gradient(135deg, #F6DF7E 0%, #E9C155 56%, #D7A436 100%)',
          }}
        >
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.14em] text-[#2F2309]/85">
            Loja de Ano Novo
          </p>
          <h2
            className="mt-1 text-[27px] sm:text-[34px] font-bold leading-tight text-[#1E1605]"
            style={{ fontFamily: SERIF_FONT }}
          >
            Quadro + 5 fotos
          </h2>
          <p className="mt-0.5 text-[13.5px] sm:text-[15px] text-[#3A2B0C] font-medium">
            R$ 20 · recomendado
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-full bg-[#1E1605] group-hover:bg-[#312409] text-[#FAF3D8] text-[13px] sm:text-sm font-semibold transition-colors whitespace-nowrap">
            <span>Ir para a loja</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </a>

        {/* 3. Banner rosa e roxo: Cabine da Virada */}
        <a
          href="/?cabine=natal"
          onClick={handleOpenBooth}
          className="group block w-full rounded-[24px] p-5 sm:p-7 text-left shadow-[0_14px_34px_rgba(0,0,0,0.28)] transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F6DC6B]"
          style={{
            background:
              'linear-gradient(135deg, #E2548B 0%, #AA3898 54%, #722B9A 100%)',
          }}
        >
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.14em] text-white/90">
            Cabine da Virada
          </p>
          <h2
            className="mt-1 text-[27px] sm:text-[34px] font-bold leading-tight text-white"
            style={{ fontFamily: SERIF_FONT }}
          >
            Faça sua pose
          </h2>
          <p className="mt-0.5 text-[13.5px] sm:text-[15px] text-white/90 font-medium">
            Quadro ou fita Polaroid
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 min-h-[40px] px-5 rounded-full bg-white group-hover:bg-white/92 text-[#3F1458] text-[13px] sm:text-sm font-semibold transition-colors whitespace-nowrap">
            <span>Abrir a cabine</span>
            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </a>

        {/* 4. Título, descrição, "Por Francirema", contadores reais, "Abrir álbum" e "Apresentações" */}
        <section className="pt-4 pb-2 sm:pt-6 sm:pb-4 text-center flex flex-col items-center">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#E6C96E]">
            Culto da Virada
          </p>

          <h1
            className="mt-2 text-[46px] sm:text-[64px] font-bold leading-[1.04] tracking-tight text-white"
            style={{ fontFamily: SERIF_FONT }}
          >
            Feliz 2027
          </h1>

          <p className="mt-2.5 text-[15px] sm:text-[17px] text-white/90">
            {album.subtitle || 'Fotos e vídeos oficiais · 31/12'}
          </p>

          <p className="mt-2 text-[14px] sm:text-[15px] font-bold text-[#F6DC6B]">
            Por {creatorName}
          </p>

          <p className="mt-2.5 text-[13px] sm:text-sm text-white/72 font-mono tabular-nums">
            {loading && totalPhotos === 0 && totalVideos === 0
              ? 'Carregando arquivos...'
              : `${totalPhotos} ${totalPhotos === 1 ? 'foto' : 'fotos'} · ${totalVideos} ${
                  totalVideos === 1 ? 'vídeo' : 'vídeos'
                } · ${driveFolders.length} ${driveFolders.length === 1 ? 'pasta' : 'pastas'}`}
          </p>

          <div className="mt-6 w-full max-w-md flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <button
              type="button"
              onClick={scrollToMosaic}
              className="flex-1 min-h-[52px] px-6 rounded-[18px] bg-[#F6DC6B] hover:bg-[#F2D14F] active:scale-[0.985] text-[#1D1504] font-bold text-[15px] sm:text-base inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-md"
            >
              <span>Abrir álbum</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={scrollToPresentations}
              className="flex-1 min-h-[52px] px-6 rounded-[18px] bg-[#1C123B]/60 hover:bg-[#271952]/75 active:scale-[0.985] border border-[#F6DC6B]/65 text-white font-semibold text-[15px] sm:text-base inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Apresentações</span>
            </button>
          </div>
        </section>

        {/* 5. Mosaico: Fotos (parte 1), Vídeos e Fotos (parte 2) */}
        <section
          ref={mosaicSectionRef}
          id="pastas-virada"
          aria-label="Pastas do álbum"
          className="pt-2 space-y-4 scroll-mt-18"
        >
          <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
            {renderTile(slotFotos, true)}
            {renderTile(slotVideos, false)}
            {renderTile(slotVirada, false)}
          </div>

          {extraFolders.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {extraFolders.map((folder) => {
                const items = mediaByFolder[folder.folderId];
                const coverSrc =
                  items?.[0]?.thumbnailDataUrl ||
                  INSTANT_VIRADA_COVERS[folder.folderId] ||
                  '';
                const isVid =
                  folder.name.toLowerCase().includes('vídeo') ||
                  folder.name.toLowerCase().includes('video');
                return (
                  <button
                    key={folder.folderId}
                    type="button"
                    onClick={() => onOpenFolder(folder.folderId, 'all')}
                    className="group relative h-32 rounded-[20px] overflow-hidden border border-white/20 text-left cursor-pointer"
                    style={{
                      background:
                        'linear-gradient(155deg, rgba(143, 134, 174, 0.44) 0%, rgba(89, 80, 118, 0.48) 100%)',
                    }}
                  >
                    {coverSrc && (
                      <img
                        src={coverSrc}
                        alt={folder.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0D0A1D]/85 via-[#0D0A1D]/25 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white truncate">{folder.name}</h3>
                        <p className="text-xs text-white/75 tabular-nums">
                          {items
                            ? items.length === 0
                              ? 'Em breve'
                              : `${items.length} ${items.length === 1 ? 'arquivo' : 'arquivos'}`
                            : isVid
                            ? 'Ver vídeos'
                            : 'Ver fotos'}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-white/75 shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Apresentações no YouTube */}
        <section
          ref={presentationsSectionRef}
          id="apresentacoes-virada"
          aria-label="Apresentações do Culto da Virada"
          className="pt-6 sm:pt-8 border-t border-white/12 space-y-5 scroll-mt-18"
        >
          <div className="space-y-1 text-center sm:text-left">
            <h2
              className="text-2xl sm:text-3xl font-bold text-white tracking-tight"
              style={{ fontFamily: SERIF_FONT }}
            >
              Apresentações
            </h2>
            <p className="text-xs sm:text-sm text-white/72">
              Assista aqui mesmo ou abra diretamente no YouTube.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            {VIRADA_PRESENTATIONS.map((video) => {
              const isPlaying = playingYoutubeId === video.id;
              return (
                <article
                  key={video.id}
                  className="rounded-[22px] overflow-hidden border border-white/16 bg-[#171133]/82 backdrop-blur-sm flex flex-col shadow-[0_12px_28px_rgba(0,0,0,0.28)]"
                >
                  <div className="relative aspect-video w-full bg-black overflow-hidden">
                    {isPlaying ? (
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
                        title={video.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlayingYoutubeId(video.id)}
                        aria-label={`Assistir ${video.title}`}
                        className="group relative w-full h-full block cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F6DC6B]"
                      >
                        <img
                          src={video.thumbnailUrl}
                          onError={(e) => {
                            const img = e.currentTarget;
                            if (img.src !== video.fallbackThumbUrl) {
                              img.src = video.fallbackThumbUrl;
                            }
                          }}
                          alt={video.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-black/30 group-hover:bg-black/18 transition-colors flex items-center justify-center">
                          <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#F6DC6B] group-hover:bg-[#F2D14F] text-[#1D1504] flex items-center justify-center shadow-2xl transition-transform duration-200 group-hover:scale-105">
                            <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-current ml-0.5" />
                          </span>
                        </div>
                      </button>
                    )}
                  </div>

                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                        {video.title}
                      </h3>
                      <p className="text-[11px] sm:text-xs text-white/65 mt-0.5">
                        {video.subtitle} · YouTube
                      </p>
                    </div>

                    <a
                      href={video.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] px-3.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/16 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors"
                    >
                      <span>YouTube</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      {/* 6. Rodapé: "Até aqui nos ajudou o Senhor · 1 Samuel 7:12" */}
      <footer className="relative z-10 px-5 pt-4 pb-10 text-center">
        <p
          className="text-[17px] sm:text-[19px] italic text-white/90 leading-snug"
          style={{ fontFamily: SERIF_FONT }}
        >
          Até aqui nos ajudou o Senhor
        </p>
        <p className="mt-1 text-xs sm:text-[13px] text-white/62">
          1 Samuel 7:12 · IEADAM Petrópolis B
        </p>
      </footer>
    </div>
  );
};
