import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Grid2x2,
  Grid3x3,
  Images,
  LayoutGrid,
  List,
  Loader2,
  Play,
  Search,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ConfraGalleryPhoto } from '../../types.js';
import { api } from '../../services/api.js';
import {
  buildJpegFile,
  isAppleMobileDevice,
  savePreparedImageFiles,
} from '../../utils/confraPhotoRenderer.js';
import {
  formatVideoDuration,
  isGalleryVideoRecord,
} from '../../utils/galleryImageUtils.js';
import {
  GalleryDriveFolder,
  STATIC_GALLERY_DRIVE_FOLDERS,
  buildDirectDriveDownloadUrl,
  extractDriveFileIdFromRecordId,
  fetchDriveFolderMedia,
  loadGalleryDriveFolders,
} from '../../utils/driveFolderUtils.js';
import { FolderOpen } from 'lucide-react';

type GalleryViewMode = 'compact' | 'grid' | 'large' | 'masonry' | 'list';

const VIEW_MODE_STORAGE_KEY = 'midia_fire_gallery_view_mode_v1';

const VIEW_MODE_OPTIONS: {
  id: GalleryViewMode;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'compact', label: 'Compacta', title: 'Grade compacta', icon: Grid3x3 },
  { id: 'grid', label: 'Grade', title: 'Grade padrão', icon: LayoutGrid },
  { id: 'large', label: 'Grande', title: 'Grade grande', icon: Grid2x2 },
  { id: 'masonry', label: 'Mosaico', title: 'Mosaico natural', icon: Columns2 },
  { id: 'list', label: 'Lista', title: 'Visualização em lista', icon: List },
];

