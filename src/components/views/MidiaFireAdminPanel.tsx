import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Package,
  QrCode,
  RotateCcw,
  Search,
  Share2,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useApp } from '../../context/AppContext.js';
import { api } from '../../services/api.js';
import {
  LojaFireOrder,
  LojaFireOrderPhoto,
  LojaFireOrderStatus,
} from '../../types.js';
import {
  buildPublicUrl,
  copyTextSafely,
  isRunningOnDevPreviewOrigin,
  navigateToPublicRoute,
} from '../../utils/publicUrl.js';
import {
  buildJpegFile,
  savePreparedImageFiles,
} from '../../utils/confraPhotoRenderer.js';
import {
  ANO_NOVO_PRODUCTS,
  buildWhatsAppUrl,
  formatBRL,
  isAnoNovo2027Order,
  isMidiaFireOrder,
  MIDIA_FIRE_PIX_BENEFICIARY,
  MIDIA_FIRE_PIX_KEY,
  MIDIA_FIRE_POLAROID_EXTRA_PRICE,
  MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
  MIDIA_FIRE_STORE_TITLE,
  MIDIA_FIRE_WHATSAPP_DISPLAY,
  MIDIA_FIRE_WHATSAPP_LEADER,
  parseMidiaFirePhotoMeta,
} from '../../utils/midiaFireBridge.js';
import { HubHeader, HubMenuRow } from '../ui/HubMenuRow.js';
import { getDefaultTabForUser } from '../../utils/accessControl.js';

type StoreScreen = 'menu' | 'orders' | 'products' | 'share';
type OrderFilter = 'all' | 'pending' | 'paid' | 'delivered' | 'natal_2026' | 'ano_novo_2027';

const STATUS_LABELS: Record<LojaFireOrderStatus, string> = {
  anotado: 'Recebido',
  encomendado: 'Em produção',
  entregue: 'Entregue',
};

function formatOrderDate(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '—';
  }
}

