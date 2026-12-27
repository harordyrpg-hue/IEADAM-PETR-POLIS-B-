import React, { useEffect, useMemo } from 'react';
import {
  Film,
  Upload,
  Download,
  Play,
  Share2,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { FileRecord } from '../../types.js';
import { formatBytes, formatDate } from '../../utils/formatters.js';
import { api } from '../../services/api.js';

export const VideosView: React.FC = () => {
  const {
    openUpload,
    setVideoPlayerFile,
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
  } = useApp();

  useEffect(() => {
    ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  const loading = filesLoading;

  const videos = useMemo(() => {
    let list = allFiles.filter((f) => !f.inTrash && f.type === 'video');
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

  const handleDownload = (e: React.MouseEvent, video: FileRecord) => {
    e.stopPropagation();
    api.triggerDownload(video.downloadUrl, video.name);
    notify(`Iniciando download do vídeo original (${formatBytes(video.size)})`, 'info');
  };

  const handleShare = (e: React.MouseEvent, video: FileRecord) => {
    e.stopPropagation();
    setShareTarget({ type: 'file', id: video.id, name: video.name });
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Central de Vídeos
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Gravações originais e transmissões ({videos.length} vídeos).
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
            <span>Enviar vídeos</span>
          </button>
        </div>
      </div>

      {/* Videos List */}
      {loading ? (
        <div className="py-16 text-center text-ptb-text-muted text-xs">Carregando acervo de vídeos...</div>
      ) : videos.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border">
          <Film className="w-12 h-12 text-ptb-text-muted mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-ptb-text-soft">Nenhum vídeo registrado</h3>
          <p className="text-xs text-ptb-text-secondary mt-1 max-w-sm mx-auto">
            Envie gravações de cultos, testemunhos, cortes para redes sociais e documentários.
          </p>
          <button
            onClick={() => openUpload()}
            className="mt-4 px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-lg text-xs"
          >
            Fazer upload de vídeo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {videos.map((video) => (
            <div
              key={video.id}
              onClick={() => setVideoPlayerFile(video)}
              className="group rounded-2xl overflow-hidden bg-ptb-card border border-ptb-border hover:border-ptb-border-strong cursor-pointer transition-all flex flex-col justify-between"
            >
              {/* Video Thumbnail */}
              <div className="relative aspect-video w-full overflow-hidden bg-black flex items-center justify-center">
                <img
                  src={video.thumbnailUrl || '/assets/images/church_worship_stage_1790831714044.jpg'}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-90 group-hover:opacity-100"
                />

                {/* Play Button Overlay */}
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-ptb-gold-soft group-hover:bg-ptb-gold text-ptb-on-gold flex items-center justify-center shadow-xl group-hover:scale-110 transition-all">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </div>
                </div>

                {/* Badges */}
                <div className="absolute top-2 left-2 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded bg-black/75 text-[10px] text-blue-300 font-mono tabular-nums font-medium">
                    {video.resolution || '4K UHD'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/75 text-[10px] text-ptb-text-soft font-mono uppercase">
                    {video.extension}
                  </span>
                </div>

                {video.duration && (
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/85 text-[11px] text-ptb-text font-mono tabular-nums font-medium">
                    {video.duration}
                  </span>
                )}
              </div>

              {/* Video Info */}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3
                    title={video.name}
                    className="font-semibold text-ptb-text-soft text-xs line-clamp-1 group-hover:text-ptb-gold-text transition-colors"
                  >
                    {video.name}
                  </h3>

                  <div className="flex items-center gap-2 text-[11px] text-ptb-text-secondary font-mono tabular-nums mt-1.5 truncate">
                    <span>{formatBytes(video.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(video.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{video.userName}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="mt-4 pt-3 border-t border-ptb-border flex items-center justify-between gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setVideoPlayerFile(video);
                    }}
                    className="flex-1 flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft text-xs font-medium transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Assistir</span>
                  </button>

                  <button
                    onClick={(e) => handleDownload(e, video)}
                    className="flex-1 flex items-center justify-center gap-1.5 min-h-[36px] px-3 rounded-xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold transition-all cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar</span>
                  </button>

                  <button
                    onClick={(e) => handleShare(e, video)}
                    className="p-1.5 rounded-lg text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface transition-colors"
                    title="Compartilhar"
                  >
                    <Share2 className="w-4 h-4" />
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
