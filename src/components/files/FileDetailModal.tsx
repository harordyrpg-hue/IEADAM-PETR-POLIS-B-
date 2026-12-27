import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Share2,
  Star,
  Calendar,
  HardDrive,
  Camera,
  Tag,
  Folder as FolderIcon,
  Loader2,
  AlertTriangle,
  RotateCw,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { formatBytes, formatDateTime, getMediaCategoryLabel } from '../../utils/formatters.js';
import { api, formatMediaDuration } from '../../services/api.js';

type OriginalLoadStatus = 'loading' | 'loaded' | 'error';

export const FileDetailModal: React.FC = () => {
  const {
    detailFile,
    setDetailFile,
    setShareTarget,
    setLightboxFile,
    setVideoPlayerFile,
    setAudioPlayerFile,
    folders,
    events,
    patchLocalFile,
    notify,
  } = useApp();

  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [originalUrl, setOriginalUrl] = useState<string>('');
  const [loadStatus, setLoadStatus] = useState<OriginalLoadStatus>('loading');
  const [retryCount, setRetryCount] = useState(0);
  const [liveResolution, setLiveResolution] = useState<string | null>(null);
  const [liveDuration, setLiveDuration] = useState<string | null>(null);

  useEffect(() => {
    setLiveResolution(null);
    setLiveDuration(null);

    if (!detailFile) {
      setOriginalUrl('');
      setLoadStatus('loading');
      return;
    }

    setEditedName(detailFile.name);
    setIsEditingName(false);
    setLoadStatus('loading');
    setOriginalUrl('');

    let isMounted = true;
    const legacySource = String(detailFile.legacyUrl || detailFile.downloadUrl || '');
    const isOfflineChunkedOrData =
      !detailFile.driveFileId &&
      (legacySource.startsWith('chunked://') || legacySource.startsWith('data:'));

    const isVisualMedia =
      detailFile.type === 'photo' ||
      detailFile.type === 'art' ||
      detailFile.type === 'video' ||
      detailFile.type === 'audio';

    if (isOfflineChunkedOrData) {
      api
        .resolveMediaUrl(detailFile, true)
        .then((url) => {
          if (!isMounted) return;
          if (!url || url === detailFile.thumbnailUrl) {
            setOriginalUrl('');
            setLoadStatus('error');
            return;
          }
          setOriginalUrl(url);
          if (!isVisualMedia) {
            setLoadStatus('loaded');
          }
        })
        .catch(() => {
          if (isMounted) {
            setOriginalUrl('');
            setLoadStatus('error');
          }
        });
    } else {
      const baseOriginalUrl = `/api/files/${encodeURIComponent(detailFile.id)}/download?inline=1`;
      const targetUrl =
        retryCount > 0 ? `${baseOriginalUrl}&retry=${retryCount}` : baseOriginalUrl;
      setOriginalUrl(targetUrl);

      if (!isVisualMedia) {
        fetch(targetUrl, { headers: { Range: 'bytes=0-0' } })
          .then((res) => {
            if (!isMounted) return;
            if (!res.ok && res.status !== 206) {
              setLoadStatus('error');
            } else {
              setLoadStatus('loaded');
            }
          })
          .catch(() => {
            if (isMounted) setLoadStatus('error');
          });
      }
    }

    return () => {
      isMounted = false;
    };
  }, [detailFile, retryCount]);

  if (!detailFile) return null;

  const currentFolder = folders.find((f) => f.id === detailFile.folderId);
  const currentEvent = events.find((e) => e.id === detailFile.eventId);
  const isImageType = detailFile.type === 'photo' || detailFile.type === 'art';
  const isVideoType = detailFile.type === 'video';
  const isAudioType = detailFile.type === 'audio';
  const resolvedResolution = liveResolution || detailFile.resolution;
  const resolvedDuration = liveDuration || detailFile.duration;

  const handleDownload = () => {
    api.triggerDownload(detailFile, detailFile.name);
    notify(`Iniciando download do original: ${detailFile.name}`, 'info');
  };

  const handleShare = () => {
    setShareTarget({ type: 'file', id: detailFile.id, name: detailFile.name });
  };

  const handleRetry = () => {
    setLoadStatus('loading');
    setRetryCount((prev) => prev + 1);
  };

  const handleSaveName = async () => {
    if (!editedName.trim() || editedName === detailFile.name) {
      setIsEditingName(false);
      return;
    }
    try {
      setIsSaving(true);
      const updated = await api.updateFile(detailFile.id, { name: editedName.trim() });
      patchLocalFile(updated.id, updated);
      setDetailFile(updated);
      setIsEditingName(false);
      notify('Nome do arquivo atualizado', 'success');
    } catch {
      notify('Erro ao renomear arquivo', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleFavorite = async () => {
    try {
      const updated = await api.updateFile(detailFile.id, { isFavorite: !detailFile.isFavorite });
      patchLocalFile(updated.id, updated);
      setDetailFile(updated);
      notify(updated.isFavorite ? 'Arquivo marcado como favorito' : 'Removido dos favoritos', 'info');
    } catch {
      notify('Erro ao atualizar favorito', 'error');
    }
  };

  const handleOpenMedia = () => {
    if (detailFile.type === 'photo' || detailFile.type === 'art') {
      setLightboxFile(detailFile);
    } else if (detailFile.type === 'video') {
      setVideoPlayerFile(detailFile);
    } else if (detailFile.type === 'audio') {
      setAudioPlayerFile(detailFile);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs">
      <div className="relative w-full max-w-xl bg-ptb-card border border-ptb-border rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-ptb-text animate-in fade-in zoom-in-95 duration-200 text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-ptb-border bg-ptb-card/80">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ptb-gold-text">
              {getMediaCategoryLabel(detailFile.type)} Original
            </span>
          </div>
          <button
            onClick={() => setDetailFile(null)}
            className="p-1.5 text-ptb-text-secondary hover:text-ptb-text rounded-lg hover:bg-ptb-surface transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Original Preview Banner */}
          <div className="relative w-full min-h-[14rem] bg-black rounded-xl overflow-hidden border border-ptb-border flex items-center justify-center">
            {loadStatus === 'loading' && (
              <div className="flex flex-col items-center justify-center gap-2 p-6 text-center z-10">
                <Loader2 className="w-6 h-6 text-ptb-gold-text animate-spin" />
                <p className="text-xs font-semibold text-ptb-text">Carregando original...</p>
                <p className="text-[11px] text-ptb-text-secondary">
                  {formatBytes(detailFile.size)} sem compressão
                </p>
              </div>
            )}

            {loadStatus === 'error' && (
              <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                    Não foi possível carregar o arquivo original
                  </p>
                  <p className="text-[11px] text-ptb-text-secondary">
                    Falha ao obter o arquivo completo ({detailFile.originalName}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-semibold text-xs transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Tentar de novo</span>
                </button>
              </div>
            )}

            {originalUrl && loadStatus !== 'error' && isImageType && (
              <div
                onClick={handleOpenMedia}
                className={
                  loadStatus === 'loaded'
                    ? 'relative w-full h-56 cursor-pointer group flex items-center justify-center'
                    : 'hidden'
                }
              >
                <img
                  src={originalUrl}
                  alt={detailFile.name}
                  referrerPolicy="no-referrer"
                  onLoad={(e) => {
                    const w = e.currentTarget.naturalWidth || 0;
                    const h = e.currentTarget.naturalHeight || 0;
                    if (w > 0 && h > 0) {
                      setLiveResolution(`${w}×${h}`);
                    }
                    setLoadStatus('loaded');
                  }}
                  onError={() => {
                    setLoadStatus('error');
                  }}
                  className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-102"
                />
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <span className="px-3 py-1.5 rounded-lg bg-black/70 text-ptb-text-soft text-xs font-medium">
                    Clique para ampliar original
                  </span>
                </div>
              </div>
            )}

            {originalUrl && loadStatus !== 'error' && isVideoType && (
              <video
                controls
                preload="metadata"
                src={originalUrl}
                onLoadedMetadata={(e) => {
                  const vid = e.currentTarget;
                  if (vid.videoWidth > 0 && vid.videoHeight > 0) {
                    setLiveResolution(`${vid.videoWidth}×${vid.videoHeight}`);
                  }
                  const formatted = formatMediaDuration(vid.duration);
                  if (formatted) {
                    setLiveDuration(formatted);
                  }
                  setLoadStatus('loaded');
                }}
                onError={() => {
                  setLoadStatus('error');
                }}
                className={loadStatus === 'loaded' ? 'w-full h-56 object-contain bg-black' : 'hidden'}
              />
            )}

            {originalUrl && loadStatus !== 'error' && isAudioType && (
              <div className={loadStatus === 'loaded' ? 'w-full p-6 flex flex-col items-center gap-3' : 'hidden'}>
                <HardDrive className="w-10 h-10 text-emerald-700 dark:text-emerald-400" />
                <audio
                  controls
                  preload="metadata"
                  src={originalUrl}
                  onLoadedMetadata={(e) => {
                    const formatted = formatMediaDuration(e.currentTarget.duration);
                    if (formatted) {
                      setLiveDuration(formatted);
                    }
                    setLoadStatus('loaded');
                  }}
                  onError={() => {
                    setLoadStatus('error');
                  }}
                  className="w-full"
                />
              </div>
            )}

            {loadStatus === 'loaded' && !isImageType && !isVideoType && !isAudioType && (
              <div className="p-6 flex flex-col items-center justify-center">
                <HardDrive className="w-12 h-12 text-ptb-gold-text mb-2" />
                <p className="text-ptb-text-soft text-xs font-mono text-center">
                  {detailFile.originalName} ({detailFile.extension.toUpperCase()})
                </p>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">Original preservado pronto para download</p>
              </div>
            )}
          </div>

          {/* Editable File Name */}
          <div>
            <label className="text-ptb-text-secondary text-[11px] font-medium block mb-1">Nome do arquivo:</label>
            {isEditingName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={editedName}
                  onChange={(e) => setEditedName(e.target.value)}
                  className="flex-1 bg-ptb-surface border border-ptb-border-strong rounded-lg px-3 py-1.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold font-medium"
                />
                <button
                  onClick={handleSaveName}
                  disabled={isSaving}
                  className="px-3 py-1.5 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-semibold rounded-lg"
                >
                  Salvar
                </button>
                <button
                  onClick={() => setIsEditingName(false)}
                  className="px-2 py-1.5 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid rounded-lg"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-ptb-surface/60 border border-ptb-border-strong/60">
                <span className="font-semibold text-ptb-text-soft break-all">{detailFile.name}</span>
                <button
                  onClick={() => setIsEditingName(true)}
                  className="text-ptb-gold-text hover:underline text-[11px] ml-2 shrink-0"
                >
                  Renomear
                </button>
              </div>
            )}
          </div>

          {/* Technical Metadata Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-2.5 rounded-lg bg-ptb-surface/50 border border-ptb-border-strong/50">
              <span className="text-[10px] text-ptb-text-secondary uppercase tracking-wider block">
                Tamanho original
              </span>
              <span
                className="font-semibold font-mono-numbers text-ptb-text-soft text-xs block"
                title={`${detailFile.size.toLocaleString('pt-BR')} bytes`}
              >
                {formatBytes(detailFile.size)}
              </span>
              <span className="text-[10px] text-ptb-text-muted font-mono-numbers">
                {detailFile.size.toLocaleString('pt-BR')} bytes
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-ptb-surface/50 border border-ptb-border-strong/50">
              <span className="text-[10px] text-ptb-text-secondary uppercase tracking-wider block">Formato / MIME</span>
              <span className="font-semibold text-ptb-text-soft text-xs truncate block" title={detailFile.mimeType}>
                {detailFile.extension.toUpperCase()} · {detailFile.mimeType.split('/')[1] || detailFile.mimeType}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-ptb-surface/50 border border-ptb-border-strong/50">
              <span className="text-[10px] text-ptb-text-secondary uppercase tracking-wider block">
                {isVideoType || isAudioType ? 'Duração' : 'Resolução'}
              </span>
              <span className="font-semibold font-mono-numbers text-ptb-text-soft text-xs block">
                {isVideoType || isAudioType
                  ? resolvedDuration || (isVideoType ? 'Original' : 'Master')
                  : resolvedResolution || 'Original'}
              </span>
              {isVideoType && resolvedResolution && (
                <span className="text-[10px] text-ptb-text-secondary font-mono-numbers">
                  {resolvedResolution}
                </span>
              )}
            </div>

            <div className="p-2.5 rounded-lg bg-ptb-surface/50 border border-ptb-border-strong/50">
              <span className="text-[10px] text-ptb-text-secondary uppercase tracking-wider block">Enviado por</span>
              <span className="font-semibold text-ptb-text-soft text-xs truncate block">
                {detailFile.userName}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-ptb-surface/50 border border-ptb-border-strong/50">
              <span className="text-[10px] text-ptb-text-secondary uppercase tracking-wider block">Data de gravação</span>
              <span className="font-semibold font-mono-numbers text-ptb-text-soft text-xs">
                {formatDateTime(detailFile.createdAt)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-ptb-surface/50 border border-ptb-border-strong/50">
              <span className="text-[10px] text-ptb-text-secondary uppercase tracking-wider block">Qualidade</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400 text-xs inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Original preservado</span>
              </span>
            </div>
          </div>

          {/* Camera / Production EXIF (if available) */}
          {detailFile.metadata && Object.keys(detailFile.metadata).length > 0 && (
            <div className="p-3 rounded-lg bg-ptb-surface/40 border border-ptb-border-strong/50">
              <div className="flex items-center gap-1.5 text-ptb-text-mid font-semibold mb-2">
                <Camera className="w-3.5 h-3.5 text-ptb-gold-text" />
                <span>Dados de Produção & Equipamento</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-ptb-text-mid">
                {Object.entries(detailFile.metadata).map(([key, val]) => (
                  <div key={key}>
                    <span className="text-ptb-text-muted capitalize">{key}: </span>
                    <span className="font-mono-numbers">{String(val)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hierarchy location */}
          <div className="space-y-1.5 text-ptb-text-mid">
            <div className="flex items-center gap-2">
              <FolderIcon className="w-3.5 h-3.5 text-ptb-gold-text" />
              <span>Pasta: </span>
              <span className="text-ptb-text font-medium">
                {currentFolder ? currentFolder.name : 'Raiz'}
              </span>
            </div>
            {currentEvent && (
              <div className="flex items-center gap-2">
                <Calendar className="w-3.5 h-3.5 text-ptb-gold-text" />
                <span>Evento vinculado: </span>
                <span className="text-ptb-text font-medium">{currentEvent.name}</span>
              </div>
            )}
          </div>

          {/* Tags */}
          {detailFile.tags && detailFile.tags.length > 0 && (
            <div>
              <div className="flex items-center gap-1.5 text-ptb-text-secondary mb-1.5">
                <Tag className="w-3.5 h-3.5 text-ptb-gold-text" />
                <span>Tags associadas:</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {detailFile.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded bg-ptb-surface border border-ptb-border-strong text-ptb-text-mid text-[11px]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-5 py-4 border-t border-ptb-border bg-ptb-card/80">
          <div className="flex items-center gap-2">
            <button
              onClick={handleToggleFavorite}
              className={`p-2 rounded-lg border transition-colors ${
                detailFile.isFavorite
                  ? 'bg-ptb-gold-soft border-ptb-gold-border text-ptb-gold-text'
                  : 'bg-ptb-surface border-ptb-border-strong text-ptb-text-secondary hover:text-ptb-text-soft'
              }`}
              title={detailFile.isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
            >
              <Star className={`w-4 h-4 ${detailFile.isFavorite ? 'fill-amber-400' : ''}`} />
            </button>
            <button
              onClick={handleShare}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border-strong transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Compartilhar</span>
            </button>
          </div>

          <button
            onClick={handleDownload}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold transition-all shadow-md active:scale-95"
          >
            <Download className="w-4 h-4" />
            <span>Baixar Original ({formatBytes(detailFile.size)})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
