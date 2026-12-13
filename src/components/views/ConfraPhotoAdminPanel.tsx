import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  Frame,
  Image as ImageIcon,
  Images,
  Lock,
  MessageCircle,
  MousePointerClick,
  Package,
  Pause,
  Phone,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  ScanFace,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import JSZip from 'jszip';
import { useApp } from '../../context/AppContext.js';
import {
  ConfraGalleryMoment,
  ConfraGalleryPhoto,
  ConfraPhotoEventState,
  ConfraPhotoEventStatus,
  LojaFireOrder,
  LojaFireOrderPhoto,
  LojaFireOrderStatus,
} from '../../types.js';
import { api } from '../../services/api.js';
import {
  buildPublicUrl,
  copyTextSafely,
  isRunningOnDevPreviewOrigin,
} from '../../utils/publicUrl.js';
import {
  extractAllFacesFromSource,
  prepareGalleryImageAssets,
  reindexGalleryPhotoFromDataUrl,
} from '../../utils/confraFaceRecognition.js';
import {
  renderConfraPhotoDesign,
  saveConfraPhotoToGallery,
} from '../../utils/confraPhotoRenderer.js';
import confraModelPhoto from '../../assets/images/confra_photo_model_1796334334652.jpg';

const STATUS_META: Record<
  ConfraPhotoEventStatus,
  { label: string; textClass: string }
> = {
  aberto: { label: 'Aberto ao público', textClass: 'text-emerald-400' },
  pausado: { label: 'Pausado', textClass: 'text-amber-400' },
  encerrado: { label: 'Encerrado', textClass: 'text-rose-400' },
};

const ORDER_STATUS_LABELS: Record<LojaFireOrderStatus, string> = {
  anotado: 'Pedido Anotado',
  encomendado: 'Encomendado',
  entregue: 'Entregue',
};

const GALLERY_MOMENTS: ConfraGalleryMoment[] = [
  'Geral',
  'Louvor',
  'Palavra',
  'Comunhão',
  'Cabine',
  'Batismo',
];

interface QueuedGalleryUploadItem {
  id: string;
  file: File;
  previewUrl: string;
  title: string;
  moment: ConfraGalleryMoment;
  status: 'pending' | 'processing' | 'done' | 'error';
  faceCount?: number;
}

function formatCurrencyBR(value: number): string {
  return `R$ ${Number(value || 0).toFixed(2).replace('.', ',')}`;
}

