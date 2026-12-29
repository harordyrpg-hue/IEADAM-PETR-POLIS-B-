import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Images,
  LayoutGrid,
  List,
  Pencil,
  Play,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext.js';
import { ConfraGalleryPhoto, User } from '../../types.js';
import { api } from '../../services/api.js';
import { buildPublicUrl, copyTextSafely } from '../../utils/publicUrl.js';
import {
  cleanMediaTitle,
  formatVideoDuration,
  isGalleryImageFile,
  isGalleryVideoFile,
  isGalleryVideoRecord,
  prepareGalleryMedia,
} from '../../utils/galleryImageUtils.js';
import {
  DEFAULT_ALBUM_SLUG,
  GalleryDriveFolder,
  PublicGalleryAlbum,
  STATIC_PUBLIC_GALLERY_ALBUMS,
  buildAlbumPublicPath,
  buildDriveOpenUrl,
  extractGoogleDriveFolderId,
  fetchDriveFolderMedia,
  formatAlbumDatePtBr,
  getCachedPublicGalleryAlbums,
  loadPublicGalleryAlbums,
  resolveAlbumEventDate,
  savePublicGalleryAlbums,
  slugifyAlbumTitle,
  subscribePublicGalleryAlbums,
} from '../../utils/driveFolderUtils.js';
import { FolderPlus, Plus } from 'lucide-react';
import { HubHeader, HubMenuRow } from '../ui/HubMenuRow.js';
import { getDefaultTabForUser } from '../../utils/accessControl.js';

interface QueuedGalleryUploadItem {
  id: string;
  file: File;
  mediaType: 'photo' | 'video';
  previewUrl: string;
  title: string;
  status: 'pending' | 'processing' | 'done' | 'error';
  progress?: number;
  errorMessage?: string;
}

const UPLOAD_CONCURRENCY = 2;

