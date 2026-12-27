import React, { useEffect, useMemo } from 'react';
import {
  Palette,
  Upload,
  Download,
  Share2,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { FileRecord } from '../../types.js';
import { formatBytes, formatDate } from '../../utils/formatters.js';
import { api } from '../../services/api.js';

export const ArtsView: React.FC = () => {
  const {
    openUpload,
    setLightboxFile,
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

  const arts = useMemo(() => {
    let list = allFiles.filter((f) => !f.inTrash && f.type === 'art');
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

  const handleDownload = (e: React.MouseEvent, art: FileRecord) => {
    e.stopPropagation();
    api.triggerDownload(art.downloadUrl, art.name);
    notify(`Iniciando download da arte original em 300 DPI / vetor (${formatBytes(art.size)})`, 'info');
  };

  const handleShare = (e: React.MouseEvent, art: FileRecord) => {
    e.stopPropagation();
    setShareTarget({ type: 'file', id: art.id, name: art.name });
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Artes Gráficas
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Banners, posts, stories e artes de divulgação ({arts.length} arquivos).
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
            <span>Enviar artes</span>
          </button>
        </div>
      </div>

      {/* Grid of Graphic Arts */}
      {loading ? (
        <div className="py-16 text-center text-ptb-text-muted text-xs">Carregando acervo de artes...</div>
      ) : arts.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border">
          <Palette className="w-12 h-12 text-ptb-text-muted mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-ptb-text-soft">Nenhuma arte gráfica encontrada</h3>
          <p className="text-xs text-ptb-text-secondary mt-1 max-w-sm mx-auto">
            Envie arquivos em PNG transparente, PSD, AI, ou JPG em 300 DPI para impressão.
          </p>
          <button
            onClick={() => openUpload()}
            className="mt-4 px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-lg text-xs"
          >
            Fazer upload de arte
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {arts.map((art) => (
            <div
              key={art.id}
              onClick={() => setLightboxFile(art)}
              className="group rounded-xl overflow-hidden bg-ptb-card border border-ptb-border hover:border-ptb-border-strong cursor-pointer transition-all flex flex-col justify-between"
            >
              {/* Graphic Art Preview */}
              <div className="relative aspect-4/3 w-full overflow-hidden bg-black/60 flex items-center justify-center">
                <img
                  src={art.thumbnailUrl || (art.downloadUrl && !art.downloadUrl.startsWith('chunked://') ? art.downloadUrl : '/assets/images/church_conference_banner_1790831734307.jpg')}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />

                {/* Badges */}
                <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-purple-300 font-mono uppercase">
                  .{art.extension}
                </span>

                {art.resolution && (
                  <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] text-ptb-text-soft font-mono tabular-nums">
                    {art.resolution}
                  </span>
                )}
              </div>

              {/* Info */}
              <div className="p-3">
                <h3
                  title={art.name}
                  className="font-semibold text-ptb-text-soft text-xs truncate group-hover:text-ptb-gold-text transition-colors"
                >
                  {art.name}
                </h3>

                <div className="flex items-center gap-1.5 text-[11px] text-ptb-text-secondary font-mono tabular-nums mt-1 truncate">
                  <span>{formatBytes(art.size)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDate(art.createdAt)}</span>
                </div>

                <div className="mt-3 pt-2 border-t border-ptb-border flex items-center justify-between text-ptb-text-secondary">
                  <button
                    onClick={(e) => handleShare(e, art)}
                    className="p-1 hover:text-ptb-text rounded"
                    title="Compartilhar"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>

                  <button
                    onClick={(e) => handleDownload(e, art)}
                    className="flex items-center gap-1 text-[11px] text-ptb-gold-text hover:text-ptb-gold-text font-medium"
                    title="Baixar arte original em alta resolução"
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