function formatOrderDateTime(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function getOrderExtrasCount(order: LojaFireOrder): number {
  if (typeof order.extraPhotoCount === 'number') {
    return Math.max(0, order.extraPhotoCount);
  }
  return order.hasPolaroid
    ? Math.max(0, (Number(order.polaroidCount) || 0) - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS)
    : 0;
}

function summarizeOrderItems(order: LojaFireOrder): string {
  const isNewYear = isAnoNovo2027Order(order);
  const extras = getOrderExtrasCount(order);

  if (isNewYear) {
    if (order.productName) {
      return extras > 0
        ? `${order.productName} (+${extras} extra${extras > 1 ? 's' : ''})`
        : order.productName;
    }
    if (order.hasQuadro && order.hasPolaroid) {
      return extras > 0
        ? `Quadro + 5 fotos reveladas (+${extras} extra${extras > 1 ? 's' : ''})`
        : 'Quadro + 5 fotos reveladas';
    }
    if (order.hasPolaroid) {
      return extras > 0
        ? `5 fotos reveladas (+${extras} extra${extras > 1 ? 's' : ''})`
        : '5 fotos reveladas';
    }
    return 'Quadro com moldura';
  }

  // Legacy Natal 2026 orders keep original labels
  const parts: string[] = [];
  if (order.hasPolaroid && order.polaroidCount > 0) {
    parts.push(
      extras > 0
        ? `Caixinha Polaroid · ${order.polaroidCount} fotos (${extras} extra${extras > 1 ? 's' : ''})`
        : `Caixinha Polaroid · ${order.polaroidCount} fotos`
    );
  }
  if (order.hasQuadro && order.quadroCount > 0) {
    parts.push(`${order.quadroCount}× Quadro A4`);
  }
  return parts.join(' · ') || 'Pedido Natal 2026';
}

export const MidiaFireAdminPanel: React.FC = () => {
  const { user, notify, requestConfirm, openExternalUrl, setActiveTab } = useApp();
  const [screen, setScreen] = useState<StoreScreen>('menu');
  const [orders, setOrders] = useState<LojaFireOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [generatingQr, setGeneratingQr] = useState(false);

  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [orderPhotos, setOrderPhotos] = useState<LojaFireOrderPhoto[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const publicLink = useMemo(() => buildPublicUrl('/?loja=midia-fire'), []);
  const onDevOrigin = useMemo(() => isRunningOnDevPreviewOrigin(), []);
  const isAuthorizedStoreAdmin =
    user?.role === 'super_admin' || user?.role === 'media_admin';

  useEffect(() => {
    setLoading(true);
    const timeout = window.setTimeout(() => setLoading(false), 3000);
    const unsub = api.subscribeLojaFireOrders((allOrders) => {
      setOrders(allOrders.filter(isMidiaFireOrder));
      setLoading(false);
    });
    return () => {
      window.clearTimeout(timeout);
      unsub();
    };
  }, []);

  const activeOrder = useMemo(
    () => (activeOrderId ? orders.find((o) => o.id === activeOrderId) || null : null),
    [orders, activeOrderId]
  );

  const ensureQrGenerated = useCallback(async () => {
    if (qrDataUrl) return;
    setGeneratingQr(true);
    try {
      const url = await QRCode.toDataURL(publicLink, {
        width: 480,
        margin: 2,
        color: { dark: '#060E1F', light: '#ffffff' },
      });
      setQrDataUrl(url);
    } catch {
      notify('Não foi possível gerar o QR Code.', 'error');
    } finally {
      setGeneratingQr(false);
    }
  }, [qrDataUrl, publicLink, notify]);

  const stats = useMemo(() => {
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
    const pendingOrders = orders.filter((o) => o.paymentStatus !== 'paid');
    const natalPaidOrders = paidOrders.filter((o) => !isAnoNovo2027Order(o));
    const anoNovoPaidOrders = paidOrders.filter((o) => isAnoNovo2027Order(o));
    const natalOrdersCount = orders.filter((o) => !isAnoNovo2027Order(o)).length;
    const anoNovoOrdersCount = orders.filter((o) => isAnoNovo2027Order(o)).length;

    const confirmedCashbox = paidOrders.reduce(
      (sum, o) => sum + (Number(o.paidAmount) || Number(o.totalAmount) || 0),
      0
    );
    const natalCashbox = natalPaidOrders.reduce(
      (sum, o) => sum + (Number(o.paidAmount) || Number(o.totalAmount) || 0),
      0
    );
    const anoNovoCashbox = anoNovoPaidOrders.reduce(
      (sum, o) => sum + (Number(o.paidAmount) || Number(o.totalAmount) || 0),
      0
    );
    const pendingAmount = pendingOrders.reduce(
      (sum, o) => sum + (Number(o.totalAmount) || 0),
      0
    );
    const polaroidBoxes = orders.filter((o) => o.hasPolaroid && o.polaroidCount > 0).length;
    const polaroidExtrasTotal = orders.reduce(
      (sum, o) => sum + getOrderExtrasCount(o),
      0
    );
    const totalFrames = orders.reduce((sum, o) => sum + (Number(o.quadroCount) || 0), 0);
    return {
      confirmedCashbox,
      natalCashbox,
      anoNovoCashbox,
      natalOrdersCount,
      anoNovoOrdersCount,
      pendingAmount,
      paidCount: paidOrders.length,
      pendingCount: pendingOrders.length,
      polaroidBoxes,
      polaroidExtrasTotal,
      totalFrames,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (filter === 'pending' && order.paymentStatus === 'paid') return false;
      if (filter === 'paid' && order.paymentStatus !== 'paid') return false;
      if (filter === 'delivered' && order.orderStatus !== 'entregue') return false;
      if (filter === 'natal_2026' && isAnoNovo2027Order(order)) return false;
      if (filter === 'ano_novo_2027' && !isAnoNovo2027Order(order)) return false;
      if (q) {
        return (
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.toLowerCase().includes(q) ||
          order.orderCode.toLowerCase().includes(q) ||
          summarizeOrderItems(order).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, filter, search]);

  const polaroidModalPhotos = useMemo(
    () =>
      orderPhotos
        .filter((p) => p.productType === 'polaroid')
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0)),
    [orderPhotos]
  );

  const quadroModalPhotos = useMemo(
    () =>
      orderPhotos
        .filter((p) => p.productType === 'quadro')
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0)),
    [orderPhotos]
  );

  const handleCopyLink = async () => {
    const ok = await copyTextSafely(publicLink);
    if (ok) {
      setCopiedLink(true);
      notify(`Link da ${MIDIA_FIRE_STORE_TITLE} copiado!`, 'success');
      window.setTimeout(() => setCopiedLink(false), 2500);
    } else {
      notify(`Link: ${publicLink}`, 'info');
    }
  };

  const handleOpenOrderDetails = async (order: LojaFireOrder) => {
    setActiveOrderId(order.id);
    setOrderPhotos([]);
    setLoadingPhotos(true);
    try {
      const ids = [...(order.polaroidPhotoIds || []), ...(order.quadroPhotoIds || [])];
      const photos = await api.getLojaFireOrderPhotos(ids);
      setOrderPhotos(photos);
    } catch {
      notify('Não foi possível carregar as fotos deste pedido.', 'error');
    } finally {
      setLoadingPhotos(false);
    }
  };

  const handleDownloadPhoto = async (photo: LojaFireOrderPhoto) => {
    try {
      const file = await buildJpegFile(
        photo.dataUrl,
        photo.filename || `${photo.productType}_${photo.index + 1}`
      );
      const res = await savePreparedImageFiles([file]);
      if (res !== 'cancelled') {
        notify('Imagem pronta para salvar!', 'success');
      }
    } catch {
      notify('Não foi possível baixar a imagem agora.', 'error');
    }
  };

  const handleConfirmPayment = async (order: LojaFireOrder) => {
    if (!isAuthorizedStoreAdmin) {
      notify('Somente o administrador autorizado pode confirmar pagamentos.', 'error');
      return;
    }
    const confirmed = await requestConfirm({
      title: `Confirmar pagamento de ${order.orderCode}?`,
      message: `Você já conferiu o depósito de ${formatBRL(order.totalAmount)} no banco (${MIDIA_FIRE_PIX_KEY}) para ${order.customerName}? Somente pedidos confirmados entram no caixa.`,
      confirmLabel: 'Confirmar recebimento',
      danger: false,
    });
    if (!confirmed) return;

    setBusyOrderId(order.id);
    try {
      const updated = await api.confirmLojaFireOrderPayment(order.id);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      notify(`Pagamento confirmado para ${order.orderCode}!`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao confirmar pagamento.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRevertPayment = async (order: LojaFireOrder) => {
    if (!isAuthorizedStoreAdmin) {
      notify('Somente o administrador autorizado pode desfazer confirmações.', 'error');
      return;
    }
    const confirmed = await requestConfirm({
      title: `Desfazer confirmação de ${order.orderCode}?`,
      message: `O pedido de ${order.customerName} sairá do caixa e voltará para "Aguardando confirmação".`,
      confirmLabel: 'Desfazer confirmação',
      danger: false,
    });
    if (!confirmed) return;

    setBusyOrderId(order.id);
    try {
      const updated = await api.revertLojaFireOrderPayment(order.id);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      notify(`Pedido ${order.orderCode} voltou para Aguardando confirmação.`, 'info');
    } catch (err: any) {
      notify(err?.message || 'Erro ao desfazer confirmação.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleStatusChange = async (order: LojaFireOrder, nextStatus: LojaFireOrderStatus) => {
    if (!isAuthorizedStoreAdmin) {
      notify('Somente administradores podem alterar o status do pedido.', 'error');
      return;
    }
    setBusyOrderId(order.id);
    try {
      const updated = await api.updateLojaFireOrderStatus(order.id, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      notify(`Status do pedido ${order.orderCode}: ${STATUS_LABELS[nextStatus]}.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao atualizar status do pedido.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: LojaFireOrder) => {
    if (!isAuthorizedStoreAdmin) {
      notify('Somente administradores podem excluir pedidos.', 'error');
      return;
    }
    const confirmed = await requestConfirm({
      title: `Excluir pedido ${order.orderCode}?`,
      message: `Esta ação remove o pedido de ${order.customerName} e as fotos associadas a ele.`,
      confirmLabel: 'Excluir pedido',
      danger: true,
    });
    if (!confirmed) return;

    setBusyOrderId(order.id);
    try {
      await api.deleteLojaFireOrder(order);
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      if (activeOrderId === order.id) {
        setActiveOrderId(null);
        setOrderPhotos([]);
      }
      notify(`Pedido ${order.orderCode} excluído.`, 'info');
    } catch (err: any) {
      notify(err?.message || 'Erro ao excluir pedido.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleOpenWhatsApp = (order: LojaFireOrder) => {
    const itemsText = summarizeOrderItems(order);
    const storeLabel = isAnoNovo2027Order(order) ? MIDIA_FIRE_STORE_TITLE : 'Loja MIDIA FIRE (Natal 2026)';
    const msg = `Olá, ${order.customerName}! Sobre seu pedido ${order.orderCode} na ${storeLabel} (${itemsText} — Total: ${formatBRL(order.totalAmount)}): estamos entrando em contato para confirmar o pagamento e a entrega.`;
    const url = buildWhatsAppUrl(order.customerPhone, msg);
    if (openExternalUrl) {
      openExternalUrl(url);
    } else {
      void copyTextSafely(url);
      notify('Link do WhatsApp copiado!', 'info');
    }
  };

  const screenTitleMap: Record<StoreScreen, string> = {
    menu: 'Loja de Ano Novo 2027',
    orders: 'Pedidos',
    products: 'Produtos',
    share: 'Compartilhar loja',
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-20 animate-in fade-in duration-200">
      <HubHeader
        title={screenTitleMap[screen]}
        backLabel={screen === 'menu' ? 'Voltar para o início' : 'Voltar para Loja'}
        onBack={() => {
          if (screen === 'menu') {
            setActiveTab(getDefaultTabForUser(user));
          } else {
            setScreen('menu');
          }
        }}
      />

      {/* MENU HUB: LOJA */}
      {screen === 'menu' && (
        <div className="space-y-4">
          <div className="ptb-highlight-card p-5 sm:p-6 space-y-2.5">
            <div className="text-xs sm:text-sm font-medium ptb-highlight-muted">
              Caixa confirmado (somente pedidos pagos)
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-white tracking-tight">
              {formatBRL(stats.confirmedCashbox)}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm font-mono tabular-nums text-white/90">
              <span>
                <span className="ptb-highlight-muted font-sans mr-1.5">Aguardando confirmação:</span>
                {formatBRL(stats.pendingAmount)}
              </span>
              {orders.length > 0 && (
                <span className="text-xs ptb-highlight-muted font-sans">
                  {stats.paidCount} confirmado(s) · {stats.pendingCount} aguardando
                </span>
              )}
            </div>
            {(stats.natalCashbox > 0 || stats.natalOrdersCount > 0) && (
              <div className="pt-2 border-t border-white/15 flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-white/85">
                <span>Natal 2026: {formatBRL(stats.natalCashbox)}</span>
                <span>Ano Novo 2027: {formatBRL(stats.anoNovoCashbox)}</span>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <HubMenuRow
              icon={ShoppingBag}
              title="Pedidos"
              description="Confirmação Pix, fotos e entregas"
              badge={orders.length > 0 ? orders.length : undefined}
              onClick={() => setScreen('orders')}
            />

            <HubMenuRow
              icon={Package}
              title="Produtos"
              description="Quadro + 5 fotos, 5 fotos e Quadro"
              onClick={() => setScreen('products')}
            />

            <HubMenuRow
              icon={Share2}
              title="Compartilhar loja"
              description="Link e QR Code"
              onClick={() => {
                setScreen('share');
                void ensureQrGenerated();
              }}
            />

            <HubMenuRow
              icon={ExternalLink}
              title="Abrir loja"
              description="Ver como o cliente"
              onClick={() => navigateToPublicRoute('loja-midia-fire')}
            />
          </div>
        </div>
      )}

      {/* SUB-SCREEN 1: PEDIDOS */}
      {screen === 'orders' && (
        <div className="space-y-3.5">
          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                ['all', `Todos (${orders.length})`],
                ['pending', `Aguardando${stats.pendingCount > 0 ? ` (${stats.pendingCount})` : ''}`],
                ['paid', `Confirmados${stats.paidCount > 0 ? ` (${stats.paidCount})` : ''}`],
                ['delivered', 'Entregues'],
                ...(stats.natalOrdersCount > 0
                  ? ([
                      ['ano_novo_2027', `Ano Novo (${stats.anoNovoOrdersCount})`],
                      ['natal_2026', `Natal (${stats.natalOrdersCount})`],
                    ] as [OrderFilter, string][])
                  : []),
              ] as [OrderFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3.5 min-h-[36px] rounded-full text-xs font-bold cursor-pointer whitespace-nowrap transition-colors shrink-0 ${
                  filter === key
                    ? 'bg-ptb-gold text-ptb-on-gold'
                    : 'ptb-card text-ptb-text-secondary hover:text-ptb-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-ptb-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nome, código ou telefone"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl bg-ptb-card border border-ptb-border focus:border-ptb-gold focus:outline-none text-xs sm:text-sm text-ptb-text placeholder:text-ptb-text-muted"
            />
          </div>

          {loading ? (
            <div className="py-12 ptb-card text-center text-xs text-ptb-text-secondary flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-ptb-gold-text" />
              <span>Carregando pedidos...</span>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="py-12 px-6 ptb-card text-center space-y-1">
              <div className="text-sm font-bold text-ptb-text">
                Nenhum pedido encontrado
              </div>
              <p className="text-xs text-ptb-text-secondary">
                Compartilhe o link da {MIDIA_FIRE_STORE_TITLE} para receber pedidos.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredOrders.map((order) => {
                const isPaid = order.paymentStatus === 'paid';
                const isBusy = busyOrderId === order.id;
                const totalPhotos = (order.polaroidCount || 0) + (order.quadroCount || 0);
                const extras = getOrderExtrasCount(order);
                const isNewYear = isAnoNovo2027Order(order);
                return (
                  <article key={order.id} className="ptb-card p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                          <span className="font-mono font-bold text-ptb-text-secondary">
                            {order.orderCode}
                          </span>
                          <span className="text-ptb-text-muted" aria-hidden="true">·</span>
                          <span className="text-ptb-text-secondary font-mono tabular-nums">
                            {formatOrderDate(order.createdAt)}
                          </span>
                          <span className="text-ptb-text-muted" aria-hidden="true">·</span>
                          <span
                            className={`font-bold ${
                              isPaid ? 'text-emerald-700 dark:text-emerald-400' : 'text-ptb-gold-text'
                            }`}
                          >
                            {isPaid ? 'Confirmado' : 'Aguardando confirmação'}
                          </span>
                          {!isNewYear && (
                            <>
                              <span className="text-ptb-text-muted" aria-hidden="true">·</span>
                              <span className="text-ptb-text-muted font-semibold">Natal 2026</span>
                            </>
                          )}
                        </div>

                        <h3 className="text-base font-extrabold text-ptb-text truncate">
                          {order.customerName}
                        </h3>
                        <div className="text-xs text-ptb-text-secondary">
                          {summarizeOrderItems(order)}
                          {extras > 0 ? ` · ${extras} foto${extras > 1 ? 's' : ''} extra` : ''}
                        </div>
                        <div className="text-[11px] font-mono text-ptb-text-muted tabular-nums">
                          WhatsApp: {order.customerPhone}
                        </div>
                        {isPaid && order.confirmedByAdminName && (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            Confirmado por {order.confirmedByAdminName}
                            {order.paidConfirmedAt ? ` em ${formatOrderDateTime(order.paidConfirmedAt)}` : ''}
                          </div>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-lg font-extrabold font-mono tabular-nums text-ptb-text">
                          {formatBRL(order.totalAmount)}
                        </div>
                        <div className="text-[11px] text-ptb-text-muted tabular-nums">
                          {totalPhotos} foto{totalPhotos === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>

                    {/* Card Controls */}
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleOpenOrderDetails(order)}
                          className="min-h-[42px] px-3 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border text-ptb-text text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-ptb-gold-text" />
                          <span>Ver fotos ({totalPhotos})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenWhatsApp(order)}
                          className="min-h-[42px] px-3 rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border text-ptb-text text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                          <span>WhatsApp</span>
                        </button>
                      </div>

                      {!isPaid && isAuthorizedStoreAdmin && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmPayment(order)}
                          className="w-full min-h-[40px] rounded-xl bg-ptb-gold hover:bg-ptb-gold-hover disabled:opacity-50 text-ptb-on-gold text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.3]" />
                          <span>Confirmar pagamento</span>
                        </button>
                      )}

                      {isAuthorizedStoreAdmin && (
                        <div className="relative">
                          <select
                            aria-label={`Status de produção do pedido ${order.orderCode}`}
                            disabled={isBusy}
                            value={order.orderStatus}
                            onChange={(e) =>
                              void handleStatusChange(order, e.target.value as LojaFireOrderStatus)
                            }
                            className="w-full min-h-[42px] px-3 rounded-xl bg-ptb-surface border border-ptb-border text-xs font-bold text-ptb-text text-center focus:outline-none focus:border-ptb-gold cursor-pointer"
                          >
                            <option value="anotado">Status: Recebido</option>
                            <option value="encomendado">Status: Em produção</option>
                            <option value="entregue">Status: Entregue</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-SCREEN 2: PRODUTOS */}
      {screen === 'products' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="ptb-card p-4 space-y-1">
              <div className="text-xs text-ptb-text-secondary">Pacotes de fotos</div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-ptb-text">
                {stats.polaroidBoxes}
              </div>
              <div className="text-[11px] text-ptb-text-muted">
                {stats.polaroidExtrasTotal > 0
                  ? `${stats.polaroidExtrasTotal} foto(s) extras (+${formatBRL(
                      stats.polaroidExtrasTotal * MIDIA_FIRE_POLAROID_EXTRA_PRICE
                    )})`
                  : '5 fotos inclusas/pedido'}
              </div>
            </div>

            <div className="ptb-card p-4 space-y-1">
              <div className="text-xs text-ptb-text-secondary">Quadros com moldura</div>
              <div className="text-2xl font-extrabold font-mono tabular-nums text-ptb-text">
                {stats.totalFrames}
              </div>
              <div className="text-[11px] text-ptb-text-muted">Papel cartão branco · A4</div>
            </div>
          </div>

          <div className="space-y-3">
            {ANO_NOVO_PRODUCTS.map((product) => (
              <div
                key={product.slug}
                className="ptb-card p-4 flex items-center justify-between gap-4"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-ptb-text">{product.name}</span>
                    {product.badge && (
                      <span className="text-[11px] font-bold text-ptb-gold-text">
                        ★ {product.badge}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ptb-text-secondary">
                    {product.description}
                  </div>
                </div>
                <div className="text-base font-extrabold font-mono tabular-nums text-ptb-gold-text shrink-0">
                  {formatBRL(product.basePrice)}
                </div>
              </div>
            ))}
          </div>

          <div className="ptb-card p-4 space-y-1 text-xs text-ptb-text-secondary">
            <div>
              Chave Pix ({MIDIA_FIRE_PIX_BENEFICIARY}):{' '}
              <span className="font-mono font-semibold text-ptb-text">{MIDIA_FIRE_PIX_KEY}</span>
            </div>
            <div>
              Atendimento: <span className="font-semibold text-ptb-text">{MIDIA_FIRE_WHATSAPP_LEADER}</span> ·{' '}
              <span className="font-mono text-ptb-text">{MIDIA_FIRE_WHATSAPP_DISPLAY}</span>
            </div>
          </div>
        </div>
      )}

      {/* SUB-SCREEN 3: COMPARTILHAR LOJA */}
      {screen === 'share' && (
        <div className="space-y-4">
          <div className="ptb-card p-5 space-y-4 text-center">
            {generatingQr ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-ptb-text-secondary">
                <Loader2 className="w-4 h-4 animate-spin text-ptb-gold-text" />
                <span>Gerando QR Code...</span>
              </div>
            ) : qrDataUrl ? (
              <div className="space-y-3">
                <div className="p-3 bg-white rounded-2xl inline-block border border-ptb-border">
                  <img
                    src={qrDataUrl}
                    alt="QR Code Loja de Ano Novo 2027"
                    className="w-52 h-52 object-contain"
                  />
                </div>
                <p className="text-xs text-ptb-text-secondary max-w-xs mx-auto">
                  Aponte a câmera para abrir a {MIDIA_FIRE_STORE_TITLE} (MIDIA FIRE).
                </p>
              </div>
            ) : (
              <div className="py-8 flex flex-col items-center gap-2 text-xs text-ptb-text-secondary">
                <QrCode className="w-8 h-8 text-ptb-gold-text" />
                <span>QR Code indisponível</span>
              </div>
            )}

            <div className="p-3 bg-ptb-bg border border-ptb-border rounded-xl text-left">
              <div className="text-[11px] font-medium text-ptb-text-muted">Link público</div>
              <div className="text-xs font-mono text-ptb-text truncate mt-0.5">{publicLink}</div>
              {onDevOrigin && (
                <div className="text-[11px] text-ptb-gold-text mt-1">
                  O link copiado usa o endereço público compartilhado do aplicativo.
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="ptb-btn-gold min-h-[44px] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedLink ? 'Link copiado!' : 'Copiar link'}</span>
              </button>

              <button
                type="button"
                onClick={() => navigateToPublicRoute('loja-midia-fire')}
                className="min-h-[44px] bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border text-ptb-text text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <ExternalLink className="w-4 h-4 text-ptb-gold-text" />
                <span>Abrir loja</span>
              </button>
            </div>

            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download="QR_Loja_Midia_Fire.png"
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-ptb-gold-text hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar imagem do QR Code</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* Order Details & Photos Modal (Includes Desfazer Pago and Excluir with confirmation) */}
      {activeOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveOrderId(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[88dvh] bg-ptb-card border border-ptb-border-strong rounded-2xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-ptb-border flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-mono font-bold text-ptb-gold-text">
                    {activeOrder.orderCode}
                  </span>
                  <span className="text-ptb-text-muted">·</span>
                  <span className="text-ptb-text-secondary font-mono tabular-nums">
                    {formatOrderDateTime(activeOrder.createdAt)}
                  </span>
                  <span className="text-ptb-text-muted">·</span>
                  <span
                    className={`font-bold ${
                      activeOrder.paymentStatus === 'paid'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-ptb-gold-text'
                    }`}
                  >
                    {activeOrder.paymentStatus === 'paid' ? 'Confirmado' : 'Aguardando confirmação'}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-bold text-ptb-text truncate">
                  {activeOrder.customerName} · {activeOrder.customerPhone}
                </h3>
                <p className="text-xs text-ptb-text-secondary">
                  {summarizeOrderItems(activeOrder)}
                  {getOrderExtrasCount(activeOrder) > 0
                    ? ` · ${getOrderExtrasCount(activeOrder)} foto(s) extra`
                    : ''}{' '}
                  · Total {formatBRL(activeOrder.totalAmount)}
                  {activeOrder.paymentStatus === 'paid' && activeOrder.confirmedByAdminName
                    ? ` · Confirmado por ${activeOrder.confirmedByAdminName}${
                        activeOrder.paidConfirmedAt
                          ? ` em ${formatOrderDateTime(activeOrder.paidConfirmedAt)}`
                          : ''
                      }`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveOrderId(null)}
                aria-label="Fechar detalhes do pedido"
                className="min-h-[38px] min-w-[38px] rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Order Management Controls inside Details Modal */}
            <div className="px-4 py-3 bg-ptb-bg border-b border-ptb-border flex flex-wrap items-center gap-2 shrink-0">
              {isAuthorizedStoreAdmin && (
                activeOrder.paymentStatus !== 'paid' ? (
                  <button
                    type="button"
                    disabled={busyOrderId === activeOrder.id}
                    onClick={() => void handleConfirmPayment(activeOrder)}
                    className="px-3 min-h-[36px] rounded-xl bg-ptb-gold hover:bg-ptb-gold-hover disabled:opacity-50 text-ptb-on-gold text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirmar pagamento</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyOrderId === activeOrder.id}
                    onClick={() => void handleRevertPayment(activeOrder)}
                    className="px-3 min-h-[36px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border disabled:opacity-50 text-ptb-text text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Desfazer confirmação</span>
                  </button>
                )
              )}

              <button
                type="button"
                onClick={() => handleOpenWhatsApp(activeOrder)}
                className="px-3 min-h-[36px] rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>

              {isAuthorizedStoreAdmin && (
                <>
                  <select
                    aria-label={`Status do pedido ${activeOrder.orderCode}`}
                    disabled={busyOrderId === activeOrder.id}
                    value={activeOrder.orderStatus}
                    onChange={(e) =>
                      void handleStatusChange(activeOrder, e.target.value as LojaFireOrderStatus)
                    }
                    className="min-h-[36px] px-2.5 rounded-xl bg-ptb-card border border-ptb-border-strong text-xs font-semibold text-ptb-text focus:outline-none focus:border-ptb-gold cursor-pointer"
                  >
                    <option value="anotado">Recebido</option>
                    <option value="encomendado">Em produção</option>
                    <option value="entregue">Entregue</option>
                  </select>

                  <button
                    type="button"
                    disabled={busyOrderId === activeOrder.id}
                    onClick={() => void handleDeleteOrder(activeOrder)}
                    className="ml-auto px-3 min-h-[36px] rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir pedido</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6">
              {loadingPhotos ? (
                <div className="py-12 text-center text-xs text-ptb-text-secondary flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-ptb-gold-text" />
                  <span>Carregando fotos em alta qualidade...</span>
                </div>
              ) : orderPhotos.length === 0 ? (
                <div className="py-10 text-center text-xs text-ptb-text-secondary">
                  Nenhuma foto encontrada para este pedido.
                </div>
              ) : (
                <>
                  {quadroModalPhotos.length > 0 && (
                    <section className="space-y-3">
                      <h4 className="text-xs sm:text-sm font-bold text-ptb-gold-text">
                        Foto do quadro — Papel cartão branco (A4 · 21 × 29,7 cm)
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {quadroModalPhotos.map((photo, idx) => {
                          const meta = parseMidiaFirePhotoMeta(photo.filename, 'quadro');
                          return (
                            <div
                              key={photo.id}
                              className="bg-ptb-bg border-2 border-ptb-gold/50 rounded-xl overflow-hidden flex flex-col"
                            >
                              <div className="aspect-[4/5] bg-black flex items-center justify-center overflow-hidden">
                                <img
                                  src={photo.dataUrl}
                                  alt={`Foto do quadro ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="p-3 space-y-2">
                                <div className="space-y-0.5">
                                  <div className="text-xs font-bold text-ptb-text">
                                    Foto do quadro{quadroModalPhotos.length > 1 ? ` ${idx + 1}` : ''}
                                  </div>
                                  <div className="text-[11px] text-ptb-text-secondary">
                                    {meta.sizeLabel} · {meta.originLabel}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadPhoto(photo)}
                                  className="w-full min-h-[36px] rounded-lg bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 stroke-[2.3]" />
                                  <span>Baixar Imagem</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {polaroidModalPhotos.length > 0 && (
                    <section className="space-y-3">
                      <h4 className="text-xs sm:text-sm font-bold text-ptb-gold-text">
                        Fotos para revelar ({polaroidModalPhotos.length} foto{polaroidModalPhotos.length === 1 ? '' : 's'}
                        {getOrderExtrasCount(activeOrder) > 0
                          ? ` · ${getOrderExtrasCount(activeOrder)} extra${getOrderExtrasCount(activeOrder) > 1 ? 's' : ''}`
                          : ''}
                        )
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {polaroidModalPhotos.map((photo, idx) => {
                          const meta = parseMidiaFirePhotoMeta(photo.filename, 'polaroid');
                          const isExtra =
                            meta.isExtraPolaroid || idx >= MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS;
                          return (
                            <div
                              key={photo.id}
                              className="bg-ptb-bg border border-ptb-border rounded-xl overflow-hidden flex flex-col"
                            >
                              <div className="aspect-[4/5] bg-black flex items-center justify-center overflow-hidden">
                                <img
                                  src={photo.dataUrl}
                                  alt={`Foto ${idx + 1} para revelar`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="p-3 space-y-2">
                                <div className="space-y-0.5">
                                  <div className="text-xs font-bold text-ptb-text">
                                    Foto {idx + 1}
                                    {isExtra ? ' · Extra (+R$ 2,00)' : ' · Inclusa no pacote'}
                                  </div>
                                  <div className="text-[11px] text-ptb-text-secondary">
                                    {meta.originLabel}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadPhoto(photo)}
                                  className="w-full min-h-[36px] rounded-lg bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5 stroke-[2.3]" />
                                  <span>Baixar Imagem</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
