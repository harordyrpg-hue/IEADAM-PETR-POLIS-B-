import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  Share2,
  ZoomIn,
  ZoomOut,
  Info,
  Loader2,
  AlertTriangle,
  RotateCw,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { formatBytes } from '../../utils/formatters.js';
import { api } from '../../services/api.js';

type OriginalLoadStatus = 'loading' | 'loaded' | 'error';

export const PhotoLightbox: React.FC = () => {
  const {
    lightboxFile,
    setLightboxFile,
    setDetailFile,
    setShareTarget,
    notify,
  } = useApp();

  const [zoom, setZoom] = useState(1);
  const [originalUrl, setOriginalUrl] = useState<string>('');
  const [loadStatus, setLoadStatus] = useState<OriginalLoadStatus>('loading');
  const [retryCount, setRetryCount] = useState(0);
  const [naturalResolution, setNaturalResolution] = useState<string | null>(null);

  useEffect(() => {
    setZoom(1);
    setNaturalResolution(null);
    if (!lightboxFile) {
      setOriginalUrl('');
      setLoadStatus('loading');
      return;
    }

    let isMounted = true;
    setLoadStatus('loading');
    setOriginalUrl('');

    const legacySource = String(lightboxFile.legacyUrl || lightboxFile.downloadUrl || '');
    const isOfflineChunkedOrData =
      !lightboxFile.driveFileId &&
      (legacySource.startsWith('chunked://') || legacySource.startsWith('data:'));

    if (isOfflineChunkedOrData) {
      api
        .resolveMediaUrl(lightboxFile, true)
        .then((url) => {
          if (!isMounted) return;
          if (!url || url === lightboxFile.thumbnailUrl) {
            setOriginalUrl('');
            setLoadStatus('error');
            return;
          }
          setOriginalUrl(url);
        })
        .catch(() => {
          if (isMounted) {
            setOriginalUrl('');
            setLoadStatus('error');
          }
        });
    } else {
      const baseOriginalUrl = `/api/files/${encodeURIComponent(lightboxFile.id)}/download?inline=1`;
      setOriginalUrl(retryCount > 0 ? `${baseOriginalUrl}&retry=${retryCount}` : baseOriginalUrl);
    }

    return () => {
      isMounted = false;
    };
  }, [lightboxFile, retryCount]);

  // Handle escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxFile(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setLightboxFile]);

  if (!lightboxFile) return null;

  const handleDownload = () => {
    api.triggerDownload(lightboxFile, lightboxFile.name);
    notify(
      `Iniciando download da foto original (${naturalResolution || lightboxFile.resolution || formatBytes(lightboxFile.size)})`,
      'info'
    );
  };

  const handleShare = () => {
    setShareTarget({ type: 'file', id: lightboxFile.id, name: lightboxFile.name });
  };

  const handleRetry = () => {
    setLoadStatus('loading');
    setRetryCount((prev) => prev + 1);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-md select-none animate-in fade-in duration-200">
      {/* Top Floating Controls Bar */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-800/80 bg-black/60 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-amber-400 font-semibold text-xs uppercase tracking-wider shrink-0">
            Galeria Fotográfica
          </span>
          <span className="text-neutral-400 text-xs hidden sm:inline truncate max-w-sm">
            {lightboxFile.name}
          </span>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-2">
          {/* Zoom controls */}
          <div className="hidden sm:flex items-center bg-neutral-900 border border-neutral-800 rounded-lg p-1 mr-2 text-neutral-300">
            <button
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
              className="p-1 hover:text-white rounded"
              title="Diminuir zoom"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-mono-numbers">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
              className="p-1 hover:text-white rounded"
              title="Aumentar zoom"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => setDetailFile(lightboxFile)}
            className="p-2 text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 rounded-lg transition-colors"
            title="Ver informações técnicas"
          >
            <Info className="w-4 h-4" />
          </button>

          <button
            onClick={handleShare}
            className="p-2 text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800 rounded-lg transition-colors"
            title="Compartilhar foto"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold text-xs rounded-lg transition-all shadow-md active:scale-95"
            title="Baixar original sem compressão"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar Original ({formatBytes(lightboxFile.size)})</span>
          </button>

          <button
            onClick={() => setLightboxFile(null)}
            className="p-2 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors ml-2"
            title="Fechar (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Image Viewport */}
      <div className="flex-1 relative flex items-center justify-center p-4 overflow-hidden">
        {loadStatus === 'loading' && (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-5 rounded-2xl bg-neutral-900/90 border border-neutral-800 text-center">
            <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
            <div>
              <p className="text-sm font-semibold text-neutral-100">Carregando original...</p>
              <p className="text-xs text-neutral-400 mt-0.5">
                Baixando arquivo sem compressão ({formatBytes(lightboxFile.size)})
              </p>
            </div>
          </div>
        )}

        {loadStatus === 'error' && (
          <div className="max-w-md w-full p-6 rounded-2xl bg-neutral-900 border border-red-500/40 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 mx-auto rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-neutral-100">
                Falha ao carregar o arquivo original
              </h3>
              <p className="text-xs text-neutral-400">
                Não foi possível baixar a imagem em qualidade original. A miniatura não é exibida como substituta.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-neutral-950 font-semibold text-xs transition-colors"
            >
              <RotateCw className="w-4 h-4" />
              <span>Tentar de novo</span>
            </button>
          </div>
        )}

        {originalUrl && loadStatus !== 'error' && (
          <img
            src={originalUrl}
            alt={lightboxFile.name}
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const w = e.currentTarget.naturalWidth || 0;
              const h = e.currentTarget.naturalHeight || 0;
              if (w > 0 && h > 0) {
                setNaturalResolution(`${w}×${h}`);
              }
              setLoadStatus('loaded');
            }}
            onError={() => {
              setLoadStatus('error');
            }}
            className={
              loadStatus === 'loaded'
                ? 'max-w-full max-h-[80vh] object-contain transition-transform duration-200 shadow-2xl rounded-md'
                : 'hidden'
            }
            style={{ transform: `scale(${zoom})` }}
          />
        )}
      </div>

      {/* Bottom Metadata & Uncompressed Assurance */}
      <div className="px-6 py-3 border-t border-neutral-800/80 bg-black/60 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-medium text-neutral-200 truncate max-w-xs">{lightboxFile.name}</span>
          {(naturalResolution || lightboxFile.resolution) && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-numbers text-amber-400 font-semibold">
                {naturalResolution || lightboxFile.resolution}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono-numbers">{formatBytes(lightboxFile.size)}</span>
        </div>

        <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-medium">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Original preservado</span>
        </div>
      </div>
    </div>
  );
};
