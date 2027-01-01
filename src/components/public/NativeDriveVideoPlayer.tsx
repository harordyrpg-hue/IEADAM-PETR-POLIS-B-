import React, { useEffect, useState } from 'react';
import { Download, Loader2, RefreshCw, Video } from 'lucide-react';
import {
  buildProxyDriveMediaUrl,
  fetchCompleteVideoBlob,
} from '../../utils/driveFolderUtils.js';

interface NativeDriveVideoPlayerProps {
  mediaUrl: string;
  poster?: string;
  title: string;
  filename: string;
  mimeType?: string;
  driveFileId: string | null;
  fullscreen: boolean;
  cachedBlobUrl: string | null;
  onVideoReady: (blobUrl: string, file: File) => void;
  onDownload: () => void;
}

function isQuickTimeMovVideo(filename: string, mimeType?: string): boolean {
  const cleanMime = (mimeType || '').toLowerCase();
  if (cleanMime === 'video/quicktime') return true;
  return /\.mov$/i.test((filename || '').trim());
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(0);
}

/**
 * Fully responsive native HTML5 <video> player strictly contained inside the viewport.
 * - Keeps 100% original video quality and plays entirely inside the site (no Drive redirects, no iframe clipping).
 * - Heavy iPhone .MOV/4K files (~49 Mbps HEVC with moov atom at EOF) are pre-buffered using 4 parallel
 *   Range connections into a local Blob URL, eliminating Vercel chunked stop-and-go stuttering and enabling
 *   instant seeking and instant replay from cache.
 * - Lighter MP4/WebM files stream directly with preload="auto".
 */
