import React, { useEffect, useState } from 'react';
import { Download, Loader2, RefreshCw, Video } from 'lucide-react';
import { buildDirectDriveVideoPreviewUrl } from '../../utils/driveFolderUtils.js';

interface NativeDriveVideoPlayerProps {
  mediaUrl: string;
  poster?: string;
  title: string;
  filename: string;
  driveFileId: string | null;
  fullscreen: boolean;
  cachedBlobUrl: string | null;
  onVideoReady: (blobUrl: string, file: File) => void;
  onDownload: () => void;
}

/**
 * Plays the 100% original MP4 video natively with HTML5 <video> (zero Google Drive iframe transcoding,
 * zero cut-off mobile controls, full responsiveness on vertical 9:16 and horizontal 16:9 videos).
 *
 * - On Express backend (/api/gallery/drive/media/...): streams directly via HTTP Range 206.
 * - On static hosts (Vercel): fetches via CORS (verified ACAO:* on all 78 Drive videos) into a local
 *   same-origin blob: URL with live progress, caching the real File so iPhone "Salvar Vídeo" is instant.
 */
export const NativeDriveVideoPlayer: React.FC<NativeDriveVideoPlayerProps> = ({
  mediaUrl,
  poster,
  title,
  filename,
  driveFileId,
  fullscreen,
  cachedBlobUrl,
  onVideoReady,
  onDownload,
}) => {
  const isSameOriginProxy = mediaUrl.startsWith('/api/gallery/drive/media/');
  const directSourceUrl = isSameOriginProxy
    ? mediaUrl
    : mediaUrl.includes('drive.usercontent.google.com/download')
    ? mediaUrl
    : '';

  const [blobUrl, setBlobUrl] = useState<string | null>(
    isSameOriginProxy ? mediaUrl : cachedBlobUrl
  );
  const [progress, setProgress] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(!isSameOriginProxy && !cachedBlobUrl);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [posterFailed, setPosterFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setPosterFailed(false);
  }, [poster]);

  useEffect(() => {
    // Same-origin Express proxy streams natively via HTTP Range
    if (isSameOriginProxy) {
      setBlobUrl(mediaUrl);
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    // Reuse cached blob URL immediately (0ms replay)
    if (cachedBlobUrl && retryCount === 0) {
      setBlobUrl(cachedBlobUrl);
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    if (!directSourceUrl) {
      setErrorMsg('Endereço do vídeo indisponível.');
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    let active = true;

    setBlobUrl(null);
    setLoading(true);
    setProgress(0);
    setErrorMsg(null);

    (async () => {
      try {
        const res = await fetch(directSourceUrl, {
          mode: 'cors',
          credentials: 'omit',
          signal: controller.signal,
        });

        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || ct.includes('text/html')) {
          throw new Error('Não foi possível carregar o vídeo agora.');
        }

        const totalBytes = Number(res.headers.get('content-length') || 0);
        const mimeType = ct.startsWith('video/') ? ct.split(';')[0] : 'video/mp4';

        let finalBlob: Blob;
        if (res.body && typeof res.body.getReader === 'function') {
          const reader = res.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              if (totalBytes > 0 && active) {
                setProgress(Math.min(99, Math.round((received / totalBytes) * 100)));
              }
            }
          }
          finalBlob = new Blob(chunks as BlobPart[], { type: mimeType });
        } else {
          const raw = await res.blob();
          finalBlob =
            raw.type && raw.type.startsWith('video/')
              ? raw
              : new Blob([raw], { type: mimeType });
        }

        if (!active) return;

        const nextUrl = URL.createObjectURL(finalBlob);
        const safeName = filename.toLowerCase().endsWith('.mp4')
          ? filename
          : `${filename.replace(/\.[^.]+$/, '') || 'video'}.mp4`;
        const file = new File([finalBlob], safeName, { type: mimeType });

        onVideoReady(nextUrl, file);
        setBlobUrl(nextUrl);
        setProgress(100);
        setLoading(false);
      } catch (err: any) {
        if (!active || err?.name === 'AbortError') return;
        setErrorMsg('Não foi possível carregar este vídeo agora.');
        setLoading(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [mediaUrl, isSameOriginProxy, cachedBlobUrl, directSourceUrl, filename, retryCount, onVideoReady]);

  const driveOpenUrl = driveFileId
    ? buildDirectDriveVideoPreviewUrl(driveFileId).replace(/\/preview$/, '/view?usp=sharing')
    : null;

  if (errorMsg) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 px-6 text-center max-w-sm">
        <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400">
          <Video className="w-6 h-6" />
        </div>
        <p className="text-sm font-semibold text-white">{errorMsg}</p>
        <p className="text-xs text-zinc-400">
          Verifique sua conexão e tente novamente, ou baixe o vídeo em qualidade original.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setRetryCount((c) => c + 1)}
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
            className="text-xs text-zinc-400 hover:text-amber-300 underline underline-offset-4 mt-1"
          >
            Abrir no Google Drive
          </a>
        )}
      </div>
    );
  }

  if (loading || !blobUrl) {
    return (
      <div className="relative w-full h-full min-h-0 min-w-0 flex items-center justify-center overflow-hidden bg-black">
        {!posterFailed && poster && (
          <img
            src={poster}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setPosterFailed(true)}
            className="w-full h-full max-w-full max-h-full object-contain opacity-80"
          />
        )}
        <div className="absolute flex flex-col items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-black/75 backdrop-blur-md border border-white/15 min-w-[190px]">
          <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
          <span className="text-xs font-medium text-zinc-100 tabular-nums">
            {progress > 0 ? `Carregando vídeo... ${progress}%` : 'Carregando vídeo...'}
          </span>
          {progress > 0 && (
            <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <video
      key={blobUrl}
      src={blobUrl}
      poster={posterFailed ? undefined : poster}
      controls
      playsInline
      autoPlay
      preload="auto"
      controlsList="nodownload"
      onError={() => {
        if (!isSameOriginProxy) {
          setErrorMsg('Não foi possível reproduzir este vídeo no navegador.');
        }
      }}
      className={`block w-full h-full max-w-full max-h-full min-h-0 min-w-0 object-contain bg-black ${
        fullscreen ? '' : 'rounded-lg sm:rounded-xl'
      }`}
    />
  );
};
