import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Loader2,
  MessageCircle,
  QrCode,
  RotateCcw,
  Search,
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
  buildWhatsAppUrl,
  formatBRL,
  isMidiaFireOrder,
  MIDIA_FIRE_PIX_KEY,
  MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
  parseMidiaFirePhotoMeta,
} from '../../utils/midiaFireBridge.js';

type OrderFilter = 'all' | 'pending' | 'paid' | 'delivered';

const STATUS_LABELS: Record<LojaFireOrderStatus, string> = {
  anotado: 'Recebido',
  encomendado: 'Em produção',
  entregue: 'Entregue',
};

function formatOrderDate(iso?: string): string {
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

function summarizeOrderItems(order: LojaFireOrder): string {
  const parts: string[] = [];
  if (order.hasPolaroid && order.polaroidCount > 0) {
    const extras = Math.max(0, order.polaroidCount - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS);
    parts.push(
      extras > 0
        ? `Caixinha Polaroid (${order.polaroidCount} fotos: 5 + ${extras} extras)`
        : `Caixinha Polaroid (${order.polaroidCount} fotos)`
    );
  }
  if (order.hasQuadro && order.quadroCount > 0) {
    parts.push(`${order.quadroCount}× Quadro A4 (21 × 29,7 cm)`);
  }
  return parts.join(' · ') || 'Pedido MIDIA FIRE';
}

export const MidiaFireAdminPanel: React.FC = () => {
  const { user, notify, requestConfirm, openExternalUrl } = useApp();
  const [orders, setOrders] = useState<LojaFireOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const [activeOrder, setActiveOrder] = useState<LojaFireOrder | null>(null);
  const [orderPhotos, setOrderPhotos] = useState<LojaFireOrderPhoto[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const publicLink = useMemo(() => buildPublicUrl('/?loja=midia-fire'), []);
  const onDevOrigin = useMemo(() => isRunningOnDevPreviewOrigin(), []);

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

  const stats = useMemo(() => {
    const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
    const pendingOrders = orders.filter((o) => o.paymentStatus !== 'paid');
    const confirmedCashbox = paidOrders.reduce(
      (sum, o) => sum + (Number(o.paidAmount) || Number(o.totalAmount) || 0),
      0
    );
    const pendingAmount = pendingOrders.reduce(
      (sum, o) => sum + (Number(o.totalAmount) || 0),
      0
    );
    const polaroidBoxes = orders.filter((o) => o.hasPolaroid && o.polaroidCount > 0).length;
    const polaroidExtrasTotal = orders.reduce(
      (sum, o) =>
        sum +
        (o.hasPolaroid
          ? Math.max(0, (Number(o.polaroidCount) || 0) - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS)
          : 0),
      0
    );
    const totalFrames = orders.reduce((sum, o) => sum + (Number(o.quadroCount) || 0), 0);
    return {
      confirmedCashbox,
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
      if (q) {
        return (
          order.customerName.toLowerCase().includes(q) ||
          order.customerPhone.toLowerCase().includes(q) ||
          order.orderCode.toLowerCase().includes(q)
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
      notify('Link da Loja MIDIA FIRE copiado!', 'success');
      window.setTimeout(() => setCopiedLink(false), 2500);
    } else {
      notify(`Link: ${publicLink}`, 'info');
    }
  };

  const handleOpenQr = async () => {
    try {
      const url = await QRCode.toDataURL(publicLink, {
        width: 480,
        margin: 2,
        color: { dark: '#060E1F', light: '#ffffff' },
      });
      setQrDataUrl(url);
      setQrOpen(true);
    } catch {
      notify('Não foi possível gerar o QR Code.', 'error');
    }
  };

  const handleOpenOrderPhotos = async (order: LojaFireOrder) => {
    setActiveOrder(order);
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
    setBusyOrderId(order.id);
    try {
      await api.confirmLojaFireOrderPayment(order.id, order.totalAmount, {
        uid: user?.uid,
        name: user?.name || user?.email || 'Administrador',
      });
      notify(`Pagamento confirmado para ${order.orderCode}!`, 'success');
    } catch {
      notify('Erro ao confirmar pagamento.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleRevertPayment = async (order: LojaFireOrder) => {
    setBusyOrderId(order.id);
    try {
      await api.revertLojaFireOrderPayment(order.id);
      notify(`Pagamento de ${order.orderCode} voltou para pendente.`, 'info');
    } catch {
      notify('Erro ao reverter pagamento.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleStatusChange = async (order: LojaFireOrder, nextStatus: LojaFireOrderStatus) => {
    setBusyOrderId(order.id);
    try {
      await api.updateLojaFireOrderStatus(order.id, nextStatus);
      notify(`Status do pedido ${order.orderCode}: ${STATUS_LABELS[nextStatus]}.`, 'success');
    } catch {
      notify('Erro ao atualizar status do pedido.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: LojaFireOrder) => {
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
      if (activeOrder?.id === order.id) {
        setActiveOrder(null);
        setOrderPhotos([]);
      }
      notify(`Pedido ${order.orderCode} excluído.`, 'info');
    } catch {
      notify('Erro ao excluir pedido.', 'error');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleOpenWhatsApp = (order: LojaFireOrder) => {
    const itemsText = summarizeOrderItems(order);
    const msg = `Olá, ${order.customerName}! Recebemos seu pedido ${order.orderCode} na Loja MIDIA FIRE (${itemsText} — Total: ${formatBRL(order.totalAmount)}). Estamos entrando em contato para confirmar o pagamento e a entrega!`;
    const url = buildWhatsAppUrl(order.customerPhone, msg);
    if (openExternalUrl) {
      openExternalUrl(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Public Store Link */}
      <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="text-base sm:text-lg font-bold text-ptb-text flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-ptb-gold-text" />
              <span>Loja MIDIA FIRE · Natal 2026</span>
            </h2>
            <p className="text-xs text-ptb-text-secondary">
              Caixa, pedidos de Caixinha Polaroid (R$ 10 + R$ 2/extra) e Quadro decorativo A4 (R$ 10 cada). Pix: {MIDIA_FIRE_PIX_KEY}.
            </p>
          </div>
          <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
            {orders.length} pedido(s)
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 bg-ptb-bg border border-ptb-border rounded-xl">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-medium text-ptb-text-muted">
              Link público da loja
            </div>
            <div className="text-xs font-mono text-ptb-text-soft truncate">{publicLink}</div>
            {onDevOrigin && (
              <div className="text-[11px] text-ptb-gold-text/80 mt-0.5">
                O link copiado usa o endereço público compartilhado do aplicativo.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="px-3 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border-strong text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copiedLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedLink ? 'Copiado' : 'Copiar'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                navigateToPublicRoute('loja-midia-fire');
              }}
              className="px-3 min-h-[38px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir Loja</span>
            </button>

            <button
              type="button"
              onClick={() => void handleOpenQr()}
              className="px-3 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text border border-ptb-border-strong text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-ptb-gold-text" />
              <span>QR Code</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cashbox KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ptb-text-secondary">Caixa confirmado</div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatBRL(stats.confirmedCashbox)}
          </div>
          <div className="text-[11px] text-ptb-text-muted tabular-nums">
            {stats.paidCount} pago(s)
          </div>
        </div>

        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ptb-text-secondary">Aguardando pagamento</div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-ptb-gold-text">
            {formatBRL(stats.pendingAmount)}
          </div>
          <div className="text-[11px] text-ptb-text-muted tabular-nums">
            {stats.pendingCount} pendente(s)
          </div>
        </div>

        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ptb-text-secondary">Caixinhas Polaroid</div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-ptb-text">
            {stats.polaroidBoxes}
          </div>
          <div className="text-[11px] text-ptb-text-muted tabular-nums">
            {stats.polaroidExtrasTotal > 0
              ? `${stats.polaroidExtrasTotal} foto(s) extra`
              : '5 fotos inclusas/caixa'}
          </div>
        </div>

        <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 space-y-1">
          <div className="text-xs text-ptb-text-secondary">Quadros A4</div>
          <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-ptb-text">
            {stats.totalFrames}
          </div>
          <div className="text-[11px] text-ptb-text-muted">21 × 29,7 cm</div>
        </div>
      </div>

      {/* Filters & Orders List */}
      <div className="bg-ptb-card border border-ptb-border rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ptb-bg border border-ptb-border w-fit overflow-x-auto max-w-full">
            {(
              [
                ['all', `Todos (${orders.length})`],
                ['pending', `Pendentes (${stats.pendingCount})`],
                ['paid', `Pagos (${stats.paidCount})`],
                ['delivered', 'Entregues'],
              ] as [OrderFilter, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  filter === key
                    ? 'bg-ptb-gold text-ptb-on-gold font-bold'
                    : 'text-ptb-text-secondary hover:text-ptb-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-ptb-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome, código ou telefone"
              className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-ptb-bg border border-ptb-border focus:border-ptb-gold focus:outline-none text-xs text-ptb-text placeholder:text-ptb-text-muted"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-ptb-text-secondary flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-ptb-gold-text" />
            <span>Carregando pedidos...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="py-12 text-center space-y-1">
            <div className="text-sm font-semibold text-ptb-text-mid">
              Nenhum pedido encontrado
            </div>
            <p className="text-xs text-ptb-text-muted">
              Compartilhe o link da Loja MIDIA FIRE para receber pedidos de Polaroid e Quadro A4.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((order) => {
              const isPaid = order.paymentStatus === 'paid';
              const isBusy = busyOrderId === order.id;
              const totalPhotos = (order.polaroidCount || 0) + (order.quadroCount || 0);
              return (
                <article
                  key={order.id}
                  className="p-4 rounded-xl bg-ptb-bg border border-ptb-border space-y-3.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-mono font-bold text-ptb-gold-text">
                          {order.orderCode}
                        </span>
                        <span className="text-ptb-text-muted" aria-hidden="true">·</span>
                        <span className="text-ptb-text-secondary tabular-nums">
                          {formatOrderDate(order.createdAt)}
                        </span>
                        {order.isRecommendedCombo && (
                          <>
                            <span className="text-ptb-text-muted" aria-hidden="true">·</span>
                            <span className="text-ptb-gold-text font-semibold">Combo Recomendado</span>
                          </>
                        )}
                        <span className="text-ptb-text-muted" aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${
                            isPaid ? 'text-emerald-700 dark:text-emerald-400' : 'text-ptb-gold-text'
                          }`}
                        >
                          {isPaid ? 'Pago' : 'Aguardando pagamento'}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-ptb-text truncate">
                        {order.customerName}
                      </h3>
                      <div className="text-xs text-ptb-text-secondary">
                        <span className="font-mono tabular-nums">{order.customerPhone}</span>
                        <span className="mx-1.5 text-ptb-text-muted" aria-hidden="true">·</span>
                        <span>{summarizeOrderItems(order)}</span>
                      </div>
                    </div>

                    <div className="sm:text-right shrink-0">
                      <div className="text-lg font-bold font-mono tabular-nums text-ptb-text">
                        {formatBRL(order.totalAmount)}
                      </div>
                      {isPaid && order.confirmedByAdminName && (
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400/80">
                          Confirmado por {order.confirmedByAdminName}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-ptb-border flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenOrderPhotos(order)}
                      className="px-3 min-h-[36px] rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 text-ptb-gold-text" />
                      <span>Ver Fotos ({totalPhotos})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenWhatsApp(order)}
                      className="px-3 min-h-[36px] rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </button>

                    {!isPaid ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConfirmPayment(order)}
                        className="px-3 min-h-[36px] rounded-lg bg-ptb-gold hover:bg-ptb-gold-hover disabled:opacity-50 text-ptb-on-gold text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.3]" />
                        <span>Confirmar Pagamento</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRevertPayment(order)}
                        className="px-3 min-h-[36px] rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover disabled:opacity-50 text-ptb-text-mid text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Desfazer Pago</span>
                      </button>
                    )}

                    <select
                      aria-label={`Status de produção do pedido ${order.orderCode}`}
                      disabled={isBusy}
                      value={order.orderStatus}
                      onChange={(e) =>
                        void handleStatusChange(order, e.target.value as LojaFireOrderStatus)
                      }
                      className="min-h-[36px] px-2.5 rounded-lg bg-ptb-card border border-ptb-border-strong text-xs font-medium text-ptb-text-soft focus:outline-none focus:border-ptb-gold cursor-pointer"
                    >
                      <option value="anotado">Recebido</option>
                      <option value="encomendado">Em produção</option>
                      <option value="entregue">Entregue</option>
                    </select>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteOrder(order)}
                      aria-label={`Excluir pedido ${order.orderCode}`}
                      className="ml-auto min-h-[36px] min-w-[36px] rounded-lg bg-ptb-card hover:bg-rose-500/20 text-ptb-text-secondary hover:text-rose-800 dark:hover:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Order Photos Inspection Modal (Grouped by Polaroid vs Quadro A4) */}
      {activeOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setActiveOrder(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[88dvh] bg-ptb-card border border-ptb-border-strong rounded-2xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-ptb-border flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-ptb-text truncate">
                  Fotos do Pedido {activeOrder.orderCode} — {activeOrder.customerName}
                </h3>
                <p className="text-xs text-ptb-text-secondary truncate">
                  {summarizeOrderItems(activeOrder)} · Total {formatBRL(activeOrder.totalAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                aria-label="Fechar fotos"
                className="min-h-[38px] min-w-[38px] rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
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
                  {polaroidModalPhotos.length > 0 && (
                    <section className="space-y-3">
                      <h4 className="text-xs sm:text-sm font-bold text-ptb-gold-text">
                        Caixinha de fotos Polaroid ({polaroidModalPhotos.length} foto(s))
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
                                  alt={`Polaroid ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="p-3 space-y-2">
                                <div className="space-y-0.5">
                                  <div className="text-xs font-bold text-ptb-text">
                                    Polaroid {idx + 1}
                                    {isExtra ? ' · Extra (+R$ 2,00)' : ' · Inclusa na caixa'}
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

                  {quadroModalPhotos.length > 0 && (
                    <section className="space-y-3">
                      <h4 className="text-xs sm:text-sm font-bold text-ptb-gold-text">
                        Quadros decorativos de Natal — Tamanho A4 (21 × 29,7 cm)
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {quadroModalPhotos.map((photo, idx) => {
                          const meta = parseMidiaFirePhotoMeta(photo.filename, 'quadro');
                          return (
                            <div
                              key={photo.id}
                              className="bg-ptb-bg border border-ptb-border rounded-xl overflow-hidden flex flex-col"
                            >
                              <div className="aspect-[4/5] bg-black flex items-center justify-center overflow-hidden">
                                <img
                                  src={photo.dataUrl}
                                  alt={`Quadro A4 ${idx + 1}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain"
                                />
                              </div>
                              <div className="p-3 space-y-2">
                                <div className="space-y-0.5">
                                  <div className="text-xs font-bold text-ptb-text">
                                    Quadro {idx + 1} · {meta.sizeLabel}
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

      {/* Store QR Code Modal */}
      {qrOpen && qrDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQrOpen(false)}
        >
          <div
            className="w-full max-w-sm bg-ptb-card border border-ptb-border-strong rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-ptb-border">
              <h3 className="font-bold text-ptb-text text-sm flex items-center gap-2">
                <QrCode className="w-4 h-4 text-ptb-gold-text" />
                <span>QR Code — Loja MIDIA FIRE</span>
              </h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                aria-label="Fechar"
                className="text-ptb-text-secondary hover:text-ptb-text-soft p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 text-center space-y-4">
              <div className="p-3 bg-white rounded-2xl inline-block">
                <img
                  src={qrDataUrl}
                  alt="QR Code Loja MIDIA FIRE"
                  className="w-56 h-56 object-contain"
                />
              </div>
              <p className="text-xs text-ptb-text-secondary">
                Aponte a câmera para abrir a Loja MIDIA FIRE (Caixinha Polaroid e Quadro decorativo A4).
              </p>
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="w-full min-h-[42px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-xs rounded-xl cursor-pointer"
              >
                Copiar Link da Loja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
