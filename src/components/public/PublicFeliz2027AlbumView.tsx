import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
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
 * Delicate radial champagne-gold firework burst SVG mirroring the attached editorial design.
 */
const FireworkBurst: React.FC<{
  size: number;
  rays?: number;
  className?: string;
  opacity?: number;
}> = ({ size, rays = 24, className = '', opacity = 0.72 }) => {
  const center = 50;
  const innerR = 13;
  const outerR = 38;
  const dotR = 44.5;

  const elements = [];
  for (let i = 0; i < rays; i++) {
    const angle = (i * 2 * Math.PI) / rays - Math.PI / 2;
    const x1 = center + innerR * Math.cos(angle);
    const y1 = center + innerR * Math.sin(angle);
    const rayEnd = i % 2 === 0 ? outerR : outerR - 4.5;
    const x2 = center + rayEnd * Math.cos(angle);
    const y2 = center + rayEnd * Math.sin(angle);
    const dx = center + dotR * Math.cos(angle);
    const dy = center + dotR * Math.sin(angle);

    elements.push(
      <g key={i}>
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="#DFBF72"
          strokeWidth={i % 2 === 0 ? '1.35' : '0.95'}
          strokeLinecap="round"
        />
        <circle
          cx={dx}
          cy={dy}
          r={i % 2 === 0 ? 1.5 : 1.0}
          fill="#E8CE88"
        />
      </g>
    );
  }

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`pointer-events-none select-none ${className}`}
      style={{ opacity }}
    >
      {elements}
    </svg>
  );
};