function sanitizeDownloadBase(title: string, fallbackId: string): string {
  const slug = (title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return slug ? `midia_fire_${slug}` : `midia_fire_${fallbackId.slice(-6)}`;
}

function formatPhotoDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function loadStoredViewMode(): GalleryViewMode {
  try {
    const raw = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (
      raw === 'compact' ||
      raw === 'grid' ||
      raw === 'large' ||
      raw === 'masonry' ||
      raw === 'list'
    ) {
      return raw;
    }
  } catch {}
  return 'grid';
}

export const PublicConfraGalleryPage: React.FC = () => {
  const [photos, setPhotos] = useState<ConfraGalleryPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [driveFolders, setDriveFolders] = useState<GalleryDriveFolder[]>(
    STATIC_GALLERY_DRIVE_FOLDERS
  );
  const [driveMediaByFolder, setDriveMediaByFolder] = useState<
    Record<string, ConfraGalleryPhoto[]>
  >({});
  const [driveLoadingFolderId, setDriveLoadingFolderId] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [activeDriveFolderId, setActiveDriveFolderId] = useState<string | null>(
    STATIC_GALLERY_DRIVE_FOLDERS[0]?.folderId || null
  );

  // View layout & sort
  const [viewMode, setViewMode] = useState<GalleryViewMode>(loadStoredViewMode);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Multi-select batch download
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Lightbox & high-res cache
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [highResCache, setHighResCache] = useState<Record<string, string>>({});
  const [loadingHighResId, setLoadingHighResId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [iosHoldFallback, setIosHoldFallback] = useState<string | null>(null);
  const [iosReadyFiles, setIosReadyFiles] = useState<File[] | null>(null);

  const touchStartXRef = useRef<number | null>(null);
  const preparedFilesRef = useRef<Map<string, File>>(new Map());

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
    } catch {}
  }, [viewMode]);

  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 3000);

    loadGalleryDriveFolders().then((folders) => {
      if (!active) return;
      setDriveFolders(folders);
    });

    const unsub = api.subscribeConfraGalleryPhotos((list) => {
      if (!active) return;
      setPhotos(list);
      setLoading(false);
    });

    return () => {
      active = false;
      window.clearTimeout(timeout);
      unsub();
    };
  }, []);

  // Auto-select first Drive folder when folders load and none is active
  const autoSelectedRef = useRef(Boolean(STATIC_GALLERY_DRIVE_FOLDERS[0]?.folderId));
  useEffect(() => {
    if (
      !autoSelectedRef.current &&
      driveFolders.length > 0 &&
      activeDriveFolderId === null
    ) {
      autoSelectedRef.current = true;
      setActiveDriveFolderId(driveFolders[0].folderId);
    }
  }, [driveFolders, activeDriveFolderId]);

  // Silently preload sibling Drive folders so tab counts & switching are instant
  useEffect(() => {
    if (driveFolders.length === 0) return;
    let cancelled = false;
    for (const folder of driveFolders) {
      if (folder.folderId === activeDriveFolderId || driveMediaByFolder[folder.folderId]) continue;
      fetchDriveFolderMedia(folder.folderId)
        .then((res) => {
          if (cancelled) return;
          const mapped: ConfraGalleryPhoto[] = res.items.map((item, idx) => ({
            id: item.id,
            albumName: 'GALERIA DE FOTOS MIDIA FIRE',
            title: item.title,
            moment: 'Geral',
            photographer: folder.name || 'Mídia Fire',
            thumbnailDataUrl: item.thumbnailUrl,
            mediaUrl: item.mediaUrl,
            filename: item.filename,
            mediaType: item.mediaType,
            mimeType: item.mimeType,
            width: item.width || (item.mediaType === 'video' ? 1280 : 1600),
            height: item.height || (item.mediaType === 'video' ? 720 : 1200),
            ...(item.durationSec ? { durationSec: item.durationSec } : {}),
            ...(item.fileSize ? { fileSize: item.fileSize } : {}),
            faceCount: 0,
            faces: [],
            uploadedByUid: 'drive',
            uploadedByName: folder.name || 'Mídia Fire',
            createdAt: new Date(Date.now() - idx * 1000).toISOString(),
            updatedAt: new Date().toISOString(),
          }));
          setDriveMediaByFolder((prev) =>
            prev[folder.folderId] ? prev : { ...prev, [folder.folderId]: mapped }
          );
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [driveFolders, activeDriveFolderId, driveMediaByFolder]);

  // Load media items natively from our server proxy when a Drive folder tab is selected
  useEffect(() => {
    if (!activeDriveFolderId) return;
    if (driveMediaByFolder[activeDriveFolderId]) {
      setDriveError(null);
      return;
    }
    const folder = driveFolders.find((f) => f.folderId === activeDriveFolderId);
    if (!folder) return;

    let cancelled = false;
    setDriveLoadingFolderId(activeDriveFolderId);
    setDriveError(null);

    fetchDriveFolderMedia(activeDriveFolderId)
      .then((res) => {
        if (cancelled) return;
        const mapped: ConfraGalleryPhoto[] = res.items.map((item, idx) => ({
          id: item.id,
          albumName: 'GALERIA DE FOTOS MIDIA FIRE',
          title: item.title,
          moment: 'Geral',
          photographer: folder.name || 'Mídia Fire',
          thumbnailDataUrl: item.thumbnailUrl,
          mediaUrl: item.mediaUrl,
          filename: item.filename,
          mediaType: item.mediaType,
          mimeType: item.mimeType,
          width: item.width || (item.mediaType === 'video' ? 1280 : 1600),
          height: item.height || (item.mediaType === 'video' ? 720 : 1200),
          ...(item.durationSec ? { durationSec: item.durationSec } : {}),
          ...(item.fileSize ? { fileSize: item.fileSize } : {}),
          faceCount: 0,
          faces: [],
          uploadedByUid: 'drive',
          uploadedByName: folder.name || 'Mídia Fire',
          createdAt: new Date(Date.now() - idx * 1000).toISOString(),
          updatedAt: new Date().toISOString(),
        }));
        setDriveMediaByFolder((prev) => ({ ...prev, [activeDriveFolderId]: mapped }));
      })
      .catch((err: any) => {
        if (cancelled) return;
        setDriveError(
          err?.message || 'Não foi possível carregar as fotos desta pasta agora.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setDriveLoadingFolderId((prev) => (prev === activeDriveFolderId ? null : prev));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeDriveFolderId, driveFolders, driveMediaByFolder]);

  // Reset lightbox & selection when switching folder tabs
  useEffect(() => {
    setLightboxIndex(null);
    setSelectedIds([]);
  }, [activeDriveFolderId]);

  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => setStatusNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  const activeSourcePhotos = useMemo(() => {
    if (activeDriveFolderId) {
      return driveMediaByFolder[activeDriveFolderId] || [];
    }
    return photos;
  }, [activeDriveFolderId, driveMediaByFolder, photos]);

  const displayedPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? activeSourcePhotos.filter(
          (p) =>
            (p.title || '').toLowerCase().includes(q) ||
            (p.photographer || '').toLowerCase().includes(q)
        )
      : activeSourcePhotos;

    return [...filtered].sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return sortOrder === 'newest' ? tb - ta : ta - tb;
    });
  }, [activeSourcePhotos, searchQuery, sortOrder]);

  const fetchHighRes = useCallback(
    async (photo: ConfraGalleryPhoto): Promise<string> => {
      if (highResCache[photo.id]) return highResCache[photo.id];
      if (photo.mediaUrl) {
        setHighResCache((prev) => ({ ...prev, [photo.id]: photo.mediaUrl! }));
        return photo.mediaUrl;
      }
      setLoadingHighResId(photo.id);
      try {
        const fileDoc = await api.getConfraGalleryPhotoFile(photo.id);
        const src = fileDoc?.dataUrl || photo.thumbnailDataUrl;
        setHighResCache((prev) => ({ ...prev, [photo.id]: src }));
        return src;
      } finally {
        setLoadingHighResId((prev) => (prev === photo.id ? null : prev));
      }
    },
    [highResCache]
  );

  // Preload active lightbox high-res image & reset zoom on slide change
  useEffect(() => {
    setZoomed(false);
    if (lightboxIndex === null) return;
    const photo = displayedPhotos[lightboxIndex];
    if (!photo) return;
    void fetchHighRes(photo);
    // Lock body scroll
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [lightboxIndex, displayedPhotos, fetchHighRes]);

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % displayedPhotos.length
        );
      } else if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + displayedPhotos.length) % displayedPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, displayedPhotos.length]);

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handlePhotoClick = (index: number, photo: ConfraGalleryPhoto) => {
    if (selectionMode) {
      toggleSelectId(photo.id);
      return;
    }
    setLightboxIndex(index);
  };

  const triggerDirectVideoDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadSingle = async (
    photo: ConfraGalleryPhoto,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    if (downloadingId) return;
    setDownloadingId(photo.id);
    try {
      const src =
        photo.mediaUrl ||
        highResCache[photo.id] ||
        (await fetchHighRes(photo));

      if (isGalleryVideoRecord(photo)) {
        const ext = (photo.filename?.split('.').pop() || 'mp4')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        const downloadName = `${sanitizeDownloadBase(photo.title, photo.id)}.${ext || 'mp4'}`;
        const driveFileId = extractDriveFileIdFromRecordId(photo.id);
        const directUrl = src.startsWith('/api/gallery/drive/media/')
          ? `${src}${src.includes('?') ? '&' : '?'}download=1&name=${encodeURIComponent(downloadName)}`
          : driveFileId
          ? buildDirectDriveDownloadUrl(driveFileId)
          : src;
        triggerDirectVideoDownload(directUrl, downloadName);
        setStatusNotice('Download do vídeo iniciado!');
        return;
      }

      const hadPreparedFile = preparedFilesRef.current.has(photo.id);
      let file = preparedFilesRef.current.get(photo.id);
      if (!file) {
        if (
          src.startsWith('/api/gallery/drive/media/') ||
          src.includes('lh3.googleusercontent.com/d/')
        ) {
          // Download original unmodified bytes straight from CDN/proxy (zero quality loss)
          const isLocal = src.startsWith('/');
          const res = await fetch(src, isLocal ? { credentials: 'same-origin' } : undefined);
          if (!res.ok) throw new Error('Falha ao baixar foto original.');
          const blob = await res.blob();
          const ext = (photo.filename?.split('.').pop() || 'jpg')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '');
          const mime = blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
          file = new File(
            [blob],
            `${sanitizeDownloadBase(photo.title, photo.id)}.${ext || 'jpg'}`,
            { type: mime }
          );
        } else {
          file = await buildJpegFile(
            src,
            sanitizeDownloadBase(photo.title, photo.id)
          );
        }
        preparedFilesRef.current.set(photo.id, file);
      }

      if (isAppleMobileDevice() && !hadPreparedFile) {
        setIosReadyFiles([file]);
        return;
      }

      const result = await savePreparedImageFiles([file]);
      if (result === 'shared' || result === 'downloaded') {
        setStatusNotice('Foto salva!');
      } else if (result === 'ios_hold_fallback') {
        setIosHoldFallback(src);
      }
    } catch {
      setStatusNotice('Não foi possível baixar o arquivo.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadSelected = async () => {
    const targets = displayedPhotos.filter((p) => selectedIds.includes(p.id));
    if (targets.length === 0 || downloadingBatch) return;

    setDownloadingBatch(true);
    try {
      const videoTargets = targets.filter((p) => isGalleryVideoRecord(p));
      const photoTargets = targets.filter((p) => !isGalleryVideoRecord(p));

      for (const vid of videoTargets) {
        const src = vid.mediaUrl || (await fetchHighRes(vid));
        const ext = (vid.filename?.split('.').pop() || 'mp4')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        const downloadName = `${sanitizeDownloadBase(vid.title, vid.id)}.${ext || 'mp4'}`;
        const driveFileId = extractDriveFileIdFromRecordId(vid.id);
        const directUrl = src.startsWith('/api/gallery/drive/media/')
          ? `${src}${src.includes('?') ? '&' : '?'}download=1&name=${encodeURIComponent(downloadName)}`
          : driveFileId
          ? buildDirectDriveDownloadUrl(driveFileId)
          : src;
        triggerDirectVideoDownload(directUrl, downloadName);
      }

      if (photoTargets.length === 0) {
        setStatusNotice(`${videoTargets.length} vídeo(s) baixado(s)!`);
        setSelectionMode(false);
        setSelectedIds([]);
        return;
      }

      const hadAllPrepared = photoTargets.every((p) =>
        preparedFilesRef.current.has(p.id)
      );
      const files: File[] = [];
      for (const photo of photoTargets) {
        let file = preparedFilesRef.current.get(photo.id);
        if (!file) {
          const src = await fetchHighRes(photo);
          if (
            src.startsWith('/api/gallery/drive/media/') ||
            src.includes('lh3.googleusercontent.com/d/')
          ) {
            const isLocal = src.startsWith('/');
            const res = await fetch(src, isLocal ? { credentials: 'same-origin' } : undefined);
            if (!res.ok) continue;
            const blob = await res.blob();
            const ext = (photo.filename?.split('.').pop() || 'jpg')
              .toLowerCase()
              .replace(/[^a-z0-9]/g, '');
            const mime =
              blob.type && blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
            file = new File(
              [blob],
              `${sanitizeDownloadBase(photo.title, photo.id)}.${ext || 'jpg'}`,
              { type: mime }
            );
          } else {
            file = await buildJpegFile(
              src,
              sanitizeDownloadBase(photo.title, photo.id)
            );
          }
          preparedFilesRef.current.set(photo.id, file);
        }
        files.push(file);
      }

      if (isAppleMobileDevice() && !hadAllPrepared) {
        setIosReadyFiles(files);
        return;
      }

      const result = await savePreparedImageFiles(files);
      if (result === 'shared' || result === 'downloaded') {
        setStatusNotice(`${files.length + videoTargets.length} arquivo(s) salvo(s)!`);
        setSelectionMode(false);
        setSelectedIds([]);
      } else if (result === 'ios_hold_fallback') {
        if (files.length === 1) {
          const firstSrc =
            highResCache[photoTargets[0].id] || photoTargets[0].thumbnailDataUrl;
          setIosHoldFallback(firstSrc);
        } else {
          setStatusNotice('Toque em uma foto e salve individualmente no iPhone.');
        }
      }
    } catch {
      setStatusNotice('Erro ao preparar arquivos para download.');
    } finally {
      setDownloadingBatch(false);
    }
  };

  const handleConfirmIosReadyFiles = async () => {
    if (!iosReadyFiles || iosReadyFiles.length === 0) return;
    const files = iosReadyFiles;
    setIosReadyFiles(null);
    const result = await savePreparedImageFiles(files);
    if (result === 'shared' || result === 'downloaded') {
      setStatusNotice(`${files.length} foto(s) salva(s)!`);
      setSelectionMode(false);
      setSelectedIds([]);
    } else if (result === 'ios_hold_fallback') {
      if (files.length === 1) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setIosHoldFallback(reader.result);
          }
        };
        reader.readAsDataURL(files[0]);
      } else {
        setStatusNotice('Toque em uma foto e segure para salvar no iPhone.');
      }
    }
  };

  const activePhoto =
    lightboxIndex !== null ? displayedPhotos[lightboxIndex] : null;
  const activeSrc = activePhoto
    ? highResCache[activePhoto.id] || activePhoto.thumbnailDataUrl
    : null;

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#09090B] text-zinc-100 flex flex-col">
      {/* Minimalist Professional Header */}
      <header className="sticky top-0 z-30 bg-[#09090B]/90 backdrop-blur-md border-b border-zinc-800/80">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-100 text-zinc-950 flex items-center justify-center shrink-0">
              <Images className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                GALERIA DE FOTOS MIDIA FIRE
              </h1>
              <p className="text-[11px] text-zinc-400 leading-none mt-0.5 tabular-nums">
                {activeDriveFolderId && driveLoadingFolderId === activeDriveFolderId
                  ? 'Carregando...'
                  : loading && activeSourcePhotos.length === 0
                  ? 'Carregando...'
                  : (() => {
                      const vids = activeSourcePhotos.filter((p) => isGalleryVideoRecord(p)).length;
                      const imgs = activeSourcePhotos.length - vids;
                      if (imgs === 0 && vids > 0) return `${vids} ${vids === 1 ? 'vídeo' : 'vídeos'}`;
                      if (vids === 0) return `${imgs} ${imgs === 1 ? 'foto' : 'fotos'}`;
                      return `${imgs} ${imgs === 1 ? 'foto' : 'fotos'} · ${vids} ${vids === 1 ? 'vídeo' : 'vídeos'}`;
                    })()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((prev) => !prev);
                if (searchOpen) setSearchQuery('');
              }}
              aria-label="Buscar fotos"
              className={`h-9 w-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                searchOpen
                  ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:text-white hover:bg-zinc-800'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            {displayedPhotos.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectionMode((prev) => !prev);
                  setSelectedIds([]);
                }}
                className={`h-9 px-3 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectionMode
                    ? 'bg-amber-400 border-amber-400 text-zinc-950'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {selectionMode ? 'Cancelar' : 'Selecionar'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible clean search row */}
        {searchOpen && (
          <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pb-3">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nome ou fotógrafo..."
                className="w-full h-9 pl-9 pr-8 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Photos-app-style View Mode Bar */}
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-2 border-t border-zinc-800/60 flex items-center justify-between gap-3 overflow-x-auto">
          <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Modo de visualização">
            {VIEW_MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  onClick={() => setViewMode(opt.id)}
                  className={`h-8 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-zinc-100 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectionMode && displayedPhotos.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === displayedPhotos.length
                      ? []
                      : displayedPhotos.map((p) => p.id)
                  )
                }
                className="text-xs font-medium text-amber-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
              >
                {selectedIds.length === displayedPhotos.length
                  ? 'Desmarcar'
                  : 'Selecionar todas'}
              </button>
            )}

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
              aria-label="Ordenar fotos"
              className="h-8 px-2 rounded-md bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 focus:outline-none cursor-pointer"
            >
              <option value="newest">Mais recentes</option>
              <option value="oldest">Mais antigas</option>
            </select>
          </div>
        </div>
      </header>

      {/* Subtle status toast */}
      {statusNotice && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-100 text-zinc-950 text-xs font-semibold shadow-xl">
          {statusNotice}
        </div>
      )}

      {/* Main Album Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-2 sm:px-6 py-4 sm:py-6 pb-24">
        {driveFolders.length > 0 && (
          <div className="mb-4 flex items-center gap-1.5 overflow-x-auto pb-1 px-1 sm:px-0">
            {photos.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveDriveFolderId(null)}
                className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border transition-colors ${
                  activeDriveFolderId === null
                    ? 'bg-amber-400 border-amber-400 text-zinc-950'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <Images className="w-3.5 h-3.5" />
                <span>Geral ({photos.length})</span>
              </button>
            )}
            {driveFolders.map((folder) => {
              const isActive = activeDriveFolderId === folder.folderId;
              const cachedList = driveMediaByFolder[folder.folderId];
              return (
                <button
                  key={folder.folderId}
                  type="button"
                  onClick={() => setActiveDriveFolderId(folder.folderId)}
                  className={`h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border transition-colors ${
                    isActive
                      ? 'bg-amber-400 border-amber-400 text-zinc-950'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  <span>
                    {folder.name}
                    {cachedList ? ` (${cachedList.length})` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {driveError && activeDriveFolderId ? (
          <div className="min-h-[45vh] flex flex-col items-center justify-center text-center px-6 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <FolderOpen className="w-6 h-6" />
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-zinc-200">
              Não foi possível abrir esta pasta
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-md">{driveError}</p>
            <button
              type="button"
              onClick={() => {
                const targetId = activeDriveFolderId;
                setDriveError(null);
                setDriveMediaByFolder((prev) => {
                  const next = { ...prev };
                  delete next[targetId];
                  return next;
                });
              }}
              className="h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        ) : loading || (activeDriveFolderId && driveLoadingFolderId === activeDriveFolderId) ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-1.5 sm:gap-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="aspect-square rounded-md bg-zinc-900 animate-pulse"
              />
            ))}
          </div>
        ) : displayedPhotos.length === 0 ? (
          <div className="min-h-[55vh] flex flex-col items-center justify-center text-center px-6 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
              <Images className="w-6 h-6" />
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-zinc-200">
              {searchQuery
                ? 'Nenhuma foto encontrada'
                : 'Nenhuma foto publicada ainda'}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 max-w-sm">
              {searchQuery
                ? 'Tente buscar por outro nome.'
                : 'As fotos da Galeria Midia Fire aparecerão aqui assim que forem carregadas.'}
            </p>
          </div>
        ) : viewMode === 'compact' ? (
          /* COMPACT DENSE PHOTO WALL */
          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-0.5 sm:gap-1">
            {displayedPhotos.map((photo, idx) => {
              const selected = selectedIds.includes(photo.id);
              const isVid = isGalleryVideoRecord(photo);
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => handlePhotoClick(idx, photo)}
                  className="group relative aspect-square bg-zinc-900 overflow-hidden cursor-pointer focus:outline-none"
                >
                  <img
                    src={photo.thumbnailDataUrl}
                    alt={photo.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover transition-transform duration-300 ${
                      selected ? 'scale-90 opacity-75' : 'group-hover:scale-105'
                    }`}
                  />
                  {isVid && (
                    <span className="absolute bottom-1 left-1 w-5 h-5 rounded-full bg-black/70 text-amber-300 flex items-center justify-center">
                      <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                    </span>
                  )}
                  {selectionMode && (
                    <div
                      className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center border ${
                        selected
                          ? 'bg-amber-400 border-amber-400 text-zinc-950'
                          : 'bg-black/45 border-white/70 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ) : viewMode === 'grid' ? (
          /* STANDARD SQUARE GRID */
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5 sm:gap-3">
            {displayedPhotos.map((photo, idx) => {
              const selected = selectedIds.includes(photo.id);
              const isVid = isGalleryVideoRecord(photo);
              const dur = isVid ? formatVideoDuration(photo.durationSec) : '';
              return (
                <div
                  key={photo.id}
                  onClick={() => handlePhotoClick(idx, photo)}
                  className="group relative aspect-square rounded-md sm:rounded-lg bg-zinc-900 overflow-hidden cursor-pointer"
                >
                  <img
                    src={photo.thumbnailDataUrl}
                    alt={photo.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover transition-transform duration-300 ${
                      selected ? 'scale-90 opacity-75' : 'group-hover:scale-105'
                    }`}
                  />
                  {isVid && (
                    <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-amber-300 text-[10px] font-semibold inline-flex items-center gap-1 tabular-nums">
                      <Play className="w-2.5 h-2.5 fill-current" />
                      {dur ? <span>{dur}</span> : null}
                    </span>
                  )}
                  {!selectionMode && (
                    <button
                      type="button"
                      onClick={(e) => void handleDownloadSingle(photo, e)}
                      aria-label={`Baixar ${photo.title}`}
                      className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      {downloadingId === photo.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {selectionMode && (
                    <div
                      className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center border ${
                        selected
                          ? 'bg-amber-400 border-amber-400 text-zinc-950'
                          : 'bg-black/45 border-white/75 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : viewMode === 'large' ? (
          /* LARGE EDITORIAL GRID */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 px-2 sm:px-0">
            {displayedPhotos.map((photo, idx) => {
              const selected = selectedIds.includes(photo.id);
              return (
                <article
                  key={photo.id}
                  onClick={() => handlePhotoClick(idx, photo)}
                  className="group bg-zinc-950 border border-zinc-800/80 rounded-xl overflow-hidden cursor-pointer hover:border-zinc-700 transition-colors"
                >
                  <div className="relative aspect-[4/3] bg-zinc-900 overflow-hidden">
                    <img
                      src={photo.thumbnailDataUrl}
                      alt={photo.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover transition-transform duration-300 ${
                        selected ? 'scale-95 opacity-75' : 'group-hover:scale-[1.03]'
                      }`}
                    />
                    {isGalleryVideoRecord(photo) && (
                      <span className="absolute bottom-3 left-3 px-2 py-1 rounded-md bg-black/75 text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums">
                        <Play className="w-3 h-3 fill-current" />
                        <span>{formatVideoDuration(photo.durationSec) || 'Vídeo'}</span>
                      </span>
                    )}
                    {selectionMode && (
                      <div
                        className={`absolute top-3 right-3 w-6 h-6 rounded-full flex items-center justify-center border ${
                          selected
                            ? 'bg-amber-400 border-amber-400 text-zinc-950'
                            : 'bg-black/50 border-white/80 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </div>
                    )}
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-zinc-100 truncate">
                        {photo.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 truncate">
                        {[photo.photographer, formatPhotoDate(photo.createdAt)]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    {!selectionMode && (
                      <button
                        type="button"
                        onClick={(e) => void handleDownloadSingle(photo, e)}
                        aria-label={`Baixar ${photo.title}`}
                        className="h-8 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {downloadingId === photo.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>Baixar</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        ) : viewMode === 'masonry' ? (
          /* NATURAL ASPECT-RATIO MASONRY */
          <div className="columns-2 sm:columns-3 lg:columns-4 xl:columns-5 gap-2 sm:gap-3 space-y-2 sm:space-y-3 px-1 sm:px-0">
            {displayedPhotos.map((photo, idx) => {
              const selected = selectedIds.includes(photo.id);
              return (
                <div
                  key={photo.id}
                  onClick={() => handlePhotoClick(idx, photo)}
                  className="break-inside-avoid group relative rounded-lg bg-zinc-900 overflow-hidden cursor-pointer"
                >
                  <img
                    src={photo.thumbnailDataUrl}
                    alt={photo.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className={`w-full h-auto block transition-opacity ${
                      selected ? 'opacity-70' : 'group-hover:opacity-95'
                    }`}
                  />
                  {isGalleryVideoRecord(photo) && (
                    <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-amber-300 text-[10px] font-semibold inline-flex items-center gap-1 tabular-nums">
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>{formatVideoDuration(photo.durationSec) || 'Vídeo'}</span>
                    </span>
                  )}
                  {!selectionMode && (
                    <button
                      type="button"
                      onClick={(e) => void handleDownloadSingle(photo, e)}
                      aria-label={`Baixar ${photo.title}`}
                      className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      {downloadingId === photo.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {selectionMode && (
                    <div
                      className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center border ${
                        selected
                          ? 'bg-amber-400 border-amber-400 text-zinc-950'
                          : 'bg-black/45 border-white/75 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          /* LIST VIEW */
          <div className="bg-zinc-950 border border-zinc-800/80 rounded-xl divide-y divide-zinc-800/80 overflow-hidden mx-2 sm:mx-0">
            {displayedPhotos.map((photo, idx) => {
              const selected = selectedIds.includes(photo.id);
              return (
                <div
                  key={photo.id}
                  onClick={() => handlePhotoClick(idx, photo)}
                  className="p-2.5 sm:p-3 flex items-center gap-3 hover:bg-zinc-900/70 transition-colors cursor-pointer"
                >
                  {selectionMode && (
                    <div className="text-zinc-400 shrink-0">
                      {selected ? (
                        <CheckSquare className="w-4 h-4 text-amber-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </div>
                  )}
                  <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-lg overflow-hidden bg-zinc-900 shrink-0">
                    <img
                      src={photo.thumbnailDataUrl}
                      alt={photo.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {isGalleryVideoRecord(photo) && (
                      <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                        <Play className="w-5 h-5 text-amber-300 fill-current" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-zinc-100 truncate">
                      {photo.title}
                    </p>
                    <p className="text-xs text-zinc-500 truncate mt-0.5">
                      {[
                        isGalleryVideoRecord(photo)
                          ? `Vídeo${photo.durationSec ? ` (${formatVideoDuration(photo.durationSec)})` : ''}`
                          : '',
                        photo.photographer,
                        formatPhotoDate(photo.createdAt),
                        photo.width && photo.height ? `${photo.width}×${photo.height}` : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  {!selectionMode && (
                    <button
                      type="button"
                      onClick={(e) => void handleDownloadSingle(photo, e)}
                      className="h-9 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {downloadingId === photo.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span className="hidden sm:inline">Baixar</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Multi-Select Bottom Action Bar */}
      {selectionMode && selectedIds.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl bg-zinc-900/95 backdrop-blur-md border border-zinc-700 shadow-2xl flex items-center gap-4">
          <span className="text-xs font-semibold text-zinc-100 whitespace-nowrap tabular-nums">
            {selectedIds.length} selecionada(s)
          </span>
          <button
            type="button"
            disabled={downloadingBatch}
            onClick={() => void handleDownloadSelected()}
            className="h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {downloadingBatch ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Preparando...</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Baixar fotos</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {activePhoto && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black flex flex-col select-none"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const startX = touchStartXRef.current;
            touchStartXRef.current = null;
            if (startX === null || zoomed) return;
            const endX = e.changedTouches[0]?.clientX ?? startX;
            const diff = endX - startX;
            if (Math.abs(diff) > 55) {
              setLightboxIndex((prev) =>
                prev === null
                  ? null
                  : diff < 0
                  ? (prev + 1) % displayedPhotos.length
                  : (prev - 1 + displayedPhotos.length) % displayedPhotos.length
              );
            }
          }}
        >
          {/* Top bar */}
          <div className="h-14 px-3 sm:px-5 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 to-transparent shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Fechar visualização"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-white truncate">
                  {activePhoto.title}
                </p>
                <p className="text-[11px] text-zinc-400 tabular-nums">
                  {lightboxIndex + 1} / {displayedPhotos.length}
                  {activePhoto.photographer ? ` · ${activePhoto.photographer}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!isGalleryVideoRecord(activePhoto) && (
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  aria-label={zoomed ? 'Reduzir zoom' : 'Ampliar zoom'}
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  {zoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleDownloadSingle(activePhoto)}
                className="h-9 px-3.5 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {downloadingId === activePhoto.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Baixar</span>
              </button>
            </div>
          </div>

          {/* Center image area */}
          <div className="relative flex-1 flex items-center justify-center overflow-auto p-2 sm:p-6">
            {displayedPhotos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(
                    (lightboxIndex - 1 + displayedPhotos.length) %
                      displayedPhotos.length
                  )
                }
                aria-label="Foto anterior"
                className="hidden sm:flex fixed left-4 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {isGalleryVideoRecord(activePhoto) ? (
              (activePhoto.mediaUrl || '').includes('drive.google.com/file/d/') ? (
                <div className="w-full max-w-4xl aspect-video rounded-lg overflow-hidden bg-black shadow-2xl">
                  <iframe
                    key={activePhoto.id}
                    src={activePhoto.mediaUrl}
                    title={activePhoto.title}
                    allow="autoplay; fullscreen"
                    allowFullScreen
                    referrerPolicy="no-referrer"
                    className="w-full h-full border-0 bg-black"
                  />
                </div>
              ) : (
                <video
                  key={activePhoto.id}
                  src={activePhoto.mediaUrl || highResCache[activePhoto.id] || ''}
                  poster={activePhoto.thumbnailDataUrl}
                  controls
                  playsInline
                  autoPlay
                  preload="metadata"
                  className="max-w-full max-h-full rounded-md bg-black"
                />
              )
            ) : (
              activeSrc && (
                <img
                  src={activeSrc}
                  alt={activePhoto.title}
                  onClick={() => setZoomed((z) => !z)}
                  referrerPolicy="no-referrer"
                  className={`transition-transform duration-200 rounded-sm ${
                    zoomed
                      ? 'max-w-none max-h-none w-auto h-auto scale-125 cursor-zoom-out'
                      : 'max-w-full max-h-full object-contain cursor-zoom-in'
                  }`}
                />
              )
            )}

            {loadingHighResId === activePhoto.id && !isGalleryVideoRecord(activePhoto) && (
              <div className="fixed bottom-24 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-[11px] text-zinc-300 inline-flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 animate-spin" />
                Carregando alta resolução...
              </div>
            )}

            {displayedPhotos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex((lightboxIndex + 1) % displayedPhotos.length)
                }
                aria-label="Próxima foto"
                className="hidden sm:flex fixed right-4 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Thumbnail filmstrip */}
          {displayedPhotos.length > 1 && (
            <div className="h-16 px-3 py-2 flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto bg-black/90 border-t border-zinc-900 shrink-0">
              {displayedPhotos.map((p, i) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setLightboxIndex(i)}
                  className={`h-11 w-11 rounded-md overflow-hidden shrink-0 transition-all cursor-pointer ${
                    i === lightboxIndex
                      ? 'ring-2 ring-amber-400 opacity-100 scale-105'
                      : 'opacity-45 hover:opacity-80'
                  }`}
                >
                  <img
                    src={p.thumbnailDataUrl}
                    alt={p.title}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* iOS User-Gesture Ready Modal */}
      {iosReadyFiles && iosReadyFiles.length > 0 && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setIosReadyFiles(null)}
        >
          <div
            className="w-full max-w-xs bg-zinc-900 border border-zinc-700 rounded-2xl p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-semibold text-white">
              {iosReadyFiles.length === 1
                ? 'Foto pronta para salvar'
                : `${iosReadyFiles.length} fotos prontas para salvar`}
            </p>
            <p className="text-xs text-zinc-400">
              Toque abaixo para salvar diretamente no app Fotos do iPhone.
            </p>
            <button
              type="button"
              onClick={() => void handleConfirmIosReadyFiles()}
              className="w-full h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-sm cursor-pointer"
            >
              Salvar imagem
            </button>
          </div>
        </div>
      )}

      {/* iOS Long-Press Image Fallback */}
      {iosHoldFallback && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-5 gap-4"
          onClick={() => setIosHoldFallback(null)}
        >
          <p className="text-sm font-medium text-white text-center">
            Segure a imagem e toque em <strong>Salvar em Fotos</strong>
          </p>
          <img
            src={iosHoldFallback}
            alt="Salvar foto"
            className="max-w-full max-h-[70vh] rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            onClick={() => setIosHoldFallback(null)}
            className="h-10 px-6 rounded-full bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Quiet Footer */}
      <footer className="py-5 text-center text-[11px] text-zinc-600 border-t border-zinc-900">
        GALERIA DE FOTOS MIDIA FIRE
      </footer>
    </div>
  );
};
