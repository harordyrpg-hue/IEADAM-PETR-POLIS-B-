import React, { useEffect, useState } from 'react';
import { Download, Loader2, RefreshCw, Video } from 'lucide-react';
import { buildProxyDriveMediaUrl } from '../../utils/driveFolderUtils.js';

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

/**
 * Fully responsive native HTML5 <video> player strictly contained inside the viewport.
 * Streams the original file directly through our same-origin /api/gallery/drive/media/:fileId
 * proxy with proper MIME type and preload="auto" (no Drive redirect, no clipped iframe).
 */
export const NativeDriveVideoPlayer: React.FC<NativeDriveVideoPlayerProps> = ({
  mediaUrl,
  poster,
  title,
  filename,
  driveFileId,
  fullscreen,
  cachedBlobUrl,
  onDownload,
}) => {
  const baseProxyUrl =
    mediaUrl.startsWith('/videos/') || mediaUrl.startsWith('/api/gallery/drive/media/')
      ? mediaUrl
      : driveFileId
      ? buildProxyDriveMediaUrl(driveFileId)
      : mediaUrl;

  const streamUrl =
    baseProxyUrl &&
    baseProxyUrl.startsWith('/api/gallery/drive/media/') &&
    filename &&
    !baseProxyUrl.includes('name=')
      ? `${baseProxyUrl}${baseProxyUrl.includes('?') ? '&' : '?'}name=${encodeURIComponent(filename)}`
      : baseProxyUrl;

  const resolvedSrc = cachedBlobUrl || streamUrl;

  const [streamKey, setStreamKey] = useState(0);
  const [buffering, setBuffering] = useState(!cachedBlobUrl);
  const [hasError, setHasError] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [poster]);

  useEffect(() => {
    setBuffering(!cachedBlobUrl);
    setHasError(false);
  }, [resolvedSrc, cachedBlobUrl, streamKey]);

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
        onLoadStart={() => setBuffering(!cachedBlobUrl)}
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
  );
};