const SectionDivider: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex items-center gap-4">
    <span aria-hidden="true" className="h-px flex-1 bg-[#DFBF72]/24" />
    <span className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.28em] text-[#DFBF72]/90 whitespace-nowrap">
      {label}
    </span>
    <span aria-hidden="true" className="h-px flex-1 bg-[#DFBF72]/24" />
  </div>
);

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
  const momentosRef = useRef<HTMLElement | null>(null);
  const apresentacoesRef = useRef<HTMLElement | null>(null);
  const [playingYoutubeId, setPlayingYoutubeId] = useState<string | null>(null);

  const { fotosFolder, videosFolder, extraFolders } = useMemo(() => {
    const videos =
      driveFolders.find((f) => {
        const n = (f.name || '').toLowerCase();
        return n.includes('vídeo') || n.includes('video');
      }) || null;
    const fotos =
      driveFolders.find((f) => f.folderId !== videos?.folderId) || null;
    const used = new Set([fotos?.folderId, videos?.folderId].filter(Boolean));
    return {
      fotosFolder: fotos,
      videosFolder: videos,
      extraFolders: driveFolders.filter((f) => !used.has(f.folderId)),
    };
  }, [driveFolders]);

  const scrollToMomentos = () => {
    momentosRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleViewPhotosTop = () => {
    const target = fotosFolder || driveFolders[0];
    if (target) {
      onOpenFolder(target.folderId, 'all');
      return;
    }
    scrollToMomentos();
    onNotify('As fotos deste álbum serão disponibilizadas em breve.');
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

  const renderFolderCard = (
    folder: GalleryDriveFolder | null,
    fallbackTitle: string,
    isVideo: boolean,
    className: string
  ) => {
    const items = folder ? mediaByFolder[folder.folderId] : undefined;
    const coverSrc =
      items?.[0]?.thumbnailDataUrl ||
      (folder ? INSTANT_VIRADA_COVERS[folder.folderId] || '' : '');
    const title = folder?.name || fallbackTitle;
    const hasLink = Boolean(folder?.folderId);
    const isEmpty = Boolean(items && items.length === 0);

    const countText = !hasLink || isEmpty
      ? 'Em breve'
      : items
      ? isVideo
        ? `${items.length} ${items.length === 1 ? 'vídeo' : 'vídeos'}`
        : `${items.length} ${items.length === 1 ? 'foto' : 'fotos'}`
      : loading
      ? 'Carregando...'
      : isVideo
      ? 'Ver vídeos'
      : 'Ver fotos';

    return (
      <button
        key={folder?.folderId || fallbackTitle}
        type="button"
        onClick={() => {
          if (folder?.folderId) {
            onOpenFolder(folder.folderId, 'all');
          } else {
            onNotify(`${fallbackTitle} · Em breve!`);
          }
        }}
        className={`group relative overflow-hidden rounded-[20px] border border-[#DFBF72]/28 text-left transition-all hover:border-[#DFBF72]/60 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DFBF72] cursor-pointer ${className}`}
        style={{
          background: coverSrc
            ? '#131829'
            : 'linear-gradient(155deg, rgba(64, 70, 92, 0.72) 0%, rgba(34, 38, 54, 0.90) 100%)',
        }}
      >
        {coverSrc ? (
          <img
            src={coverSrc}
            alt={title}
            loading={!isVideo ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center pb-5">
            {isVideo ? (
              <Video className="w-7 h-7 text-[#DFBF72]/35" />
            ) : (
              <Images className="w-7 h-7 text-[#DFBF72]/35" />
            )}
          </div>
        )}

        {/* Chic dark gradient scrim for crisp legibility */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050812]/90 via-[#050812]/25 to-transparent"
        />

        {isVideo && hasLink && (
          <span className="absolute top-3 right-3 w-8 h-8 rounded-full bg-[#070B16]/72 backdrop-blur-sm border border-[#DFBF72]/45 flex items-center justify-center text-[#F0D993]">
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[15px] sm:text-[17px] font-bold text-white leading-snug truncate">
              {title}
            </h3>
            <p className="text-[11px] sm:text-xs font-medium text-[#E5CB86]/90 tabular-nums mt-0.5 truncate">
              {countText}
            </p>
          </div>
          {hasLink && !isEmpty && (
            <ChevronRight className="w-4 h-4 text-[#DFBF72]/80 shrink-0 transition-transform group-hover:translate-x-0.5" />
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
          'linear-gradient(180deg, #060912 0%, #090E1E 34%, #0B1124 68%, #060811 100%)',
        colorScheme: 'dark',
      }}
    >
      {/* Subtle champagne ambient aura behind hero 2027 */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-x-0 top-0 h-[520px]"
        style={{
          background:
            'radial-gradient(ellipse 64% 52% at 50% 34%, rgba(223, 191, 114, 0.10) 0%, transparent 72%)',
        }}
      />

      {/* 1. Cabeçalho: "← Álbuns" e "Ver fotos" (pill contornado dourado) */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#060912]/86 border-b border-white/[0.06]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToHub}
            className="min-h-[44px] -ml-1 px-2 inline-flex items-center gap-1.5 text-[15px] sm:text-base font-semibold text-white hover:text-[#DFBF72] transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
            <span>Álbuns</span>
          </button>

          <button
            type="button"
            onClick={handleViewPhotosTop}
            className="min-h-[38px] px-4 sm:px-5 rounded-full border border-[#DFBF72]/75 bg-transparent hover:bg-[#DFBF72]/12 active:scale-[0.97] text-[#F0D993] text-[13px] sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
          >
            Ver fotos
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 pb-10 sm:pb-14">
        {/* 2. Hero Editorial: Fogos radiais dourados + Feliz 2027 + Abrir álbum */}
        <section className="relative pt-10 pb-9 sm:pt-14 sm:pb-11 flex flex-col items-center text-center overflow-hidden">
          {/* Four radial firework starbursts matching the reference */}
          <FireworkBurst
            size={128}
            rays={22}
            opacity={0.78}
            className="absolute -left-5 top-3 sm:left-4 sm:top-4 w-[108px] h-[108px] sm:w-[144px] sm:h-[144px]"
          />
          <FireworkBurst
            size={110}
            rays={20}
            opacity={0.58}
            className="absolute -right-5 top-1 sm:right-6 sm:top-2 w-[92px] h-[92px] sm:w-[126px] sm:h-[126px]"
          />
          <FireworkBurst
            size={56}
            rays={16}
            opacity={0.44}
            className="absolute left-1 top-[146px] sm:left-16 sm:top-[170px] w-[48px] h-[48px] sm:w-[62px] sm:h-[62px]"
          />
          <FireworkBurst
            size={66}
            rays={18}
            opacity={0.48}
            className="absolute right-0 top-[134px] sm:right-14 sm:top-[160px] w-[56px] h-[56px] sm:w-[74px] sm:h-[74px]"
          />

          <p className="relative z-10 text-[11px] sm:text-xs font-medium uppercase tracking-[0.28em] text-[#E3C67E]">
            Culto da Virada
          </p>

          <h1 className="relative z-10 mt-3 flex flex-col items-center leading-none">
            <span
              className="text-[36px] sm:text-[46px] italic font-normal text-white"
              style={{ fontFamily: SERIF_FONT }}
            >
              Feliz
            </span>
            <span
              className="mt-1 text-[86px] sm:text-[118px] font-semibold tracking-tight leading-[0.9] tabular-nums bg-clip-text text-transparent"
              style={{
                fontFamily: SERIF_FONT,
                backgroundImage:
                  'linear-gradient(180deg, #F6E4AC 0%, #DFBF72 58%, #C49E48 100%)',
              }}
            >
              2027
            </span>
          </h1>

          <p className="relative z-10 mt-4 text-[15px] sm:text-[17px] text-white/86">
            {album.subtitle || 'Fotos e vídeos oficiais · 31/12'}
          </p>

          <p className="relative z-10 mt-1.5 text-[14px] sm:text-[15px] font-medium text-[#E3C67E]">
            Por {creatorName}
          </p>

          <p className="relative z-10 mt-2 text-[12px] sm:text-[13px] text-white/55 font-mono tabular-nums">
            {loading && totalPhotos === 0 && totalVideos === 0
              ? 'Carregando arquivos...'
              : `${totalPhotos} ${totalPhotos === 1 ? 'foto' : 'fotos'} · ${totalVideos} ${
                  totalVideos === 1 ? 'vídeo' : 'vídeos'
                } · ${driveFolders.length} ${driveFolders.length === 1 ? 'pasta' : 'pastas'}`}
          </p>

          <button
            type="button"
            onClick={scrollToMomentos}
            className="relative z-10 mt-7 w-full max-w-[520px] min-h-[54px] px-8 rounded-full text-[#141006] font-bold text-[15px] sm:text-[16px] tracking-wide transition-all active:scale-[0.985] cursor-pointer shadow-[0_10px_28px_rgba(223,191,114,0.22)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3DE9D]"
            style={{
              background:
                'linear-gradient(90deg, #F6E5AD 0%, #DFBF72 55%, #CAA34D 100%)',
            }}
          >
            Abrir álbum
          </button>
        </section>

        {/* 3. MOMENTOS — Somente Pasta 1 (FOTOS) e Pasta 2 (VIDEOS) */}
        <section
          ref={momentosRef}
          id="momentos-virada"
          aria-label="Momentos"
          className="pt-2 space-y-5 scroll-mt-18"
        >
          <SectionDivider label="Momentos" />

          <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
            {renderFolderCard(
              fotosFolder,
              'FOTOS',
              false,
              'h-[220px] sm:h-[290px]'
            )}
            {renderFolderCard(
              videosFolder,
              'VIDEOS',
              true,
              'h-[220px] sm:h-[290px]'
            )}
          </div>

          {extraFolders.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {extraFolders.map((folder) => {
                const isVid =
                  folder.name.toLowerCase().includes('vídeo') ||
                  folder.name.toLowerCase().includes('video');
                return renderFolderCard(folder, folder.name, isVid, 'h-[150px]');
              })}
            </div>
          )}
        </section>

        {/* 4. APRESENTAÇÕES — Vídeos reais do YouTube */}
        <section
          ref={apresentacoesRef}
          id="apresentacoes-virada"
          aria-label="Apresentações"
          className="pt-9 sm:pt-11 space-y-5 scroll-mt-18"
        >
          <SectionDivider label="Apresentações" />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {VIRADA_PRESENTATIONS.map((video) => {
              const isPlaying = playingYoutubeId === video.id;
              return (
                <article
                  key={video.id}
                  className="group relative rounded-[20px] overflow-hidden border border-[#DFBF72]/28 bg-[#141A2C] shadow-[0_14px_30px_rgba(0,0,0,0.34)]"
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
                        className="relative w-full h-full block cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#DFBF72]"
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
                        <div className="absolute inset-0 bg-gradient-to-t from-[#050812]/90 via-[#050812]/25 to-transparent" />
                        <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-sm sm:text-[15px] font-bold text-white leading-snug">
                            <Play className="w-4 h-4 fill-white text-white shrink-0" />
                            <span>{video.title}</span>
                          </span>
                        </div>
                      </button>
                    )}
                  </div>

                  {!isPlaying && (
                    <a
                      href={video.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Abrir ${video.title} no YouTube`}
                      className="absolute top-3 right-3 min-h-[30px] px-3 rounded-full bg-[#060912]/72 hover:bg-[#060912]/92 backdrop-blur-sm border border-[#DFBF72]/35 text-[#F0D993] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                    >
                      <span>YouTube</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* 5. APROVEITE — Loja de Ano Novo e Cabine da Virada */}
        <section
          aria-label="Aproveite"
          className="pt-9 sm:pt-11 space-y-5"
        >
          <SectionDivider label="Aproveite" />

          <div className="space-y-3">
            <a
              href="/?loja=midia-fire"
              onClick={handleOpenStore}
              className="group w-full rounded-[20px] border border-[#DFBF72]/28 bg-white/[0.02] hover:bg-[#DFBF72]/[0.07] hover:border-[#DFBF72]/55 px-5 py-4 sm:py-5 flex items-center justify-between gap-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DFBF72]"
            >
              <div className="min-w-0">
                <h3 className="text-[15px] sm:text-base font-bold text-white leading-snug">
                  Loja de Ano Novo
                </h3>
                <p className="text-xs sm:text-[13px] text-white/62 mt-0.5">
                  Quadro + 5 fotos · R$ 20 · fotos reveladas
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#DFBF72]/85 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </a>

            <a
              href="/?cabine=natal"
              onClick={handleOpenBooth}
              className="group w-full rounded-[20px] border border-[#DFBF72]/28 bg-white/[0.02] hover:bg-[#DFBF72]/[0.07] hover:border-[#DFBF72]/55 px-5 py-4 sm:py-5 flex items-center justify-between gap-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DFBF72]"
            >
              <div className="min-w-0">
                <h3 className="text-[15px] sm:text-base font-bold text-white leading-snug">
                  Cabine da Virada
                </h3>
                <p className="text-xs sm:text-[13px] text-white/62 mt-0.5">
                  Faça sua foto Polaroid
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#DFBF72]/85 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </a>
          </div>
        </section>
      </main>

      {/* 6. Rodapé: "Até aqui nos ajudou o Senhor · 1 Samuel 7:12" */}
      <footer className="relative z-10 px-5 pt-4 pb-10 text-center">
        <p
          className="text-[17px] sm:text-[19px] italic text-[#E3C67E]/90 leading-snug"
          style={{ fontFamily: SERIF_FONT }}
        >
          Até aqui nos ajudou o Senhor
        </p>
        <p className="mt-1 text-xs sm:text-[13px] text-[#E3C67E]/62">
          1 Samuel 7:12 · IEADAM Petrópolis B
        </p>
      </footer>
    </div>
  );
};
