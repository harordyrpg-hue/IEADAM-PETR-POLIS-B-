import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Images,
  Pause,
  Play,
  Video,
} from 'lucide-react';
import type { AlbumStudioConfig } from '../../types.js';
import {
  PublicGalleryAlbum,
  formatAlbumDatePtBr,
  resolveAlbumEventDate,
} from '../../utils/driveFolderUtils.js';
import {
  buildColorCssBackground,
  cloneTemplateStudio,
  getAlbumFontCss,
  getContrastRatio,
  getReadableOnColor,
  isLightBackground,
} from '../../utils/albumStudioPresets.js';

export interface AlbumMediaPreviewItem {
  id: string;
  thumbnailDataUrl: string;
  mediaType?: 'photo' | 'video';
}

interface AlbumPublicRendererProps {
  album: PublicGalleryAlbum;
  studio?: AlbumStudioConfig;
  mediaByFolder?: Record<string, AlbumMediaPreviewItem[]>;
  otherAlbums?: PublicGalleryAlbum[];
  loadingMedia?: boolean;
  previewDevice?: 'desktop' | 'mobile' | 'none';
  onBackToHub?: () => void;
  onOpenFolder?: (folderId: string, filter?: 'photo' | 'video') => void;
  onSelectOtherAlbum?: (slug: string) => void;
  onScrollToFolders?: () => void;
  onScrollToOthers?: () => void;
  folderSectionRef?: React.RefObject<HTMLElement | null>;
  otherAlbumsSectionRef?: React.RefObject<HTMLElement | null>;
}

export const UnavailableAlbumScreen: React.FC<{
  onBackToHub?: () => void;
  compact?: boolean;
}> = ({ onBackToHub, compact = false }) => {
  return (
    <div
      className={`${
        compact ? 'min-h-[420px]' : 'min-h-screen'
      } bg-[#0B0C10] text-white flex flex-col items-center justify-center px-6 py-12 text-center`}
      style={{ fontFamily: "'Poppins', sans-serif" }}
    >
      <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center mb-5">
        <Pause className="w-5 h-5 text-white" />
      </div>
      <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
        Álbum indisponível
      </h1>
      <p className="text-sm text-zinc-400 mt-1.5 max-w-sm">
        Este álbum não está público.
      </p>
      {onBackToHub && (
        <button
          type="button"
          onClick={onBackToHub}
          className="mt-7 h-10 px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Todos os álbuns</span>
        </button>
      )}
    </div>
  );
};