export const ConfraPhotoAdminPanel: React.FC = () => {
  const { notify, requestConfirm, user, setActiveTab } = useApp();

  const [activeSection, setActiveSection] = useState<'menu' | 'upload' | 'drive'>('menu');
  const [galleryPhotos, setGalleryPhotos] = useState<ConfraGalleryPhoto[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [galleryUploadPhotographer, setGalleryUploadPhotographer] =
    useState('PTB Mídia');
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [galleryUploadProgress, setGalleryUploadProgress] = useState<{
    current: number;
    total: number;
    failed: number;
  } | null>(null);
  const [quotaFallbackActive, setQuotaFallbackActive] = useState(false);
  const [gallerySearch, setGallerySearch] = useState('');
  const [adminViewMode, setAdminViewMode] = useState<'grid' | 'list'>('grid');
  const [clearingAll, setClearingAll] = useState(false);

  const [queuedGalleryFiles, setQueuedGalleryFiles] = useState<QueuedGalleryUploadItem[]>([]);
  const queuedGalleryRef = useRef<QueuedGalleryUploadItem[]>([]);
  queuedGalleryRef.current = queuedGalleryFiles;
  const [isDragOverGallery, setIsDragOverGallery] = useState(false);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [qrModal, setQrModal] = useState<{
    url: string;
    dataUrl: string;
  } | null>(null);

  const [albums, setAlbums] = useState<PublicGalleryAlbum[]>(getCachedPublicGalleryAlbums);
  const [selectedAlbumSlug, setSelectedAlbumSlug] = useState<string>(DEFAULT_ALBUM_SLUG);
  const [creatingAlbum, setCreatingAlbum] = useState(false);
  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumSubtitle, setNewAlbumSubtitle] = useState('');
  const [newAlbumResponsible, setNewAlbumResponsible] = useState('');
  const [newAlbumDate, setNewAlbumDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newAlbumTheme, setNewAlbumTheme] = useState<'default' | 'soft-yellow'>('default');
  const [savingAlbum, setSavingAlbum] = useState(false);
  const [editingAlbum, setEditingAlbum] = useState(false);
  const [editAlbumTitle, setEditAlbumTitle] = useState('');
  const [editAlbumSubtitle, setEditAlbumSubtitle] = useState('');
  const [editAlbumResponsible, setEditAlbumResponsible] = useState('');
  const [editAlbumDate, setEditAlbumDate] = useState('');
  const [editAlbumTheme, setEditAlbumTheme] = useState<'default' | 'soft-yellow'>('default');
  const [editAlbumOwnerUid, setEditAlbumOwnerUid] = useState<string>('');
  const [newAlbumOwnerUid, setNewAlbumOwnerUid] = useState<string>('');
  const [registeredUsers, setRegisteredUsers] = useState<User[]>([]);

  const isSuperAdmin = user?.role === 'super_admin';

  const [driveFolderName, setDriveFolderName] = useState('');
  const [driveFolderLink, setDriveFolderLink] = useState('');
  const [savingDriveFolders, setSavingDriveFolders] = useState(false);
  const [driveFolderStats, setDriveFolderStats] = useState<
    Record<string, { loading?: boolean; photos?: number; videos?: number; error?: string }>
  >({});

  const activeAlbum = useMemo(
    () => albums.find((a) => a.slug === selectedAlbumSlug) || albums[0] || STATIC_PUBLIC_GALLERY_ALBUMS[0],
    [albums, selectedAlbumSlug]
  );
  const isDefaultAlbumSelected = activeAlbum.slug === DEFAULT_ALBUM_SLUG;
  const driveFolders = activeAlbum.driveFolders;

  const galleryLink = useMemo(
    () => buildPublicUrl(buildAlbumPublicPath(activeAlbum.slug)),
    [activeAlbum.slug]
  );

  const refreshDriveFolderStats = async (folderId: string, forceRefresh = false) => {
    setDriveFolderStats((prev) => ({
      ...prev,
      [folderId]: { ...prev[folderId], loading: true, error: undefined },
    }));
    try {
      const res = await fetchDriveFolderMedia(folderId, { forceRefresh });
      let photos = 0;
      let videos = 0;
      for (const item of res.items) {
        if (item.mediaType === 'video') videos++;
        else photos++;
      }
      setDriveFolderStats((prev) => ({
        ...prev,
        [folderId]: { loading: false, photos, videos },
      }));
      return { ok: true, photos, videos };
    } catch (err: any) {
      const msg = String(err?.message || 'Pasta indisponível ou privada.');
      setDriveFolderStats((prev) => ({
        ...prev,
        [folderId]: { loading: false, error: msg },
      }));
      return { ok: false, error: msg };
    }
  };

  useEffect(() => {
    setQuotaFallbackActive(api.isGalleryFirestoreQuotaBlocked());
    loadPublicGalleryAlbums()
      .then((loadedAlbums) => {
        setAlbums(loadedAlbums);
        loadedAlbums.forEach((album) => {
          album.driveFolders.forEach((f) => {
            void refreshDriveFolderStats(f.folderId, false);
          });
        });
      })
      .catch(() => {});
    const unsubAlbums = subscribePublicGalleryAlbums((updated) => {
      if (updated.length > 0) setAlbums(updated);
    });
    if (isSuperAdmin) {
      api
        .getUsers(false)
        .then((list) => setRegisteredUsers(list.filter((u) => u.status !== 'blocked')))
        .catch(() => {});
    }
    return () => {
      unsubAlbums();
      queuedGalleryRef.current.forEach((item) => {
        try {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        } catch {}
      });
    };
  }, [isSuperAdmin]);

  const handleCreateAlbum = async () => {
    const title = newAlbumTitle.trim();
    if (!title) {
      notify('Informe o nome do álbum.', 'error');
      return;
    }
    const baseSlug = slugifyAlbumTitle(title);
    let slug = baseSlug;
    let suffix = 2;
    while (albums.some((a) => a.slug === slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    const resp = newAlbumResponsible.trim().slice(0, 120);
    const assignedOwnerUid =
      isSuperAdmin && newAlbumOwnerUid
        ? newAlbumOwnerUid
        : user?.uid || null;
    const created: PublicGalleryAlbum = {
      id: slug,
      slug,
      title: title.slice(0, 120),
      subtitle: newAlbumSubtitle.trim().slice(0, 220),
      ...(resp ? { responsible: resp } : {}),
      ownerUid: assignedOwnerUid,
      createdByUid: user?.uid || null,
      ...(newAlbumDate ? { eventDate: newAlbumDate } : {}),
      themeColor: newAlbumTheme,
      createdAt: new Date().toISOString(),
      driveFolders: [],
    };
    const nextAlbums = [...albums, created];
    setSavingAlbum(true);
    try {
      const saved = await savePublicGalleryAlbums(nextAlbums);
      setAlbums(saved);
      setSelectedAlbumSlug(slug);
      setNewAlbumTitle('');
      setNewAlbumSubtitle('');
      setNewAlbumResponsible('');
      setNewAlbumOwnerUid('');
      setNewAlbumDate(new Date().toISOString().slice(0, 10));
      setNewAlbumTheme('default');
      setCreatingAlbum(false);
      notify(`Álbum "${created.title}" criado! Agora você pode adicionar as pastas do Drive.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao criar álbum.', 'error');
    } finally {
      setSavingAlbum(false);
    }
  };

  const handleStartEditAlbum = () => {
    setEditAlbumTitle(activeAlbum.title);
    setEditAlbumSubtitle(activeAlbum.subtitle || '');
    setEditAlbumResponsible(activeAlbum.responsible || '');
    setEditAlbumDate(resolveAlbumEventDate(activeAlbum));
    setEditAlbumTheme(activeAlbum.themeColor === 'soft-yellow' ? 'soft-yellow' : 'default');
    setEditAlbumOwnerUid(activeAlbum.ownerUid || '');
    setEditingAlbum(true);
  };

  const handleSaveAlbumRename = async () => {
    const title = editAlbumTitle.trim();
    if (!title) {
      notify('Informe o nome do álbum.', 'error');
      return;
    }
    const resp = editAlbumResponsible.trim().slice(0, 120);
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(editAlbumDate)
      ? editAlbumDate
      : resolveAlbumEventDate(activeAlbum);
    const nextAlbums = albums.map((a) =>
      a.slug === activeAlbum.slug
        ? {
            ...a,
            title: title.slice(0, 120),
            subtitle: editAlbumSubtitle.trim().slice(0, 220),
            responsible: resp,
            ...(isSuperAdmin ? { ownerUid: editAlbumOwnerUid || null } : {}),
            eventDate: cleanDate,
            themeColor: editAlbumTheme,
          }
        : a
    );
    setSavingAlbum(true);
    try {
      const saved = await savePublicGalleryAlbums(nextAlbums);
      setAlbums(saved);
      setEditingAlbum(false);
      notify(`Álbum "${title}" atualizado com sucesso!`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao atualizar informações do álbum.', 'error');
    } finally {
      setSavingAlbum(false);
    }
  };

  const handleAddDriveFolder = async () => {
    const folderId = extractGoogleDriveFolderId(driveFolderLink);
    if (!folderId) {
      notify('Cole um link válido de pasta do Google Drive.', 'error');
      return;
    }
    if (driveFolders.some((f) => f.folderId === folderId)) {
      notify(`Esta pasta já está cadastrada em "${activeAlbum.title}". Reescaneando fotos e vídeos...`, 'info');
      setDriveFolderLink('');
      await refreshDriveFolderStats(folderId, true);
      return;
    }
    const name =
      driveFolderName.trim() || `Pasta ${driveFolders.length + 1}`;
    const nextFolders: GalleryDriveFolder[] = [
      ...driveFolders,
      {
        id: `drv_${Date.now()}`,
        name: name.slice(0, 80),
        folderId,
        url: buildDriveOpenUrl(folderId),
        createdAt: new Date().toISOString(),
      },
    ];
    const nextAlbums = albums.map((a) =>
      a.slug === activeAlbum.slug ? { ...a, driveFolders: nextFolders } : a
    );
    setSavingDriveFolders(true);
    try {
      const saved = await savePublicGalleryAlbums(nextAlbums);
      setAlbums(saved);
      setDriveFolderName('');
      setDriveFolderLink('');
      const check = await refreshDriveFolderStats(folderId, true);
      if (check.ok) {
        notify(
          `Pasta "${name}" conectada em "${activeAlbum.title}"! (${check.photos} foto(s) e ${check.videos} vídeo(s))`,
          'success'
        );
      } else {
        notify(`Pasta salva em "${activeAlbum.title}", mas atenção: ${check.error}`, 'info');
      }
    } catch (err: any) {
      notify(err?.message || 'Erro ao salvar pasta do Drive.', 'error');
    } finally {
      setSavingDriveFolders(false);
    }
  };

  const handleRemoveDriveFolder = async (folder: GalleryDriveFolder) => {
    const nextFolders = driveFolders.filter((f) => f.folderId !== folder.folderId);
    const nextAlbums = albums.map((a) =>
      a.slug === activeAlbum.slug ? { ...a, driveFolders: nextFolders } : a
    );
    setSavingDriveFolders(true);
    try {
      const saved = await savePublicGalleryAlbums(nextAlbums);
      setAlbums(saved);
      notify(`Pasta "${folder.name}" removida de "${activeAlbum.title}".`, 'info');
    } catch (err: any) {
      notify(err?.message || 'Erro ao remover pasta do Drive.', 'error');
    } finally {
      setSavingDriveFolders(false);
    }
  };

  useEffect(() => {
    setGalleryLoading(true);
    const unsubGallery = api.subscribeConfraGalleryPhotos((list) => {
      setGalleryPhotos((prev) => {
        // Merge in any freshly uploaded items that haven't arrived in the snapshot tick yet
        const map = new Map<string, ConfraGalleryPhoto>();
        for (const item of list) map.set(item.id, item);
        const now = Date.now();
        for (const item of prev) {
          if (!map.has(item.id) && item.localOnly) {
            const age = now - new Date(item.createdAt || 0).getTime();
            if (age < 15000) {
              map.set(item.id, item);
            }
          }
        }
        return Array.from(map.values()).sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
      });
      setGalleryLoading(false);
    });
    return () => {
      unsubGallery();
    };
  }, []);

  const mediaCounts = useMemo(() => {
    let videos = 0;
    let photos = 0;
    for (const item of galleryPhotos) {
      if (isGalleryVideoRecord(item)) videos++;
      else photos++;
    }
    return { photos, videos, total: galleryPhotos.length };
  }, [galleryPhotos]);

  const filteredGalleryPhotos = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    if (!q) return galleryPhotos;
    return galleryPhotos.filter((photo) => {
      const matchTitle = (photo.title || '').toLowerCase().includes(q);
      const matchPhotog = (photo.photographer || '').toLowerCase().includes(q);
      const isVid = isGalleryVideoRecord(photo);
      const matchType =
        (q.includes('vid') && isVid) || (q.includes('fot') && !isVid);
      return matchTitle || matchPhotog || matchType;
    });
  }, [galleryPhotos, gallerySearch]);

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(galleryLink);
    if (ok) {
      setCopiedLink(true);
      notify('Link da galeria copiado!', 'success');
      window.setTimeout(() => setCopiedLink(false), 2500);
    } else {
      notify(`Link da galeria: ${galleryLink}`, 'info');
    }
  };

  const handleOpenQrModal = async () => {
    try {
      const dataUrl = await QRCode.toDataURL(galleryLink, {
        width: 480,
        margin: 2,
        color: { dark: '#09090b', light: '#ffffff' },
      });
      setQrModal({ url: galleryLink, dataUrl });
    } catch {
      notify('Não foi possível gerar o QR Code.', 'error');
    }
  };

  const enqueueGalleryFiles = (rawFiles: File[]) => {
    const validFiles = rawFiles.filter(
      (f) => isGalleryImageFile(f) || isGalleryVideoFile(f)
    );
    if (validFiles.length === 0) {
      notify('Selecione fotos (JPG, PNG, WebP) ou vídeos (MP4, MOV, WebM).', 'error');
      return;
    }

    let vidCount = 0;
    let imgCount = 0;
    const newItems: QueuedGalleryUploadItem[] = validFiles.map((file, idx) => {
      const isVideo = isGalleryVideoFile(file);
      if (isVideo) vidCount++;
      else imgCount++;
      return {
        id: `q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        mediaType: isVideo ? 'video' : 'photo',
        previewUrl: URL.createObjectURL(file),
        title: cleanMediaTitle(
          file.name,
          isVideo ? 'Vídeo PTB Mídia' : 'Foto PTB Mídia'
        ),
        status: 'pending',
        progress: 0,
      };
    });

    setQueuedGalleryFiles((prev) => [...prev, ...newItems]);
    const parts: string[] = [];
    if (imgCount > 0) parts.push(`${imgCount} foto(s)`);
    if (vidCount > 0) parts.push(`${vidCount} vídeo(s)`);
    notify(`${parts.join(' e ')} adicionado(s) à fila.`, 'info');
  };

  const handleGalleryUploadFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    enqueueGalleryFiles(files);
  };

  const handleRemoveQueuedPhoto = (id: string) => {
    setQueuedGalleryFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch {}
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleClearQueuedPhotos = () => {
    setQueuedGalleryFiles((prev) => {
      prev.forEach((item) => {
        try {
          URL.revokeObjectURL(item.previewUrl);
        } catch {}
      });
      return [];
    });
  };

  const handleUpdateQueuedPhoto = (id: string, title: string) => {
    setQueuedGalleryFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title } : item))
    );
  };

  const handlePublishQueuedPhotos = async () => {
    const pendingItems = queuedGalleryRef.current.filter(
      (item) => item.status === 'pending' || item.status === 'error'
    );
    if (pendingItems.length === 0 || galleryUploading) return;

    setGalleryUploading(true);
    let completedCount = 0;
    let uploadedCount = 0;
    let failedCount = 0;
    let anyServerFallback = false;

    setGalleryUploadProgress({
      current: 0,
      total: pendingItems.length,
      failed: 0,
    });

    const uploadSingle = async (item: QueuedGalleryUploadItem) => {
      setQueuedGalleryFiles((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: 'processing', progress: 5, errorMessage: undefined }
            : q
        )
      );

      try {
        if (!item.file || item.file.size === 0) {
          throw new Error('Arquivo vazio ou inacessível no dispositivo.');
        }
        const assets = await prepareGalleryMedia(item.file);
        const { photo, savedMode } = await api.uploadConfraGalleryPhoto({
          title: item.title.trim() || assets.title,
          moment: 'Geral',
          photographer: galleryUploadPhotographer.trim() || 'PTB Mídia',
          filename: assets.filename,
          thumbnailDataUrl: assets.thumbnailDataUrl,
          thumbnailBlob: assets.thumbnailBlob,
          fullBlob: assets.fullBlob,
          mediaType: assets.mediaType,
          mimeType: assets.mimeType,
          durationSec: assets.durationSec,
          fileSize: assets.fileSize,
          width: assets.width,
          height: assets.height,
          faces: [],
          onProgress: (percent) => {
            setQueuedGalleryFiles((prev) =>
              prev.map((q) =>
                q.id === item.id ? { ...q, progress: Math.max(10, percent) } : q
              )
            );
          },
        });

        if (savedMode === 'server') {
          anyServerFallback = true;
          setQuotaFallbackActive(true);
        }

        // Immediately display published item in the album without waiting for any snapshot delay
        setGalleryPhotos((prev) => {
          if (prev.some((p) => p.id === photo.id)) return prev;
          return [photo, ...prev];
        });

        uploadedCount++;
        setQueuedGalleryFiles((prev) => {
          const target = prev.find((q) => q.id === item.id);
          if (target) {
            try {
              URL.revokeObjectURL(target.previewUrl);
            } catch {}
          }
          return prev.filter((q) => q.id !== item.id);
        });
      } catch (fileErr: any) {
        console.error('Erro ao subir mídia:', item.file.name, fileErr);
        failedCount++;
        const reason = String(fileErr?.message || 'Erro no envio');
        setQueuedGalleryFiles((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: 'error', progress: 0, errorMessage: reason.slice(0, 280) }
              : q
          )
        );
      } finally {
        completedCount++;
        setGalleryUploadProgress({
          current: completedCount,
          total: pendingItems.length,
          failed: failedCount,
        });
      }
    };

    try {
      // Run up to UPLOAD_CONCURRENCY items in parallel for super-fast batch publishing
      const queue = [...pendingItems];
      const workers = Array.from(
        { length: Math.min(UPLOAD_CONCURRENCY, queue.length) },
        async () => {
          while (queue.length > 0) {
            const next = queue.shift();
            if (!next) break;
            await uploadSingle(next);
          }
        }
      );
      await Promise.all(workers);

      if (uploadedCount > 0 && failedCount === 0) {
        notify(
          `${uploadedCount} arquivo(s) publicado(s) na galeria!${anyServerFallback ? ' (Salvo no servidor)' : ''}`,
          'success'
        );
      } else if (uploadedCount > 0 && failedCount > 0) {
        notify(
          `${uploadedCount} publicado(s) e ${failedCount} com erro. Toque em "Tentar novamente" nos itens em vermelho.`,
          'info'
        );
      } else {
        notify('Não foi possível publicar os arquivos selecionados.', 'error');
      }
    } finally {
      setGalleryUploading(false);
      setGalleryUploadProgress(null);
    }
  };

  const handleDeleteGalleryPhoto = async (photo: ConfraGalleryPhoto) => {
    const isVid = isGalleryVideoRecord(photo);
    const ok = await requestConfirm({
      title: isVid ? 'Excluir vídeo da galeria' : 'Excluir foto da galeria',
      message: `Deseja remover "${photo.title}" da galeria pública?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;

    setGalleryPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    try {
      await api.deleteConfraGalleryPhoto(photo.id);
      notify(isVid ? 'Vídeo removido.' : 'Foto removida.', 'info');
    } catch {
      notify('Erro ao excluir item.', 'error');
    }
  };

  const handleClearAllPhotos = async () => {
    if (galleryPhotos.length === 0 || clearingAll) return;
    const ok = await requestConfirm({
      title: 'Limpar toda a galeria',
      message: `Deseja apagar todos os ${galleryPhotos.length} item(ns) publicados na Galeria PTB Mídia?`,
      confirmLabel: 'Apagar tudo',
      danger: true,
    });
    if (!ok) return;

    const ids = galleryPhotos.map((p) => p.id);
    setClearingAll(true);
    setGalleryPhotos([]);
    try {
      await api.clearAllConfraGalleryPhotos(ids);
      notify('Todos os itens foram removidos da galeria.', 'success');
    } catch {
      notify('Erro ao limpar a galeria.', 'error');
    } finally {
      setClearingAll(false);
    }
  };

  const errorCount = queuedGalleryFiles.filter((q) => q.status === 'error').length;

  const sectionTitleMap: Record<typeof activeSection, string> = {
    menu: 'Álbuns',
    upload: 'Enviar fotos',
    drive: 'Pastas do Drive',
  };

  const countLabel = `${mediaCounts.photos} ${mediaCounts.photos === 1 ? 'foto' : 'fotos'}${
    mediaCounts.videos > 0
      ? ` · ${mediaCounts.videos} ${mediaCounts.videos === 1 ? 'vídeo' : 'vídeos'}`
      : ''
  }`;

  return (
    <div className="space-y-5">
      <HubHeader
        title={sectionTitleMap[activeSection]}
        backLabel={activeSection === 'menu' ? 'Voltar para o início' : 'Voltar para Álbuns'}
        onBack={() => {
          if (activeSection === 'menu') {
            setActiveTab(getDefaultTabForUser(user));
          } else {
            setActiveSection('menu');
          }
        }}
      />

      {quotaFallbackActive && (
        <div className="p-3 rounded-xl bg-ptb-gold-soft border border-ptb-gold-border flex items-start gap-2.5 text-xs text-ptb-gold-text">
          <AlertCircle className="w-4 h-4 text-ptb-gold-text shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            O limite diário gratuito de gravações do Firestore foi atingido hoje. As fotos e vídeos
            enviados agora estão sendo salvos diretamente no servidor para aparecer imediatamente
            no álbum. A cota do Firestore renova automaticamente à meia-noite (Horário do Pacífico).
          </div>
        </div>
      )}

      {/* MENU HUB: ÁLBUNS */}
      {activeSection === 'menu' && (
        <div className="space-y-4">
          {/* Acesso único à Central de álbuns acima dos álbuns individuais */}
          <a
            href={buildPublicUrl('/?galeria=1')}
            target="_blank"
            rel="noopener noreferrer"
            className="ptb-card p-3.5 sm:px-4 flex items-center justify-between gap-3 hover:bg-ptb-surface transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl ptb-icon-gold flex items-center justify-center shrink-0">
                <Images className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-ptb-text">Central de álbuns</div>
                <div className="text-xs text-ptb-text-secondary truncate">
                  Página pública com todos os álbuns por data
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ptb-surface border border-ptb-border text-xs font-semibold text-ptb-text shrink-0 whitespace-nowrap">
              <span>Abrir</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </span>
          </a>

          {/* Seletor de álbuns (preserva o álbum oficial e permite alternar/criar novos) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-xs font-bold text-ptb-text-secondary">
                Selecione o álbum
              </span>
              <button
                type="button"
                onClick={() => setCreatingAlbum((p) => !p)}
                className="inline-flex items-center gap-1 text-xs font-bold text-ptb-gold-text hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{creatingAlbum ? 'Cancelar' : 'Novo álbum'}</span>
              </button>
            </div>

            {creatingAlbum && (
              <div className="ptb-card p-4 space-y-2.5">
                <input
                  type="text"
                  value={newAlbumTitle}
                  onChange={(e) => setNewAlbumTitle(e.target.value)}
                  disabled={savingAlbum}
                  placeholder="Nome do álbum (ex: CULTO DE JOVENS 03/01)"
                  className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
                />
                <input
                  type="text"
                  value={newAlbumSubtitle}
                  onChange={(e) => setNewAlbumSubtitle(e.target.value)}
                  disabled={savingAlbum}
                  placeholder="Descrição curta (opcional)"
                  className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newAlbumResponsible}
                    onChange={(e) => setNewAlbumResponsible(e.target.value)}
                    disabled={savingAlbum}
                    placeholder="Responsável / Autor (opcional)"
                    className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
                  />
                  <input
                    type="date"
                    value={newAlbumDate}
                    onChange={(e) => setNewAlbumDate(e.target.value)}
                    disabled={savingAlbum}
                    className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text focus:outline-none"
                  />
                </div>
                {isSuperAdmin && registeredUsers.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-ptb-text-secondary block">
                      Responsável no drive (Meus álbuns)
                    </label>
                    <select
                      value={newAlbumOwnerUid}
                      onChange={(e) => setNewAlbumOwnerUid(e.target.value)}
                      disabled={savingAlbum}
                      className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text focus:outline-none"
                    >
                      <option value="">Minha conta ({user?.name || 'Administrador'})</option>
                      {registeredUsers.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.name} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingAlbum}
                    onClick={() => setNewAlbumTheme('default')}
                    className={`flex-1 min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      newAlbumTheme === 'default'
                        ? 'bg-[#1d1f25] border-[#f5b50a] text-white'
                        : 'bg-ptb-bg border-ptb-border text-ptb-text-secondary'
                    }`}
                  >
                    Cor padrão (escuro)
                  </button>
                  <button
                    type="button"
                    disabled={savingAlbum}
                    onClick={() => setNewAlbumTheme('soft-yellow')}
                    className={`flex-1 min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      newAlbumTheme === 'soft-yellow'
                        ? 'bg-[#FEF9D8] border-[#CA8A04] text-stone-900'
                        : 'bg-ptb-bg border-ptb-border text-ptb-text-secondary'
                    }`}
                  >
                    Amarelo leve
                  </button>
                </div>
                <button
                  type="button"
                  disabled={savingAlbum || !newAlbumTitle.trim()}
                  onClick={() => void handleCreateAlbum()}
                  className="w-full min-h-[42px] rounded-xl bg-[#f5b50a] hover:bg-[#e0a500] text-[#191b20] font-bold text-xs cursor-pointer disabled:opacity-50"
                >
                  {savingAlbum ? 'Criando...' : 'Criar álbum'}
                </button>
              </div>
            )}

            <div className="flex items-stretch gap-2 overflow-x-auto pb-1">
              {albums.map((album) => {
                const isSelected = album.slug === activeAlbum.slug;
                return (
                  <button
                    key={album.slug}
                    type="button"
                    onClick={() => {
                      setSelectedAlbumSlug(album.slug);
                      setEditingAlbum(false);
                    }}
                    className={`shrink-0 px-3.5 py-2.5 rounded-[14px] border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#f5b50a] border-[#f5b50a] text-[#191b20]'
                        : 'ptb-card text-ptb-text hover:bg-ptb-surface'
                    }`}
                  >
                    <div className="text-xs font-bold whitespace-nowrap">{album.title}</div>
                    <div
                      className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                        isSelected ? 'text-[#191b20]/75' : 'text-ptb-text-secondary'
                      }`}
                    >
                      {album.driveFolders.length}{' '}
                      {album.driveFolders.length === 1 ? 'pasta' : 'pastas'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dark Highlight Card: Álbum selecionado */}
          <div className="ptb-highlight-card p-5 sm:p-6 space-y-4">
            {editingAlbum ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveAlbumRename();
                }}
                className="space-y-3"
              >
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-300 block">
                    Nome / Título do álbum
                  </label>
                  <input
                    type="text"
                    value={editAlbumTitle}
                    onChange={(e) => setEditAlbumTitle(e.target.value)}
                    disabled={savingAlbum}
                    placeholder="Nome do álbum"
                    className="w-full min-h-[40px] px-3 bg-white/10 border border-white/20 focus:border-[#f5b50a] rounded-xl text-sm font-semibold text-white placeholder:text-zinc-400 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-300 block">
                    Descrição / Subtítulo
                  </label>
                  <input
                    type="text"
                    value={editAlbumSubtitle}
                    onChange={(e) => setEditAlbumSubtitle(e.target.value)}
                    disabled={savingAlbum}
                    placeholder="Descrição curta (opcional)"
                    className="w-full min-h-[38px] px-3 bg-white/10 border border-white/20 focus:border-[#f5b50a] rounded-xl text-xs text-white placeholder:text-zinc-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300 block">
                      Autor / Responsável
                    </label>
                    <input
                      type="text"
                      value={editAlbumResponsible}
                      onChange={(e) => setEditAlbumResponsible(e.target.value)}
                      disabled={savingAlbum}
                      placeholder="Ex: Kamily Uchôa (opcional)"
                      className="w-full min-h-[38px] px-3 bg-white/10 border border-white/20 focus:border-[#f5b50a] rounded-xl text-xs text-white placeholder:text-zinc-400 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300 block">
                      Data do evento
                    </label>
                    <input
                      type="date"
                      value={editAlbumDate}
                      onChange={(e) => setEditAlbumDate(e.target.value)}
                      disabled={savingAlbum}
                      className="w-full min-h-[38px] px-3 bg-white/10 border border-white/20 focus:border-[#f5b50a] rounded-xl text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>

                    <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-zinc-300 block">
                    Cor da página do álbum
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingAlbum}
                      onClick={() => setEditAlbumTheme('default')}
                      className={`flex-1 min-h-[36px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        editAlbumTheme === 'default'
                          ? 'bg-zinc-900 border-[#f5b50a] text-white'
                          : 'bg-white/5 border-white/15 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      Padrão escuro
                    </button>
                    <button
                      type="button"
                      disabled={savingAlbum}
                      onClick={() => setEditAlbumTheme('soft-yellow')}
                      className={`flex-1 min-h-[36px] rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                        editAlbumTheme === 'soft-yellow'
                          ? 'bg-[#FEF9D8] border-[#f5b50a] text-stone-900'
                          : 'bg-white/5 border-white/15 text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      Amarelo leve
                    </button>
                  </div>
                </div>

                {isSuperAdmin && registeredUsers.length > 0 && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-zinc-300 block">
                      Responsável no drive (Meus álbuns)
                    </label>
                    <select
                      value={editAlbumOwnerUid}
                      onChange={(e) => setEditAlbumOwnerUid(e.target.value)}
                      disabled={savingAlbum}
                      className="w-full min-h-[38px] px-3 bg-zinc-900 border border-white/20 focus:border-[#f5b50a] rounded-xl text-xs text-white focus:outline-none"
                    >
                      <option value="">Sem vínculo definido</option>
                      {registeredUsers.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.name} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingAlbum || !editAlbumTitle.trim()}
                    className="flex-1 min-h-[40px] rounded-xl bg-[#f5b50a] hover:bg-[#e0a500] text-[#191b20] font-bold text-xs cursor-pointer disabled:opacity-50"
                  >
                    {savingAlbum ? 'Salvando...' : 'Salvar alterações'}
                  </button>
                  <button
                    type="button"
                    disabled={savingAlbum}
                    onClick={() => setEditingAlbum(false)}
                    className="px-4 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 font-semibold text-xs cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
                    {activeAlbum.title}
                  </h2>
                  {activeAlbum.subtitle && (
                    <p className="text-xs text-zinc-300 leading-relaxed line-clamp-2">
                      {activeAlbum.subtitle}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs pt-0.5">
                    <span className="text-zinc-300 font-mono tabular-nums">
                      {formatAlbumDatePtBr(resolveAlbumEventDate(activeAlbum))}
                    </span>
                    {activeAlbum.responsible && (
                      <>
                        <span aria-hidden="true" className="text-zinc-500">·</span>
                        <span className="text-[#fef08a]">Por {activeAlbum.responsible}</span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-zinc-500">·</span>
                    <span className="text-zinc-300">
                      {activeAlbum.themeColor === 'soft-yellow' ? 'Amarelo leve' : 'Padrão escuro'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm ptb-highlight-muted font-mono tabular-nums pt-0.5">
                    {isDefaultAlbumSelected
                      ? countLabel
                      : driveFolders.length === 0
                      ? 'Pronto para receber pastas do Google Drive'
                      : driveFolders.length === 1
                      ? '1 pasta do Drive'
                      : `${driveFolders.length} pastas do Drive`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleStartEditAlbum}
                  title="Editar título, descrição, autor, data e cor"
                  className="h-9 px-3 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Editar</span>
                </button>
              </div>
            )}

            <a
              href={galleryLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] rounded-xl bg-[#f5b50a] hover:bg-[#e0a500] text-[#191b20] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <span>Abrir álbum</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          {/* Menu Rows: All Required Album Options */}
          <div className="space-y-2.5">
            {isDefaultAlbumSelected && (
              <HubMenuRow
                icon={Upload}
                title="Enviar fotos"
                description="Fotos e vídeos"
                badge={galleryPhotos.length > 0 ? galleryPhotos.length : undefined}
                onClick={() => setActiveSection('upload')}
              />
            )}

            <HubMenuRow
              icon={FolderPlus}
              title="Pastas do Drive"
              description={
                driveFolders.length === 0
                  ? 'Adicionar links do Drive'
                  : driveFolders.length === 1
                  ? '1 pasta'
                  : `${driveFolders.length} pastas`
              }
              onClick={() => setActiveSection('drive')}
            />

            <HubMenuRow
              icon={QrCode}
              title="QR Code"
              description="Para imprimir"
              onClick={() => void handleOpenQrModal()}
            />

            <HubMenuRow
              icon={copiedLink ? Check : Copy}
              title={copiedLink ? 'Link copiado!' : 'Copiar link'}
              description="Para compartilhar"
              onClick={() => void handleCopyLink()}
            />

            {isDefaultAlbumSelected && (
              <HubMenuRow
                icon={Trash2}
                title={clearingAll ? 'Limpando álbum...' : 'Limpar álbum'}
                description={
                  galleryPhotos.length > 0
                    ? `Apagar ${galleryPhotos.length} item(ns) com confirmação`
                    : 'Álbum vazio'
                }
                tone="danger"
                disabled={galleryPhotos.length === 0 || clearingAll}
                onClick={() => void handleClearAllPhotos()}
              />
            )}
          </div>
        </div>
      )}

      {/* SUB-SCREEN: PASTAS DO GOOGLE DRIVE */}
      {activeSection === 'drive' && (
        <div className="ptb-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-[11px] font-bold text-ptb-gold-text">
                Álbum: {activeAlbum.title}
              </div>
              <h3 className="text-sm sm:text-base font-bold text-ptb-text flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Pastas do Google Drive (Direto no site · Sem cota)</span>
              </h3>
              <p className="text-xs text-ptb-text-secondary">
                Deixe cada pasta como <span className="text-ptb-text-soft font-medium">&quot;Qualquer pessoa com o link pode ver&quot;</span> e cole o link abaixo. Os visitantes veem e baixam todas as fotos e vídeos <span className="text-emerald-700 dark:text-emerald-300 font-medium">direto pelo nosso site</span>, sem abrir o aplicativo do Drive.
              </p>
            </div>
            {driveFolders.length > 0 && (
              <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-300 shrink-0">
                {driveFolders.length} pasta(s) ativa(s)
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={driveFolderName}
              onChange={(e) => setDriveFolderName(e.target.value)}
              disabled={savingDriveFolders}
              placeholder="Nome da pasta (ex: Louvor, Fotos...)"
              className="sm:col-span-4 min-h-[40px] px-3 bg-ptb-bg border border-ptb-border focus:border-emerald-400 rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
            />
            <input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              value={driveFolderLink}
              onChange={(e) => setDriveFolderLink(e.target.value)}
              disabled={savingDriveFolders}
              placeholder="Cole o link da pasta do Google Drive (ex: drive.google.com/...)"
              className="sm:col-span-6 min-h-[40px] px-3 bg-ptb-bg border border-ptb-border focus:border-emerald-400 rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
            />
            <button
              type="button"
              disabled={savingDriveFolders || !driveFolderLink.trim()}
              onClick={() => void handleAddDriveFolder()}
              className="sm:col-span-2 min-h-[40px] px-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-ptb-on-gold text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap"
            >
              {savingDriveFolders ? 'Conectando...' : 'Adicionar'}
            </button>
          </div>

          {driveFolders.length > 0 && (
            <div className="space-y-2 pt-1">
              {driveFolders.map((folder) => {
                const stat = driveFolderStats[folder.folderId];
                return (
                  <div
                    key={folder.folderId}
                    className={`p-3 bg-ptb-bg border rounded-xl flex items-center justify-between gap-3 ${
                      stat?.error ? 'border-rose-500/40' : 'border-ptb-border'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ptb-text truncate">
                        {folder.name}
                      </div>
                      <div className="text-[11px] truncate mt-0.5">
                        {stat?.loading ? (
                          <span className="text-ptb-gold-text">Lendo fotos e vídeos...</span>
                        ) : stat?.error ? (
                          <span className="text-rose-700 dark:text-rose-300">{stat.error}</span>
                        ) : stat ? (
                          <span className="text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                            {stat.photos || 0} foto(s) · {stat.videos || 0} vídeo(s) prontos no site
                          </span>
                        ) : (
                          <span className="text-ptb-text-muted font-mono">{folder.url}</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={stat?.loading}
                        onClick={() => void refreshDriveFolderStats(folder.folderId, true)}
                        title="Reescanear pasta"
                        className="h-8 px-2.5 rounded-lg bg-ptb-card hover:bg-ptb-surface border border-ptb-border text-ptb-text-soft text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${stat?.loading ? 'animate-spin' : ''}`} />
                        <span className="hidden sm:inline">Atualizar</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingDriveFolders}
                        onClick={() => void handleRemoveDriveFolder(folder)}
                        title={`Remover ${folder.name}`}
                        className="w-8 h-8 rounded-lg bg-ptb-card hover:bg-rose-500/20 text-ptb-text-secondary hover:text-rose-800 dark:hover:text-rose-300 border border-ptb-border flex items-center justify-center cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {driveFolders.some((f) => driveFolderStats[f.folderId]?.error?.includes('privada')) && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                  <div className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>Como liberar o acesso público (Sem risco de alteração):</span>
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-ptb-text-secondary leading-relaxed pl-1">
                    <li>Abra a pasta no aplicativo do Google Drive ou pelo navegador.</li>
                    <li>Toque nos <strong>3 pontinhos</strong> da pasta e escolha <strong>Compartilhar</strong>.</li>
                    <li>Em <strong>Acesso geral</strong>, mude de <em>Restrito</em> para <strong>&ldquo;Qualquer pessoa com o link&rdquo;</strong>.</li>
                    <li>Deixe a função selecionada como <strong>&ldquo;Leitor&rdquo;</strong> (assim as pessoas só veem as fotos e ninguém pode editar ou apagar seus arquivos).</li>
                    <li>Depois de salvar no Drive, toque no botão <strong>Atualizar</strong> na pasta aqui nesta tela.</li>
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SUB-SCREEN: UPLOAD & MEDIA MANAGEMENT */}
      {activeSection === 'upload' && (
        <div className="ptb-card p-4 sm:p-5 space-y-5">
        <div className="p-4 bg-ptb-bg border border-ptb-border rounded-2xl space-y-4">
          <div className="max-w-sm space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-ptb-text-secondary block">
              Crédito / Fotógrafo
            </label>
            <input
              type="text"
              value={galleryUploadPhotographer}
              onChange={(e) => setGalleryUploadPhotographer(e.target.value)}
              disabled={galleryUploading}
              placeholder="PTB Mídia"
              className="w-full min-h-[40px] px-3 bg-ptb-card border border-ptb-border-strong focus:border-ptb-gold rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
            />
          </div>

          <input
            ref={galleryFileInputRef}
            type="file"
            accept="image/*,video/*,.mp4,.mov,.webm,.m4v,.3gp"
            multiple
            onChange={handleGalleryUploadFiles}
            className="sr-only"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!galleryUploading) setIsDragOverGallery(true);
            }}
            onDragLeave={() => setIsDragOverGallery(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOverGallery(false);
              if (galleryUploading) return;
              const dropped = Array.from(e.dataTransfer?.files || []);
              if (dropped.length > 0) enqueueGalleryFiles(dropped);
            }}
            onClick={() => {
              if (!galleryUploading) galleryFileInputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !galleryUploading) {
                e.preventDefault();
                galleryFileInputRef.current?.click();
              }
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer space-y-2 ${
              isDragOverGallery
                ? 'border-ptb-gold bg-ptb-gold-soft'
                : 'border-ptb-border-strong hover:border-ptb-gold-border bg-ptb-card/50'
            }`}
          >
            <div className="flex items-center justify-center gap-2 text-ptb-gold-text">
              <Upload className="w-7 h-7" />
              <Video className="w-6 h-6 opacity-85" />
            </div>
            <div className="text-sm font-bold text-ptb-text">
              Clique para escolher fotos e vídeos ou arraste aqui
            </div>
            <p className="text-xs text-ptb-text-secondary">
              JPG, PNG, WebP, HEIC, MP4, MOV e WebM · envio rápido em lote.
            </p>
          </div>

          {queuedGalleryFiles.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-ptb-border">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-ptb-gold-text font-mono tabular-nums">
                  {queuedGalleryFiles.length} arquivo(s) na fila
                  {errorCount > 0 ? ` · ${errorCount} erro(s)` : ''}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={galleryUploading}
                    onClick={() => galleryFileInputRef.current?.click()}
                    className="px-3 min-h-[36px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border-strong text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    + Adicionar
                  </button>
                  <button
                    type="button"
                    disabled={galleryUploading}
                    onClick={handleClearQueuedPhotos}
                    className="px-3 min-h-[36px] bg-ptb-card hover:bg-ptb-surface text-ptb-text-secondary hover:text-ptb-text-soft border border-ptb-border text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    Limpar fila
                  </button>
                  <button
                    type="button"
                    disabled={galleryUploading}
                    onClick={handlePublishQueuedPhotos}
                    className="px-4 min-h-[38px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-extrabold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {errorCount > 0 && !galleryUploading ? (
                      <RefreshCw className="w-3.5 h-3.5" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {galleryUploading
                        ? 'Publicando...'
                        : errorCount === queuedGalleryFiles.length
                        ? `Tentar novamente (${queuedGalleryFiles.length})`
                        : `Publicar ${queuedGalleryFiles.length} arquivo(s)`}
                    </span>
                  </button>
                </div>
              </div>

              {galleryUploadProgress && (
                <div className="p-3 bg-ptb-card border border-ptb-gold-border rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-ptb-gold-text font-mono tabular-nums">
                    Publicando {galleryUploadProgress.current} de {galleryUploadProgress.total} arquivo(s)...
                  </div>
                  <div className="w-full sm:w-48 h-1.5 bg-ptb-surface rounded-full overflow-hidden">
                    <div
                      className="h-full bg-ptb-gold transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          (galleryUploadProgress.current / galleryUploadProgress.total) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {errorCount > 0 && (() => {
                const firstErr =
                  queuedGalleryFiles.find((q) => q.status === 'error' && q.errorMessage)
                    ?.errorMessage || 'Falha de conexão com o servidor.';
                return (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start justify-between gap-2.5 text-xs text-rose-800 dark:text-rose-200">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div className="leading-relaxed min-w-0">
                        <div className="font-semibold">
                          {errorCount} arquivo(s) não puderam ser enviados.
                        </div>
                        <div className="text-rose-700 dark:text-rose-300/90 mt-0.5 break-words font-mono text-[11px]">
                          {firstErr}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextSafely(firstErr);
                        notify(ok ? 'Erro copiado!' : firstErr, ok ? 'success' : 'info');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-800 dark:text-rose-200 text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      Copiar erro
                    </button>
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                {queuedGalleryFiles.map((item) => (
                  <div
                    key={item.id}
                    className={`bg-ptb-card border rounded-xl overflow-hidden flex flex-col ${
                      item.status === 'error'
                        ? 'border-rose-500/60'
                        : item.status === 'processing'
                        ? 'border-ptb-gold-border'
                        : 'border-ptb-border'
                    }`}
                  >
                    <div className="relative aspect-[4/3] bg-black overflow-hidden">
                      {item.mediaType === 'video' ? (
                        <video
                          src={item.previewUrl}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={item.previewUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      )}

                      {item.mediaType === 'video' && (
                        <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-ptb-gold-text text-[10px] font-semibold inline-flex items-center gap-1">
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>Vídeo</span>
                        </span>
                      )}

                      {!galleryUploading && item.status !== 'done' && (
                        <button
                          type="button"
                          onClick={() => handleRemoveQueuedPhoto(item.id)}
                          aria-label={`Remover ${item.title}`}
                          className="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {item.status === 'processing' && (
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-black/60">
                          <div
                            className="h-full bg-ptb-gold transition-all duration-200"
                            style={{ width: `${item.progress || 10}%` }}
                          />
                        </div>
                      )}
                    </div>
                    <div className="p-2 space-y-1">
                      <input
                        type="text"
                        value={item.title}
                        disabled={galleryUploading}
                        onChange={(e) => handleUpdateQueuedPhoto(item.id, e.target.value)}
                        aria-label="Título do arquivo"
                        className="w-full px-2 py-1 rounded-lg bg-ptb-bg border border-ptb-border text-[11px] text-ptb-text focus:outline-none focus:border-ptb-gold"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] text-ptb-text-muted truncate">
                          {item.errorMessage || ''}
                        </span>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            item.status === 'done'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : item.status === 'processing'
                              ? 'text-ptb-gold-text'
                              : item.status === 'error'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-ptb-text-muted'
                          }`}
                        >
                          {item.status === 'done'
                            ? 'Publicada'
                            : item.status === 'processing'
                            ? `${item.progress || 0}%`
                            : item.status === 'error'
                            ? 'Erro'
                            : 'Na fila'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Search + View mode toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ptb-bg border border-ptb-border">
            <button
              type="button"
              onClick={() => setAdminViewMode('grid')}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                adminViewMode === 'grid'
                  ? 'bg-ptb-surface text-ptb-text'
                  : 'text-ptb-text-secondary hover:text-ptb-text-soft'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grade</span>
            </button>
            <button
              type="button"
              onClick={() => setAdminViewMode('list')}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                adminViewMode === 'list'
                  ? 'bg-ptb-surface text-ptb-text'
                  : 'text-ptb-text-secondary hover:text-ptb-text-soft'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Lista</span>
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-ptb-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={gallerySearch}
              onChange={(e) => setGallerySearch(e.target.value)}
              placeholder="Buscar título, foto, vídeo..."
              className="w-full min-h-[38px] pl-9 pr-3 bg-ptb-bg border border-ptb-border focus:border-ptb-gold rounded-xl text-xs text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
            />
          </div>
        </div>

        {/* Published Photos & Videos */}
        {galleryLoading ? (
          <div className="py-12 text-center text-xs text-ptb-text-secondary">
            Carregando galeria...
          </div>
        ) : filteredGalleryPhotos.length === 0 ? (
          <div className="py-12 px-4 text-center bg-ptb-bg border border-ptb-border rounded-2xl space-y-2">
            <Images className="w-7 h-7 text-ptb-text-muted mx-auto" />
            <div className="text-sm font-semibold text-ptb-text-mid">
              {galleryPhotos.length === 0 ? 'Álbum vazio' : 'Nenhum arquivo encontrado'}
            </div>
            <p className="text-xs text-ptb-text-muted max-w-md mx-auto">
              Carregue fotos e vídeos acima para montar a GALERIA DE FOTOS PTB MÍDIA.
            </p>
          </div>
        ) : adminViewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {filteredGalleryPhotos.map((photo) => {
              const isVid = isGalleryVideoRecord(photo);
              const dur = isVid ? formatVideoDuration(photo.durationSec) : '';
              return (
                <article
                  key={photo.id}
                  className="bg-ptb-bg border border-ptb-border rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[4/3] w-full bg-ptb-card overflow-hidden">
                    <img
                      src={photo.thumbnailDataUrl}
                      alt={photo.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {isVid && (
                      <div className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/75 text-ptb-gold-text text-[10px] font-semibold inline-flex items-center gap-1 tabular-nums">
                        <Play className="w-2.5 h-2.5 fill-current" />
                        <span>{dur || 'Vídeo'}</span>
                      </div>
                    )}
                  </div>
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ptb-text truncate">
                        {photo.title}
                      </div>
                      <div className="text-[11px] text-ptb-text-muted truncate">
                        {photo.photographer || 'PTB Mídia'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteGalleryPhoto(photo)}
                      title={isVid ? 'Excluir vídeo' : 'Excluir foto'}
                      className="w-8 h-8 rounded-lg bg-ptb-card hover:bg-rose-500/20 text-ptb-text-secondary hover:text-rose-800 dark:hover:text-rose-300 border border-ptb-border flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="bg-ptb-bg border border-ptb-border rounded-2xl divide-y divide-ptb-border overflow-hidden">
            {filteredGalleryPhotos.map((photo) => {
              const isVid = isGalleryVideoRecord(photo);
              const dur = isVid ? formatVideoDuration(photo.durationSec) : '';
              return (
                <div
                  key={photo.id}
                  className="p-3 flex items-center gap-3 hover:bg-ptb-card/50 transition-colors"
                >
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-ptb-card shrink-0">
                    <img
                      src={photo.thumbnailDataUrl}
                      alt={photo.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {isVid && (
                      <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                        <Play className="w-4 h-4 text-ptb-gold-text fill-current" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-ptb-text truncate">
                      {photo.title}
                    </div>
                    <div className="text-[11px] text-ptb-text-muted truncate">
                      {isVid ? `Vídeo${dur ? ` · ${dur}` : ''}` : 'Foto'} ·{' '}
                      {photo.photographer || 'PTB Mídia'} · {photo.width}×{photo.height}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteGalleryPhoto(photo)}
                    title={isVid ? 'Excluir vídeo' : 'Excluir foto'}
                    className="w-8 h-8 rounded-lg bg-ptb-card hover:bg-rose-500/20 text-ptb-text-secondary hover:text-rose-800 dark:hover:text-rose-300 border border-ptb-border flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        </div>
      )}

      {/* QR Code Share Modal */}
      {qrModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrModal(null)}
        >
          <div
            className="w-full max-w-sm bg-ptb-card border border-ptb-border-strong rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-ptb-border">
              <h3 className="font-bold text-ptb-text text-sm flex items-center gap-2">
                <QrCode className="w-4 h-4 text-ptb-gold-text" />
                <span className="truncate">QR Code — {activeAlbum.title}</span>
              </h3>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="text-ptb-text-secondary hover:text-ptb-text-soft p-1 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="p-3 bg-white rounded-2xl inline-block">
                <img
                  src={qrModal.dataUrl}
                  alt={`QR Code — ${activeAlbum.title}`}
                  className="w-52 h-52 object-contain"
                />
              </div>
              <p className="text-xs text-ptb-text-secondary">
                Aponte a câmera para abrir a galeria, visualizar e baixar as fotos e vídeos.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await copyTextSafely(qrModal.url);
                  notify('Link copiado!', 'success');
                }}
                className="w-full min-h-[42px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-xs rounded-xl cursor-pointer"
              >
                Copiar Link da Galeria
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
