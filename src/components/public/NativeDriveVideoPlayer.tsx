import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Loader2, RefreshCw, Video } from 'lucide-react';
import {
  buildDirectDriveVideoPreviewUrl,
  buildProxyDriveMediaUrl,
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

/**
 * Fully responsive native HTML5 <video> player strictly contained inside the viewport
 * (zero Google Drive iframe clipping on mobile/portrait screens).
 * Uses preload="auto" and same-origin streaming with proper MIME type.
 * For heavy iPhone .MOV (HEVC) files or slow connections, displays a discreet non-overlapping
 * link below the player to open Google Drive's adaptive viewer natively.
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
  onDownload,
}) => {
  const resolvedSrc =
    cachedBlobUrl ||
    (mediaUrl.startsWith('/api/gallery/drive/media/')
      ? mediaUrl
      : driveFileId
      ? buildProxyDriveMediaUrl(driveFileId)
      : mediaUrl);

  const isMovFile = isQuickTimeMovVideo(filename, mimeType);
  const [streamKey, setStreamKey] = useState(0);
  const [buffering, setBuffering] = useState(true);
  const [slowBuffering, setSlowBuffering] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [poster]);

  useEffect(() => {
    setBuffering(true);
    setSlowBuffering(false);
    setHasError(false);
  }, [resolvedSrc, streamKey]);

  useEffect(() => {
    if (!buffering || hasError) {
      setSlowBuffering(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowBuffering(true), 3500);
    return () => window.clearTimeout(timer);
  }, [buffering, hasError]);

  const driveOpenUrl = driveFileId
    ? buildDirectDriveVideoPreviewUrl(driveFileId).replace(/\/preview$/, '/view?usp=sharing')
    : null;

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
          Verifique sua conexão e tente novamente, ou abra o vídeo diretamente no Google Drive.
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
        {driveOpenUrl && (
          <a
            href={driveOpenUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-zinc-300 hover:text-amber-300 underline underline-offset-4 mt-1 inline-flex items-center gap-1"
          >
            <span>Abrir no Google Drive</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-0 min-w-0 flex flex-col items-center justify-center gap-2.5 overflow-hidden bg-black">
      <div className="relative flex-1 min-h-0 min-w-0 w-full flex items-center justify-center overflow-hidden">
        <video
          key={`${resolvedSrc}_${streamKey}`}
          src={resolvedSrc}
          poster={posterFailed ? undefined : poster}
          controls
          playsInline
          autoPlay
          preload="auto"
          controlsList="nodownload"
          onLoadStart={() => setBuffering(true)}
          onWaiting={() => setBuffering(true)}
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

      {driveOpenUrl && (isMovFile || slowBuffering) && (
        <a
          href={driveOpenUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 mb-[env(safe-area-inset-bottom)] min-h-[34px] px-3.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 text-[11px] font-medium text-zinc-200 hover:text-amber-300 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <span>Travando? Assistir no Drive</span>
          <ExternalLink className="w-3 h-3 shrink-0" />
        </a>
      )}
    </div>
  );
};