export const AlbumPublicRenderer: React.FC<AlbumPublicRendererProps> = ({
  album,
  studio: studioOverride,
  mediaByFolder = {},
  otherAlbums = [],
  loadingMedia = false,
  previewDevice = 'none',
  onBackToHub,
  onOpenFolder,
  onSelectOtherAlbum,
  onScrollToFolders,
  onScrollToOthers,
  folderSectionRef,
  otherAlbumsSectionRef,
}) => {
  const studio = studioOverride || album.studio || cloneTemplateStudio('ano-novo-2027');
  const fontCss = getAlbumFontCss(studio.fontFamily);
  const bgCss = buildColorCssBackground(studio.background);
  const btnCss = buildColorCssBackground(studio.buttonColor);
  const onBtnColor = getReadableOnColor(studio.buttonColor.primary);
  const textPrimary = studio.textColor.primary || '#FFFFFF';
  const lightBg = isLightBackground(studio.background);
  const textSecondary = lightBg ? 'rgba(33, 26, 29, 0.72)' : 'rgba(255, 255, 255, 0.74)';
  const textMuted = lightBg ? 'rgba(33, 26, 29, 0.54)' : 'rgba(255, 255, 255, 0.56)';
  const surfaceBg = lightBg ? 'rgba(255, 255, 255, 0.86)' : 'rgba(255, 255, 255, 0.08)';
  const surfaceStrongBg = lightBg ? 'rgba(255, 255, 255, 0.96)' : 'rgba(17, 17, 22, 0.72)';
  const borderSubtle = lightBg ? 'rgba(33, 26, 29, 0.12)' : 'rgba(255, 255, 255, 0.14)';
  const accentText =
    getContrastRatio(studio.background.primary, studio.buttonColor.primary) >= 3.2
      ? studio.buttonColor.primary
      : textPrimary;

  const isMobilePreview = previewDevice === 'mobile';
  const isInPreview = previewDevice !== 'none';

  const folders = album.driveFolders || [];
  const allMediaItems = folders.flatMap((f) => mediaByFolder[f.folderId] || []);
  const photoCount = allMediaItems.filter((m) => m.mediaType !== 'video').length;
  const videoCount = allMediaItems.filter((m) => m.mediaType === 'video').length;

  const coverImages = studio.coverImages || [];
  const isoDate = resolveAlbumEventDate(album);
  const formattedDate = formatAlbumDatePtBr(isoDate);
  const creatorName = (album.responsible || 'PTB Mídia').trim();

  const tile1 = folders[0] || { id: 'tile1', name: 'Fotos', folderId: '' };
  const tile2 = folders[1] || { id: 'tile2', name: 'Vídeos', folderId: '' };
  const tile3 = folders[2] || { id: 'tile3', name: 'Louvor', folderId: '' };

  const getTileImage = (index: number, folderId?: string): string => {
    if (folderId && mediaByFolder[folderId]?.[0]?.thumbnailDataUrl) {
      return mediaByFolder[folderId][0].thumbnailDataUrl;
    }
    return coverImages[index] || coverImages[0] || '';
  };

  const renderTileCard = (
    tile: { name: string; folderId: string },
    index: number,
    tall = false
  ) => {
    const imgSrc = getTileImage(index, tile.folderId);
    const isVideo =
      tile.name.toLowerCase().includes('vídeo') || tile.name.toLowerCase().includes('video');

    return (
      <button
        key={`${tile.name}-${index}`}
        type="button"
        onClick={() => {
          if (tile.folderId && onOpenFolder) onOpenFolder(tile.folderId);
        }}
        className={`group relative overflow-hidden rounded-2xl border text-left transition-transform ${
          tall ? 'col-span-1 row-span-2 min-h-[160px]' : 'min-h-[76px]'
        } ${tile.folderId && onOpenFolder ? 'cursor-pointer' : 'cursor-default'}`}
        style={{
          borderColor: borderSubtle,
          background: surfaceBg,
        }}
      >
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={tile.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              background: lightBg
                ? 'linear-gradient(145deg, rgba(0,0,0,0.06), rgba(0,0,0,0.14))'
                : 'linear-gradient(145deg, rgba(255,255,255,0.14), rgba(255,255,255,0.04))',
            }}
          >
            {isVideo ? (
              <Video className="w-6 h-6 opacity-35" style={{ color: textPrimary }} />
            ) : (
              <Images className="w-6 h-6 opacity-35" style={{ color: textPrimary }} />
            )}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
        <span className="absolute bottom-2.5 left-3 right-2 text-xs font-semibold text-white truncate inline-flex items-center gap-1">
          {isVideo && <Play className="w-3 h-3 fill-current shrink-0" />}
          <span className="truncate">{tile.name}</span>
        </span>
      </button>
    );
  };

  return (
    <div
      className={`${isInPreview ? 'min-h-full' : 'min-h-screen'} flex flex-col`}
      style={{
        background: bgCss,
        color: textPrimary,
        fontFamily: fontCss,
      }}
    >
      {/* Top Bar (Exact match to existing album layout) */}
      <header
        className="sticky top-0 z-20 backdrop-blur-md border-b"
        style={{
          backgroundColor: lightBg ? 'rgba(255,255,255,0.78)' : 'rgba(10,11,16,0.58)',
          borderColor: borderSubtle,
        }}
      >
        <div
          className={`mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3 ${
            isMobilePreview ? 'max-w-full' : 'max-w-6xl'
          }`}
        >
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-80 cursor-pointer shrink-0"
            style={{ color: textPrimary }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{isMobilePreview ? 'Álbuns' : 'Todos os álbuns'}</span>
          </button>

          {!isMobilePreview && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium" style={{ color: textSecondary }}>
              <button
                type="button"
                onClick={onScrollToFolders}
                className="hover:opacity-100 transition-opacity cursor-pointer"
              >
                Álbum
              </button>
              {otherAlbums.length > 0 && (
                <button
                  type="button"
                  onClick={onScrollToOthers}
                  className="hover:opacity-100 transition-opacity cursor-pointer"
                >
                  Outros álbuns
                </button>
              )}
            </nav>
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            {!isMobilePreview && (
              <span
                className="hidden sm:inline text-xs font-semibold truncate max-w-[190px]"
                style={{ color: textSecondary }}
              >
                Por {creatorName}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                if (folders[0] && onOpenFolder) onOpenFolder(folders[0].folderId);
                else if (onScrollToFolders) onScrollToFolders();
              }}
              className="py-1.5 px-3.5 rounded-lg text-xs font-bold transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
              style={{
                background: btnCss,
                color: onBtnColor,
              }}
            >
              Ver fotos
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Split Hero */}
        <section
          className={`mx-auto px-4 sm:px-6 ${
            isMobilePreview ? 'py-6' : 'max-w-6xl pt-10 pb-12 sm:pt-14 sm:pb-16'
          }`}
        >
          <div
            className={`grid gap-7 items-stretch ${
              isMobilePreview ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12 lg:gap-10'
            }`}
          >
            {/* Left Info */}
            <div className={`${isMobilePreview ? '' : 'lg:col-span-6'} flex flex-col justify-center space-y-4`}>
              <div className="space-y-2.5">
                <h1
                  className={`${
                    isMobilePreview ? 'text-2xl' : 'text-3xl sm:text-5xl'
                  } font-extrabold tracking-tight leading-[1.08]`}
                  style={{ color: textPrimary, textWrap: 'balance' }}
                >
                  {album.title}
                </h1>
                <p
                  className={`${isMobilePreview ? 'text-sm' : 'text-base sm:text-lg'} leading-relaxed max-w-xl`}
                  style={{ color: textSecondary }}
                >
                  {album.subtitle || 'Fotos e vídeos oficiais · Petrópolis B'}
                  {formattedDate ? ` · ${formattedDate}` : ''}
                </p>

                {studio.extraTexts?.map((txt, idx) => (
                  <p
                    key={idx}
                    className="text-xs sm:text-sm leading-relaxed"
                    style={{ color: textSecondary }}
                  >
                    {txt}
                  </p>
                ))}

                <p className="text-xs sm:text-sm font-semibold" style={{ color: accentText }}>
                  Por {creatorName}
                </p>
              </div>

              <div
                className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums"
                style={{ color: textMuted }}
              >
                {loadingMedia && photoCount === 0 && videoCount === 0 ? (
                  <span>Carregando arquivos...</span>
                ) : (
                  <>
                    <span>
                      {photoCount} {photoCount === 1 ? 'foto' : 'fotos'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {videoCount} {videoCount === 1 ? 'vídeo' : 'vídeos'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {folders.length} {folders.length === 1 ? 'pasta' : 'pastas'}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onScrollToFolders) onScrollToFolders();
                    else if (folders[0] && onOpenFolder) onOpenFolder(folders[0].folderId);
                  }}
                  className="h-10 sm:h-11 px-5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-transform active:scale-95 cursor-pointer whitespace-nowrap shadow-sm"
                  style={{
                    background: btnCss,
                    color: onBtnColor,
                  }}
                >
                  <span>{studio.primaryButtonLabel || 'Abrir álbum →'}</span>
                </button>

                {photoCount > 0 && onOpenFolder && (
                  <button
                    type="button"
                    onClick={() => onOpenFolder('__all__', 'photo')}
                    className="h-10 sm:h-11 px-4 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                    style={{
                      background: surfaceBg,
                      borderColor: borderSubtle,
                      color: textPrimary,
                    }}
                  >
                    <Images className="w-4 h-4" />
                    <span>Todas as fotos</span>
                  </button>
                )}

                {studio.extraButtons?.map((btn) =>
                  btn.url ? (
                    <a
                      key={btn.id}
                      href={btn.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 sm:h-11 px-4 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      style={{
                        background: surfaceBg,
                        borderColor: borderSubtle,
                        color: textPrimary,
                      }}
                    >
                      <span>{btn.label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 opacity-75" />
                    </a>
                  ) : (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => {
                        if (onScrollToFolders) onScrollToFolders();
                      }}
                      className="h-10 sm:h-11 px-4 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      style={{
                        background: surfaceBg,
                        borderColor: borderSubtle,
                        color: textPrimary,
                      }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{btn.label}</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Right Bento Mosaic (3 Cover Tiles) */}
            <div
              className={`${isMobilePreview ? '' : 'lg:col-span-6'} grid grid-cols-2 gap-2.5 ${
                isMobilePreview ? 'min-h-[180px]' : 'min-h-[260px] sm:min-h-[340px]'
              }`}
            >
              {renderTileCard(tile1, 0, true)}
              {renderTileCard(tile2, 1, false)}
              {renderTileCard(tile3, 2, false)}
            </div>
          </div>
        </section>

        {/* Drive Folders Grid */}
        <section
          ref={folderSectionRef as any}
          id="album"
          className={`mx-auto px-4 sm:px-6 border-t ${
            isMobilePreview ? 'py-7' : 'max-w-6xl py-12 sm:py-14'
          }`}
          style={{ borderColor: borderSubtle }}
        >
          <div className="mb-6">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: textPrimary }}>
              Pastas do álbum
            </h2>
            <p className="text-xs sm:text-sm mt-1" style={{ color: textSecondary }}>
              Escolha uma pasta para visualizar em tela cheia e baixar dentro do site.
            </p>
          </div>

          {folders.length === 0 ? (
            <div
              className="rounded-2xl border p-8 text-center"
              style={{ background: surfaceStrongBg, borderColor: borderSubtle }}
            >
              <Images className="w-7 h-7 mx-auto mb-2 opacity-60" style={{ color: textPrimary }} />
              <p className="text-sm font-bold" style={{ color: textPrimary }}>
                Nenhuma pasta do drive adicionada ainda
              </p>
              <p className="text-xs mt-1" style={{ color: textSecondary }}>
                Adicione links de pastas do drive na etapa de conteúdo para exibir as fotos aqui.
              </p>
            </div>
          ) : (
            <div
              className={`grid gap-4 ${
                isMobilePreview ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'
              }`}
            >
              {folders.map((folder, idx) => {
                const items = mediaByFolder[folder.folderId];
                const isVideo =
                  folder.name.toLowerCase().includes('vídeo') ||
                  folder.name.toLowerCase().includes('video');
                const coverSrc =
                  items?.[0]?.thumbnailDataUrl || coverImages[idx] || coverImages[0] || '';
                const countText = items
                  ? `${items.length} ${items.length === 1 ? 'arquivo' : 'arquivos'}`
                  : isVideo
                  ? 'Abrir vídeos'
                  : 'Abrir fotos';

                return (
                  <button
                    key={folder.id || folder.folderId}
                    type="button"
                    onClick={() => {
                      if (onOpenFolder) onOpenFolder(folder.folderId);
                    }}
                    className="group text-left rounded-2xl border overflow-hidden transition-transform hover:-translate-y-0.5 cursor-pointer"
                    style={{ background: surfaceStrongBg, borderColor: borderSubtle }}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden">
                      {coverSrc ? (
                        <img
                          src={coverSrc}
                          alt={folder.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div
                          className="w-full h-full flex items-center justify-center"
                          style={{ background: surfaceBg }}
                        >
                          {isVideo ? (
                            <Video className="w-9 h-9 opacity-45" style={{ color: textPrimary }} />
                          ) : (
                            <Images className="w-9 h-9 opacity-45" style={{ color: textPrimary }} />
                          )}
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                      {isVideo && (
                        <span className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/65 text-white flex items-center justify-center">
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        </span>
                      )}
                    </div>

                    <div className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-bold truncate" style={{ color: textPrimary }}>
                          {folder.name}
                        </h3>
                        <p className="text-xs font-mono mt-0.5" style={{ color: textMuted }}>
                          {countText}
                        </p>
                      </div>
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{ background: btnCss, color: onBtnColor }}
                      >
                        <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Outros álbuns publicados */}
        {!isInPreview && otherAlbums.length > 0 && (
          <section
            ref={otherAlbumsSectionRef as any}
            className="max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t"
            style={{ borderColor: borderSubtle }}
          >
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight" style={{ color: textPrimary }}>
                Outros álbuns
              </h2>
              <p className="text-sm mt-1" style={{ color: textSecondary }}>
                Acesse outros eventos e cultos registrados pela equipe de mídia.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {otherAlbums.map((alb) => (
                <button
                  key={alb.slug}
                  type="button"
                  onClick={() => onSelectOtherAlbum?.(alb.slug)}
                  className="group text-left rounded-2xl border p-4 flex items-center justify-between gap-3 cursor-pointer transition-transform hover:-translate-y-0.5"
                  style={{ background: surfaceStrongBg, borderColor: borderSubtle }}
                >
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-bold truncate" style={{ color: textPrimary }}>
                      {alb.title}
                    </h3>
                    {alb.responsible && (
                      <p className="text-xs font-medium truncate" style={{ color: accentText }}>
                        Por {alb.responsible}
                      </p>
                    )}
                    <p className="text-xs" style={{ color: textMuted }}>
                      {alb.driveFolders.length} {alb.driveFolders.length === 1 ? 'pasta' : 'pastas'}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0" style={{ color: textSecondary }} />
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      <footer className="border-t py-6 px-4 sm:px-6" style={{ borderColor: borderSubtle }}>
        <div
          className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs"
          style={{ color: textMuted }}
        >
          <span>PTB MÍDIA · Ministério de Mídia do Petrópolis B</span>
          <span>IEADAM Petrópolis B</span>
        </div>
      </footer>
    </div>
  );
};
