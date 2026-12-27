import React, { useEffect, useMemo } from 'react';
import {
  Music,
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

export const AudiosView: React.FC = () => {
  const {
    openUpload,
    setAudioPlayerFile,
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

  const audios = useMemo(() => {
    let list = allFiles.filter((f) => !f.inTrash && f.type === 'audio');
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

  const handleDownload = (e: React.MouseEvent, audio: FileRecord) => {
    e.stopPropagation();
    api.triggerDownload(audio.downloadUrl, audio.name);
    notify(`Iniciando download do arquivo de áudio original (${formatBytes(audio.size)})`, 'info');
  };

  const handleShare = (e: React.MouseEvent, audio: FileRecord) => {
    e.stopPropagation();
    setShareTarget({ type: 'file', id: audio.id, name: audio.name });
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Acervo de Áudios
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Pregações, ensaios, louvor e multitracks ({audios.length} faixas).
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
            <span>Enviar áudios</span>
          </button>
        </div>
      </div>

      {/* Audios List */}
      {loading ? (
        <div className="py-16 text-center text-ptb-text-muted text-xs">Carregando faixas de áudio...</div>
      ) : audios.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border">
          <Music className="w-12 h-12 text-ptb-text-muted mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-ptb-text-soft">Nenhum áudio encontrado</h3>
          <p className="text-xs text-ptb-text-secondary mt-1 max-w-sm mx-auto">
            Armazene gravações das ministrações de louvor, mensagens pastorais e multitracks.
          </p>
          <button
            onClick={() => openUpload()}
            className="mt-4 px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-lg text-xs"
          >
            Fazer upload de áudio
          </button>
        </div>
      ) : (
        <div className="bg-ptb-card border border-ptb-border rounded-2xl overflow-hidden divide-y divide-ptb-border">
          {audios.map((audio) => (
            <div
              key={audio.id}
              onClick={() => setAudioPlayerFile(audio)}
              className="group p-4 hover:bg-ptb-surface/40 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center shrink-0 group-hover:bg-ptb-gold group-hover:text-ptb-on-gold transition-colors">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>

                <div className="min-w-0">
                  <span className="font-semibold text-ptb-text-soft text-xs sm:text-sm truncate block group-hover:text-ptb-gold-text">
                    {audio.name}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ptb-text-secondary font-mono tabular-nums mt-0.5">
                    <span className="uppercase text-emerald-700 dark:text-emerald-400 font-medium">{audio.extension}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(audio.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(audio.createdAt)}</span>
                    {audio.duration && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{audio.duration}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={(e) => handleShare(e, audio)}
                  className="p-2 text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface rounded-xl transition-colors cursor-pointer"
                  title="Compartilhar"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setAudioPlayerFile(audio)}
                  className="px-3 min-h-[36px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft text-xs font-medium rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Ouvir</span>
                </button>

                <button
                  onClick={(e) => handleDownload(e, audio)}
                  className="px-3 min-h-[36px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar</span>
                </button>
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