export const NativeDriveVideoPlayer: React.FC<NativeDriveVideoPlayerProps> = ({
  mediaUrl,
  poster,
  title,
  filename,
  mimeType,
  driveFileId,
  fullscreen,
  cachedBlobUrl,
  onVideoReady,
  onDownload,
}) => {
  const baseProxyUrl = mediaUrl.startsWith('/api/gallery/drive/media/')
    ? mediaUrl
    : driveFileId
    ? buildProxyDriveMediaUrl(driveFileId)
    : mediaUrl;

  const streamUrl =
    baseProxyUrl && baseProxyUrl.startsWith('/api/gallery/drive/media/') && filename && !baseProxyUrl.includes('name=')
      ? `${baseProxyUrl}${baseProxyUrl.includes('?') ? '&' : '?'}name=${encodeURIComponent(filename)}`
      : baseProxyUrl;

  const isMovFile = isQuickTimeMovVideo(filename, mimeType);
  const shouldPrebuffer = Boolean(
    isMovFile && !cachedBlobUrl && streamUrl.startsWith('/api/gallery/drive/media/')
  );

  const [readyBlobUrl, setReadyBlobUrl] = useState<string | null>(cachedBlobUrl);
  const [prebufferFailed, setPrebufferFailed] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; loaded: number; total: number }>({
    pct: 0,
    loaded: 0,
    total: 0,
  });
  const [streamKey, setStreamKey] = useState(0);
  const [buffering, setBuffering] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [poster]);

  useEffect(() => {
    setReadyBlobUrl(cachedBlobUrl);
    setPrebufferFailed(false);
    setProgress({ pct: 0, loaded: 0, total: 0 });
    setHasError(false);
    setBuffering(!cachedBlobUrl);
  }, [cachedBlobUrl, streamUrl, streamKey]);

  useEffect(() => {
    if (!shouldPrebuffer || readyBlobUrl || prebufferFailed) return;

    const controller = new AbortController();
    let active = true;

    fetchCompleteVideoBlob(streamUrl, {
      signal: controller.signal,
      concurrency: 4,
      mimeTypeHint: mimeType || 'video/quicktime',
      onProgress: (pct, loadedBytes, totalBytes) => {
        if (!active) return;
        setProgress({
          pct,
          loaded: loadedBytes || 0,
          total: totalBytes || 0,
        });
      },
    })
      .then((blob) => {
        if (!active) return;
        const blobUrl = URL.createObjectURL(blob);
        const file = new File(
          [blob],
          filename || `${title || 'video'}.mov`,
          { type: blob.type || mimeType || 'video/quicktime' }
        );
        onVideoReady(blobUrl, file);
        setReadyBlobUrl(blobUrl);
      })
      .catch((err: any) => {
        if (!active || err?.name === 'AbortError') return;
        // Gracefully fall back to direct native streaming inside the site
        setPrebufferFailed(true);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [shouldPrebuffer, readyBlobUrl, prebufferFailed, streamUrl, mimeType, filename, title, onVideoReady]);

  const resolvedSrc = readyBlobUrl || streamUrl;
  const isPreparingOriginal = shouldPrebuffer && !readyBlobUrl && !prebufferFailed;

  if (!resolvedSrc || hasError) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 text-center max-w-sm">
        <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
          <Video className="w-6 h-6" />
        </div>
        <p className="text-sm font-semibold text-white">
          Não foi possível carregar este vídeo agora.
        </p>
        <p className="text-xs text-zinc-400">
          Verifique sua conexão e tente novamente, ou baixe o vídeo em qualidade original.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setStreamKey((k) => k + 1)}
            className="h-10 px-4 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tentar novamente</span>
          </button>
          <button
            type="button"
            onClick={onDownload}
            className="h-10 px-4 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Baixar</span>
          </button>
        </div>
      </div>
    );
  }

  if (isPreparingOriginal) {
    return (
      <div className="relative w-full h-full min-h-0 min-w-0 flex items-center justify-center overflow-hidden bg-black">
        {poster && !posterFailed && (
          <img
            src={poster}
            alt={title || 'Vídeo'}
            onError={() => setPosterFailed(true)}
            className={`block max-w-full max-h-full w-auto h-auto min-h-0 min-w-0 object-contain opacity-45 blur-[1px] ${
              fullscreen ? '' : 'rounded-lg sm:rounded-xl'
            }`}
          />
        )}

        <div
          aria-live="polite"
          className="absolute inset-0 flex items-center justify-center px-6"
        >
          <div className="w-full max-w-[270px] flex flex-col items-center gap-3 px-5 py-4 rounded-2xl bg-black/78 backdrop-blur-md border border-white/15 shadow-2xl">
            <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
            <div className="text-center space-y-0.5">
              <p className="text-xs font-semibold text-white">
                Carregando vídeo original
              </p>
              <p className="text-[11px] text-zinc-400 tabular-nums font-mono">
                {progress.total > 0
                  ? `${progress.pct}% · ${formatMb(progress.loaded)} / ${formatMb(progress.total)} MB`
                  : 'Preparando reprodução sem travar...'}
              </p>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/12 overflow-hidden">
              <div
                className="h-full rounded-full bg-amber-400 transition-[width] duration-200 ease-out"
                style={{ width: `${Math.max(4, progress.pct)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-0 min-w-0 flex items-center justify-center overflow-hidden bg-black">
      <video
        key={`${resolvedSrc}_${streamKey}`}
        src={resolvedSrc}
        poster={posterFailed ? undefined : poster}
        controls
        playsInline
        autoPlay
        preload="auto"
        controlsList="nodownload"
        onLoadStart={() => setBuffering(!readyBlobUrl)}
        onWaiting={() => setBuffering(!readyBlobUrl)}
        onLoadedData={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onPlaying={() => setBuffering(false)}
        onError={() => {
          setBuffering(false);
          setHasError(true);
        }}
        className={`block max-w-full max-h-full w-auto h-auto min-h-0 min-w-0 object-contain bg-black ${
          fullscreen ? '' : 'rounded-lg sm:rounded-xl'
        }`}
      />

      {buffering && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div className="flex flex-col items-center gap-2 px-4 py-3 rounded-2xl bg-black/70 backdrop-blur-md border border-white/15">
            <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
            <span className="text-xs font-medium text-zinc-100">
              {title ? 'Carregando vídeo...' : 'Carregando...'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