function formatDateTimeBR(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildWhatsAppOrderUrl(order: LojaFireOrder): string {
  const digits = (order.customerPhone || '').replace(/\D/g, '');
  const fullDigits =
    digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const items: string[] = [];
  if (order.hasPolaroid) {
    items.push(`Caixa de Polaroid (${order.polaroidCount} fotos)`);
  }
  if (order.hasQuadro) {
    items.push(`${order.quadroCount}x Quadro decorativo borda preta`);
  }
  const msg =
    `Olá ${order.customerName}! Passando para confirmar seu pedido ${order.orderCode} na Loja Fire (${items.join(
      ' + '
    )}) no valor de ${formatCurrencyBR(
      order.totalAmount
    )}. A entrega será dia 15/12 às 19:30 (terça-feira) na igreja.`;
  return `https://wa.me/${fullDigits}?text=${encodeURIComponent(msg)}`;
}

export const ConfraPhotoAdminPanel: React.FC = () => {
  const { user, notify, requestConfirm, openExternalUrl } = useApp();

  const [eventState, setEventState] = useState<ConfraPhotoEventState>(() =>
    api.getDefaultConfraPhotoEventState()
  );
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<LojaFireOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);

  // GALERIA CONFRA FIRE 2026 admin state
  const [galleryPhotos, setGalleryPhotos] = useState<ConfraGalleryPhoto[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [galleryUploadMoment, setGalleryUploadMoment] =
    useState<ConfraGalleryMoment>('Geral');
  const [galleryUploadPhotographer, setGalleryUploadPhotographer] =
    useState('Equipe de Mídia');
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [galleryUploadProgress, setGalleryUploadProgress] = useState<{
    current: number;
    total: number;
    stage: string;
  } | null>(null);
  const [gallerySearch, setGallerySearch] = useState('');
  const [galleryMomentFilter, setGalleryMomentFilter] = useState<
    'Todas' | ConfraGalleryMoment
  >('Todas');
  const [reindexingPhotoId, setReindexingPhotoId] = useState<string | null>(null);
  const [queuedGalleryFiles, setQueuedGalleryFiles] = useState<QueuedGalleryUploadItem[]>([]);
  const queuedGalleryRef = useRef<QueuedGalleryUploadItem[]>([]);
  queuedGalleryRef.current = queuedGalleryFiles;
  const [isDragOverGallery, setIsDragOverGallery] = useState(false);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      queuedGalleryRef.current.forEach((item) => {
        try {
          URL.revokeObjectURL(item.previewUrl);
        } catch {}
      });
    };
  }, []);

  const [activeSubTab, setActiveSubTab] = useState<'pedidos' | 'galeria' | 'moldura'>(
    'pedidos'
  );
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<
    'all' | 'pending' | 'paid' | 'polaroid' | 'quadro'
  >('all');

  // Expanded order photos state
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [orderPhotosMap, setOrderPhotosMap] = useState<Record<string, LojaFireOrderPhoto[]>>({});
  const [loadingPhotosMap, setLoadingPhotosMap] = useState<Record<string, boolean>>({});
  const [zippingOrderId, setZippingOrderId] = useState<string | null>(null);
  const [togglingPaymentId, setTogglingPaymentId] = useState<string | null>(null);

  // Lightbox preview for a customer photo
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    photo: LojaFireOrderPhoto;
    customerName: string;
    orderCode: string;
  } | null>(null);

  // Link copy & QR modal
  const [copiedTarget, setCopiedTarget] = useState<'fotos' | 'loja' | 'galeria' | null>(
    null
  );
  const [qrModal, setQrModal] = useState<{
    title: string;
    subtitle: string;
    url: string;
    dataUrl: string;
  } | null>(null);

  // Official single frame preview (Design 3)
  const [modelFrameUrl, setModelFrameUrl] = useState<string | null>(null);
  const [renderingModel, setRenderingModel] = useState(true);

  const photoBoothLink = useMemo(() => buildPublicUrl('/?fotos=confrafire'), []);
  const lojaFireLink = useMemo(() => buildPublicUrl('/?loja=fire'), []);
  const galleryLink = useMemo(() => buildPublicUrl('/?galeria=confrafire'), []);
  const runningOnDevPreview = useMemo(() => isRunningOnDevPreviewOrigin(), []);

  useEffect(() => {
    setLoading(true);
    const unsubEvent = api.subscribeConfraPhotoEventState((live) => {
      setEventState(live);
      setLoading(false);
    });
    setOrdersLoading(true);
    const unsubOrders = api.subscribeLojaFireOrders((list) => {
      setOrders(list);
      setOrdersLoading(false);
    });
    setGalleryLoading(true);
    const unsubGallery = api.subscribeConfraGalleryPhotos((list) => {
      setGalleryPhotos(list);
      setGalleryLoading(false);
    });
    return () => {
      unsubEvent();
      unsubOrders();
      unsubGallery();
    };
  }, []);

  // Render official single frame (Design 3 Geração Fire · Edição 2026) with model photo
  useEffect(() => {
    let active = true;
    setRenderingModel(true);
    renderConfraPhotoDesign(confraModelPhoto, 'design3', 1080)
      .then((art) => {
        if (active) setModelFrameUrl(art);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setRenderingModel(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopyUrl = async (target: 'fotos' | 'loja' | 'galeria', url: string) => {
    const label =
      target === 'fotos'
        ? 'Cabine de Fotos'
        : target === 'loja'
        ? 'Loja Fire'
        : 'GALERIA CONFRA FIRE 2026';
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopiedTarget(target);
      notify(`Link da ${label} copiado!`, 'success');
      window.setTimeout(() => setCopiedTarget(null), 2500);
    } else {
      notify(`Link ${label}: ${url}`, 'info');
    }
  };

  const handleOpenQrModal = async (target: 'fotos' | 'loja' | 'galeria') => {
    const url =
      target === 'fotos'
        ? photoBoothLink
        : target === 'loja'
        ? lojaFireLink
        : galleryLink;
    const title =
      target === 'fotos'
        ? 'QR Code — Cabine de Fotos'
        : target === 'loja'
        ? 'QR Code — Loja Fire'
        : 'QR Code — GALERIA CONFRA FIRE 2026';
    const subtitle =
      target === 'fotos'
        ? 'Aponte a câmera para tirar até 7 fotos com a moldura oficial #SomosFire.'
        : target === 'loja'
        ? 'Aponte a câmera para encomendar Caixa de Polaroid ou Quadro Decorativo.'
        : 'Aponte a câmera para acessar o álbum oficial e encontrar suas fotos por reconhecimento facial.';
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 400,
        margin: 2,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setQrModal({ title, subtitle, url, dataUrl });
    } catch {
      notify('Não foi possível gerar o QR Code.', 'error');
    }
  };

  const handleStatusChange = async (newStatus: ConfraPhotoEventStatus) => {
    try {
      await api.updateConfraPhotoEventState({ status: newStatus });
      notify(
        `Evento de Fotos alterado para: ${STATUS_META[newStatus].label}`,
        'success'
      );
    } catch {
      notify('Erro ao atualizar status do Evento de Fotos.', 'error');
    }
  };

  const handleResetCounters = async () => {
    const confirmed = await requestConfirm({
      title: 'Zerar contadores da Cabine de Fotos',
      message:
        'Deseja zerar a contagem de cliques em Iniciar e Downloads? Os pedidos da Loja Fire não serão apagados.',
      confirmLabel: 'Zerar Contadores',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await api.updateConfraPhotoEventState({
        startClicks: 0,
        downloadClicks: 0,
        design1Downloads: 0,
        design2Downloads: 0,
      });
      notify('Contadores da Cabine de Fotos zerados.', 'info');
    } catch {
      notify('Erro ao zerar contadores.', 'error');
    }
  };

  // Order stats
  const orderStats = useMemo(() => {
    const total = orders.length;
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
    const pendingOrders = orders.filter((o) => o.paymentStatus !== 'paid');
    const paidTotal = paidOrders.reduce(
      (acc, o) => acc + Number(o.paidAmount || o.totalAmount || 0),
      0
    );
    const pendingTotal = pendingOrders.reduce(
      (acc, o) => acc + Number(o.totalAmount || 0),
      0
    );
    const polaroidBoxes = orders.filter((o) => o.hasPolaroid).length;
    const quadroUnits = orders.reduce(
      (acc, o) => acc + (o.hasQuadro ? Number(o.quadroCount || 0) : 0),
      0
    );
    return {
      total,
      paidCount: paidOrders.length,
      pendingCount: pendingOrders.length,
      paidTotal,
      pendingTotal,
      polaroidBoxes,
      quadroUnits,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (orderFilter === 'pending' && order.paymentStatus === 'paid') return false;
      if (orderFilter === 'paid' && order.paymentStatus !== 'paid') return false;
      if (orderFilter === 'polaroid' && !order.hasPolaroid) return false;
      if (orderFilter === 'quadro' && !order.hasQuadro) return false;
      if (q) {
        const matchName = (order.customerName || '').toLowerCase().includes(q);
        const matchPhone = (order.customerPhone || '').toLowerCase().includes(q);
        const matchCode = (order.orderCode || '').toLowerCase().includes(q);
        if (!matchName && !matchPhone && !matchCode) return false;
      }
      return true;
    });
  }, [orders, orderFilter, orderSearch]);

  const galleryStats = useMemo(() => {
    const totalFaces = galleryPhotos.reduce(
      (acc, p) => acc + (p.faceCount ?? p.faces?.length ?? 0),
      0
    );
    const photosWithFaces = galleryPhotos.filter(
      (p) => (p.faceCount ?? p.faces?.length ?? 0) > 0
    ).length;
    return {
      total: galleryPhotos.length,
      totalFaces,
      photosWithFaces,
    };
  }, [galleryPhotos]);

  const filteredGalleryPhotos = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return galleryPhotos.filter((photo) => {
      if (galleryMomentFilter !== 'Todas' && photo.moment !== galleryMomentFilter) {
        return false;
      }
      if (q) {
        const matchTitle = (photo.title || '').toLowerCase().includes(q);
        const matchPhotog = (photo.photographer || '').toLowerCase().includes(q);
        const matchMoment = (photo.moment || '').toLowerCase().includes(q);
        if (!matchTitle && !matchPhotog && !matchMoment) return false;
      }
      return true;
    });
  }, [galleryPhotos, galleryMomentFilter, gallerySearch]);

  const enqueueGalleryFiles = (rawFiles: File[]) => {
    const imageFiles = rawFiles.filter(
      (f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(f.name)
    );
    if (imageFiles.length === 0) {
      notify('Selecione arquivos de imagem válidos (JPG, PNG, WebP).', 'error');
      return;
    }

    const newItems: QueuedGalleryUploadItem[] = imageFiles.map((file, idx) => {
      const cleanName = (file.name || `confra_fire_${Date.now()}.jpg`)
        .replace(/\.[^.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      return {
        id: `q_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        title: cleanName || 'Confra Fire 2026',
        moment: galleryUploadMoment,
        status: 'pending',
      };
    });

    setQueuedGalleryFiles((prev) => [...prev, ...newItems]);
    notify(
      `${newItems.length} foto(s) adicionada(s) à fila. Clique em "Subir para Página Pública" para publicar.`,
      'info'
    );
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

  const handleUpdateQueuedPhoto = (
    id: string,
    updates: Partial<Pick<QueuedGalleryUploadItem, 'title' | 'moment'>>
  ) => {
    setQueuedGalleryFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    );
  };

  const handlePublishQueuedPhotos = async () => {
    const pendingItems = queuedGalleryRef.current.filter(
      (item) => item.status === 'pending' || item.status === 'error'
    );
    if (pendingItems.length === 0 || galleryUploading) return;

    setGalleryUploading(true);
    let uploadedCount = 0;
    let totalFacesDetected = 0;

    try {
      for (let i = 0; i < pendingItems.length; i++) {
        const item = pendingItems[i];
        setQueuedGalleryFiles((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'processing' } : q))
        );
        setGalleryUploadProgress({
          current: i + 1,
          total: pendingItems.length,
          stage: 'Otimizando foto e detectando rostos...',
        });

        try {
          const assets = await prepareGalleryImageAssets(item.file);
          const faces = await extractAllFacesFromSource(assets.analysisCanvas, 'admin');
          totalFacesDetected += faces.length;

          setGalleryUploadProgress({
            current: i + 1,
            total: pendingItems.length,
            stage: `Publicando no álbum (${faces.length} rosto(s))...`,
          });

          await api.uploadConfraGalleryPhoto({
            title: item.title.trim() || assets.title,
            moment: item.moment || galleryUploadMoment,
            photographer: galleryUploadPhotographer.trim() || 'Equipe de Mídia',
            filename: assets.filename,
            thumbnailDataUrl: assets.thumbnailDataUrl,
            fullDataUrl: assets.fullDataUrl,
            width: assets.width,
            height: assets.height,
            faces,
          });
          uploadedCount++;
          setQueuedGalleryFiles((prev) =>
            prev.map((q) =>
              q.id === item.id
                ? { ...q, status: 'done', faceCount: faces.length }
                : q
            )
          );
        } catch (fileErr) {
          console.error('Erro ao subir foto da galeria:', item.file.name, fileErr);
          setQueuedGalleryFiles((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, status: 'error' } : q))
          );
        }
      }

      if (uploadedCount > 0) {
        notify(
          `${uploadedCount} foto(s) publicada(s) na GALERIA CONFRA FIRE 2026 (${totalFacesDetected} rosto(s) indexado(s))!`,
          'success'
        );
        // Automatically clear successfully published items after short pause while keeping any failed items for retry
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

  const handleGalleryMomentChange = async (
    photo: ConfraGalleryPhoto,
    moment: ConfraGalleryMoment
  ) => {
    try {
      await api.updateConfraGalleryPhoto(photo.id, { moment });
      notify(`Categoria da foto atualizada para ${moment}.`, 'success');
    } catch {
      notify('Erro ao atualizar categoria da foto.', 'error');
    }
  };

  const handleReindexGalleryPhoto = async (photo: ConfraGalleryPhoto) => {
    try {
      setReindexingPhotoId(photo.id);
      const fileDoc = await api.getConfraGalleryPhotoFile(photo.id);
      const sourceUrl = fileDoc?.dataUrl || photo.thumbnailDataUrl;
      const faces = await reindexGalleryPhotoFromDataUrl(sourceUrl);
      await api.updateConfraGalleryPhoto(photo.id, {
        faces,
        faceCount: faces.length,
      });
      notify(
        `Reconhecimento facial atualizado: ${faces.length} rosto(s) encontrado(s).`,
        'success'
      );
    } catch {
      notify('Erro ao reprocessar rostos desta foto.', 'error');
    } finally {
      setReindexingPhotoId(null);
    }
  };

  const handleDeleteGalleryPhoto = async (photo: ConfraGalleryPhoto) => {
    const ok = await requestConfirm({
      title: 'Excluir foto da GALERIA CONFRA FIRE 2026',
      message: `Deseja remover "${photo.title}" permanentemente do álbum público?`,
      confirmLabel: 'Excluir Foto',
      danger: true,
    });
    if (!ok) return;

    try {
      await api.deleteConfraGalleryPhoto(photo.id);
      notify('Foto removida da galeria pública.', 'info');
    } catch {
      notify('Erro ao excluir foto da galeria.', 'error');
    }
  };

  const loadOrderPhotos = async (order: LojaFireOrder): Promise<LojaFireOrderPhoto[]> => {
    const cached = orderPhotosMap[order.id];
    if (cached && cached.length > 0) return cached;

    const ids = [
      ...(order.polaroidPhotoIds || []),
      ...(order.quadroPhotoIds || []),
    ];
    if (ids.length === 0) return [];

    setLoadingPhotosMap((prev) => ({ ...prev, [order.id]: true }));
    try {
      const photos = await api.getLojaFireOrderPhotos(ids);
      setOrderPhotosMap((prev) => ({ ...prev, [order.id]: photos }));
      return photos;
    } finally {
      setLoadingPhotosMap((prev) => ({ ...prev, [order.id]: false }));
    }
  };

  const handleToggleExpandPhotos = async (order: LojaFireOrder) => {
    const nextOpen = !expandedOrderIds[order.id];
    setExpandedOrderIds((prev) => ({ ...prev, [order.id]: nextOpen }));
    if (nextOpen) {
      await loadOrderPhotos(order);
    }
  };

  const handleTogglePayment = async (order: LojaFireOrder) => {
    const isPaid = order.paymentStatus === 'paid';
    if (isPaid) {
      const ok = await requestConfirm({
        title: 'Marcar pedido como Não Pago',
        message: `Deseja reverter a confirmação de pagamento de ${order.customerName} (${order.orderCode})?`,
        confirmLabel: 'Marcar Não Pago',
        danger: true,
      });
      if (!ok) return;
    }

    try {
      setTogglingPaymentId(order.id);
      if (isPaid) {
        await api.revertLojaFireOrderPayment(order.id);
        notify(`Pedido ${order.orderCode} marcado como NÃO PAGO.`, 'info');
      } else {
        await api.confirmLojaFireOrderPayment(
          order.id,
          order.totalAmount,
          user ? { uid: user.uid, name: user.name } : undefined
        );
        notify(
          `Pagamento de ${order.customerName} confirmado (${formatCurrencyBR(order.totalAmount)})!`,
          'success'
        );
      }
    } catch {
      notify('Erro ao atualizar status de pagamento.', 'error');
    } finally {
      setTogglingPaymentId(null);
    }
  };

  const handleOrderStatusChange = async (
    order: LojaFireOrder,
    nextStatus: LojaFireOrderStatus
  ) => {
    try {
      await api.updateLojaFireOrderStatus(order.id, nextStatus);
      notify(
        `Pedido ${order.orderCode} atualizado para: ${ORDER_STATUS_LABELS[nextStatus]}`,
        'success'
      );
    } catch {
      notify('Erro ao atualizar etapa do pedido.', 'error');
    }
  };

  const handleDeleteOrder = async (order: LojaFireOrder) => {
    const ok = await requestConfirm({
      title: 'Excluir pedido da Loja Fire',
      message: `Excluir permanentemente o pedido ${order.orderCode} de ${order.customerName} e suas fotos anexadas?`,
      confirmLabel: 'Excluir Pedido',
      danger: true,
    });
    if (!ok) return;

    try {
      await api.deleteLojaFireOrder(order);
      notify(`Pedido ${order.orderCode} excluído.`, 'info');
    } catch {
      notify('Erro ao excluir pedido.', 'error');
    }
  };

  const handleDownloadSinglePhoto = async (
    photo: LojaFireOrderPhoto,
    customerName: string,
    orderCode: string
  ) => {
    try {
      const safeName = customerName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 24);
      const base = `${orderCode}_${safeName}_${photo.productType}_${photo.index + 1}`;
      await saveConfraPhotoToGallery(photo.dataUrl, base);
      notify('Foto salva com sucesso!', 'success');
    } catch {
      notify('Erro ao baixar foto do pedido.', 'error');
    }
  };

  const handleDownloadOrderZip = async (order: LojaFireOrder) => {
    try {
      setZippingOrderId(order.id);
      const photos = await loadOrderPhotos(order);
      if (photos.length === 0) {
        notify('Nenhuma foto encontrada para este pedido.', 'info');
        return;
      }

      const zip = new JSZip();
      const polaroidFolder = zip.folder('01_Caixa_Polaroid');
      const quadroFolder = zip.folder('02_Quadro_Borda_Preta');

      for (const p of photos) {
        const res = await fetch(p.dataUrl);
        const blob = await res.blob();
        const fileName = `${String(p.index + 1).padStart(2, '0')}_${
          p.filename || `${p.productType}_${p.index + 1}.jpg`
        }`;
        if (p.productType === 'polaroid') {
          polaroidFolder?.file(fileName, blob);
        } else {
          quadroFolder?.file(fileName, blob);
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const link = document.createElement('a');
      const cleanCustomer = order.customerName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 28);
      link.href = url;
      link.download = `${order.orderCode}_${cleanCustomer}_fotos.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      notify(`ZIP do pedido ${order.orderCode} baixado!`, 'success');
    } catch {
      notify('Erro ao gerar ZIP das fotos.', 'error');
    } finally {
      setZippingOrderId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Header, Status Controls & Public Links (Cabine + Loja Fire) */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-neutral-100">
                  Cabine de Fotos &amp; Loja Fire · Geração Fire 2026
                </h2>
                <span
                  className={`text-xs font-semibold ${STATUS_META[eventState.status].textClass}`}
                >
                  · {STATUS_META[eventState.status].label}
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Moldura única oficial (até 7 fotos por sessão) + Loja Fire (Caixa de Polaroid e Quadro borda preta) · Entrega 15/12 às 19:30 na igreja
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
              <button
                type="button"
                onClick={() => handleStatusChange('aberto')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  eventState.status === 'aberto'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Play className="w-3 h-3" />
                <span>Aberto</span>
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange('pausado')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  eventState.status === 'pausado'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Pause className="w-3 h-3" />
                <span>Pausar</span>
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange('encerrado')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  eventState.status === 'encerrado'
                    ? 'bg-rose-500/20 text-rose-300'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <Lock className="w-3 h-3" />
                <span>Fechar</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveSubTab('galeria')}
              className="px-3 min-h-[38px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Subir Fotos no Álbum</span>
            </button>

            <button
              type="button"
              onClick={handleResetCounters}
              className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-semibold rounded-xl border border-neutral-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              title="Zerar contagem de cliques da cabine"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>Zerar Métricas</span>
            </button>
          </div>
        </div>

        {/* Three Public Links Grid (Galeria + Cabine + Loja Fire) */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
          {/* Link 1: GALERIA CONFRA FIRE 2026 */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-3 bg-neutral-950 border border-amber-500/30 rounded-xl">
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <ScanFace className="w-3 h-3 text-amber-400" />
                <span>Link Público · GALERIA CONFRA FIRE 2026</span>
              </div>
              <div className="text-xs font-mono text-amber-200 truncate mt-0.5 select-all">
                {galleryLink}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => handleCopyUrl('galeria', galleryLink)}
                className="px-3 min-h-[36px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedTarget === 'galeria' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedTarget === 'galeria' ? 'Copiado' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '#galeria';
                }}
                className="px-2.5 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                <span>Abrir</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenQrModal('galeria')}
                className="px-2.5 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title="Gerar QR Code da Galeria"
              >
                <QrCode className="w-3.5 h-3.5 text-amber-400" />
              </button>
            </div>
          </div>

          {/* Link 2: Cabine de Fotos */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-3 bg-neutral-950 border border-neutral-800 rounded-xl">
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                <Camera className="w-3 h-3 text-amber-400" />
                <span>Link Público · Cabine de Fotos (até 7 fotos)</span>
              </div>
              <div className="text-xs font-mono text-amber-300 truncate mt-0.5 select-all">
                {photoBoothLink}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => handleCopyUrl('fotos', photoBoothLink)}
                className="px-3 min-h-[36px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedTarget === 'fotos' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedTarget === 'fotos' ? 'Copiado' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '#fotos';
                }}
                className="px-2.5 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
                <span>Abrir</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenQrModal('fotos')}
                className="px-2.5 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title="Gerar QR Code da Cabine"
              >
                <QrCode className="w-3.5 h-3.5 text-amber-400" />
              </button>
            </div>
          </div>

          {/* Link 3: Loja Fire */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-3 bg-neutral-950 border border-neutral-800 rounded-xl">
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                <ShoppingBag className="w-3 h-3 text-emerald-400" />
                <span>Link Direto · Loja Fire (Polaroid &amp; Quadros)</span>
              </div>
              <div className="text-xs font-mono text-emerald-300 truncate mt-0.5 select-all">
                {lojaFireLink}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => handleCopyUrl('loja', lojaFireLink)}
                className="px-3 min-h-[36px] bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {copiedTarget === 'loja' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedTarget === 'loja' ? 'Copiado' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '#loja-fire';
                }}
                className="px-2.5 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                <span>Abrir</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenQrModal('loja')}
                className="px-2.5 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg border border-neutral-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                title="Gerar QR Code da Loja Fire"
              >
                <QrCode className="w-3.5 h-3.5 text-emerald-400" />
              </button>
            </div>
          </div>
        </div>

        {runningOnDevPreview && (
          <div className="text-[11px] text-amber-400">
            Links públicos ajustados automaticamente para compartilhamento no celular/WhatsApp.
          </div>
        )}
      </div>

      {/* 2. KPI Metrics Strip (Cabine + Loja Fire) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-800 border border-neutral-800 rounded-2xl overflow-hidden">
        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-neutral-400 flex items-center gap-1.5">
            <MousePointerClick className="w-3.5 h-3.5 text-amber-400" />
            <span>Cabine · Cliques / Downloads</span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-neutral-100 mt-1">
            {loading ? '—' : `${eventState.startClicks} / ${eventState.downloadClicks}`}
          </div>
          <div className="text-[11px] text-neutral-400 mt-0.5">
            Moldura única Geração Fire 2026
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-neutral-400 flex items-center gap-1.5">
            <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
            <span>Pedidos Loja Fire</span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-neutral-100 mt-1">
            {ordersLoading ? '—' : orderStats.total}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {orderStats.polaroidBoxes} Polaroid · {orderStats.quadroUnits} Quadro(s)
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Pagos (Confirmados)</span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
            {ordersLoading ? '—' : formatCurrencyBR(orderStats.paidTotal)}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {orderStats.paidCount} pedido(s) pago(s)
          </div>
        </div>

        <div className="p-4 bg-neutral-900">
          <div className="text-xs text-amber-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>Não Pagou (Pendentes)</span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-amber-400 mt-1">
            {ordersLoading ? '—' : formatCurrencyBR(orderStats.pendingTotal)}
          </div>
          <div className="text-[11px] text-neutral-400 font-mono tabular-nums mt-0.5">
            {orderStats.pendingCount} aguardando Pix
          </div>
        </div>
      </div>

      {/* 3. Sub-section Switcher */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-xl">
        <button
          type="button"
          onClick={() => setActiveSubTab('pedidos')}
          className={`px-4 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'pedidos'
              ? 'bg-amber-400 text-neutral-950 font-bold'
              : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Pedidos Loja Fire ({orders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('galeria')}
          className={`px-4 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'galeria'
              ? 'bg-amber-400 text-neutral-950 font-bold'
              : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <Images className="w-3.5 h-3.5" />
          <span>Álbum Público / Subir Fotos ({galleryPhotos.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('moldura')}
          className={`px-4 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            activeSubTab === 'moldura'
              ? 'bg-amber-400 text-neutral-950 font-bold'
              : 'text-neutral-300 hover:text-white hover:bg-neutral-800'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Moldura Oficial da Cabine</span>
        </button>
      </div>

      {/* 4A. PEDIDOS LOJA FIRE */}
      {activeSubTab === 'pedidos' ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-neutral-100 flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-400" />
                <span>Pedidos para Encomendar &amp; Conferência de Pix</span>
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Confira nome, telefone, produtos, valor total, status do pagamento (Pago / Não Pagou) e baixe as fotos escolhidas pelo cliente.
              </p>
            </div>

            {/* Search */}
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Buscar nome, telefone ou LF-..."
                className="w-full min-h-[40px] pl-9 pr-3 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Todos (${orders.length})` },
                { id: 'pending', label: `Não Pagou (${orderStats.pendingCount})` },
                { id: 'paid', label: `Pagos (${orderStats.paidCount})` },
                { id: 'polaroid', label: `Polaroid (${orderStats.polaroidBoxes})` },
                {
                  id: 'quadro',
                  label: `Quadros (${orders.filter((o) => o.hasQuadro).length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrderFilter(f.id)}
                className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer transition-colors border ${
                  orderFilter === f.id
                    ? 'bg-amber-400 text-neutral-950 border-amber-400 font-bold'
                    : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Orders List */}
          {ordersLoading ? (
            <div className="py-12 text-center text-xs text-neutral-400">
              Carregando pedidos da Loja Fire...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-12 px-4 text-center bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
              <ShoppingBag className="w-7 h-7 text-neutral-600 mx-auto" />
              <div className="text-sm font-semibold text-neutral-300">
                Nenhum pedido encontrado
              </div>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                Quando os participantes concluírem pedidos na Loja Fire (Caixa de Polaroid ou Quadros), todos os dados, pagamento Pix e fotos aparecerão aqui automaticamente.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const isPaid = order.paymentStatus === 'paid';
                const totalPhotos =
                  (order.polaroidPhotoIds?.length || 0) +
                  (order.quadroPhotoIds?.length || 0);
                const isExpanded = Boolean(expandedOrderIds[order.id]);
                const loadedPhotos = orderPhotosMap[order.id] || [];
                const polaroidPhotos = loadedPhotos.filter(
                  (p) => p.productType === 'polaroid'
                );
                const quadroPhotos = loadedPhotos.filter(
                  (p) => p.productType === 'quadro'
                );
                const isLoadingPhotos = Boolean(loadingPhotosMap[order.id]);

                return (
                  <article
                    key={order.id}
                    className="bg-neutral-950 border border-neutral-800 rounded-2xl p-4 space-y-3.5"
                  >
                    {/* Top Info Row */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-amber-400">
                            {order.orderCode}
                          </span>
                          <span className="text-neutral-700">·</span>
                          <h4 className="text-sm sm:text-base font-bold text-neutral-100 flex items-center gap-1.5">
                            <User className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            <span>{order.customerName}</span>
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide ${
                              isPaid
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                            }`}
                          >
                            {isPaid ? 'PAGO' : 'NÃO PAGOU'}
                          </span>
                          {(order.isRecommendedCombo ||
                            (order.hasPolaroid &&
                              order.hasQuadro &&
                              order.quadroCount === 1)) && (
                            <span className="text-[11px] font-semibold text-amber-300">
                              · Recomendado (Polaroid + 1 foto)
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
                          <span className="flex items-center gap-1.5 font-mono tabular-nums text-neutral-300">
                            <Phone className="w-3.5 h-3.5 text-amber-400" />
                            <span>{order.customerPhone}</span>
                          </span>
                          <span className="font-mono tabular-nums">
                            Pedido em {formatDateTimeBR(order.createdAt)}
                          </span>
                          {isPaid && order.paidConfirmedAt && (
                            <span className="text-emerald-400 font-mono tabular-nums">
                              Confirmado em {formatDateTimeBR(order.paidConfirmedAt)}
                              {order.confirmedByAdminName
                                ? ` (${order.confirmedByAdminName})`
                                : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Total Amount & Order Stage */}
                      <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
                        <div className="text-left lg:text-right">
                          <div className="text-[10px] uppercase tracking-wider text-neutral-500">
                            Valor Total
                          </div>
                          <div className="text-xl font-bold font-mono tabular-nums text-amber-400">
                            {formatCurrencyBR(order.totalAmount)}
                          </div>
                        </div>

                        <select
                          value={order.orderStatus || 'anotado'}
                          onChange={(e) =>
                            handleOrderStatusChange(
                              order,
                              e.target.value as LojaFireOrderStatus
                            )
                          }
                          aria-label={`Etapa do pedido ${order.orderCode}`}
                          className="min-h-[38px] px-3 bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl text-xs font-semibold text-neutral-100 cursor-pointer focus:outline-none"
                        >
                          <option value="anotado">Pedido Anotado</option>
                          <option value="encomendado">Encomendado</option>
                          <option value="entregue">Entregue</option>
                        </select>
                      </div>
                    </div>

                    {/* Chosen Products Breakdown */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {order.hasPolaroid && (
                        <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-neutral-100 truncate">
                                Caixa de Polaroid com fotos
                              </div>
                              <div className="text-[11px] text-neutral-400 font-mono tabular-nums">
                                {order.polaroidCount} foto(s) escolhida(s)
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-bold font-mono tabular-nums text-neutral-200 shrink-0">
                            R$ 10,00
                          </span>
                        </div>
                      )}

                      {order.hasQuadro && (
                        <div className="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Frame className="w-4 h-4 text-amber-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-neutral-100 truncate">
                                Quadro decorativo borda cor preta
                              </div>
                              <div className="text-[11px] text-neutral-400 font-mono tabular-nums">
                                {order.quadroCount} unidade(s) × R$ 10,00
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-bold font-mono tabular-nums text-neutral-200 shrink-0">
                            {formatCurrencyBR(order.quadroCount * 10)}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-900">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={togglingPaymentId === order.id}
                          onClick={() => handleTogglePayment(order)}
                          className={`px-3.5 min-h-[38px] rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 ${
                            isPaid
                              ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700'
                              : 'bg-emerald-500 hover:bg-emerald-400 text-neutral-950'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {togglingPaymentId === order.id
                              ? 'Salvando...'
                              : isPaid
                              ? 'Reverter p/ Não Pago'
                              : 'Confirmar Pagamento (Pago)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleExpandPhotos(order)}
                          className="px-3.5 min-h-[38px] bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/30 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>
                            {isExpanded
                              ? `Ocultar Fotos (${totalPhotos})`
                              : `Ver Fotos Escolhidas (${totalPhotos})`}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={zippingOrderId === order.id || totalPhotos === 0}
                          onClick={() => handleDownloadOrderZip(order)}
                          className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <FileArchive className="w-3.5 h-3.5 text-amber-400" />
                          <span>
                            {zippingOrderId === order.id ? 'Gerando ZIP...' : 'Baixar ZIP'}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openExternalUrl(buildWhatsAppOrderUrl(order))}
                          className="px-3 min-h-[38px] bg-neutral-800 hover:bg-neutral-700 text-emerald-300 border border-neutral-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(order)}
                          className="px-2.5 min-h-[38px] bg-neutral-900 hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 border border-neutral-800 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          title="Excluir pedido"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Expanded Customer Photos Section */}
                    {isExpanded && (
                      <div className="pt-3 border-t border-neutral-800 space-y-4">
                        {isLoadingPhotos ? (
                          <div className="py-6 text-center text-xs text-neutral-400">
                            Carregando fotos enviadas por {order.customerName}...
                          </div>
                        ) : loadedPhotos.length === 0 ? (
                          <div className="py-4 text-center text-xs text-neutral-500">
                            Nenhuma foto encontrada para este pedido.
                          </div>
                        ) : (
                          <>
                            {polaroidPhotos.length > 0 && (
                              <div className="space-y-2">
                                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>
                                    Fotos para Caixa de Polaroid ({polaroidPhotos.length})
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
                                  {polaroidPhotos.map((photo) => (
                                    <div
                                      key={photo.id}
                                      className="bg-neutral-900 border border-neutral-800 rounded-xl p-1.5 space-y-1.5"
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLightboxPhoto({
                                            photo,
                                            customerName: order.customerName,
                                            orderCode: order.orderCode,
                                          })
                                        }
                                        className="w-full aspect-square rounded-lg overflow-hidden bg-neutral-950 block cursor-pointer"
                                      >
                                        <img
                                          src={photo.dataUrl}
                                          alt={`Polaroid ${photo.index + 1}`}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      </button>
                                      <div className="flex items-center justify-between gap-1 px-0.5">
                                        <span className="text-[10px] font-mono tabular-nums text-neutral-400">
                                          #{photo.index + 1}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDownloadSinglePhoto(
                                              photo,
                                              order.customerName,
                                              order.orderCode
                                            )
                                          }
                                          className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                                        >
                                          <Download className="w-3 h-3" />
                                          <span>Baixar</span>
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {quadroPhotos.length > 0 && (
                              <div className="space-y-2">
                                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                                  <Frame className="w-3.5 h-3.5" />
                                  <span>
                                    Fotos para Quadro Borda Preta ({quadroPhotos.length} unidade(s))
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2.5">
                                  {quadroPhotos.map((photo) => (
                                    <div
                                      key={photo.id}
                                      className="bg-neutral-900 border border-neutral-800 rounded-xl p-1.5 space-y-1.5"
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setLightboxPhoto({
                                            photo,
                                            customerName: order.customerName,
                                            orderCode: order.orderCode,
                                          })
                                        }
                                        className="w-full aspect-[4/5] rounded-lg overflow-hidden bg-neutral-950 block cursor-pointer"
                                      >
                                        <img
                                          src={photo.dataUrl}
                                          alt={`Quadro ${photo.index + 1}`}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      </button>
                                      <div className="flex items-center justify-between gap-1 px-0.5">
                                        <span className="text-[10px] font-mono tabular-nums text-neutral-400">
                                          Quadro #{photo.index + 1}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDownloadSinglePhoto(
                                              photo,
                                              order.customerName,
                                              order.orderCode
                                            )
                                          }
                                          className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
                                        >
                                          <Download className="w-3 h-3" />
                                          <span>Baixar</span>
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : activeSubTab === 'galeria' ? (
        /* 4B. GALERIA CONFRA FIRE 2026 — UPLOAD EM LOTE E INDEXAÇÃO FACIAL */
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-neutral-100 flex items-center gap-2">
                <ScanFace className="w-4 h-4 text-amber-400" />
                <span>GALERIA CONFRA FIRE 2026 · Subir Várias Fotos</span>
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Escolha quantas fotos quiser de uma só vez (ou arraste aqui) para publicar imediatamente na página pública do álbum com busca por rosto.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-neutral-300">
                <span>{galleryStats.total} foto(s) no ar</span>
                <span className="text-neutral-600">·</span>
                <span className="text-amber-300">
                  {galleryStats.totalFaces} rosto(s)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '#galeria';
                }}
                className="px-3 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-amber-300 border border-neutral-700 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Ver Álbum Público</span>
              </button>
            </div>
          </div>

          {/* Upload Batch Panel + Drag & Drop */}
          <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-2xl space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 block">
                  Momento padrão do lote
                </label>
                <select
                  value={galleryUploadMoment}
                  onChange={(e) =>
                    setGalleryUploadMoment(e.target.value as ConfraGalleryMoment)
                  }
                  disabled={galleryUploading}
                  className="w-full min-h-[40px] px-3 bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl text-xs font-semibold text-neutral-100 focus:outline-none"
                >
                  {GALLERY_MOMENTS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400 block">
                  Crédito / Fotógrafo
                </label>
                <input
                  type="text"
                  value={galleryUploadPhotographer}
                  onChange={(e) => setGalleryUploadPhotographer(e.target.value)}
                  disabled={galleryUploading}
                  placeholder="Equipe de Mídia"
                  className="w-full min-h-[40px] px-3 bg-neutral-900 border border-neutral-700 focus:border-amber-400 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Drag & Drop + Multi-Select Area */}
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
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer space-y-2 ${
                isDragOverGallery
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-neutral-700 hover:border-amber-400/60 bg-neutral-900/50'
              }`}
            >
              <Upload className="w-7 h-7 text-amber-400 mx-auto" />
              <div className="text-sm font-bold text-neutral-100">
                Clique para escolher várias fotos de uma vez (ou arraste aqui)
              </div>
              <p className="text-xs text-neutral-400">
                Selecione 2, 10, 30 ou mais fotos juntas. Cada foto tem os rostos mapeados automaticamente ao subir.
              </p>
            </div>

            {/* Queued Multi-Photo Staging Preview */}
            {queuedGalleryFiles.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-neutral-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-amber-300 font-mono tabular-nums">
                    {queuedGalleryFiles.length} foto(s) pronta(s) para subir ao álbum público
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={galleryUploading}
                      onClick={() => galleryFileInputRef.current?.click()}
                      className="px-3 min-h-[36px] bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      + Adicionar Mais Fotos
                    </button>
                    <button
                      type="button"
                      disabled={galleryUploading}
                      onClick={handleClearQueuedPhotos}
                      className="px-3 min-h-[36px] bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-neutral-200 border border-neutral-800 text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      Limpar Fila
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
                          ? 'Subindo fotos...'
                          : `Subir ${queuedGalleryFiles.length} Foto(s) para o Site`}
                      </span>
                    </button>
                  </div>
                </div>

                {galleryUploadProgress && (
                  <div className="p-3 bg-neutral-900 border border-amber-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-amber-300 font-mono tabular-nums">
                      Foto {galleryUploadProgress.current} de {galleryUploadProgress.total} ·{' '}
                      {galleryUploadProgress.stage}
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
                            aria-label={`Remover ${item.title} da fila`}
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
                          onChange={(e) =>
                            handleUpdateQueuedPhoto(item.id, { title: e.target.value })
                          }
                          aria-label="Título da foto"
                          className="w-full px-2 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-100 focus:outline-none focus:border-amber-400"
                        />
                        <div className="flex items-center justify-between gap-1.5">
                          <select
                            value={item.moment}
                            disabled={galleryUploading}
                            onChange={(e) =>
                              handleUpdateQueuedPhoto(item.id, {
                                moment: e.target.value as ConfraGalleryMoment,
                              })
                            }
                            aria-label="Momento da foto"
                            className="flex-1 min-w-0 px-1.5 py-1 rounded-lg bg-neutral-950 border border-neutral-800 text-[11px] text-neutral-300 focus:outline-none"
                          >
                            {GALLERY_MOMENTS.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                          <span
                            className={`text-[10px] font-mono shrink-0 ${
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
                              ? 'Subindo...'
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

          {/* Search & Moment Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['Todas', ...GALLERY_MOMENTS] as const).map((moment) => (
                <button
                  key={moment}
                  type="button"
                  onClick={() => setGalleryMomentFilter(moment)}
                  className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer transition-colors border whitespace-nowrap shrink-0 ${
                    galleryMomentFilter === moment
                      ? 'bg-amber-400 text-neutral-950 border-amber-400 font-bold'
                      : 'bg-neutral-950 text-neutral-300 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  {moment}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={gallerySearch}
                onChange={(e) => setGallerySearch(e.target.value)}
                placeholder="Buscar título, momento ou fotógrafo..."
                className="w-full min-h-[38px] pl-9 pr-3 bg-neutral-950 border border-neutral-800 focus:border-amber-400 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Admin Gallery Grid */}
          {galleryLoading ? (
            <div className="py-12 text-center text-xs text-neutral-400">
              Carregando álbum GALERIA CONFRA FIRE 2026...
            </div>
          ) : filteredGalleryPhotos.length === 0 ? (
            <div className="py-12 px-4 text-center bg-neutral-950 border border-neutral-800 rounded-2xl space-y-2">
              <Images className="w-7 h-7 text-neutral-600 mx-auto" />
              <div className="text-sm font-semibold text-neutral-300">
                Nenhuma foto no álbum ainda
              </div>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                Clique em &ldquo;Subir Fotos e Detectar Rostos&rdquo; para publicar fotos na página pública da GALERIA CONFRA FIRE 2026.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredGalleryPhotos.map((photo) => {
                const faceCount = photo.faceCount ?? photo.faces?.length ?? 0;
                const isReindexing = reindexingPhotoId === photo.id;
                return (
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
                    <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold text-neutral-100 truncate">
                          {photo.title}
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                          <span
                            className={
                              faceCount > 0 ? 'text-emerald-400' : 'text-neutral-500'
                            }
                          >
                            {faceCount > 0
                              ? `${faceCount} rosto(s) indexado(s)`
                              : '0 rosto detectado'}
                          </span>
                          <span className="text-neutral-500 truncate">
                            {photo.photographer}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-2 border-t border-neutral-900">
                        <select
                          value={photo.moment}
                          onChange={(e) =>
                            handleGalleryMomentChange(
                              photo,
                              e.target.value as ConfraGalleryMoment
                            )
                          }
                          aria-label={`Momento da foto ${photo.title}`}
                          className="flex-1 min-w-0 min-h-[34px] px-2 bg-neutral-900 border border-neutral-800 rounded-lg text-[11px] font-semibold text-neutral-200 focus:outline-none focus:border-amber-400"
                        >
                          {GALLERY_MOMENTS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={isReindexing}
                          onClick={() => handleReindexGalleryPhoto(photo)}
                          title="Reprocessar detecção facial desta foto"
                          className="px-2.5 min-h-[34px] bg-neutral-900 hover:bg-neutral-800 text-amber-300 border border-neutral-800 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${isReindexing ? 'animate-spin' : ''}`}
                          />
                          <span>{isReindexing ? '...' : 'Rostos'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteGalleryPhoto(photo)}
                          title="Excluir foto da galeria"
                          className="px-2.5 min-h-[34px] bg-neutral-900 hover:bg-rose-500/20 text-neutral-400 hover:text-rose-300 border border-neutral-800 rounded-lg flex items-center justify-center cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* 4C. MOLDURA OFICIAL ÚNICA (GERAÇÃO FIRE · EDIÇÃO 2026) */
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-neutral-100 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-400" />
                <span>Moldura Oficial Única · Geração Fire (Edição 2026)</span>
              </h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Única opção disponível na cabine pública. Cada participante pode tirar ou enviar até 7 fotos e salvar em alta definição na galeria do celular.
              </p>
            </div>
            {modelFrameUrl && (
              <button
                type="button"
                onClick={() =>
                  saveConfraPhotoToGallery(
                    modelFrameUrl,
                    'modelo_geracao_fire_2026'
                  )
                }
                className="px-3.5 min-h-[38px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar Modelo</span>
              </button>
            )}
          </div>

          <div className="max-w-md mx-auto bg-neutral-950 border border-neutral-800 rounded-2xl p-4">
            <div className="aspect-[4/5] w-full rounded-xl overflow-hidden border border-neutral-800 bg-neutral-900 flex items-center justify-center">
              {renderingModel || !modelFrameUrl ? (
                <span className="text-xs text-neutral-500">
                  Renderizando moldura oficial...
                </span>
              ) : (
                <img
                  src={modelFrameUrl}
                  alt="Moldura Oficial Geração Fire Edição 2026"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Modal for Customer Order Photo */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="w-full max-w-lg bg-neutral-900 border border-neutral-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-neutral-800">
              <div className="min-w-0">
                <div className="text-xs font-bold text-amber-400 font-mono">
                  {lightboxPhoto.orderCode} ·{' '}
                  {lightboxPhoto.photo.productType === 'polaroid'
                    ? 'Caixa de Polaroid'
                    : 'Quadro Borda Preta'}{' '}
                  #{lightboxPhoto.photo.index + 1}
                </div>
                <div className="text-xs text-neutral-300 truncate">
                  {lightboxPhoto.customerName}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 text-neutral-400 hover:text-neutral-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-neutral-950 flex items-center justify-center max-h-[68vh]">
              <img
                src={lightboxPhoto.photo.dataUrl}
                alt="Foto do pedido"
                referrerPolicy="no-referrer"
                className="max-h-[62vh] w-auto object-contain rounded-lg"
              />
            </div>
            <div className="p-4 border-t border-neutral-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() =>
                  handleDownloadSinglePhoto(
                    lightboxPhoto.photo,
                    lightboxPhoto.customerName,
                    lightboxPhoto.orderCode
                  )
                }
                className="px-4 min-h-[40px] bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Baixar Foto em Alta Qualidade</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
                <span>{qrModal.title}</span>
              </h3>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="text-neutral-400 hover:text-neutral-200 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="p-3 bg-white rounded-2xl inline-block">
                <img
                  src={qrModal.dataUrl}
                  alt={qrModal.title}
                  className="w-52 h-52 object-contain"
                />
              </div>
              <p className="text-xs text-neutral-400">{qrModal.subtitle}</p>
              <button
                type="button"
                onClick={async () => {
                  await copyTextSafely(qrModal.url);
                  notify('Link copiado!', 'success');
                }}
                className="w-full min-h-[42px] bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs rounded-xl cursor-pointer"
              >
                Copiar Link Público
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
