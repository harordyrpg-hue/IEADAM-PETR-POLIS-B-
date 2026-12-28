import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckSquare,
  ChevronRight,
  Columns2,
  Download,
  Grid2x2,
  Grid3x3,
  Images,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  MoveHorizontal,
  Play,
  Search,
  Square,
  Video,
  X,
} from 'lucide-react';
import { ConfraGalleryPhoto } from '../../types.js';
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
  DEFAULT_ALBUM_SLUG,
  PublicGalleryAlbum,
  STATIC_PUBLIC_GALLERY_ALBUMS,
  buildAlbumPublicPath,
  buildDirectDriveDownloadUrl,
  buildDirectDriveThumbUrl,
  buildProxyDriveMediaUrl,
  extractDriveFileIdFromRecordId,
  fetchCompleteVideoBlob,
  fetchDriveFolderMedia,
  loadPublicGalleryAlbums,
} from '../../utils/driveFolderUtils.js';
import { NativeDriveVideoPlayer } from './NativeDriveVideoPlayer.js';

function resolveRequestedAlbumSlug(): string {
  if (typeof window === 'undefined') return DEFAULT_ALBUM_SLUG;
  try {
    const sp = new URLSearchParams(window.location.search);
    const q = (sp.get('album') || '').trim().toLowerCase();
    if (q) return q;
    const h = window.location.hash.toLowerCase();
    if (h.startsWith('#galeria/')) {
      const slug = h.replace('#galeria/', '').split('?')[0].trim();
      if (slug) return slug;
    }
  } catch {}
  return DEFAULT_ALBUM_SLUG;
}

type GalleryViewMode = 'compact' | 'grid' | 'large' | 'masonry' | 'list';

const ALL_ALBUM_MEDIA_ID = '__all__';
const VIEW_MODE_STORAGE_KEY = 'midia_fire_gallery_view_mode_v1';
const SWIPE_HINT_DELAY_MS = 60_000;

const VIEW_MODE_OPTIONS: {
  id: GalleryViewMode;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'grid', label: 'Grade', title: 'Grade padrão', icon: LayoutGrid },
  { id: 'compact', label: 'Compacta', title: 'Grade compacta', icon: Grid3x3 },
  { id: 'large', label: 'Grande', title: 'Grade grande', icon: Grid2x2 },
  { id: 'masonry', label: 'Mosaico', title: 'Mosaico natural', icon: Columns2 },
  { id: 'list', label: 'Lista', title: 'Visualização em lista', icon: List },
];

const YOUTUBE_PRESENTATIONS = [
  {
    id: 'uj33MRHp74A',
    title: 'Louve ao Senhor - em Libras',
    subtitle: 'Apresentação completa',
    watchUrl: 'https://youtu.be/uj33MRHp74A?is=C5ox4pROa3duEKy2',
    thumbnailUrl: 'https://i.ytimg.com/vi/uj33MRHp74A/maxresdefault.jpg',
    fallbackThumbUrl: 'https://i.ytimg.com/vi/uj33MRHp74A/hqdefault.jpg',
  },
  {
    id: '4hbuK3r9_D0',
    title: 'O Verdadeiro Sentido do Natal - Teatro',
    subtitle: 'Apresentação completa',
    watchUrl: 'https://youtu.be/4hbuK3r9_D0?is=B7nRQ_UEjUSkQijO',
    thumbnailUrl: 'https://i.ytimg.com/vi/4hbuK3r9_D0/maxresdefault.jpg',
    fallbackThumbUrl: 'https://i.ytimg.com/vi/4hbuK3r9_D0/hqdefault.jpg',
  },
];

// Curated cover thumbnails from the official Drive folders (instant first paint)
const DEFAULT_FOLDER_COVERS: Record<string, { primary: string; secondary?: string; isVideo?: boolean }> = {
  '1-igokeOCDyk1wOlEkoNeTJYaysb3NwIy': {
    primary: buildDirectDriveThumbUrl('1ymu12QVKI1opscZpBazRL5jNvWyr86pl', 'photo'),
    secondary: buildDirectDriveThumbUrl('13w-aSR9K0rnXz9AiEigm4i_KHXztleNe', 'photo'),
  },
  '1y3o6Oqm4aGgq9ahMOejcppc-ix0m_ce6': {
    primary: buildDirectDriveThumbUrl('139st0jboUcrGfaR5JqXXFBsjf2e92kyw', 'video'),
    isVideo: true,
  },
  '1-2GbnS2BuGERWtY8LYLHW4Brr90m01ut': {
    primary: buildDirectDriveThumbUrl('1apBHmFtuUVQoK_vCaKYVbV_CHYZxpFF1', 'photo'),
    secondary: buildDirectDriveThumbUrl('1hG7Xu1BsLxrO_BnaKdvdcGdNbJgR1QuE', 'photo'),
  },
};

