import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Frame,
  ImagePlus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfraFireSettings, LojaFireOrder } from '../../types.js';
import { api } from '../../services/api.js';
import { copyTextSafely } from '../../utils/publicUrl.js';
import {
  compressOrderPhotoForUpload,
  renderConfraPhotoDesign,
} from '../../utils/confraPhotoRenderer.js';
import lojaPolaroidBoxImg from '../../assets/images/loja_fire_polaroid_confra_1797088916509.jpg';
import lojaBlackFrameImg from '../../assets/images/loja_fire_quadro_confra_1797088906475.jpg';
import lojaComboRecomendadoImg from '../../assets/images/loja_fire_combo_confra_1797088905862.jpg';

export interface BoothSessionPhoto {
  id: string;
  rawUrl: string;
  framedUrl: string;
}

interface OrderDraftPhoto {
  id: string;
  filename: string;
  dataUrl: string;
}

interface PublicLojaFirePageProps {
  onBackToBooth: () => void;
  boothPhotos?: BoothSessionPhoto[];
}

type StoreView = 'catalog' | 'checkout' | 'confirmed';

const MAX_PHOTOS_PER_PRODUCT = 7;
const POLAROID_PRICE = 10;
const QUADRO_PRICE_PER_PHOTO = 10;
const LOJA_LAST_ORDER_KEY = 'loja_fire_last_order_id';
const LOJA_ACTIVE_VIEW_KEY = 'loja_fire_active_view';

