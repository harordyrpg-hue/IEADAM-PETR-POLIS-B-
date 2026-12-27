import React, { useEffect, useMemo } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Download,
  Share2,
  Star,
  Maximize2,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { FileRecord } from '../../types.js';
import { formatBytes, formatDate } from '../../utils/formatters.js';
import { api } from '../../services/api.js';

export const PhotosView: React.FC = () => {
  const {
    openUpload,
    setLightboxFile,
    setDetailFile,
    setShareTarget,
    searchQuery,
    notify,
    allFiles,
    filesLoading,
    hasMoreFiles,
    loadingMoreFiles,
    loadMoreFiles,
    ensureMediaLoaded,
    patchLocalFile,
  } = useApp();

  useEffect(() => {
    ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  const loading = filesLoading;

  const photos = useMemo(() => {
    let list = allFiles.filter((f) => !f.inTrash && f.type === 'photo');
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.ownerName.toLowerCase().includes(q) ||
          (f.tags && f.tags.some((t) => t.toLowerCase().includes(q))) ||
          f.extension.toLowerCase().includes(q)
      );
    }
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [allFiles, searchQuery]);

  const handleDownload = (e: React.MouseEvent, photo: FileRecord) => {
    e.stopPropagation();
    api.triggerDownload(photo.downloadUrl, photo.name);
    notify(`Iniciando download da foto original em resolução máxima (${photo.resolution || 'RAW/Hi-Res'})`, 'info');
  };

  const handleShare = (e: React.MouseEvent, photo: FileRecord) => {
    e.stopPropagation();
    setShareTarget({ type: 'file', id: photo.id, name: photo.name });
  };

  const handleToggleFavorite = async (e: React.MouseEvent, photo: FileRecord) => {
    e.stopPropagation();
    const nextFav = !photo.isFavorite;
    try {
      await api.updateFile(photo.id, { isFavorite: nextFav });
      patchLocalFile(photo.id, { isFavorite: nextFav });
    } catch {
      notify('Erro ao atualizar favorito', 'error');
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Galeria de Fotos
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Arquivos originais em alta resolução ({photos.length} fotos).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => ensureMediaLoaded(true)}
            disabled={loading}
            className="flex items-center justify-center gap-1.5 px-3 min-h-[40px] bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border-strong text-ptb-text-soft rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>

          <button
            onClick={() => openUpload()}
            className="flex items-center justify-center gap-2 px-4 min-h-[40px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-xl text-xs transition-all cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Enviar fotos</span>
          </button>
        </div>
      </div>

      {/* Photos Grid */}
      {loading ? (
        <div className="py-16 text-center text-ptb-text-muted text-xs">Carregando galeria...</div>
      ) : photos.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border">
          <ImageIcon className="w-12 h-12 text-ptb-text-muted mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-ptb-text-soft">Nenhuma foto encontrada</h3>
          <p className="text-xs text-ptb-text-secondary mt-1 max-w-sm mx-auto">
            Envie as fotos dos cultos, batismos, eventos e conferências para a equipe.
          </p>
          <button
            onClick={() => openUpload()}
            className="mt-4 px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-lg text-xs"
          >
            Fazer upload de fotos
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {photos.map((photo) => (
            <div
              key={photo.id}
              onClick={() => setLightboxFile(photo)}
              className="group relative rounded-xl overflow-hidden bg-ptb-card border border-ptb-border hover:border-ptb-border-strong cursor-pointer transition-all flex flex-col justify-between"
            >
              {/* Image Container with measured overlay */}
              <div className="relative aspect-4/3 w-full overflow-hidden bg-black flex items-center justify-center">
                <img
                  src={photo.thumbnailUrl || (photo.downloadUrl && !photo.downloadUrl.startsWith('chunked://') ? photo.downloadUrl : '/assets/images/church_conference_banner_1790831734307.jpg')}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  loading="lazy"
                />

                {/* Favorite Star */}
                <button
                  onClick={(e) => handleToggleFavorite(e, photo)}
                  className={`absolute top-2 right-2 p-1.5 rounded-lg backdrop-blur-xs transition-opacity cursor-pointer touch-manipulation ${
                    photo.isFavorite
                      ? 'bg-ptb-gold-soft text-ptb-gold-text opacity-100'
                      : 'bg-black/60 text-neutral-200 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:text-ptb-gold-text'
                  }`}
                  title={photo.isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
                >
                  <Star className={`w-3.5 h-3.5 ${photo.isFavorite ? 'fill-amber-400' : ''}`} />
                </button>

                {/* Hover overlay with zoom hint */}
                <div className="hidden sm:flex absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity items-center justify-center pointer-events-none">
                  <div className="p-2 rounded-full bg-black/60 text-white">
                    <Maximize2 className="w-5 h-5" />
                  </div>
                </div>

                {/* Resolution Badge */}
                <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-ptb-gold-text font-mono tabular-nums">
                  {photo.resolution || 'Hi-Res'}
                </span>

                {/* Format Badge */}
                <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-ptb-text-soft uppercase font-mono">
                  {photo.extension}
                </span>
              </div>

              {/* Photo details */}
              <div className="p-3">
                <h3
                  title={photo.name}
                  className="font-semibold text-ptb-text-soft text-xs truncate group-hover:text-ptb-gold-text transition-colors"
                >
                  {photo.name}
                </h3>

                <div className="flex items-center gap-1.5 text-[11px] text-ptb-text-secondary font-mono tabular-nums mt-1 truncate">
                  <span>{formatBytes(photo.size)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDate(photo.createdAt)}</span>
                </div>

                {/* Actions */}
                <div className="mt-3 pt-2 border-t border-ptb-border flex items-center justify-between text-ptb-text-secondary">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => handleShare(e, photo)}
                      title="Compartilhar"
                      className="p-1 hover:text-ptb-text hover:bg-ptb-surface rounded transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setDetailFile(photo);
                      }}
                      title="Detalhes"
                      className="p-1 hover:text-ptb-text hover:bg-ptb-surface rounded transition-colors text-[11px]"
                    >
                      EXIF / Info
                    </button>
                  </div>

                  <button
                    onClick={(e) => handleDownload(e, photo)}
                    title="Baixar original em alta resolução"
                    className="flex items-center gap-1 text-[11px] text-ptb-gold-text hover:text-ptb-gold-text font-medium p-1 hover:bg-ptb-surface rounded transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMoreFiles && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={loadMoreFiles}
            disabled={loadingMoreFiles}
            className="px-5 min-h-[38px] rounded-xl bg-ptb-card hover:bg-ptb-surface border border-ptb-border-strong text-ptb-text-soft text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {loadingMoreFiles ? 'Carregando...' : 'Carregar mais'}
          </button>
        </div>
      )}
    </div>
  );
};