function sanitizeDownloadBase(title: string, fallbackId: string): string {
  const slug = (title || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return slug ? `ptb_midia_${slug}` : `ptb_midia_${fallbackId.slice(-6)}`;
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

function mapDriveItems(
  items: Awaited<ReturnType<typeof fetchDriveFolderMedia>>['items'],
  folderName: string
): ConfraGalleryPhoto[] {
  const now = Date.now();
  return items.map((item, idx) => ({
    id: item.id,
    albumName: 'PTB MÍDIA - ÁLBUM DE FOTOS',
    title: item.title,
    moment: 'Geral',
    photographer: folderName || 'PTB Mídia',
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
    uploadedByName: folderName || 'PTB Mídia',
    createdAt: new Date(now - idx * 1000).toISOString(),
    updatedAt: new Date(now).toISOString(),
  }));
}

function formatFolderCount(items: ConfraGalleryPhoto[] | undefined, isVideoFolder?: boolean): string {
  if (!items) return isVideoFolder ? 'Vídeos oficiais' : 'Fotos oficiais';
  const vids = items.filter((p) => isGalleryVideoRecord(p)).length;
  const imgs = items.length - vids;
  if (imgs === 0 && vids > 0) return `${vids} ${vids === 1 ? 'vídeo' : 'vídeos'}`;
  if (vids === 0) return `${imgs} ${imgs === 1 ? 'foto' : 'fotos'}`;
  return `${imgs} ${imgs === 1 ? 'foto' : 'fotos'} · ${vids} ${vids === 1 ? 'vídeo' : 'vídeos'}`;
}

const GalleryThumbImage: React.FC<{
  src: string;
  alt: string;
  isVideo?: boolean;
  className?: string;
  fallbackClassName?: string;
  eager?: boolean;
}> = ({ src, alt, isVideo, className = '', fallbackClassName = '', eager = false }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        aria-label={alt || (isVideo ? 'Vídeo' : 'Foto')}
        className={`w-full h-full bg-gradient-to-br from-zinc-800 via-zinc-900 to-black flex items-center justify-center text-zinc-500 ${fallbackClassName}`}
      >
        {isVideo ? (
          <Video className="w-6 h-6 opacity-70" />
        ) : (
          <Images className="w-6 h-6 opacity-70" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const PublicConfraGalleryPage: React.FC = () => {
  const [albums, setAlbums] = useState<PublicGalleryAlbum[]>(STATIC_PUBLIC_GALLERY_ALBUMS);
  const [requestedAlbumSlug, setRequestedAlbumSlug] = useState<string>(resolveRequestedAlbumSlug);
  const [driveMediaByFolder, setDriveMediaByFolder] = useState<
    Record<string, ConfraGalleryPhoto[]>
  >({});

  const activeAlbum = useMemo(
    () => albums.find((a) => a.slug === requestedAlbumSlug) || albums[0] || STATIC_PUBLIC_GALLERY_ALBUMS[0],
    [albums, requestedAlbumSlug]
  );
  const isDefaultAlbum = activeAlbum.slug === DEFAULT_ALBUM_SLUG;
  const isSoftYellowAlbum = activeAlbum.themeColor === 'soft-yellow';
  const driveFolders = activeAlbum.driveFolders;
  const otherAlbums = useMemo(
    () => albums.filter((a) => a.slug !== activeAlbum.slug),
    [albums, activeAlbum.slug]
  );
  const [driveLoadingFolderId, setDriveLoadingFolderId] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [driveErrorsByFolder, setDriveErrorsByFolder] = useState<Record<string, string>>({});

  // Navigation: null = album landing screen (home), string = open folder viewer (or ALL_ALBUM_MEDIA_ID)
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [mediaTypeFilter, setMediaTypeFilter] = useState<'all' | 'photo' | 'video'>('all');

  // View layout & sort
  const [viewMode, setViewMode] = useState<GalleryViewMode>(loadStoredViewMode);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Inline YouTube playback state
  const [playingYoutubeId, setPlayingYoutubeId] = useState<string | null>(null);

  // Multi-select batch download
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Lightbox & high-res cache
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [lightboxFullscreen, setLightboxFullscreen] = useState(false);
  const [highResCache, setHighResCache] = useState<Record<string, string>>({});
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [iosHoldFallback, setIosHoldFallback] = useState<string | null>(null);
  const [iosReadyFiles, setIosReadyFiles] = useState<File[] | null>(null);
  const [iosVideoFallback, setIosVideoFallback] = useState<{
    url: string;
    title: string;
    filename: string;
  } | null>(null);
  const [showSwipeHint, setShowSwipeHint] = useState(false);

  // Smooth touch swipe + pinch-to-zoom state
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [pinchScale, setPinchScale] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isGestureActive, setIsGestureActive] = useState(false);

  const lightboxRef = useRef<HTMLDivElement | null>(null);
  const filmstripRef = useRef<HTMLDivElement | null>(null);
  const activeThumbRef = useRef<HTMLButtonElement | null>(null);
  const preparedFilesRef = useRef<Map<string, File>>(new Map());
  const videoBlobCacheRef = useRef<Map<string, string>>(new Map());
  const folderSectionRef = useRef<HTMLElement | null>(null);
  const youtubeSectionRef = useRef<HTMLElement | null>(null);

  // Mutable touch gesture tracker (avoids stale closures during fast drags)
  const gestureRef = useRef<{
    mode: 'none' | 'swipe' | 'pan' | 'pinch';
    startX: number;
    startY: number;
    startTime: number;
    startPanX: number;
    startPanY: number;
    startDist: number;
    startScale: number;
    lastMidX: number;
    lastMidY: number;
    lockedAxis: 'none' | 'x' | 'y';
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startTime: 0,
    startPanX: 0,
    startPanY: 0,
    startDist: 0,
    startScale: 1,
    lastMidX: 0,
    lastMidY: 0,
    lockedAxis: 'none',
  });

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
    } catch {}
  }, [viewMode]);

  // Sync active album with URL query/hash changes
  useEffect(() => {
    const syncSlug = () => {
      setRequestedAlbumSlug(resolveRequestedAlbumSlug());
      setActiveFolderId(null);
    };
    window.addEventListener('popstate', syncSlug);
    window.addEventListener('hashchange', syncSlug);
    return () => {
      window.removeEventListener('popstate', syncSlug);
      window.removeEventListener('hashchange', syncSlug);
    };
  }, []);

  // Load all public albums (default album with its 3 static folders + CULTO DA FAMÍLIA 27/12 + extras)
  useEffect(() => {
    let active = true;
    loadPublicGalleryAlbums()
      .then((loaded) => {
        if (active && loaded.length > 0) {
          setAlbums(loaded);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevTitle = document.title;
    document.title = activeAlbum.title.toUpperCase().includes('PTB')
      ? activeAlbum.title
      : `${activeAlbum.title} · PTB MÍDIA`;
    return () => {
      document.title = prevTitle;
    };
  }, [activeAlbum.title]);

  const switchAlbum = useCallback((slug: string) => {
    setRequestedAlbumSlug(slug);
    setActiveFolderId(null);
    setMediaTypeFilter('all');
    try {
      const nextPath = buildAlbumPublicPath(slug);
      window.history.pushState({}, '', nextPath);
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Silently load all 3 folders on mount so counts & covers are instant everywhere
  useEffect(() => {
    let cancelled = false;
    for (const folder of driveFolders) {
      if (driveMediaByFolder[folder.folderId]) continue;
      if (activeFolderId === folder.folderId) {
        setDriveLoadingFolderId(folder.folderId);
      }
      fetchDriveFolderMedia(folder.folderId)
        .then((res) => {
          if (cancelled) return;
          const mapped = mapDriveItems(res.items, folder.name);
          setDriveMediaByFolder((prev) =>
            prev[folder.folderId] ? prev : { ...prev, [folder.folderId]: mapped }
          );
          if (activeFolderId === folder.folderId) {
            setDriveError(null);
          }
          setDriveErrorsByFolder((prev) => {
            if (!prev[folder.folderId]) return prev;
            const next = { ...prev };
            delete next[folder.folderId];
            return next;
          });
        })
        .catch((err: any) => {
          if (cancelled) return;
          const msg =
            err?.message || 'Não foi possível carregar os arquivos desta pasta agora.';
          setDriveErrorsByFolder((prev) =>
            prev[folder.folderId] === msg ? prev : { ...prev, [folder.folderId]: msg }
          );
          if (activeFolderId === folder.folderId) {
            setDriveError(msg);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setDriveLoadingFolderId((prev) => (prev === folder.folderId ? null : prev));
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [driveFolders, activeFolderId, driveMediaByFolder]);

  // Reset transient state when switching folders or going back home
  useEffect(() => {
    setLightboxIndex(null);
    setSelectedIds([]);
    setSelectionMode(false);
    setSearchQuery('');
    setSearchOpen(false);
    setDriveError(null);
  }, [activeFolderId]);

  useEffect(() => {
    if (!statusNotice) return;
    const timer = window.setTimeout(() => setStatusNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  const totalCounts = useMemo(() => {
    let photos = 0;
    let videos = 0;
    for (const folder of driveFolders) {
      const list = driveMediaByFolder[folder.folderId] || [];
      for (const item of list) {
        if (isGalleryVideoRecord(item)) videos++;
        else photos++;
      }
    }
    return { photos, videos, total: photos + videos };
  }, [driveFolders, driveMediaByFolder]);

  const activeAlbumPhotos = useMemo(() => {
    return driveFolders.flatMap((f) =>
      (driveMediaByFolder[f.folderId] || []).filter((item) => !isGalleryVideoRecord(item))
    );
  }, [driveFolders, driveMediaByFolder]);

  const activeAlbumVideos = useMemo(() => {
    return driveFolders.flatMap((f) =>
      (driveMediaByFolder[f.folderId] || []).filter((item) => isGalleryVideoRecord(item))
    );
  }, [driveFolders, driveMediaByFolder]);

  const activeAlbumLoading = useMemo(() => {
    if (driveFolders.length === 0) return false;
    return driveFolders.some(
      (f) => !driveMediaByFolder[f.folderId] && !driveErrorsByFolder[f.folderId]
    );
  }, [driveFolders, driveMediaByFolder, driveErrorsByFolder]);

  const activeAlbumError = useMemo(() => {
    if (driveFolders.length === 0) return null;
    if (totalCounts.total > 0) return null;
    const firstErr = driveFolders
      .map((f) => driveErrorsByFolder[f.folderId])
      .find((msg): msg is string => Boolean(msg));
    return firstErr || null;
  }, [driveFolders, driveErrorsByFolder, totalCounts.total]);

  const activeFolder = useMemo(
    () => driveFolders.find((f) => f.folderId === activeFolderId) || null,
    [driveFolders, activeFolderId]
  );

  const activeSourcePhotos = useMemo(() => {
    if (!activeFolderId) return [];
    if (activeFolderId === ALL_ALBUM_MEDIA_ID) {
      return driveFolders.flatMap((f) => driveMediaByFolder[f.folderId] || []);
    }
    return driveMediaByFolder[activeFolderId] || [];
  }, [activeFolderId, driveFolders, driveMediaByFolder]);

  const displayedPhotos = useMemo(() => {
    const byType =
      mediaTypeFilter === 'all'
        ? activeSourcePhotos
        : activeSourcePhotos.filter((p) =>
            mediaTypeFilter === 'video' ? isGalleryVideoRecord(p) : !isGalleryVideoRecord(p)
          );
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? byType.filter(
          (p) =>
            (p.title || '').toLowerCase().includes(q) ||
            (p.filename || '').toLowerCase().includes(q)
        )
      : byType;

    return [...filtered].sort((a, b) => {
      const ta = new Date(a.createdAt || 0).getTime();
      const tb = new Date(b.createdAt || 0).getTime();
      return sortOrder === 'newest' ? tb - ta : ta - tb;
    });
  }, [activeSourcePhotos, mediaTypeFilter, searchQuery, sortOrder]);

  const openFolder = useCallback((folderId: string, nextFilter: 'all' | 'photo' | 'video' = 'all') => {
    setMediaTypeFilter(nextFilter);
    setActiveFolderId(folderId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goHome = useCallback(() => {
    setActiveFolderId(null);
    setMediaTypeFilter('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const fetchHighRes = useCallback(
    async (photo: ConfraGalleryPhoto): Promise<string> => {
      if (highResCache[photo.id]) return highResCache[photo.id];
      const src = photo.mediaUrl || photo.thumbnailDataUrl;
      setHighResCache((prev) => ({ ...prev, [photo.id]: src }));
      return src;
    },
    [highResCache]
  );

  const resetTransform = useCallback(() => {
    setDragX(0);
    setIsDragging(false);
    setPinchScale(1);
    setPanOffset({ x: 0, y: 0 });
    setIsGestureActive(false);
    gestureRef.current.mode = 'none';
    gestureRef.current.lockedAxis = 'none';
  }, []);

  // Preload active lightbox high-res image, keep active thumbnail centered, lock body scroll
  useEffect(() => {
    resetTransform();
    if (lightboxIndex === null) {
      setLightboxFullscreen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return;
    }
    const photo = displayedPhotos[lightboxIndex];
    if (!photo) return;
    void fetchHighRes(photo);

    // Preload immediate neighbors for instant swipe display
    const nextPhoto = displayedPhotos[(lightboxIndex + 1) % displayedPhotos.length];
    const prevPhoto =
      displayedPhotos[(lightboxIndex - 1 + displayedPhotos.length) % displayedPhotos.length];
    if (nextPhoto && !isGalleryVideoRecord(nextPhoto) && nextPhoto.mediaUrl) {
      const pre = new Image();
      pre.referrerPolicy = 'no-referrer';
      pre.src = nextPhoto.mediaUrl;
    }
    if (prevPhoto && !isGalleryVideoRecord(prevPhoto) && prevPhoto.mediaUrl) {
      const pre = new Image();
      pre.referrerPolicy = 'no-referrer';
      pre.src = prevPhoto.mediaUrl;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxIndex, displayedPhotos, fetchHighRes, resetTransform]);

  // Auto-scroll thumbnail filmstrip so the active photo thumb stays centered
  useEffect(() => {
    if (lightboxIndex === null || lightboxFullscreen) return;
    const thumb = activeThumbRef.current;
    if (!thumb) return;
    try {
      thumb.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    } catch {
      thumb.scrollIntoView();
    }
  }, [lightboxIndex, lightboxFullscreen]);

  // Sync native browser fullscreen exit (e.g. Escape / gesture) back to React state
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && lightboxFullscreen) {
        setLightboxFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [lightboxFullscreen]);

  const enterLightboxFullscreen = useCallback(() => {
    setLightboxFullscreen(true);
    try {
      const el = lightboxRef.current;
      if (el && el.requestFullscreen && !document.fullscreenElement) {
        void el.requestFullscreen().catch(() => {});
      }
    } catch {}
  }, []);

  const exitLightboxFullscreen = useCallback(() => {
    setLightboxFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {}
  }, []);

  const closeLightbox = useCallback(() => {
    setLightboxFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {}
    setLightboxIndex(null);
  }, []);

  const dismissSwipeHint = useCallback(() => {
    setShowSwipeHint(false);
  }, []);

  const goPrevPhoto = useCallback(() => {
    if (displayedPhotos.length <= 1) return;
    dismissSwipeHint();
    resetTransform();
    setLightboxIndex((prev) =>
      prev === null
        ? 0
        : (prev - 1 + displayedPhotos.length) % displayedPhotos.length
    );
  }, [displayedPhotos.length, resetTransform, dismissSwipeHint]);

  const goNextPhoto = useCallback(() => {
    if (displayedPhotos.length <= 1) return;
    dismissSwipeHint();
    resetTransform();
    setLightboxIndex((prev) =>
      prev === null ? 0 : (prev + 1) % displayedPhotos.length
    );
  }, [displayedPhotos.length, resetTransform, dismissSwipeHint]);

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxFullscreen) {
          exitLightboxFullscreen();
        } else {
          closeLightbox();
        }
      } else if (e.key === 'ArrowRight') {
        goNextPhoto();
      } else if (e.key === 'ArrowLeft') {
        goPrevPhoto();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIndex, lightboxFullscreen, exitLightboxFullscreen, closeLightbox, goNextPhoto, goPrevPhoto]);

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

  const triggerDirectDownload = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const fetchOriginalPhotoFile = useCallback(async (photo: ConfraGalleryPhoto): Promise<File> => {
    const src =
      photo.mediaUrl ||
      highResCache[photo.id] ||
      (await fetchHighRes(photo));

    if (
      src.startsWith('/api/gallery/drive/media/') ||
      src.includes('lh3.googleusercontent.com/d/')
    ) {
      const isLocal = src.startsWith('/');
      const res = await fetch(src, isLocal ? { credentials: 'same-origin' } : undefined);
      if (!res.ok) throw new Error('Falha ao baixar foto original.');
      const blob = await res.blob();
      const rawExt = (photo.filename?.split('.').pop() || 'jpg')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      // Ensure standard image MIME type so iPhone shows "Salvar imagem" (Fotos app, not Arquivos)
      let mime = blob.type && blob.type.startsWith('image/') ? blob.type : '';
      let ext = rawExt || 'jpg';
      if (!mime) {
        if (ext === 'png') mime = 'image/png';
        else if (ext === 'webp') mime = 'image/webp';
        else if (ext === 'heic') mime = 'image/heic';
        else {
          mime = 'image/jpeg';
          ext = 'jpg';
        }
      }
      if (mime === 'image/jpeg' && ext !== 'jpeg') {
        ext = 'jpg';
      }
      return new File(
        [blob],
        `${sanitizeDownloadBase(photo.title, photo.id)}.${ext}`,
        { type: mime }
      );
    }
    return buildJpegFile(src, sanitizeDownloadBase(photo.title, photo.id));
  }, [fetchHighRes, highResCache]);

  // Pre-prepare active photo File silently so iPhone tap on "Baixar" calls navigator.share synchronously
  // (keeps user activation alive and saves straight into Fotos instead of Arquivos!)
  useEffect(() => {
    if (lightboxIndex === null) return;
    const photo = displayedPhotos[lightboxIndex];
    if (!photo || isGalleryVideoRecord(photo)) return;
    if (preparedFilesRef.current.has(photo.id)) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetchOriginalPhotoFile(photo)
        .then((file) => {
          if (!cancelled) {
            preparedFilesRef.current.set(photo.id, file);
          }
        })
        .catch(() => {});
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lightboxIndex, displayedPhotos, fetchOriginalPhotoFile]);

  const handleDownloadSingle = async (
    photo: ConfraGalleryPhoto,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    if (downloadingId) return;

    // Fast synchronous path for pre-fetched photos (crucial for iPhone Safari "Salvar imagem" to Fotos!)
    if (!isGalleryVideoRecord(photo)) {
      const prepared = preparedFilesRef.current.get(photo.id);
      if (prepared) {
        setDownloadingId(photo.id);
        try {
          const result = await savePreparedImageFiles([prepared]);
          if (result === 'shared' || result === 'downloaded') {
            setStatusNotice('Foto salva!');
          } else if (result === 'ios_hold_fallback') {
            setIosHoldFallback(
              highResCache[photo.id] || photo.mediaUrl || photo.thumbnailDataUrl
            );
          }
        } finally {
          setDownloadingId(null);
        }
        return;
      }
    }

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
        const proxyUrl = src.startsWith('/api/gallery/drive/media/')
          ? src
          : driveFileId
          ? buildProxyDriveMediaUrl(driveFileId)
          : '';
        const directFallbackUrl = driveFileId
          ? buildDirectDriveDownloadUrl(driveFileId)
          : src;

        // Fast cached video File path (especially great for iPhone Share Sheet -> Fotos)
        const cachedVideo = preparedFilesRef.current.get(photo.id);
        if (cachedVideo) {
          if (isAppleMobileDevice()) {
            const shared = await savePreparedImageFiles([cachedVideo]);
            if (shared === 'shared') {
              setStatusNotice('Vídeo salvo!');
              return;
            }
            if (shared === 'cancelled') return;
          } else {
            const objUrl = URL.createObjectURL(cachedVideo);
            triggerDirectDownload(objUrl, downloadName);
            window.setTimeout(() => URL.revokeObjectURL(objUrl), 30000);
            setStatusNotice('Download do vídeo iniciado!');
            return;
          }
        }

        // Download full original MP4 in 2 MB Range chunks via same-origin proxy
        // (avoids Google Sec-Fetch-Site 403 AND Vercel 4.5 MB serverless limit)
        if (proxyUrl) {
          try {
            const blob = await fetchCompleteVideoBlob(proxyUrl);
            const videoFile = new File([blob], downloadName, {
              type: blob.type?.startsWith('video/') ? blob.type : 'video/mp4',
            });
            preparedFilesRef.current.set(photo.id, videoFile);

            if (isAppleMobileDevice()) {
              // Fresh tap gesture guarantees iOS shows "Salvar Vídeo" straight into Fotos app
              setIosReadyFiles([videoFile]);
              return;
            }

            const objUrl = URL.createObjectURL(blob);
            triggerDirectDownload(objUrl, downloadName);
            window.setTimeout(() => URL.revokeObjectURL(objUrl), 30000);
            setStatusNotice('Vídeo baixado!');
            return;
          } catch {
            // Fall through to direct link fallback if proxy is unavailable
          }
        }

        if (isAppleMobileDevice()) {
          setIosVideoFallback({
            url: directFallbackUrl,
            title: photo.title,
            filename: downloadName,
          });
          return;
        }

        triggerDirectDownload(
          proxyUrl
            ? `${proxyUrl}?download=1&name=${encodeURIComponent(downloadName)}`
            : directFallbackUrl,
          downloadName
        );
        setStatusNotice('Download do vídeo iniciado!');
        return;
      }

      const file = await fetchOriginalPhotoFile(photo);
      preparedFilesRef.current.set(photo.id, file);

      if (isAppleMobileDevice()) {
        // Fresh user gesture needed after async fetch so iPhone opens Share Sheet ("Salvar imagem" -> Fotos)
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
        const proxyUrl = src.startsWith('/api/gallery/drive/media/')
          ? src
          : driveFileId
          ? buildProxyDriveMediaUrl(driveFileId)
          : '';
        if (proxyUrl) {
          try {
            const blob = await fetchCompleteVideoBlob(proxyUrl);
            const objUrl = URL.createObjectURL(blob);
            triggerDirectDownload(objUrl, downloadName);
            window.setTimeout(() => URL.revokeObjectURL(objUrl), 30000);
            continue;
          } catch {}
        }
        const directUrl = proxyUrl
          ? `${proxyUrl}?download=1&name=${encodeURIComponent(downloadName)}`
          : driveFileId
          ? buildDirectDriveDownloadUrl(driveFileId)
          : src;
        triggerDirectDownload(directUrl, downloadName);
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
          try {
            file = await fetchOriginalPhotoFile(photo);
            preparedFilesRef.current.set(photo.id, file);
          } catch {
            continue;
          }
        }
        files.push(file);
      }

      if (files.length === 0) {
        setStatusNotice('Não foi possível baixar as fotos selecionadas.');
        return;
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
        if (photoTargets.length === 1) {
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
  const isActiveVideo = activePhoto ? isGalleryVideoRecord(activePhoto) : false;
  const activeSrc = activePhoto
    ? highResCache[activePhoto.id] || activePhoto.mediaUrl || activePhoto.thumbnailDataUrl
    : null;
  const prevLightboxPhoto =
    lightboxIndex !== null && displayedPhotos.length > 1
      ? displayedPhotos[(lightboxIndex - 1 + displayedPhotos.length) % displayedPhotos.length]
      : null;
  const nextLightboxPhoto =
    lightboxIndex !== null && displayedPhotos.length > 1
      ? displayedPhotos[(lightboxIndex + 1) % displayedPhotos.length]
      : null;

  // Revoke any cached video blob URLs on unmount to keep mobile memory clean
  useEffect(() => {
    const cache = videoBlobCacheRef.current;
    return () => {
      cache.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      });
      cache.clear();
    };
  }, []);

  const handleVideoReady = useCallback(
    (photoId: string, blobUrl: string, file: File) => {
      const cache = videoBlobCacheRef.current;
      // Keep up to 6 recent videos in RAM for instant replay & zero-wait iPhone saving
      if (cache.has(photoId)) {
        const old = cache.get(photoId);
        if (old && old !== blobUrl) {
          try {
            URL.revokeObjectURL(old);
          } catch {}
        }
        cache.delete(photoId);
      }
      cache.set(photoId, blobUrl);
      while (cache.size > 6) {
        const oldestKey = cache.keys().next().value;
        if (!oldestKey) break;
        const oldestUrl = cache.get(oldestKey);
        if (oldestUrl) {
          try {
            URL.revokeObjectURL(oldestUrl);
          } catch {}
        }
        cache.delete(oldestKey);
      }
      preparedFilesRef.current.set(photoId, file);
    },
    []
  );

  const activePhotoId = activePhoto?.id || '';
  const handleActiveVideoReady = useCallback(
    (blobUrl: string, file: File) => {
      if (!activePhotoId) return;
      handleVideoReady(activePhotoId, blobUrl, file);
    },
    [activePhotoId, handleVideoReady]
  );

  const handleActiveVideoDownload = useCallback(() => {
    if (!activePhoto) return;
    void handleDownloadSingle(activePhoto);
  }, [activePhoto]);

  // Show subtle swipe hint only on photos after staying on the same photo for more than 1 minute
  useEffect(() => {
    setShowSwipeHint(false);
    if (lightboxIndex === null || isActiveVideo || displayedPhotos.length <= 1) {
      return;
    }
    const timer = window.setTimeout(() => {
      setShowSwipeHint(true);
    }, SWIPE_HINT_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [lightboxIndex, isActiveVideo, displayedPhotos.length]);

  const handleLightboxTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      g.mode = 'pinch';
      g.startDist = Math.max(1, dist);
      g.startScale = pinchScale;
      g.lastMidX = (t1.clientX + t2.clientX) / 2;
      g.lastMidY = (t1.clientY + t2.clientY) / 2;
      setIsGestureActive(true);
      setIsDragging(false);
      setDragX(0);
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      g.startX = t.clientX;
      g.startY = t.clientY;
      g.startTime = Date.now();
      g.lockedAxis = 'none';
      if (pinchScale > 1.02) {
        g.mode = 'pan';
        g.startPanX = panOffset.x;
        g.startPanY = panOffset.y;
        setIsGestureActive(true);
      } else {
        g.mode = 'swipe';
        setIsDragging(false);
      }
    }
  };

  const handleLightboxTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;

    if (g.mode === 'pinch' && e.touches.length >= 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const nextScale = Math.min(4, Math.max(1, g.startScale * (dist / g.startDist)));
      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      const deltaMidX = midX - g.lastMidX;
      const deltaMidY = midY - g.lastMidY;
      g.lastMidX = midX;
      g.lastMidY = midY;
      setPinchScale(nextScale);
      if (nextScale > 1.02) {
        setPanOffset((prev) => ({
          x: Math.max(-600, Math.min(600, prev.x + deltaMidX)),
          y: Math.max(-600, Math.min(600, prev.y + deltaMidY)),
        }));
      } else {
        setPanOffset({ x: 0, y: 0 });
      }
      return;
    }

    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;

    if (g.mode === 'pan' && pinchScale > 1.02) {
      const maxOffset = (pinchScale - 1) * 280;
      setPanOffset({
        x: Math.max(-maxOffset, Math.min(maxOffset, g.startPanX + dx)),
        y: Math.max(-maxOffset, Math.min(maxOffset, g.startPanY + dy)),
      });
      return;
    }

    if (g.mode === 'swipe' && displayedPhotos.length > 1) {
      if (g.lockedAxis === 'none') {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        g.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      if (g.lockedAxis === 'x') {
        setIsDragging(true);
        setDragX(dx);
      }
    }
  };

  const handleLightboxTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const g = gestureRef.current;

    if (g.mode === 'pinch') {
      if (e.touches.length < 2) {
        setIsGestureActive(false);
        if (pinchScale < 1.08) {
          setPinchScale(1);
          setPanOffset({ x: 0, y: 0 });
        }
        g.mode = 'none';
      }
      return;
    }

    if (g.mode === 'pan') {
      setIsGestureActive(false);
      g.mode = 'none';
      return;
    }

    if (g.mode === 'swipe') {
      const wasHorizontal = g.lockedAxis === 'x';
      const elapsed = Math.max(1, Date.now() - g.startTime);
      const finalDx = dragX;
      g.mode = 'none';
      g.lockedAxis = 'none';
      setIsDragging(false);

      if (wasHorizontal && displayedPhotos.length > 1) {
        const isFlick = elapsed < 240 && Math.abs(finalDx) > 32;
        if (finalDx < -60 || (isFlick && finalDx < 0)) {
          setDragX(0);
          goNextPhoto();
          return;
        }
        if (finalDx > 60 || (isFlick && finalDx > 0)) {
          setDragX(0);
          goPrevPhoto();
          return;
        }
      }
      setDragX(0);
    }
  };

  const heroCover1 =
    driveMediaByFolder['1-igokeOCDyk1wOlEkoNeTJYaysb3NwIy']?.[0]?.thumbnailDataUrl ||
    DEFAULT_FOLDER_COVERS['1-igokeOCDyk1wOlEkoNeTJYaysb3NwIy'].primary;
  const heroCover2 =
    driveMediaByFolder['1-2GbnS2BuGERWtY8LYLHW4Brr90m01ut']?.[0]?.thumbnailDataUrl ||
    DEFAULT_FOLDER_COVERS['1-2GbnS2BuGERWtY8LYLHW4Brr90m01ut'].primary;
  const heroCover3 =
    driveMediaByFolder['1-igokeOCDyk1wOlEkoNeTJYaysb3NwIy']?.[1]?.thumbnailDataUrl ||
    DEFAULT_FOLDER_COVERS['1-igokeOCDyk1wOlEkoNeTJYaysb3NwIy'].secondary ||
    heroCover1;

  return (
    <div
      className={`min-h-screen min-h-[100dvh] text-zinc-100 flex flex-col ${
        isSoftYellowAlbum
          ? 'bg-[#09090b] bg-[radial-gradient(ellipse_at_top,_rgba(254,240,138,0.11),_transparent_58%)]'
          : 'bg-[#070709]'
      }`}
    >
      {/* Subtle status toast */}
      {statusNotice && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-zinc-100 text-zinc-950 text-xs font-semibold shadow-xl whitespace-nowrap">
          {statusNotice}
        </div>
      )}

      {/* =========================================================
          MODE 1: TELA PRINCIPAL DO ÁLBUM (HOME)
         ========================================================= */}
      {!activeFolderId && !isDefaultAlbum ? (
        <>
          <header
            className={`sticky top-0 z-30 backdrop-blur-md border-b ${
              isSoftYellowAlbum
                ? 'bg-[#0d0c09]/85 border-[#fef08a]/15'
                : 'bg-[#070709]/85 border-zinc-800/70'
            }`}
          >
            <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => switchAlbum(DEFAULT_ALBUM_SLUG)}
                className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Todos os álbuns</span>
              </button>
              <div className="flex items-center gap-3 min-w-0">
                {activeAlbum.responsible && (
                  <span
                    className={`hidden sm:inline text-xs font-medium truncate ${
                      isSoftYellowAlbum ? 'text-[#fef08a]/80' : 'text-zinc-400'
                    }`}
                  >
                    Resp.: {activeAlbum.responsible}
                  </span>
                )}
                <span
                  className={`text-sm font-bold tracking-tight whitespace-nowrap shrink-0 ${
                    isSoftYellowAlbum ? 'text-[#fef08a]' : 'text-amber-400'
                  }`}
                  style={{ fontFamily: "'Outfit', sans-serif" }}
                >
                  PTB MÍDIA
                </span>
              </div>
            </div>
          </header>

          <main className="flex-1">
            <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-8 sm:pt-14 sm:pb-10 space-y-4">
              <h1
                className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08]"
                style={{ fontFamily: "'Outfit', sans-serif", textWrap: 'balance' }}
              >
                {activeAlbum.title}
              </h1>
              {activeAlbum.subtitle && (
                <p className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-2xl">
                  {activeAlbum.subtitle}
                </p>
              )}
              {activeAlbum.responsible && (
                <p
                  className={`text-sm font-medium ${
                    isSoftYellowAlbum ? 'text-[#fef08a]' : 'text-amber-300'
                  }`}
                >
                  Responsável pelo álbum: <span className="font-bold text-white">{activeAlbum.responsible}</span>
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-zinc-400 tabular-nums font-mono">
                {activeAlbumLoading ? (
                  <span>Carregando álbum...</span>
                ) : (
                  <>
                    <span>{totalCounts.photos} {totalCounts.photos === 1 ? 'foto' : 'fotos'}</span>
                    {totalCounts.videos > 0 && (
                      <>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span>{totalCounts.videos} {totalCounts.videos === 1 ? 'vídeo' : 'vídeos'}</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span>{driveFolders.length} {driveFolders.length === 1 ? 'pasta' : 'pastas'}</span>
                  </>
                )}
              </div>

              {totalCounts.total > 0 && (
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {activeAlbumPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openFolder(ALL_ALBUM_MEDIA_ID, 'photo')}
                      className={`h-11 px-6 rounded-xl text-zinc-950 text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        isSoftYellowAlbum
                          ? 'bg-[#fde68a] hover:bg-[#fef08a]'
                          : 'bg-amber-400 hover:bg-amber-300'
                      }`}
                    >
                      <Images className="w-4 h-4" />
                      <span>Ver todas as fotos</span>
                    </button>
                  )}
                  {activeAlbumVideos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openFolder(ALL_ALBUM_MEDIA_ID, 'video')}
                      className={`h-11 px-5 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        isSoftYellowAlbum
                          ? 'bg-[#17150e] hover:bg-[#201d12] border-[#fef08a]/25 text-[#fef08a]'
                          : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-800 text-zinc-200'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Ver vídeos</span>
                    </button>
                  )}
                </div>
              )}
            </section>

            <section
              className={`max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-12 border-t ${
                isSoftYellowAlbum ? 'border-[#fef08a]/15' : 'border-zinc-800/70'
              }`}
            >
              {driveFolders.length === 0 ? (
                <div
                  className={`rounded-2xl border p-10 sm:p-14 text-center space-y-3 ${
                    isSoftYellowAlbum
                      ? 'bg-[#12110d] border-[#fef08a]/20'
                      : 'bg-[#111114] border-zinc-800/80'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
                      isSoftYellowAlbum
                        ? 'bg-[#fef08a]/15 text-[#fef08a]'
                        : 'bg-amber-400/15 text-amber-400'
                    }`}
                  >
                    <Images className="w-6 h-6" />
                  </div>
                  <h2 className="text-lg font-bold text-white">
                    Álbum pronto para receber fotos
                  </h2>
                  <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                    As fotos e vídeos deste culto serão disponibilizados aqui em breve.
                  </p>
                </div>
              ) : activeAlbumLoading && totalCounts.total === 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  <div className="aspect-[4/3] rounded-2xl bg-[#12110d] border border-[#fef08a]/15 animate-pulse" />
                  <div className="aspect-[4/3] rounded-2xl bg-[#12110d] border border-[#fef08a]/15 animate-pulse" />
                  <div className="aspect-[4/3] rounded-2xl bg-[#12110d] border border-[#fef08a]/15 animate-pulse" />
                </div>
              ) : activeAlbumError && totalCounts.total === 0 ? (
                <div className="rounded-2xl bg-[#12110d] border border-[#fef08a]/25 p-10 sm:p-14 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#fef08a]/15 text-[#fef08a] flex items-center justify-center mx-auto">
                    <Images className="w-6 h-6" />
                  </div>
                  <h2 className="text-lg font-bold text-white">
                    Aguardando liberação pública das fotos
                  </h2>
                  <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                    Este álbum já está configurado, mas a pasta ainda precisa estar compartilhada como
                    visualização pública (&ldquo;Qualquer pessoa com o link&rdquo;).
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDriveErrorsByFolder({});
                      setDriveMediaByFolder((prev) => {
                        const next = { ...prev };
                        for (const f of driveFolders) delete next[f.folderId];
                        return next;
                      });
                    }}
                    className="mt-2 h-10 px-5 rounded-xl bg-[#fde68a] hover:bg-[#fef08a] text-zinc-950 text-xs font-bold cursor-pointer transition-colors"
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : totalCounts.total === 0 ? (
                <div
                  className={`rounded-2xl border p-10 sm:p-14 text-center space-y-3 ${
                    isSoftYellowAlbum
                      ? 'bg-[#12110d] border-[#fef08a]/20'
                      : 'bg-[#111114] border-zinc-800/80'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
                      isSoftYellowAlbum
                        ? 'bg-[#fef08a]/15 text-[#fef08a]'
                        : 'bg-amber-400/15 text-amber-400'
                    }`}
                  >
                    <Images className="w-6 h-6" />
                  </div>
                  <h2 className="text-lg font-bold text-white">
                    Nenhuma foto ou vídeo ainda
                  </h2>
                  <p className="text-sm text-zinc-400 max-w-md mx-auto leading-relaxed">
                    Assim que os arquivos forem enviados para a pasta do culto, eles aparecerão aqui separados em Fotos e Vídeos.
                  </p>
                </div>
              ) : (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {driveFolders.map((folder) => {
                      const items = driveMediaByFolder[folder.folderId];
                      const isVideoFolder =
                        folder.name.toLowerCase().includes('vídeo') ||
                        folder.name.toLowerCase().includes('video');
                      const coverSrc = items?.[0]?.thumbnailDataUrl || '';

                      return (
                        <button
                          key={folder.folderId}
                          type="button"
                          onClick={() => openFolder(folder.folderId)}
                          className={`group text-left rounded-2xl overflow-hidden border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 ${
                            isSoftYellowAlbum
                              ? 'bg-[#12110d] border-[#fef08a]/20 hover:border-[#fef08a]/55 focus-visible:ring-[#fef08a]'
                              : 'bg-[#111114] border-zinc-800/80 hover:border-amber-400/50 focus-visible:ring-amber-400'
                          }`}
                        >
                          <div className="relative aspect-[4/3] w-full bg-zinc-900 overflow-hidden">
                            {coverSrc ? (
                              <img
                                src={coverSrc}
                                alt={folder.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 text-zinc-500">
                                {isVideoFolder ? (
                                  <Video className="w-10 h-10" />
                                ) : (
                                  <Images className="w-10 h-10" />
                                )}
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                            {isVideoFolder && (
                              <span
                                className={`absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 backdrop-blur-sm border border-white/15 flex items-center justify-center ${
                                  isSoftYellowAlbum ? 'text-[#fef08a]' : 'text-amber-400'
                                }`}
                              >
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </span>
                            )}
                          </div>

                          <div className="p-5 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <h3
                                className={`text-base font-bold text-white truncate transition-colors ${
                                  isSoftYellowAlbum
                                    ? 'group-hover:text-[#fef08a]'
                                    : 'group-hover:text-amber-300'
                                }`}
                              >
                                {folder.name}
                              </h3>
                              <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                                {formatFolderCount(items, isVideoFolder)}
                              </p>
                            </div>
                            <span
                              className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                                isSoftYellowAlbum
                                  ? 'bg-[#1a1810] border-[#fef08a]/25 text-[#fef08a] group-hover:bg-[#fde68a] group-hover:border-[#fde68a] group-hover:text-zinc-950'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-300 group-hover:bg-amber-400 group-hover:border-amber-400 group-hover:text-zinc-950'
                              }`}
                            >
                              <ChevronRight className="w-4 h-4" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          </main>

          <footer className="border-t border-zinc-800/70 py-8 px-5 sm:px-8">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
              <span>PTB MÍDIA · Ministério de Mídia do Petrópolis B</span>
              <span>IEADAM Petrópolis B</span>
            </div>
          </footer>
        </>
      ) : !activeFolderId ? (
        <>
          {/* Clean 3-Zone Top Navigation Bar */}
          <header className="sticky top-0 z-30 bg-[#070709]/85 backdrop-blur-md border-b border-zinc-800/70">
            <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 flex items-center justify-between gap-8">
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
                style={{ fontFamily: "'Outfit', sans-serif" }}
              >
                PTB MÍDIA
              </button>

              <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
                <button
                  type="button"
                  onClick={() =>
                    folderSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Álbum
                </button>
                <button
                  type="button"
                  onClick={() =>
                    youtubeSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Apresentações
                </button>
              </nav>

              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const first = driveFolders[0];
                    if (first) openFolder(first.folderId);
                  }}
                  className="py-2 px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ver fotos
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1">
            {/* Editorial Split Hero */}
            <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-12 sm:pt-16 sm:pb-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                {/* Left: Title, Subtitle, Actions */}
                <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                  <div className="space-y-4">
                    <h1
                      className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.08]"
                      style={{
                        fontFamily: "'Outfit', sans-serif",
                        textWrap: 'balance',
                      }}
                    >
                      {activeAlbum.title}
                    </h1>
                    <p className="text-base sm:text-lg text-zinc-300 leading-relaxed max-w-xl">
                      {activeAlbum.subtitle || 'Fotos Oficiais do Ministério de Mídia do Petrópolis B'}
                    </p>
                  </div>

                  {/* Clean unboxed metadata row */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-zinc-400 tabular-nums font-mono">
                    <span>
                      {totalCounts.photos > 0 ? `${totalCounts.photos} fotos` : '433 fotos'}
                    </span>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span>
                      {totalCounts.videos > 0 ? `${totalCounts.videos} vídeos` : '78 vídeos'}
                    </span>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span>{driveFolders.length} pastas</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        folderSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="h-11 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Abrir álbum oficial</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        youtubeSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="h-11 px-5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current text-amber-400" />
                      <span>Apresentações</span>
                    </button>
                  </div>
                </div>

                {/* Right: Real Photography Preview Bento */}
                <div className="lg:col-span-6 grid grid-cols-2 gap-3 min-h-[260px] sm:min-h-[360px]">
                  <button
                    type="button"
                    onClick={() => {
                      const first = driveFolders[0];
                      if (first) openFolder(first.folderId);
                    }}
                    className="group relative col-span-1 row-span-2 rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800/80 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <img
                      src={heroCover1}
                      alt="Fotos Gerais"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <span className="absolute bottom-3 left-3 text-xs font-semibold text-white">
                      Fotos Gerais
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const fam = driveFolders.find((f) =>
                        f.name.toLowerCase().includes('fam')
                      );
                      if (fam) openFolder(fam.folderId);
                    }}
                    className="group relative rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800/80 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <img
                      src={heroCover2}
                      alt="Fotos das famílias"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <span className="absolute bottom-3 left-3 text-xs font-semibold text-white">
                      Famílias
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const vids = driveFolders.find((f) =>
                        f.name.toLowerCase().includes('vídeo') ||
                        f.name.toLowerCase().includes('video')
                      );
                      if (vids) openFolder(vids.folderId);
                    }}
                    className="group relative rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800/80 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <img
                      src={heroCover3}
                      alt="Momentos do evento"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <span className="absolute bottom-3 left-3 text-xs font-semibold text-white inline-flex items-center gap-1.5">
                      <Play className="w-3 h-3 fill-current text-amber-400" />
                      <span>Vídeos</span>
                    </span>
                  </button>
                </div>
              </div>
            </section>

            {/* Official Album Section — 3 Folders Only */}
            <section
              ref={folderSectionRef}
              id="album"
              className="max-w-6xl mx-auto px-5 sm:px-8 py-12 sm:py-16 border-t border-zinc-800/70"
            >
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-8">
                <div className="space-y-1">
                  <h2
                    className="text-2xl sm:text-3xl font-bold tracking-tight text-white"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    Pastas do álbum oficial
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Escolha uma pasta para visualizar em tela cheia e baixar em qualidade original.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {driveFolders.map((folder) => {
                  const items = driveMediaByFolder[folder.folderId];
                  const defaultCover = DEFAULT_FOLDER_COVERS[folder.folderId];
                  const isVideoFolder =
                    folder.name.toLowerCase().includes('vídeo') ||
                    folder.name.toLowerCase().includes('video') ||
                    Boolean(defaultCover?.isVideo);
                  const coverSrc =
                    items?.[0]?.thumbnailDataUrl || defaultCover?.primary || '';

                  return (
                    <button
                      key={folder.folderId}
                      type="button"
                      onClick={() => openFolder(folder.folderId)}
                      className="group text-left bg-[#111114] border border-zinc-800/80 hover:border-amber-400/50 rounded-2xl overflow-hidden transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <div className="relative aspect-[4/3] w-full bg-zinc-900 overflow-hidden">
                        {coverSrc ? (
                          <img
                            src={coverSrc}
                            alt={folder.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-950 text-zinc-500">
                            {isVideoFolder ? (
                              <Video className="w-10 h-10" />
                            ) : (
                              <Images className="w-10 h-10" />
                            )}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                        {isVideoFolder && (
                          <span className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/65 backdrop-blur-sm border border-white/15 text-amber-400 flex items-center justify-center">
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          </span>
                        )}
                      </div>

                      <div className="p-5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-white truncate group-hover:text-amber-300 transition-colors">
                            {folder.name}
                          </h3>
                          <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                            {formatFolderCount(items, isVideoFolder)}
                          </p>
                        </div>
                        <span className="w-9 h-9 rounded-full bg-zinc-900 border border-zinc-800 group-hover:bg-amber-400 group-hover:border-amber-400 group-hover:text-zinc-950 text-zinc-300 flex items-center justify-center transition-colors shrink-0">
                          <ChevronRight className="w-4 h-4" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Outros álbuns publicados (ex: CULTO DA FAMÍLIA 27/12) */}
            {otherAlbums.length > 0 && (
              <section className="max-w-6xl mx-auto px-5 sm:px-8 py-12 sm:py-16 border-t border-zinc-800/70">
                <div className="space-y-1 mb-6">
                  <h2
                    className="text-2xl sm:text-3xl font-bold tracking-tight text-white"
                    style={{ fontFamily: "'Outfit', sans-serif" }}
                  >
                    Outros álbuns
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Acesse outros eventos e cultos registrados pela equipe de mídia.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {otherAlbums.map((alb) => {
                    const isSoftYellow = alb.themeColor === 'soft-yellow';
                    return (
                      <button
                        key={alb.slug}
                        type="button"
                        onClick={() => switchAlbum(alb.slug)}
                        className={`group text-left border rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                          isSoftYellow
                            ? 'bg-[#12110d] border-[#fef08a]/25 hover:border-[#fef08a]/60'
                            : 'bg-[#111114] border-zinc-800/80 hover:border-amber-400/50'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <h3
                            className={`text-base font-bold text-white truncate transition-colors ${
                              isSoftYellow
                                ? 'group-hover:text-[#fef08a]'
                                : 'group-hover:text-amber-300'
                            }`}
                          >
                            {alb.title}
                          </h3>
                          {alb.responsible && (
                            <p className="text-xs text-[#fef08a]/85 truncate">
                              Resp.: {alb.responsible}
                            </p>
                          )}
                          <p className="text-xs text-zinc-400 line-clamp-2">
                            {alb.driveFolders.length > 0
                              ? `${alb.driveFolders.length} ${alb.driveFolders.length === 1 ? 'pasta disponível' : 'pastas disponíveis'}`
                              : 'Em breve · aguardando fotos'}
                          </p>
                        </div>
                        <span
                          className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                            isSoftYellow
                              ? 'bg-[#1a1810] border-[#fef08a]/25 text-[#fef08a] group-hover:bg-[#fde68a] group-hover:border-[#fde68a] group-hover:text-zinc-950'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 group-hover:bg-amber-400 group-hover:border-amber-400 group-hover:text-zinc-950'
                          }`}
                        >
                          <ChevronRight className="w-4 h-4" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* YouTube Presentations Section */}
            <section
              ref={youtubeSectionRef}
              id="apresentacoes"
              className="max-w-6xl mx-auto px-5 sm:px-8 py-12 sm:py-16 border-t border-zinc-800/70"
            >
              <div className="space-y-1.5 mb-8">
                <h2
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-white"
                  style={{
                    fontFamily: "'Outfit', sans-serif",
                    textWrap: 'balance',
                  }}
                >
                  Assista completo nossas apresentações
                </h2>
                <p className="text-sm text-zinc-400">
                  Dê o play para assistir aqui mesmo ou abra diretamente no YouTube.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {YOUTUBE_PRESENTATIONS.map((video) => {
                  const isPlaying = playingYoutubeId === video.id;
                  return (
                    <article
                      key={video.id}
                      className="bg-[#111114] border border-zinc-800/80 rounded-2xl overflow-hidden flex flex-col"
                    >
                      <div className="relative aspect-video w-full bg-black overflow-hidden">
                        {isPlaying ? (
                          <iframe
                            src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
                            title={video.title}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                            className="w-full h-full border-0"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPlayingYoutubeId(video.id)}
                            aria-label={`Assistir ${video.title}`}
                            className="group relative w-full h-full block cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                          >
                            <img
                              src={video.thumbnailUrl}
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (img.src !== video.fallbackThumbUrl) {
                                  img.src = video.fallbackThumbUrl;
                                }
                              }}
                              alt={video.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                              <span className="w-16 h-16 rounded-full bg-amber-400 group-hover:bg-amber-300 text-zinc-950 flex items-center justify-center shadow-2xl transition-transform duration-200 group-hover:scale-105">
                                <Play className="w-7 h-7 fill-current ml-1" />
                              </span>
                            </div>
                          </button>
                        )}
                      </div>

                      <div className="p-5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <h3 className="text-base font-bold text-white leading-snug">
                            {video.title}
                          </h3>
                          <p className="text-xs text-zinc-400 mt-1">
                            {video.subtitle} · YouTube
                          </p>
                        </div>

                        <a
                          href={video.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-3.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors"
                        >
                          <span>YouTube</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </main>

          <footer className="border-t border-zinc-800/70 py-8 px-5 sm:px-8">
            <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
              <span>PTB MÍDIA · Ministério de Mídia do Petrópolis B</span>
              <span>IEADAM Petrópolis B</span>
            </div>
          </footer>
        </>
      ) : (
        /* =========================================================
           MODE 2: VISUALIZADOR DA PASTA (PHOTO APP STYLE)
           ========================================================= */
        <>
          <header
            className={`sticky top-0 z-30 backdrop-blur-md border-b ${
              isSoftYellowAlbum
                ? 'bg-[#0d0c09]/92 border-[#fef08a]/20'
                : 'bg-[#070709]/92 border-zinc-800/80'
            }`}
          >
            <div className="max-w-[1600px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={goHome}
                  aria-label="Voltar para a tela inicial do álbum"
                  className="h-9 px-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">Início</span>
                </button>
                <div className="min-w-0">
                  <h1 className="text-sm font-bold text-white truncate">
                    {activeFolderId === ALL_ALBUM_MEDIA_ID
                      ? mediaTypeFilter === 'photo'
                        ? 'Fotos'
                        : mediaTypeFilter === 'video'
                        ? 'Vídeos'
                        : activeAlbum.title
                      : activeFolder?.name || activeAlbum.title}
                  </h1>
                  <p className="text-[11px] text-zinc-400 leading-none mt-0.5 tabular-nums font-mono truncate">
                    {driveLoadingFolderId === activeFolderId && activeSourcePhotos.length === 0
                      ? 'Carregando...'
                      : formatFolderCount(
                          displayedPhotos,
                          mediaTypeFilter === 'video' ||
                            activeFolder?.name.toLowerCase().includes('vídeo')
                        )}
                    {activeAlbum.responsible ? ` · Resp.: ${activeAlbum.responsible}` : ''}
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
                  aria-label="Buscar"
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
                    className={`h-9 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      selectionMode
                        ? 'bg-amber-400 text-zinc-950'
                        : 'bg-zinc-900 border border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                    }`}
                  >
                    {selectionMode ? 'Cancelar' : 'Selecionar'}
                  </button>
                )}
              </div>
            </div>

            {searchOpen && (
              <div className="max-w-[1600px] mx-auto px-3 sm:px-6 pb-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por nome do arquivo..."
                    className="w-full h-9 pl-9 pr-8 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpar busca"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </header>

          {/* Non-sticky clean folder tabs + view mode controls (keeps mobile sticky header compact!) */}
          <div className="max-w-[1600px] w-full mx-auto px-3 sm:px-6 pt-3 pb-2 space-y-2.5 border-b border-zinc-800/50">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {!isDefaultAlbum && (
                <>
                  {activeAlbumPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openFolder(ALL_ALBUM_MEDIA_ID, 'photo')}
                      className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                        activeFolderId === ALL_ALBUM_MEDIA_ID && mediaTypeFilter === 'photo'
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      <Images className="w-3.5 h-3.5" />
                      <span>Fotos</span>
                      <span
                        className={`font-mono tabular-nums ${
                          activeFolderId === ALL_ALBUM_MEDIA_ID && mediaTypeFilter === 'photo'
                            ? 'text-zinc-900/75'
                            : 'text-zinc-500'
                        }`}
                      >
                        {activeAlbumPhotos.length}
                      </span>
                    </button>
                  )}
                  {activeAlbumVideos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openFolder(ALL_ALBUM_MEDIA_ID, 'video')}
                      className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                        activeFolderId === ALL_ALBUM_MEDIA_ID && mediaTypeFilter === 'video'
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Vídeos</span>
                      <span
                        className={`font-mono tabular-nums ${
                          activeFolderId === ALL_ALBUM_MEDIA_ID && mediaTypeFilter === 'video'
                            ? 'text-zinc-900/75'
                            : 'text-zinc-500'
                        }`}
                      >
                        {activeAlbumVideos.length}
                      </span>
                    </button>
                  )}
                  {activeAlbumPhotos.length > 0 && activeAlbumVideos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openFolder(ALL_ALBUM_MEDIA_ID, 'all')}
                      className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                        activeFolderId === ALL_ALBUM_MEDIA_ID && mediaTypeFilter === 'all'
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      <span>Todos</span>
                      <span
                        className={`font-mono tabular-nums ${
                          activeFolderId === ALL_ALBUM_MEDIA_ID && mediaTypeFilter === 'all'
                            ? 'text-zinc-900/75'
                            : 'text-zinc-500'
                        }`}
                      >
                        {totalCounts.total}
                      </span>
                    </button>
                  )}
                </>
              )}
              {(isDefaultAlbum || driveFolders.length > 1) &&
                driveFolders.map((folder) => {
                  const active = activeFolderId === folder.folderId;
                  const list = driveMediaByFolder[folder.folderId];
                  return (
                    <button
                      key={folder.folderId}
                      type="button"
                      onClick={() => openFolder(folder.folderId)}
                      className={`h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-zinc-900 text-zinc-300 border border-zinc-800 hover:bg-zinc-800'
                      }`}
                    >
                      <span>{folder.name}</span>
                      {list && (
                        <span className={`font-mono tabular-nums ${active ? 'text-zinc-900/75' : 'text-zinc-500'}`}>
                          {list.length}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>

            <div className="flex items-center justify-between gap-3 overflow-x-auto pb-0.5">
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
                      className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-zinc-100 text-zinc-950 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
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
                    className="text-xs font-semibold text-amber-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    {selectedIds.length === displayedPhotos.length
                      ? 'Desmarcar'
                      : 'Selecionar todas'}
                  </button>
                )}

                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
                  aria-label="Ordenar arquivos"
                  className="h-8 px-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 focus:outline-none cursor-pointer"
                >
                  <option value="newest">Mais recentes</option>
                  <option value="oldest">Mais antigas</option>
                </select>
              </div>
            </div>
          </div>

          <main className="flex-1 max-w-[1600px] w-full mx-auto px-2 sm:px-6 py-4 sm:py-6 pb-28">
            {driveError ? (
              <div className="min-h-[45vh] flex flex-col items-center justify-center text-center px-6 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
                  <Images className="w-5 h-5" />
                </div>
                <h2 className="text-base font-semibold text-zinc-200">
                  Não foi possível abrir esta pasta
                </h2>
                <p className="text-xs sm:text-sm text-zinc-400 max-w-md">{driveError}</p>
                <button
                  type="button"
                  onClick={() => {
                    const targetId = activeFolderId;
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
            ) : driveLoadingFolderId === activeFolderId && activeSourcePhotos.length === 0 ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-1.5 sm:gap-3">
                {Array.from({ length: 15 }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-square rounded-lg bg-zinc-900 animate-pulse"
                  />
                ))}
              </div>
            ) : displayedPhotos.length === 0 ? (
              <div className="min-h-[45vh] flex flex-col items-center justify-center text-center px-6 space-y-2">
                <Images className="w-8 h-8 text-zinc-600" />
                <h2 className="text-base font-semibold text-zinc-300">
                  {searchQuery ? 'Nenhum arquivo encontrado' : 'Pasta vazia'}
                </h2>
                <p className="text-xs text-zinc-500">
                  {searchQuery ? 'Tente buscar por outro nome.' : 'Nenhum arquivo disponível nesta pasta.'}
                </p>
              </div>
            ) : viewMode === 'compact' ? (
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
                      <GalleryThumbImage
                        src={photo.thumbnailDataUrl}
                        alt={photo.title}
                        isVideo={isVid}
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
              <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-1.5 sm:gap-3">
                {displayedPhotos.map((photo, idx) => {
                  const selected = selectedIds.includes(photo.id);
                  const isVid = isGalleryVideoRecord(photo);
                  const dur = isVid ? formatVideoDuration(photo.durationSec) : '';
                  return (
                    <div
                      key={photo.id}
                      onClick={() => handlePhotoClick(idx, photo)}
                      className="group relative aspect-square rounded-md sm:rounded-xl bg-zinc-900 overflow-hidden cursor-pointer"
                    >
                      <GalleryThumbImage
                        src={photo.thumbnailDataUrl}
                        alt={photo.title}
                        isVideo={isVid}
                        className={`w-full h-full object-cover transition-transform duration-300 ${
                          selected ? 'scale-90 opacity-75' : 'group-hover:scale-105'
                        }`}
                      />
                      {isVid && (
                        <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-amber-300 text-[10px] font-semibold inline-flex items-center gap-1 tabular-nums">
                          <Play className="w-2.5 h-2.5 fill-current" />
                          {dur ? <span>{dur}</span> : <span>Vídeo</span>}
                        </span>
                      )}
                      {!selectionMode && (
                        <button
                          type="button"
                          onClick={(e) => void handleDownloadSingle(photo, e)}
                          aria-label={`Baixar ${photo.title}`}
                          className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/65 hover:bg-amber-400 hover:text-zinc-950 text-white flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 px-1 sm:px-0">
                {displayedPhotos.map((photo, idx) => {
                  const selected = selectedIds.includes(photo.id);
                  const isVid = isGalleryVideoRecord(photo);
                  return (
                    <article
                      key={photo.id}
                      onClick={() => handlePhotoClick(idx, photo)}
                      className="group bg-[#111114] border border-zinc-800/80 rounded-2xl overflow-hidden cursor-pointer hover:border-zinc-700 transition-colors"
                    >
                      <div className="relative aspect-[4/3] bg-zinc-900 overflow-hidden">
                        <GalleryThumbImage
                          src={
                            isVid
                              ? photo.thumbnailDataUrl
                              : photo.mediaUrl || photo.thumbnailDataUrl
                          }
                          alt={photo.title}
                          isVideo={isVid}
                          className={`w-full h-full object-cover transition-transform duration-300 ${
                            selected ? 'scale-95 opacity-75' : 'group-hover:scale-[1.03]'
                          }`}
                        />
                        {isVid && (
                          <span className="absolute bottom-3 left-3 px-2 py-1 rounded-md bg-black/75 text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5">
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
                      <div className="px-4 py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-zinc-100 truncate">
                            {photo.title}
                          </p>
                          <p className="text-[11px] text-zinc-500 truncate mt-0.5 font-mono tabular-nums">
                            {idx + 1} de {displayedPhotos.length}
                          </p>
                        </div>
                        {!selectionMode && (
                          <button
                            type="button"
                            onClick={(e) => void handleDownloadSingle(photo, e)}
                            aria-label={`Baixar ${photo.title}`}
                            className="h-8 px-3 rounded-lg bg-zinc-900 hover:bg-amber-400 hover:text-zinc-950 border border-zinc-800 text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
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
              <div className="columns-2 sm:columns-3 lg:columns-4 xl:columns-5 gap-2 sm:gap-3 space-y-2 sm:space-y-3 px-1 sm:px-0">
                {displayedPhotos.map((photo, idx) => {
                  const selected = selectedIds.includes(photo.id);
                  const isVid = isGalleryVideoRecord(photo);
                  return (
                    <div
                      key={photo.id}
                      onClick={() => handlePhotoClick(idx, photo)}
                      className="break-inside-avoid group relative rounded-xl bg-zinc-900 overflow-hidden cursor-pointer"
                    >
                      <GalleryThumbImage
                        src={photo.thumbnailDataUrl}
                        alt={photo.title}
                        isVideo={isVid}
                        fallbackClassName="aspect-[4/3]"
                        className={`w-full h-auto block transition-opacity ${
                          selected ? 'opacity-70' : 'group-hover:opacity-95'
                        }`}
                      />
                      {isVid && (
                        <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-amber-300 text-[10px] font-semibold inline-flex items-center gap-1">
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>{formatVideoDuration(photo.durationSec) || 'Vídeo'}</span>
                        </span>
                      )}
                      {!selectionMode && (
                        <button
                          type="button"
                          onClick={(e) => void handleDownloadSingle(photo, e)}
                          aria-label={`Baixar ${photo.title}`}
                          className="absolute bottom-2 right-2 w-8 h-8 rounded-full bg-black/65 hover:bg-amber-400 hover:text-zinc-950 text-white flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 transition-all cursor-pointer"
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
              <div className="bg-[#111114] border border-zinc-800/80 rounded-2xl divide-y divide-zinc-800/80 overflow-hidden mx-1 sm:mx-0">
                {displayedPhotos.map((photo, idx) => {
                  const selected = selectedIds.includes(photo.id);
                  const isVid = isGalleryVideoRecord(photo);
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
                      <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-zinc-900 shrink-0">
                        <GalleryThumbImage
                          src={photo.thumbnailDataUrl}
                          alt={photo.title}
                          isVideo={isVid}
                          className="w-full h-full object-cover"
                        />
                        {isVid && (
                          <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <Play className="w-5 h-5 text-amber-300 fill-current" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-zinc-100 truncate">
                          {photo.title}
                        </p>
                        <p className="text-xs text-zinc-500 truncate mt-0.5 font-mono tabular-nums">
                          {isVid ? 'Vídeo' : 'Foto'} · {idx + 1}/{displayedPhotos.length}
                        </p>
                      </div>
                      {!selectionMode && (
                        <button
                          type="button"
                          onClick={(e) => void handleDownloadSingle(photo, e)}
                          className="h-9 px-3 rounded-lg bg-zinc-900 hover:bg-amber-400 hover:text-zinc-950 border border-zinc-800 text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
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
        </>
      )}

      {/* Multi-Select Bottom Action Bar */}
      {selectionMode && selectedIds.length > 0 && activeFolderId && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl bg-zinc-900/95 backdrop-blur-md border border-zinc-700 shadow-2xl flex items-center gap-4">
          <span className="text-xs font-semibold text-zinc-100 whitespace-nowrap tabular-nums font-mono">
            {selectedIds.length} selecionado(s)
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
                <span>Baixar</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Photo & Video Lightbox (Fully responsive 100dvh, clean edge-to-edge, swipe navigation, NO arrow buttons) */}
      {activePhoto && lightboxIndex !== null && (
        <div
          ref={lightboxRef}
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
          className="fixed inset-0 z-50 w-full h-[100dvh] max-h-[100dvh] overflow-hidden bg-black flex flex-col select-none"
        >
          {/* Normal Top Bar (Hidden in Fullscreen mode) */}
          {!lightboxFullscreen ? (
            <div className="min-h-[3.5rem] pt-[env(safe-area-inset-top)] px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-white/10 shrink-0 bg-black/95 z-30">
              <div className="flex items-center gap-2.5 min-w-0 py-2">
                <button
                  type="button"
                  onClick={closeLightbox}
                  aria-label="Voltar ao álbum"
                  className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-semibold text-white truncate">
                    {activePhoto.title}
                  </p>
                  <p className="text-[11px] text-zinc-400 tabular-nums font-mono">
                    {lightboxIndex + 1} / {displayedPhotos.length}
                    {activeFolder ? ` · ${activeFolder.name}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 py-2">
                <button
                  type="button"
                  onClick={enterLightboxFullscreen}
                  aria-label="Visualizar em tela cheia"
                  title="Tela cheia"
                  className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadSingle(activePhoto)}
                  className="h-10 px-4 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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
          ) : (
            /* Clean Distraction-Free Fullscreen Controls: ONLY Back (top-left) & Download (top-right) */
            <>
              <button
                type="button"
                onClick={exitLightboxFullscreen}
                aria-label="Voltar"
                className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-3 sm:left-4 z-40 w-11 h-11 rounded-full bg-black/60 hover:bg-black/85 border border-white/20 text-white backdrop-blur-md flex items-center justify-center cursor-pointer transition-colors shadow-xl"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadSingle(activePhoto)}
                aria-label="Baixar"
                className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-3 sm:right-4 z-40 h-11 px-4 rounded-full bg-black/60 hover:bg-amber-400 hover:text-zinc-950 border border-white/20 text-white backdrop-blur-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xl"
              >
                {downloadingId === activePhoto.id ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>Baixar</span>
              </button>
            </>
          )}

          {/* Center Media Stage: strict min-h-0 / min-w-0 containment prevents ANY overflow on mobile or desktop */}
          <div
            className={`relative flex-1 min-h-0 min-w-0 w-full overflow-hidden flex items-center justify-center bg-black ${
              isActiveVideo ? 'touch-auto' : 'touch-none'
            }`}
            onTouchStart={isActiveVideo ? undefined : handleLightboxTouchStart}
            onTouchMove={isActiveVideo ? undefined : handleLightboxTouchMove}
            onTouchEnd={isActiveVideo ? undefined : handleLightboxTouchEnd}
            onTouchCancel={isActiveVideo ? undefined : handleLightboxTouchEnd}
          >
            {isActiveVideo ? (
              /* Dedicated Native MP4 Video Stage (zero Google Drive iframe, 100% responsive & original quality) */
              <div
                className={`relative w-full h-full min-h-0 min-w-0 flex items-center justify-center overflow-hidden ${
                  lightboxFullscreen
                    ? 'pt-[calc(env(safe-area-inset-top)+4rem)] pb-[max(0.75rem,env(safe-area-inset-bottom))] px-0 sm:px-4'
                    : 'p-2 sm:p-4'
                }`}
              >
                <NativeDriveVideoPlayer
                  key={activePhoto.id}
                  mediaUrl={activePhoto.mediaUrl || highResCache[activePhoto.id] || ''}
                  poster={activePhoto.thumbnailDataUrl}
                  title={activePhoto.title}
                  filename={
                    activePhoto.filename ||
                    `${sanitizeDownloadBase(activePhoto.title, activePhoto.id)}.mp4`
                  }
                  driveFileId={extractDriveFileIdFromRecordId(activePhoto.id)}
                  fullscreen={lightboxFullscreen}
                  cachedBlobUrl={videoBlobCacheRef.current.get(activePhoto.id) || null}
                  onVideoReady={handleActiveVideoReady}
                  onDownload={handleActiveVideoDownload}
                />
              </div>
            ) : (
              /* Sliding 3-panel carousel track for photos */
              <div
                className="relative w-full h-full min-h-0 min-w-0 flex items-center justify-center"
                style={{
                  transform: `translate3d(${dragX}px, 0, 0)`,
                  transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {/* Previous slide peek (visible while dragging right) */}
                {prevLightboxPhoto && (
                  <div
                    className="absolute inset-0 min-h-0 min-w-0 flex items-center justify-center px-1 sm:px-6 pointer-events-none"
                    style={{ transform: 'translate3d(-100%, 0, 0)' }}
                  >
                    <GalleryThumbImage
                      src={
                        highResCache[prevLightboxPhoto.id] ||
                        (isGalleryVideoRecord(prevLightboxPhoto)
                          ? prevLightboxPhoto.thumbnailDataUrl
                          : prevLightboxPhoto.mediaUrl || prevLightboxPhoto.thumbnailDataUrl)
                      }
                      alt=""
                      eager
                      isVideo={isGalleryVideoRecord(prevLightboxPhoto)}
                      className="max-w-full max-h-full w-auto h-auto object-contain"
                    />
                  </div>
                )}

                {/* Active center photo slide */}
                <div
                  className={`w-full h-full min-h-0 min-w-0 flex items-center justify-center ${
                    lightboxFullscreen ? 'p-0' : 'px-1 sm:px-6 py-2'
                  }`}
                >
                  {activeSrc && (
                    <img
                      key={activePhoto.id}
                      src={activeSrc}
                      alt={activePhoto.title}
                      draggable={false}
                      referrerPolicy="no-referrer"
                      style={{
                        transform:
                          pinchScale > 1
                            ? `translate3d(${panOffset.x}px, ${panOffset.y}px, 0) scale(${pinchScale})`
                            : undefined,
                        transition: isGestureActive
                          ? 'none'
                          : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                        transformOrigin: 'center center',
                      }}
                      className="max-w-full max-h-full w-auto h-auto object-contain pointer-events-auto"
                    />
                  )}
                </div>

                {/* Next slide peek (visible while dragging left) */}
                {nextLightboxPhoto && (
                  <div
                    className="absolute inset-0 min-h-0 min-w-0 flex items-center justify-center px-1 sm:px-6 pointer-events-none"
                    style={{ transform: 'translate3d(100%, 0, 0)' }}
                  >
                    <GalleryThumbImage
                      src={
                        highResCache[nextLightboxPhoto.id] ||
                        (isGalleryVideoRecord(nextLightboxPhoto)
                          ? nextLightboxPhoto.thumbnailDataUrl
                          : nextLightboxPhoto.mediaUrl || nextLightboxPhoto.thumbnailDataUrl)
                      }
                      alt=""
                      eager
                      isVideo={isGalleryVideoRecord(nextLightboxPhoto)}
                      className="max-w-full max-h-full w-auto h-auto object-contain"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Subtle swipe hint shown only on photos after staying > 1 minute */}
            {!isActiveVideo && showSwipeHint && displayedPhotos.length > 1 && (
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-zinc-900/85 border border-white/15 backdrop-blur-md text-zinc-100 text-xs font-medium inline-flex items-center gap-2 shadow-xl whitespace-nowrap"
              >
                <MoveHorizontal className="w-4 h-4 text-amber-400 animate-pulse" />
                <span>Arraste para o lado para ver mais</span>
              </div>
            )}
          </div>

          {/* Bottom Thumbnail Filmstrip (Hidden in Fullscreen mode) */}
          {!lightboxFullscreen && displayedPhotos.length > 1 && (
            <div className="shrink-0 min-w-0 w-full border-t border-white/10 bg-black/95 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-2 sm:px-4 z-30">
              <div
                ref={filmstripRef}
                className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar max-w-full px-1 py-0.5"
              >
                {displayedPhotos.map((thumb, idx) => {
                  const isActive = idx === lightboxIndex;
                  const isVidThumb = isGalleryVideoRecord(thumb);
                  return (
                    <button
                      key={thumb.id}
                      ref={isActive ? activeThumbRef : null}
                      type="button"
                      onClick={() => {
                        dismissSwipeHint();
                        resetTransform();
                        setLightboxIndex(idx);
                      }}
                      aria-label={`Ver ${thumb.title}`}
                      className={`relative shrink-0 rounded-lg overflow-hidden cursor-pointer transition-all ${
                        isActive
                          ? 'w-12 h-12 sm:w-14 sm:h-14 ring-2 ring-amber-400 opacity-100'
                          : 'w-10 h-10 sm:w-11 sm:h-11 opacity-45 hover:opacity-85'
                      }`}
                    >
                      <GalleryThumbImage
                        src={thumb.thumbnailDataUrl}
                        alt=""
                        isVideo={isVidThumb}
                        className="w-full h-full object-cover"
                      />
                      {isVidThumb && (
                        <span className="absolute inset-0 bg-black/30 flex items-center justify-center pointer-events-none">
                          <Play className="w-3 h-3 text-amber-300 fill-current drop-shadow" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* iPhone Save-to-Photos Step Modal */}
      {iosReadyFiles && iosReadyFiles.length > 0 && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIosReadyFiles(null)}
        >
          <div
            className="w-full max-w-sm bg-zinc-900 border border-zinc-700 rounded-2xl p-5 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-white">
              {iosReadyFiles.length === 1
                ? iosReadyFiles[0].type.startsWith('video/')
                  ? 'Salvar vídeo no app Fotos'
                  : 'Salvar foto no app Fotos'
                : `Salvar ${iosReadyFiles.length} arquivos no app Fotos`}
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Toque em <strong>Salvar em Fotos</strong> e escolha{' '}
              <strong>
                {iosReadyFiles.length === 1 && iosReadyFiles[0].type.startsWith('video/')
                  ? '"Salvar Vídeo"'
                  : '"Salvar Imagem"'}
              </strong>{' '}
              no menu do iPhone (assim vai direto para a galeria, sem ir para Arquivos).
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIosReadyFiles(null)}
                className="flex-1 h-11 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmIosReadyFiles()}
                className="flex-1 h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold cursor-pointer"
              >
                Salvar em Fotos
              </button>
            </div>
          </div>
        </div>
      )}

      {/* iPhone Video Save Guidance Modal (for cross-origin Drive videos on static host) */}
      {iosVideoFallback && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIosVideoFallback(null)}
        >
          <div
            className="w-full max-w-sm bg-zinc-900 border border-zinc-700 rounded-2xl p-5 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-bold text-white">Salvar vídeo no iPhone</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Toque em <strong>Abrir vídeo</strong>. No Safari, quando abrir ou baixar, toque no ícone de{' '}
              <strong>Compartilhar</strong> e depois em <strong>&quot;Salvar Vídeo&quot;</strong> para enviar direto para o app Fotos.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIosVideoFallback(null)}
                className="flex-1 h-11 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
              >
                Fechar
              </button>
              <a
                href={iosVideoFallback.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setIosVideoFallback(null)}
                className="flex-1 h-11 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Abrir vídeo</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* iPhone Long-Press Fallback */}
      {iosHoldFallback && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setIosHoldFallback(null)}
        >
          <div
            className="w-full max-w-sm bg-zinc-900 border border-zinc-700 rounded-2xl p-4 space-y-3 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs text-zinc-200 font-medium">
              Segure o dedo sobre a imagem e toque em{' '}
              <strong>&quot;Salvar em Fotos&quot;</strong>.
            </p>
            <img
              src={iosHoldFallback}
              alt="Foto para salvar"
              referrerPolicy="no-referrer"
              className="w-full max-h-[60vh] object-contain rounded-lg bg-black"
            />
            <button
              type="button"
              onClick={() => setIosHoldFallback(null)}
              className="w-full h-10 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