function formatPhoneBR(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export const PublicLojaFirePage: React.FC<PublicLojaFirePageProps> = ({
  onBackToBooth,
  boothPhotos = [],
}) => {
  const [view, setView] = useState<StoreView>(() => {
    try {
      const savedView = sessionStorage.getItem(LOJA_ACTIVE_VIEW_KEY);
      const savedId = sessionStorage.getItem(LOJA_LAST_ORDER_KEY);
      if (savedView === 'confirmed' && savedId) return 'confirmed';
    } catch {}
    return 'catalog';
  });

  const [confraSettings, setConfraSettings] = useState<ConfraFireSettings>(() =>
    api.getDefaultConfraFireSettings()
  );

  // Selected products (user can choose 1, both, or Recommended combo)
  const [selectPolaroid, setSelectPolaroid] = useState(false);
  const [selectQuadro, setSelectQuadro] = useState(false);

  // Automatically apply Confra Fire Edição 2026 art on uploaded photos for Polaroid & Quadro
  const [applyConfraArt, setApplyConfraArt] = useState(true);

  // Checkout customer fields
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Selected photos per product (each up to 7) + refs to avoid stale closures
  const [polaroidPhotos, setPolaroidPhotos] = useState<OrderDraftPhoto[]>([]);
  const polaroidPhotosRef = useRef<OrderDraftPhoto[]>([]);
  polaroidPhotosRef.current = polaroidPhotos;

  const [quadroPhotos, setQuadroPhotos] = useState<OrderDraftPhoto[]>([]);
  const quadroPhotosRef = useRef<OrderDraftPhoto[]>([]);
  quadroPhotosRef.current = quadroPhotos;

  const [compressingTarget, setCompressingTarget] = useState<'polaroid' | 'quadro' | null>(null);

  // Image broken fallback flags
  const [comboImgError, setComboImgError] = useState(false);
  const [polaroidImgError, setPolaroidImgError] = useState(false);
  const [quadroImgError, setQuadroImgError] = useState(false);

  // Submission & confirmation state
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pixCopied, setPixCopied] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<LojaFireOrder | null>(null);
  const [confirmedPreviewPhotos, setConfirmedPreviewPhotos] = useState<{
    polaroid: OrderDraftPhoto[];
    quadro: OrderDraftPhoto[];
  }>({ polaroid: [], quadro: [] });
  const [lastSavedOrderId, setLastSavedOrderId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(LOJA_LAST_ORDER_KEY);
    } catch {
      return null;
    }
  });

  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  // Hidden file inputs
  const polaroidFileRef = useRef<HTMLInputElement | null>(null);
  const polaroidCamRef = useRef<HTMLInputElement | null>(null);
  const quadroFileRef = useRef<HTMLInputElement | null>(null);
  const quadroCamRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getConfraFireSettings()
      .then((res) => {
        if (active) setConfraSettings(res);
      })
      .catch(() => {});

    const unsubSettings = api.subscribeConfraFireSettings((live) => {
      if (active) setConfraSettings(live);
    });

    return () => {
      active = false;
      unsubSettings();
    };
  }, []);

  // Keep confirmed order live-synced (and rehydrate after page reload)
  const trackedOrderId = confirmedOrder?.id || (view === 'confirmed' ? lastSavedOrderId : null);
  useEffect(() => {
    if (!trackedOrderId) return;
    let active = true;
    const unsub = api.subscribeSingleLojaFireOrder(trackedOrderId, (live) => {
      if (!active) return;
      if (live) {
        setConfirmedOrder(live);
      } else if (view === 'confirmed' && !confirmedOrder) {
        // Order no longer exists; return safely to catalog
        setView('catalog');
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [trackedOrderId, view]);

  // Rehydrate confirmed order photos if user refreshed on PEDIDO ANOTADO
  useEffect(() => {
    if (view !== 'confirmed' || !confirmedOrder) return;
    const alreadyHasThumbs =
      confirmedPreviewPhotos.polaroid.length > 0 || confirmedPreviewPhotos.quadro.length > 0;
    if (alreadyHasThumbs) return;

    const allIds = [
      ...(confirmedOrder.polaroidPhotoIds || []),
      ...(confirmedOrder.quadroPhotoIds || []),
    ];
    if (allIds.length === 0) return;

    let active = true;
    api
      .getLojaFireOrderPhotos(allIds)
      .then((photos) => {
        if (!active) return;
        setConfirmedPreviewPhotos({
          polaroid: photos
            .filter((p) => p.productType === 'polaroid')
            .map((p) => ({ id: p.id, filename: p.filename, dataUrl: p.dataUrl })),
          quadro: photos
            .filter((p) => p.productType === 'quadro')
            .map((p) => ({ id: p.id, filename: p.filename, dataUrl: p.dataUrl })),
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [view, confirmedOrder?.id]);

  const pixKey = confraSettings.pixKey || 'fireegeracao@gmail.com';

  // Live Cart Calculation
  const polaroidTotal = selectPolaroid ? POLAROID_PRICE : 0;
  const quadroTotal = selectQuadro ? quadroPhotos.length * QUADRO_PRICE_PER_PHOTO : 0;
  const cartTotal = polaroidTotal + quadroTotal;
  const catalogEstimateTotal =
    (selectPolaroid ? POLAROID_PRICE : 0) + (selectQuadro ? QUADRO_PRICE_PER_PHOTO : 0);

  const goToCheckout = () => {
    setFormError(null);
    setView('checkout');
    try {
      sessionStorage.setItem(LOJA_ACTIVE_VIEW_KEY, 'checkout');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const handleChooseSingleProduct = (product: 'polaroid' | 'quadro') => {
    if (product === 'polaroid') {
      setSelectPolaroid(true);
    } else {
      setSelectQuadro(true);
    }
    goToCheckout();
  };

  const handleContinueFromCatalog = () => {
    if (!selectPolaroid && !selectQuadro) {
      setSelectPolaroid(true);
    }
    goToCheckout();
  };

  const handleChooseBothProducts = () => {
    setSelectPolaroid(true);
    setSelectQuadro(true);
    goToCheckout();
  };

  const handleChooseRecommended = () => {
    setSelectPolaroid(true);
    setSelectQuadro(true);
    goToCheckout();
  };

  const handleReuseFirstPolaroidInQuadro = () => {
    if (polaroidPhotosRef.current.length === 0 || quadroPhotosRef.current.length >= MAX_PHOTOS_PER_PRODUCT) {
      return;
    }
    const first = polaroidPhotosRef.current[0];
    setQuadroPhotos((prev) => {
      const next = [
        ...prev,
        {
          id: `reuse_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          filename: first.filename || 'foto_quadro.jpg',
          dataUrl: first.dataUrl,
        },
      ].slice(0, MAX_PHOTOS_PER_PRODUCT);
      quadroPhotosRef.current = next;
      return next;
    });
  };

  const preparePhotoWithOptionalConfraArt = async (rawUrl: string): Promise<string> => {
    const sourceForUpload = applyConfraArt
      ? await renderConfraPhotoDesign(rawUrl, 'design3', 1440)
      : rawUrl;
    return await compressOrderPhotoForUpload(sourceForUpload);
  };

  const handleAddFiles = async (
    target: 'polaroid' | 'quadro',
    fileList: FileList | null
  ) => {
    if (!fileList || fileList.length === 0) return;
    setFormError(null);

    const currentList = target === 'polaroid' ? polaroidPhotosRef.current : quadroPhotosRef.current;
    const remaining = MAX_PHOTOS_PER_PRODUCT - currentList.length;
    if (remaining <= 0) {
      setFormError(`Limite máximo de ${MAX_PHOTOS_PER_PRODUCT} fotos atingido para este item.`);
      return;
    }

    const files = Array.from(fileList).slice(0, remaining);
    if (fileList.length > remaining) {
      setFormError(
        `Foram adicionadas ${remaining} foto(s) para respeitar o limite de ${MAX_PHOTOS_PER_PRODUCT} fotos.`
      );
    }

    setCompressingTarget(target);
    try {
      const processed: OrderDraftPhoto[] = [];
      for (const file of files) {
        const rawUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === 'string'
              ? resolve(reader.result)
              : reject(new Error('Falha ao ler foto.'));
          reader.onerror = () => reject(new Error('Erro ao abrir foto.'));
          reader.readAsDataURL(file);
        });
        const preparedUrl = await preparePhotoWithOptionalConfraArt(rawUrl);
        processed.push({
          id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          filename: file.name || `foto_${Date.now()}.jpg`,
          dataUrl: preparedUrl,
        });
      }

      if (target === 'polaroid') {
        setPolaroidPhotos((prev) => {
          const next = [...prev, ...processed].slice(0, MAX_PHOTOS_PER_PRODUCT);
          polaroidPhotosRef.current = next;
          return next;
        });
      } else {
        setQuadroPhotos((prev) => {
          const next = [...prev, ...processed].slice(0, MAX_PHOTOS_PER_PRODUCT);
          quadroPhotosRef.current = next;
          return next;
        });
      }
    } catch (err: any) {
      setFormError(err?.message || 'Não foi possível processar uma das fotos selecionadas.');
    } finally {
      setCompressingTarget(null);
    }
  };

  const handleImportFromBooth = async (target: 'polaroid' | 'quadro') => {
    if (boothPhotos.length === 0) return;
    setFormError(null);
    const currentList = target === 'polaroid' ? polaroidPhotosRef.current : quadroPhotosRef.current;
    const remaining = MAX_PHOTOS_PER_PRODUCT - currentList.length;
    if (remaining <= 0) {
      setFormError(`Limite máximo de ${MAX_PHOTOS_PER_PRODUCT} fotos atingido para este item.`);
      return;
    }

    setCompressingTarget(target);
    try {
      const toImport = boothPhotos.slice(0, remaining);
      const processed: OrderDraftPhoto[] = [];
      for (let i = 0; i < toImport.length; i++) {
        // Use the already framed Confra Fire artwork photo (or raw if user turned art toggle off)
        const src = applyConfraArt ? toImport[i].framedUrl : toImport[i].rawUrl;
        const compressed = await compressOrderPhotoForUpload(src);
        processed.push({
          id: `booth_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          filename: `cabine_confrafire_${i + 1}.jpg`,
          dataUrl: compressed,
        });
      }
      if (target === 'polaroid') {
        setPolaroidPhotos((prev) => {
          const next = [...prev, ...processed].slice(0, MAX_PHOTOS_PER_PRODUCT);
          polaroidPhotosRef.current = next;
          return next;
        });
      } else {
        setQuadroPhotos((prev) => {
          const next = [...prev, ...processed].slice(0, MAX_PHOTOS_PER_PRODUCT);
          quadroPhotosRef.current = next;
          return next;
        });
      }
    } catch {
      setFormError('Erro ao importar fotos da cabine.');
    } finally {
      setCompressingTarget(null);
    }
  };

  const handleRemovePhoto = (target: 'polaroid' | 'quadro', photoId: string) => {
    if (target === 'polaroid') {
      setPolaroidPhotos((prev) => {
        const next = prev.filter((p) => p.id !== photoId);
        polaroidPhotosRef.current = next;
        return next;
      });
    } else {
      setQuadroPhotos((prev) => {
        const next = prev.filter((p) => p.id !== photoId);
        quadroPhotosRef.current = next;
        return next;
      });
    }
  };

  const handleCopyPix = async () => {
    const ok = await copyTextSafely(pixKey);
    if (ok) {
      setPixCopied(true);
      window.setTimeout(() => setPixCopied(false), 3200);
    }
  };

  const showFormValidationError = (msg: string) => {
    setFormError(msg);
    window.setTimeout(() => {
      errorBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 40);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectPolaroid && !selectQuadro) {
      showFormValidationError('Selecione pelo menos um produto para concluir seu pedido.');
      return;
    }
    if (!customerName.trim()) {
      showFormValidationError('Informe seu nome completo.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 10) {
      showFormValidationError('Informe um telefone / WhatsApp válido com DDD.');
      return;
    }
    if (selectPolaroid && polaroidPhotos.length === 0) {
      showFormValidationError('Escolha pelo menos 1 foto (até 7) para a Caixa de Polaroid.');
      return;
    }
    if (selectQuadro && quadroPhotos.length === 0) {
      showFormValidationError('Escolha pelo menos 1 foto (até 7) para o Quadro decorativo.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await api.submitLojaFireOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        hasPolaroid: selectPolaroid,
        polaroidPhotos: selectPolaroid
          ? polaroidPhotos.map((p) => ({ filename: p.filename, dataUrl: p.dataUrl }))
          : [],
        hasQuadro: selectQuadro,
        quadroPhotos: selectQuadro
          ? quadroPhotos.map((p) => ({ filename: p.filename, dataUrl: p.dataUrl }))
          : [],
        isRecommendedCombo:
          selectPolaroid && selectQuadro && quadroPhotos.length === 1,
        pixKey,
      });

      try {
        sessionStorage.setItem(LOJA_LAST_ORDER_KEY, created.id);
        sessionStorage.setItem(LOJA_ACTIVE_VIEW_KEY, 'confirmed');
      } catch {}
      setLastSavedOrderId(created.id);

      setConfirmedPreviewPhotos({
        polaroid: selectPolaroid ? [...polaroidPhotos] : [],
        quadro: selectQuadro ? [...quadroPhotos] : [],
      });
      setConfirmedOrder(created);
      setView('confirmed');
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        window.scrollTo(0, 0);
      }
    } catch (err: any) {
      showFormValidationError(
        err?.message || 'Não foi possível concluir seu pedido agora. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartNewOrder = () => {
    setSelectPolaroid(false);
    setSelectQuadro(false);
    setPolaroidPhotos([]);
    polaroidPhotosRef.current = [];
    setQuadroPhotos([]);
    quadroPhotosRef.current = [];
    setConfirmedOrder(null);
    setConfirmedPreviewPhotos({ polaroid: [], quadro: [] });
    setFormError(null);
    setView('catalog');
    try {
      sessionStorage.setItem(LOJA_ACTIVE_VIEW_KEY, 'catalog');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const handleReopenLastOrder = () => {
    if (!lastSavedOrderId) return;
    setView('confirmed');
    try {
      sessionStorage.setItem(LOJA_ACTIVE_VIEW_KEY, 'confirmed');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const selectedCount = (selectPolaroid ? 1 : 0) + (selectQuadro ? 1 : 0);

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#090705] text-[#F7F3EA] flex flex-col"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={polaroidFileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          handleAddFiles('polaroid', e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={polaroidCamRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          handleAddFiles('polaroid', e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={quadroFileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          handleAddFiles('quadro', e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={quadroCamRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          handleAddFiles('quadro', e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Top Navigation Bar (Single-Row 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-[#090705]/92 backdrop-blur-md border-b border-amber-200/12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              if (view === 'checkout') {
                setView('catalog');
                try {
                  sessionStorage.setItem(LOJA_ACTIVE_VIEW_KEY, 'catalog');
                } catch {}
              } else {
                onBackToBooth();
              }
            }}
            className="min-h-[44px] px-3 -ml-2 rounded-xl text-xs sm:text-sm font-semibold text-amber-100/80 hover:text-amber-300 hover:bg-white/5 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{view === 'checkout' ? 'Produtos' : 'Cabine de Fotos'}</span>
          </button>

          <span
            className="text-base sm:text-lg font-extrabold tracking-tight text-amber-300 whitespace-nowrap shrink-0"
            style={{ fontFamily: '"Outfit", sans-serif' }}
          >
            LOJA FIRE
          </span>

          <div className="flex items-center justify-end shrink-0">
            {view === 'catalog' ? (
              <button
                type="button"
                onClick={handleContinueFromCatalog}
                className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>
                  {selectedCount > 0 ? `Pedido (${selectedCount})` : 'Fazer Pedido'}
                </span>
              </button>
            ) : (
              <span className="text-xs font-mono tabular-nums text-amber-300 font-semibold whitespace-nowrap shrink-0">
                {view === 'checkout'
                  ? formatBRL(cartTotal)
                  : confirmedOrder
                  ? formatBRL(confirmedOrder.totalAmount)
                  : ''}
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-[max(3rem,env(safe-area-inset-bottom))]">
        {/* ======================================================
            VIEW 1: CATALOGO DA LOJA FIRE (RECOMENDADO + 2 PRODUTOS)
            ====================================================== */}
        {view === 'catalog' && (
          <div className="space-y-8">
            {/* Editorial Intro */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-2.5 max-w-2xl">
                <div className="text-xs font-medium text-amber-300/80 tracking-wide">
                  Confra Fire · Edição 2026 · IEADAM Petrópolis B
                </div>
                <h1
                  className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#F7F3EA] text-balance"
                  style={{ fontFamily: '"Outfit", sans-serif' }}
                >
                  Leve a arte do Confra Fire em Polaroid e Quadro
                </h1>
                <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
                  Escolha nosso kit recomendado, peça os itens separados ou combine os dois. Entrega dia{' '}
                  <strong className="text-amber-300">15/12 às 19:30 (terça-feira) na igreja</strong>.
                </p>
              </div>

              {lastSavedOrderId && (
                <button
                  type="button"
                  onClick={handleReopenLastOrder}
                  className="min-h-[42px] px-4 rounded-xl bg-[#14110E] hover:bg-white/10 border border-amber-300/30 text-amber-200 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Ver meu último pedido
                </button>
              )}
            </div>

            {/* NOSSO RECOMENDADO: Caixa de Polaroid e uma foto (R$ 20,00) */}
            <article
              className={`rounded-2xl overflow-hidden bg-[#14110E] border transition-colors ${
                selectPolaroid && selectQuadro
                  ? 'border-amber-400 ring-1 ring-amber-400/50'
                  : 'border-amber-300/35 hover:border-amber-300/60'
              }`}
            >
              <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr] items-stretch">
                <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[300px] bg-[#1B1712] overflow-hidden">
                  {!comboImgError ? (
                    <img
                      src={lojaComboRecomendadoImg}
                      alt="Nosso Recomendado: Caixa de Polaroid e uma foto com arte Confra Fire"
                      referrerPolicy="no-referrer"
                      onError={() => setComboImgError(true)}
                      className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1B1712] to-[#0E0B09] text-amber-300/80 p-6 text-center">
                      <ShoppingBag className="w-10 h-10" />
                      <span className="text-sm font-semibold">
                        Caixa de Polaroid e uma foto
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-5 sm:p-7 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-amber-300 tracking-wide">
                      Nosso Recomendado · Kit Completo Confra Fire
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h2
                        className="text-2xl sm:text-3xl font-extrabold text-[#F7F3EA]"
                        style={{ fontFamily: '"Outfit", sans-serif' }}
                      >
                        Caixa de Polaroid e uma foto
                      </h2>
                      <span className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-amber-300 shrink-0">
                        R$ 20,00
                      </span>
                    </div>
                    <p className="text-sm text-stone-300 leading-relaxed">
                      Caixinha temática Confra Fire com até 7 fotos em Polaroid com a arte oficial + 1 Quadro decorativo borda cor preta com a sua foto na arte do Confra Fire.
                    </p>
                    <div className="text-xs text-stone-400 pt-1">
                      Caixa de Polaroid (R$ 10,00) + 1 Quadro borda preta (R$ 10,00) · Cada quadro adicional soma R$ 10,00
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={handleChooseRecommended}
                      className="flex-1 min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] font-extrabold text-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Pedir Recomendado · R$ 20,00
                    </button>
                  </div>
                </div>
              </div>
            </article>

            {/* 2-Column Balanced Product Showcase */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {/* PRODUTO 1: Caixa de Polaroid com fotos */}
              <article
                className={`flex flex-col rounded-2xl overflow-hidden bg-[#14110E] border transition-colors ${
                  selectPolaroid
                    ? 'border-amber-400 ring-1 ring-amber-400/50'
                    : 'border-amber-200/15 hover:border-amber-200/35'
                }`}
              >
                <div className="relative aspect-[4/3] w-full bg-[#1B1712] overflow-hidden">
                  {!polaroidImgError ? (
                    <img
                      src={lojaPolaroidBoxImg}
                      alt="Caixa de Polaroid com fotos na arte do Confra Fire"
                      referrerPolicy="no-referrer"
                      onError={() => setPolaroidImgError(true)}
                      className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1B1712] to-[#0E0B09] text-amber-300/70 p-6 text-center">
                      <ImagePlus className="w-10 h-10" />
                      <span className="text-sm font-semibold">Caixa de Polaroid com fotos</span>
                    </div>
                  )}
                </div>

                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-amber-300/80">
                      Caixinha temática · Até 7 fotos com arte Confra Fire
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h2
                        className="text-xl font-bold text-[#F7F3EA]"
                        style={{ fontFamily: '"Outfit", sans-serif' }}
                      >
                        Caixa de Polaroid com fotos
                      </h2>
                      <span className="text-lg font-bold font-mono tabular-nums text-amber-300 shrink-0">
                        R$ 10,00
                      </span>
                    </div>
                    <p className="text-sm text-stone-300 leading-relaxed">
                      Caixinha modelo câmera Confra Fire com até 7 fotos em Polaroid personalizadas com a arte oficial Geração Fire. Valor único de 10 reais.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => handleChooseSingleProduct('polaroid')}
                      className="flex-1 min-h-[46px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Escolher Polaroid
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectPolaroid((v) => !v)}
                      className={`min-h-[46px] px-4 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        selectPolaroid
                          ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                          : 'bg-white/5 border-white/15 text-stone-200 hover:bg-white/10'
                      }`}
                    >
                      {selectPolaroid && <Check className="w-4 h-4" />}
                      <span>{selectPolaroid ? 'Selecionado' : 'Marcar'}</span>
                    </button>
                  </div>
                </div>
              </article>

              {/* PRODUTO 2: Quadro decorativo para parede borda cor preta */}
              <article
                className={`flex flex-col rounded-2xl overflow-hidden bg-[#14110E] border transition-colors ${
                  selectQuadro
                    ? 'border-amber-400 ring-1 ring-amber-400/50'
                    : 'border-amber-200/15 hover:border-amber-200/35'
                }`}
              >
                <div className="relative aspect-[4/3] w-full bg-[#1B1712] overflow-hidden">
                  {!quadroImgError ? (
                    <img
                      src={lojaBlackFrameImg}
                      alt="Quadro decorativo para parede borda cor preta com arte do Confra Fire"
                      referrerPolicy="no-referrer"
                      onError={() => setQuadroImgError(true)}
                      className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1B1712] to-[#0E0B09] text-amber-300/70 p-6 text-center">
                      <Frame className="w-10 h-10" />
                      <span className="text-sm font-semibold">
                        Quadro decorativo borda preta
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-amber-300/80">
                      Borda cor preta · R$ 10,00 por foto (até 7)
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h2
                        className="text-xl font-bold text-[#F7F3EA]"
                        style={{ fontFamily: '"Outfit", sans-serif' }}
                      >
                        Quadro decorativo para parede borda cor preta
                      </h2>
                      <span className="text-lg font-bold font-mono tabular-nums text-amber-300 shrink-0">
                        R$ 10,00
                      </span>
                    </div>
                    <p className="text-sm text-stone-300 leading-relaxed">
                      Quadro decorativo de parede com borda preta e a sua foto na arte do Confra Fire. Cada foto escolhida adiciona 1 quadro (+R$ 10,00), até 7 fotos.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => handleChooseSingleProduct('quadro')}
                      className="flex-1 min-h-[46px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Escolher Quadro
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectQuadro((v) => !v)}
                      className={`min-h-[46px] px-4 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        selectQuadro
                          ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                          : 'bg-white/5 border-white/15 text-stone-200 hover:bg-white/10'
                      }`}
                    >
                      {selectQuadro && <Check className="w-4 h-4" />}
                      <span>{selectQuadro ? 'Selecionado' : 'Marcar'}</span>
                    </button>
                  </div>
                </div>
              </article>
            </div>

            {/* Action bar to choose both or proceed with marked items */}
            <div className="rounded-2xl bg-[#14110E] border border-amber-200/15 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-sm font-bold text-[#F7F3EA]">
                  {selectedCount === 2
                    ? 'Os dois produtos estão selecionados'
                    : selectedCount === 1
                    ? `${selectPolaroid ? 'Caixa de Polaroid' : 'Quadro decorativo'} selecionado`
                    : 'Quer levar os dois produtos juntos?'}
                </div>
                <div className="text-xs text-stone-400 flex items-center gap-2 flex-wrap">
                  <span>Entrega dia 15/12 às 19:30 (terça-feira) na igreja</span>
                  {selectedCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-amber-300 font-semibold">
                        A partir de {formatBRL(catalogEstimateTotal)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                {selectedCount < 2 && (
                  <button
                    type="button"
                    onClick={handleChooseBothProducts}
                    className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl border border-amber-300/40 text-amber-200 hover:bg-amber-400/10 text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Escolher os Dois Produtos
                  </button>
                )}
                {selectedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleContinueFromCatalog}
                    className="flex-1 sm:flex-initial min-h-[44px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Preencher Dados e Fotos →
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================
            VIEW 2: FORMULÁRIO DO PEDIDO & ESCOLHA DAS FOTOS
            ====================================================== */}
        {view === 'checkout' && (
          <form onSubmit={handleSubmitOrder} className="space-y-6">
            <div className="space-y-2">
              <div className="text-xs font-medium text-amber-300/80">
                Loja Fire · Preencha seus dados e escolha as fotos
              </div>
              <h1
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F7F3EA]"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                Finalizar Pedido
              </h1>
            </div>

            {formError && (
              <div
                ref={errorBannerRef}
                className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs sm:text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.9fr] gap-6 items-start">
              {/* LEFT COLUMN: Products Toggle, Customer Info & Photo Pickers */}
              <div className="space-y-6">
                {/* 1. Product Options Toggle (Can choose 1 or BOTH!) */}
                <section className="rounded-2xl bg-[#14110E] border border-amber-200/15 p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                      className="text-base font-bold text-[#F7F3EA]"
                      style={{ fontFamily: '"Outfit", sans-serif' }}
                    >
                      1. Produtos escolhidos (pode marcar os dois)
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectPolaroid(true);
                        setSelectQuadro(true);
                      }}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                        selectPolaroid && selectQuadro
                          ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                          : 'bg-[#1B1712] border-amber-300/35 text-amber-300 hover:bg-amber-400/10'
                      }`}
                    >
                      Nosso Recomendado · R$ 20,00
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectPolaroid((v) => !v)}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-3 min-h-[68px] ${
                        selectPolaroid
                          ? 'bg-amber-400/10 border-amber-400 text-[#F7F3EA]'
                          : 'bg-[#1B1712] border-white/10 text-stone-300 hover:border-white/25'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold">Caixa de Polaroid</div>
                        <div className="text-xs text-stone-400">
                          Valor fixo R$ 10,00 · até 7 fotos
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          selectPolaroid
                            ? 'bg-amber-400 border-amber-400 text-[#090705]'
                            : 'border-white/30'
                        }`}
                      >
                        {selectPolaroid && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectQuadro((v) => !v)}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-3 min-h-[68px] ${
                        selectQuadro
                          ? 'bg-amber-400/10 border-amber-400 text-[#F7F3EA]'
                          : 'bg-[#1B1712] border-white/10 text-stone-300 hover:border-white/25'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold">Quadro borda preta</div>
                        <div className="text-xs text-stone-400">
                          R$ 10,00 por foto · até 7 fotos
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          selectQuadro
                            ? 'bg-amber-400 border-amber-400 text-[#090705]'
                            : 'border-white/30'
                        }`}
                      >
                        {selectQuadro && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </button>
                  </div>
                </section>

                {/* 2. Customer Info */}
                <section className="rounded-2xl bg-[#14110E] border border-amber-200/15 p-5 space-y-4">
                  <h2
                    className="text-base font-bold text-[#F7F3EA]"
                    style={{ fontFamily: '"Outfit", sans-serif' }}
                  >
                    2. Seus dados para retirada
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="loja-customer-name"
                        className="block text-xs font-semibold text-stone-300"
                      >
                        Nome completo
                      </label>
                      <input
                        id="loja-customer-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Digite seu nome"
                        className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#1B1712] border border-white/15 focus:border-amber-400 focus:outline-none text-sm text-[#F7F3EA] placeholder:text-stone-500"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="loja-customer-phone"
                        className="block text-xs font-semibold text-stone-300"
                      >
                        Telefone / WhatsApp
                      </label>
                      <input
                        id="loja-customer-phone"
                        type="tel"
                        required
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(formatPhoneBR(e.target.value))}
                        placeholder="(92) 99999-9999"
                        className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#1B1712] border border-white/15 focus:border-amber-400 focus:outline-none text-sm font-mono tabular-nums text-[#F7F3EA] placeholder:text-stone-500"
                      />
                    </div>
                  </div>
                </section>

                {/* Art Toggle Banner (Confra Fire art automatically applied on Polaroid & Quadro photos) */}
                {(selectPolaroid || selectQuadro) && (
                  <button
                    type="button"
                    onClick={() => setApplyConfraArt((v) => !v)}
                    className="w-full p-4 rounded-2xl bg-[#14110E] border border-amber-300/25 hover:border-amber-300/45 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-3">
                      <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs sm:text-sm font-bold text-[#F7F3EA]">
                          Aplicar arte do Confra Fire nas fotos escolhidas
                        </div>
                        <div className="text-[11px] sm:text-xs text-stone-400 mt-0.5">
                          Deixa seus Polaroids e Quadros já com a moldura oficial Geração Fire · Edição 2026 (#SomosFire).
                        </div>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        applyConfraArt
                          ? 'bg-amber-400 border-amber-400 text-[#090705]'
                          : 'border-white/30'
                      }`}
                    >
                      {applyConfraArt && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                  </button>
                )}

                {/* 3A. Polaroid Photo Picker */}
                {selectPolaroid && (
                  <section className="rounded-2xl bg-[#14110E] border border-amber-200/15 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2
                          className="text-base font-bold text-[#F7F3EA]"
                          style={{ fontFamily: '"Outfit", sans-serif' }}
                        >
                          3A. Fotos — Caixa de Polaroid (R$ 10,00)
                        </h2>
                        <p className="text-xs text-stone-400">
                          Escolha até {MAX_PHOTOS_PER_PRODUCT} fotos para a sua caixa de Polaroid.
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-bold text-amber-300">
                        {polaroidPhotos.length} / {MAX_PHOTOS_PER_PRODUCT} fotos
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={
                          polaroidPhotos.length >= MAX_PHOTOS_PER_PRODUCT ||
                          compressingTarget === 'polaroid'
                        }
                        onClick={() => polaroidFileRef.current?.click()}
                        className="min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#090705] text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>
                          {compressingTarget === 'polaroid'
                            ? 'Aplicando arte...'
                            : 'Escolher da Galeria'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          polaroidPhotos.length >= MAX_PHOTOS_PER_PRODUCT ||
                          compressingTarget === 'polaroid'
                        }
                        onClick={() => polaroidCamRef.current?.click()}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1B1712] hover:bg-white/10 disabled:opacity-45 border border-white/15 text-stone-100 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Tirar Foto</span>
                      </button>

                      {boothPhotos.length > 0 && polaroidPhotos.length < MAX_PHOTOS_PER_PRODUCT && (
                        <button
                          type="button"
                          disabled={compressingTarget === 'polaroid'}
                          onClick={() => handleImportFromBooth('polaroid')}
                          className="min-h-[44px] px-4 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/35 text-amber-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <ImagePlus className="w-4 h-4" />
                          <span>Usar fotos da Cabine ({boothPhotos.length})</span>
                        </button>
                      )}
                    </div>

                    {polaroidPhotos.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 pt-1">
                        {polaroidPhotos.map((photo, idx) => (
                          <div
                            key={photo.id}
                            className="relative aspect-[4/5] rounded-xl overflow-hidden bg-[#1B1712] border border-white/15"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={`Polaroid ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto('polaroid', photo.id)}
                              aria-label={`Remover foto ${idx + 1}`}
                              className="absolute top-1.5 right-1.5 w-8 h-8 rounded-lg bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <div className="absolute bottom-0 inset-x-0 px-2 py-1 bg-black/75 text-[10px] font-mono tabular-nums text-amber-200">
                              Polaroid #{idx + 1}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* 3B. Quadro Decorativo Photo Picker */}
                {selectQuadro && (
                  <section className="rounded-2xl bg-[#14110E] border border-amber-200/15 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2
                          className="text-base font-bold text-[#F7F3EA]"
                          style={{ fontFamily: '"Outfit", sans-serif' }}
                        >
                          {selectPolaroid ? '3B.' : '3.'} Fotos — Quadro borda preta (R$ 10,00 cada)
                        </h2>
                        <p className="text-xs text-stone-400">
                          {selectPolaroid
                            ? `No kit recomendado (R$ 20,00), escolha 1 foto para o quadro. Cada foto extra adiciona R$ 10,00 (máx. ${MAX_PHOTOS_PER_PRODUCT}).`
                            : `Cada foto escolhida adiciona 1 quadro (+R$ 10,00), até ${MAX_PHOTOS_PER_PRODUCT} fotos.`}
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-bold text-amber-300">
                        {quadroPhotos.length} / {MAX_PHOTOS_PER_PRODUCT} · {formatBRL(quadroTotal)}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={
                          quadroPhotos.length >= MAX_PHOTOS_PER_PRODUCT ||
                          compressingTarget === 'quadro'
                        }
                        onClick={() => quadroFileRef.current?.click()}
                        className="min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#090705] text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        <span>
                          {compressingTarget === 'quadro'
                            ? 'Aplicando arte...'
                            : 'Escolher da Galeria'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          quadroPhotos.length >= MAX_PHOTOS_PER_PRODUCT ||
                          compressingTarget === 'quadro'
                        }
                        onClick={() => quadroCamRef.current?.click()}
                        className="min-h-[44px] px-4 rounded-xl bg-[#1B1712] hover:bg-white/10 disabled:opacity-45 border border-white/15 text-stone-100 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <Camera className="w-4 h-4" />
                        <span>Tirar Foto</span>
                      </button>

                      {boothPhotos.length > 0 && quadroPhotos.length < MAX_PHOTOS_PER_PRODUCT && (
                        <button
                          type="button"
                          disabled={compressingTarget === 'quadro'}
                          onClick={() => handleImportFromBooth('quadro')}
                          className="min-h-[44px] px-4 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/35 text-amber-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <ImagePlus className="w-4 h-4" />
                          <span>Usar fotos da Cabine ({boothPhotos.length})</span>
                        </button>
                      )}

                      {selectPolaroid && polaroidPhotos.length > 0 && quadroPhotos.length === 0 && (
                        <button
                          type="button"
                          onClick={handleReuseFirstPolaroidInQuadro}
                          className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-amber-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Check className="w-4 h-4 text-amber-300" />
                          <span>Usar 1ª foto da Polaroid no Quadro</span>
                        </button>
                      )}
                    </div>

                    {quadroPhotos.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 pt-1">
                        {quadroPhotos.map((photo, idx) => (
                          <div
                            key={photo.id}
                            className="relative aspect-[4/5] rounded-xl overflow-hidden bg-[#1B1712] border border-white/15"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={`Quadro ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto('quadro', photo.id)}
                              aria-label={`Remover quadro ${idx + 1}`}
                              className="absolute top-1.5 right-1.5 w-8 h-8 rounded-lg bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                            <div className="absolute bottom-0 inset-x-0 px-2 py-1 bg-black/75 text-[10px] font-mono tabular-nums text-amber-200">
                              Quadro #{idx + 1} · R$ 10
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* RIGHT COLUMN: Sticky Cart Summary, Pix & Delivery */}
              <aside className="lg:sticky lg:top-24 rounded-2xl bg-[#14110E] border border-amber-200/20 p-5 sm:p-6 space-y-5">
                <h2
                  className="text-lg font-bold text-[#F7F3EA]"
                  style={{ fontFamily: '"Outfit", sans-serif' }}
                >
                  Resumo do Carrinho
                </h2>

                <div className="space-y-3 text-sm border-b border-white/10 pb-4">
                  {selectPolaroid && selectQuadro && quadroPhotos.length <= 1 && (
                    <div className="text-xs font-semibold text-amber-300">
                      Nosso Recomendado: Caixa de Polaroid e uma foto (R$ 20,00)
                    </div>
                  )}
                  {selectPolaroid && (
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-[#F7F3EA]">
                          Caixa de Polaroid com fotos
                        </div>
                        <div className="text-xs text-stone-400 font-mono tabular-nums">
                          {polaroidPhotos.length} foto(s) escolhida(s)
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-amber-200 shrink-0">
                        {formatBRL(POLAROID_PRICE)}
                      </span>
                    </div>
                  )}

                  {selectQuadro && (
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-[#F7F3EA]">
                          Quadro decorativo borda preta
                        </div>
                        <div className="text-xs text-stone-400 font-mono tabular-nums">
                          {quadroPhotos.length} × R$ 10,00
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-amber-200 shrink-0">
                        {formatBRL(quadroTotal)}
                      </span>
                    </div>
                  )}

                  {!selectPolaroid && !selectQuadro && (
                    <div className="text-xs text-stone-400">
                      Nenhum produto selecionado ainda.
                    </div>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-stone-300">Valor total</span>
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-amber-300">
                    {formatBRL(cartTotal)}
                  </span>
                </div>

                {/* Pix Block */}
                <div className="rounded-xl bg-[#1B1712] border border-amber-200/15 p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-amber-300">
                    Chave Pix (mesmo Pix da inscrição do Confra)
                  </div>
                  <div className="text-sm font-mono text-[#F7F3EA] break-all select-all">
                    {pixKey}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyPix}
                    className="w-full min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {pixCopied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-400" />
                        <span>Pix copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-amber-300" />
                        <span>Copie o Pix</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Delivery Notice */}
                <div className="flex items-start gap-2.5 text-xs text-stone-300 leading-relaxed">
                  <CalendarClock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    A entrega do produto será feita no dia{' '}
                    <strong className="text-[#F7F3EA]">15/12 às 19:30 (terça-feira) na igreja</strong>.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting || compressingTarget !== null}
                  className="w-full min-h-[50px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] font-extrabold text-sm transition-colors cursor-pointer"
                >
                  {submitting ? 'Enviando pedido e fotos...' : 'Concluir Pedido'}
                </button>
              </aside>
            </div>
          </form>
        )}

        {/* ======================================================
            VIEW 3: PEDIDO ANOTADO
            ====================================================== */}
        {view === 'confirmed' && confirmedOrder && (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="rounded-2xl bg-[#14110E] border border-amber-300/30 p-6 sm:p-8 space-y-6">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="text-xs font-mono tabular-nums text-amber-300 font-bold">
                    Pedido #{confirmedOrder.orderCode}
                  </div>
                  <h1
                    className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F7F3EA]"
                    style={{ fontFamily: '"Outfit", sans-serif' }}
                  >
                    PEDIDO ANOTADO
                  </h1>
                  <p className="text-sm text-stone-300">
                    Recebemos seus dados e suas fotos. Nossa equipe irá conferir o pagamento e separar o seu pedido.
                  </p>
                </div>
              </div>

              {/* Order Status & Customer Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-white/10 text-sm">
                <div>
                  <div className="text-xs text-stone-400">Cliente</div>
                  <div className="font-bold text-[#F7F3EA] mt-0.5">
                    {confirmedOrder.customerName}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-stone-400 mt-0.5">
                    {confirmedOrder.customerPhone}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">Valor total &amp; Pagamento</div>
                  <div className="text-xl font-extrabold font-mono tabular-nums text-amber-300 mt-0.5">
                    {formatBRL(confirmedOrder.totalAmount)}
                  </div>
                  <div
                    className={`text-xs font-semibold mt-0.5 ${
                      confirmedOrder.paymentStatus === 'paid'
                        ? 'text-emerald-400'
                        : 'text-amber-200'
                    }`}
                  >
                    {confirmedOrder.paymentStatus === 'paid'
                      ? 'Pagamento confirmado ✓'
                      : 'Aguardando pagamento / conferência'}
                  </div>
                </div>
              </div>

              {/* Products summary */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-stone-400">
                    Itens do pedido
                  </span>
                  {(confirmedOrder.isRecommendedCombo ||
                    (confirmedOrder.hasPolaroid &&
                      confirmedOrder.hasQuadro &&
                      confirmedOrder.quadroCount === 1)) && (
                    <span className="text-xs font-semibold text-amber-300">
                      Nosso Recomendado · Caixa de Polaroid e uma foto
                    </span>
                  )}
                </div>
                {confirmedOrder.hasPolaroid && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[#F7F3EA]">
                        Caixa de Polaroid com fotos ({confirmedOrder.polaroidCount} fotos)
                      </span>
                      <span className="font-mono tabular-nums text-amber-300 font-bold">
                        R$ 10,00
                      </span>
                    </div>
                    {confirmedPreviewPhotos.polaroid.length > 0 && (
                      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                        {confirmedPreviewPhotos.polaroid.map((p, idx) => (
                          <img
                            key={p.id}
                            src={p.dataUrl}
                            alt={`Polaroid ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="aspect-[4/5] w-full object-cover rounded-lg border border-white/15"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {confirmedOrder.hasQuadro && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[#F7F3EA]">
                        Quadro decorativo borda preta ({confirmedOrder.quadroCount}× R$ 10,00)
                      </span>
                      <span className="font-mono tabular-nums text-amber-300 font-bold">
                        {formatBRL(confirmedOrder.quadroCount * 10)}
                      </span>
                    </div>
                    {confirmedPreviewPhotos.quadro.length > 0 && (
                      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                        {confirmedPreviewPhotos.quadro.map((p, idx) => (
                          <img
                            key={p.id}
                            src={p.dataUrl}
                            alt={`Quadro ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="aspect-[4/5] w-full object-cover rounded-lg border border-white/15"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Pix Copy Box */}
              <div className="rounded-xl bg-[#1B1712] border border-amber-200/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-amber-300">
                    Pix para pagamento (mesmo Pix da inscrição do Confra)
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold text-[#F7F3EA]">
                    {formatBRL(confirmedOrder.totalAmount)}
                  </span>
                </div>
                <div className="text-sm font-mono text-[#F7F3EA] break-all select-all">
                  {confirmedOrder.pixKey || pixKey}
                </div>
                <button
                  type="button"
                  onClick={handleCopyPix}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {pixCopied ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Pix copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copie o Pix</span>
                    </>
                  )}
                </button>
              </div>

              {/* Delivery Date Banner */}
              <div className="rounded-xl bg-amber-400/10 border border-amber-300/25 p-4 flex items-start gap-3 text-sm text-amber-100">
                <CalendarClock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-amber-200">Data e local de entrega</div>
                  <p className="text-xs sm:text-sm text-stone-200 mt-0.5">
                    A entrega do produto será feita no dia{' '}
                    <strong>15/12 às 19:30 (terça-feira) na igreja</strong>.
                  </p>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleStartNewOrder}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#1B1712] hover:bg-white/10 border border-white/15 text-[#F7F3EA] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  Fazer Novo Pedido
                </button>
                <button
                  type="button"
                  onClick={onBackToBooth}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  Voltar para Cabine de Fotos
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
