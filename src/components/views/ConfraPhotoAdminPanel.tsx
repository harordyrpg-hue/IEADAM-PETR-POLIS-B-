import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Images,
  LayoutGrid,
  List,
  QrCode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext.js';
import { ConfraGalleryPhoto } from '../../types.js';
import { api } from '../../services/api.js';
import { buildPublicUrl, copyTextSafely } from '../../utils/publicUrl.js';
import { prepareSimpleGalleryPhoto } from '../../utils/galleryImageUtils.js';

interface QueuedGalleryUploadItem {
  id: string;
  file: File;
  previewUrl: string;
  title: string;
  status: 'pending' | 'processing' | 'done' | 'error';
}

export const ConfraPhotoAdminPanel: React.FC = () => {
  const { notify, requestConfirm } = useApp();

  const [galleryPhotos, setGalleryPhotos] = useState<ConfraGalleryPhoto[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [galleryUploadPhotographer, setGalleryUploadPhotographer] =
    useState('Mídia Fire');
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [galleryUploadProgress, setGalleryUploadProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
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

  const galleryLink = useMemo(() => buildPublicUrl('/?galeria=1'), []);

  useEffect(() => {
    return () => {
      queuedGalleryRef.current.forEach((item) => {
        try {
          URL.revokeObjectURL(item.previewUrl);
        } catch {}
      });
    };
  }, []);

  useEffect(() => {
    setGalleryLoading(true);
    const unsubGallery = api.subscribeConfraGalleryPhotos((list) => {
      setGalleryPhotos(list);
      setGalleryLoading(false);
    });
    return () => {
      unsubGallery();
    };
  }, []);

  const filteredGalleryPhotos = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    if (!q) return galleryPhotos;
    return galleryPhotos.filter((photo) => {
      const matchTitle = (photo.title || '').toLowerCase().includes(q);
      const matchPhotog = (photo.photographer || '').toLowerCase().includes(q);
      return matchTitle || matchPhotog;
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
    const imageFiles = rawFiles.filter(
      (f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(f.name)
    );
    if (imageFiles.length === 0) {
      notify('Selecione arquivos de imagem válidos (JPG, PNG, WebP).', 'error');
      return;
    }

    const newItems: QueuedGalleryUploadItem[] = imageFiles.map((file, idx) => {
      const cleanName = (file.name || `foto_${Date.now()}.jpg`)
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      return {
        id: `q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        title: cleanName || 'Foto Midia Fire',
        status: 'pending',
      };
    });

    setQueuedGalleryFiles((prev) => [...prev, ...newItems]);
    notify(`${newItems.length} foto(s) adicionada(s) à fila.`, 'info');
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
    let uploadedCount = 0;

    try {
      for (let i = 0; i < pendingItems.length; i++) {
        const item = pendingItems[i];
        setQueuedGalleryFiles((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'processing' } : q))
        );
        setGalleryUploadProgress({ current: i + 1, total: pendingItems.length });

        try {
          const assets = await prepareSimpleGalleryPhoto(item.file);
          await api.uploadConfraGalleryPhoto({
            title: item.title.trim() || assets.title,
            moment: 'Geral',
            photographer: galleryUploadPhotographer.trim() || 'Mídia Fire',
            filename: assets.filename,
            thumbnailDataUrl: assets.thumbnailDataUrl,
            fullDataUrl: assets.fullDataUrl,
            width: assets.width,
            height: assets.height,
            faces: [],
          });
          uploadedCount++;
          setQueuedGalleryFiles((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, status: 'done' } : q))
          );
        } catch (fileErr) {
          console.error('Erro ao subir foto:', item.file.name, fileErr);
          setQueuedGalleryFiles((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, status: 'error' } : q))
          );
        }
      }

      if (uploadedCount > 0) {
        notify(`${uploadedCount} foto(s) publicada(s) na galeria!`, 'success');
        setQueuedGalleryFiles((prev) => {
          prev.forEach((item) => {
            if (item.status === 'done') {
              try {
                URL.revokeObjectURL(item.previewUrl);
              } catch {}
            }
          });
          return prev.filter((item) => item.status !== 'done');
        });
      } else {
        notify('Não foi possível publicar as fotos selecionadas.', 'error');
      }
    } finally {
      setGalleryUploading(false);
      setGalleryUploadProgress(null);
    }
  };

  const handleDeleteGalleryPhoto = async (photo: ConfraGalleryPhoto) => {
    const ok = await requestConfirm({
      title: 'Excluir foto da galeria',
      message: `Deseja remover "${photo.title}" da galeria pública?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;

    try {
      await api.deleteConfraGalleryPhoto(photo.id);
      notify('Foto removida.', 'info');
    } catch {
      notify('Erro ao excluir foto.', 'error');
    }
  };

  const handleClearAllPhotos = async () => {
    if (galleryPhotos.length === 0 || clearingAll) return;
    const ok = await requestConfirm({
      title: 'Limpar toda a galeria',
      message: `Deseja apagar todas as ${galleryPhotos.length} foto(s) publicadas na Galeria Midia Fire?`,
      confirmLabel: 'Apagar todas',
      danger: true,
    });
    if (!ok) return;

    setClearingAll(true);
    try {
      await api.clearAllConfraGalleryPhotos(galleryPhotos.map((p) => p.id));
      notify('Todas as fotos foram removidas da galeria.', 'success');
    } catch {
      notify('Erro ao limpar a galeria.', 'error');
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Public Link */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-neutral-100 flex items-center gap-2">
              <Images className="w-5 h-5 text-amber-400" />
              <span>GALERIA DE FOTOS MIDIA FIRE</span>
            </h2>
            <p className="text-xs text-neutral-400">
              Envie suas fotos para o álbum público. Os visitantes podem apenas visualizar e baixar.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-neutral-300">
              {galleryPhotos.length} {galleryPhotos.length === 1 ? 'foto' : 'fotos'}
            </span>
            {galleryPhotos.length > 0 && (
              <button
                type="button"
                disabled={clearingAll}
                onClick={handleClearAllPhotos}
                className="px-3 min-h-[34px] rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{clearingAll ? 'Limpando...' : 'Limpar álbum'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-neutral-950 border border-neutral-800 rounded-xl">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-medium text-neutral-500">Link público da galeria</div>
            <div className="text-xs font-mono text-neutral-200 truncate">{galleryLink}</div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copiado' : 'Copiar'}</span>
            </button>

            <a
              href={galleryLink}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 min-h-[38px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl flex items-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Galeria</span>
            </a>

            <button
              type="button"
              onClick={handleOpenQrModal}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-100 border border-neutral-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" />
              <span>QR Code</span>
            </button>
          </div>
        </div>
      </div>

      {/* Upload & Photo Management */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-5">
        <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-4">
          <div className="max-w-sm space-y-1">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 block">
              Crédito / Fotógrafo
            </label>
            <input
              type="text"
              value={galleryUploadPhotographer}
              onChange={(e) => setGalleryUploadPhotographer(e.target.value)}
              disabled={galleryUploading}
              placeholder="Mídia Fire"
              className="w-full min-h-[40px] px-3 bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none"
            />
          </div>

          <input
            ref={galleryFileInputRef}
            type="file"
            accept="image/*"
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
                ? 'border-amber-400 bg-amber-400/10'
                : 'border-neutral-700 hover:border-amber-400/60 bg-neutral-900/50'
            }`}
          >
            <Upload className="w-7 h-7 text-amber-400 mx-auto" />
            <div className="text-sm font-bold text-neutral-100">
              Clique para escolher fotos ou arraste aqui
            </div>
            <p className="text-xs text-neutral-400">
              JPG, PNG ou WebP · publicação rápida em lote.
            </p>
          </div>

          {queuedGalleryFiles.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-neutral-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-amber-300 font-mono tabular-nums">
                  {queuedGalleryFiles.length} foto(s) na fila
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={galleryUploading}
                    onClick={() => galleryFileInputRef.current?.click()}
                    className="px-3 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    + Adicionar
                  </button>
                  <button
                    type="button"
                    disabled={galleryUploading}
                    onClick={handleClearQueuedPhotos}
                    className="px-3 min-h-[36px] bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 border border-neutral-800 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    Limpar fila
                  </button>
                  <button
                    type="button"
                    disabled={galleryUploading}
                    onClick={handlePublishQueuedPhotos}
                    className="px-4 min-h-[38px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-extrabold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {galleryUploading
                        ? 'Publicando...'
                        : `Publicar ${queuedGalleryFiles.length} foto(s)`}
                    </span>
                  </button>
                </div>
              </div>

              {galleryUploadProgress && (
                <div className="p-3 bg-neutral-900 border border-amber-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-amber-300 font-mono tabular-nums">
                    Publicando foto {galleryUploadProgress.current} de {galleryUploadProgress.total}...
                  </div>
                  <div className="w-full sm:w-48 h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          (galleryUploadProgress.current / galleryUploadProgress.total) * 100
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                {queuedGalleryFiles.map((item) => (
                  <div
                    key={item.id}
                    className="bg-neutral-900 border border-neutral-800 rounded-xl overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[4/3] bg-black">
                      <img
                        src={item.previewUrl}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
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
                    </div>
                    <div className="p-2 space-y-1.5">
                      <input
                        type="text"
                        value={item.title}
                        disabled={galleryUploading}
                        onChange={(e) => handleUpdateQueuedPhoto(item.id, e.target.value)}
                        aria-label="Título da foto"
                        className="w-full px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-100 focus:outline-none focus:border-amber-400"
                      />
                      <div className="flex items-center justify-end">
                        <span
                          className={`text-[10px] font-mono ${
                            item.status === 'done'
                              ? 'text-emerald-400'
                              : item.status === 'processing'
                              ? 'text-amber-300'
                              : item.status === 'error'
                              ? 'text-rose-400'
                              : 'text-neutral-500'
                          }`}
                        >
                          {item.status === 'done'
                            ? 'Publicada'
                            : item.status === 'processing'
                            ? 'Enviando...'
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
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-neutral-950 border border-neutral-800">
            <button
              type="button"
              onClick={() => setAdminViewMode('grid')}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                adminViewMode === 'grid'
                  ? 'bg-neutral-800 text-neutral-100'
                  : 'text-neutral-400 hover:text-neutral-200'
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
                  ? 'bg-neutral-800 text-neutral-100'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Lista</span>
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={gallerySearch}
              onChange={(e) => setGallerySearch(e.target.value)}
              placeholder="Buscar título ou fotógrafo..."
              className="w-full min-h-[38px] pl-9 pr-3 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Published Photos */}
        {galleryLoading ? (
          <div className="py-12 text-center text-xs text-neutral-400">
            Carregando fotos...
          </div>
        ) : filteredGalleryPhotos.length === 0 ? (
          <div className="py-12 px-4 text-center bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
            <Images className="w-7 h-7 text-neutral-600 mx-auto" />
            <div className="text-sm font-semibold text-neutral-300">
              {galleryPhotos.length === 0 ? 'Álbum vazio' : 'Nenhuma foto encontrada'}
            </div>
            <p className="text-xs text-neutral-500 max-w-md mx-auto">
              Carregue as fotos acima para começar a montar a GALERIA DE FOTOS MIDIA FIRE.
            </p>
          </div>
        ) : adminViewMode === 'grid' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {filteredGalleryPhotos.map((photo) => (
              <article
                key={photo.id}
                className="bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-neutral-900 overflow-hidden">
                  <img
                    src={photo.thumbnailDataUrl}
                    alt={photo.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-neutral-100 truncate">
                      {photo.title}
                    </div>
                    <div className="text-[11px] text-neutral-500 truncate">
                      {photo.photographer || 'Mídia Fire'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteGalleryPhoto(photo)}
                    title="Excluir foto"
                    className="w-8 h-8 rounded-lg bg-neutral-900 hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 border border-neutral-800 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl divide-y divide-neutral-800 overflow-hidden">
            {filteredGalleryPhotos.map((photo) => (
              <div
                key={photo.id}
                className="p-3 flex items-center gap-3 hover:bg-neutral-900/50 transition-colors"
              >
                <img
                  src={photo.thumbnailDataUrl}
                  alt={photo.title}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover bg-neutral-900 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-neutral-100 truncate">
                    {photo.title}
                  </div>
                  <div className="text-[11px] text-neutral-500 truncate">
                    {photo.photographer || 'Mídia Fire'} · {photo.width}×{photo.height}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteGalleryPhoto(photo)}
                  title="Excluir foto"
                  className="w-8 h-8 rounded-lg bg-neutral-900 hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 border border-neutral-800 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* QR Code Share Modal */}
      {qrModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrModal(null)}
        >
          <div
            className="w-full max-w-sm bg-neutral-900 border border-neutral-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-neutral-800">
              <h3 className="font-bold text-neutral-100 text-sm flex items-center gap-2">
                <QrCode className="w-4 h-4 text-amber-400" />
                <span>QR Code — Galeria Midia Fire</span>
              </h3>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="text-neutral-400 hover:text-neutral-200 p-1 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="p-3 bg-white rounded-2xl inline-block">
                <img
                  src={qrModal.dataUrl}
                  alt="QR Code Galeria Midia Fire"
                  className="w-52 h-52 object-contain"
                />
              </div>
              <p className="text-xs text-neutral-400">
                Aponte a câmera para abrir a galeria, visualizar e baixar as fotos.
              </p>
              <button
                type="button"
                onClick={async () => {
                  await copyTextSafely(qrModal.url);
                  notify('Link copiado!', 'success');
                }}
                className="w-full min-h-[42px] bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-xl cursor-pointer"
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
