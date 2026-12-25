import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Plus,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { LojaFireOrder } from '../../types.js';
import { compressOrderPhotoForUpload } from '../../utils/confraPhotoRenderer.js';
import { copyTextSafely, navigateToPublicRoute } from '../../utils/publicUrl.js';
import {
  buildMidiaFireDeliveryNote,
  buildMidiaFireReceiptWhatsAppUrl,
  calculateMidiaFireTotals,
  encodeMidiaFirePhotoFilename,
  formatBRL,
  formatPhoneBR,
  loadBoothPhotosForStore,
  MIDIA_FIRE_PIX_BENEFICIARY,
  MIDIA_FIRE_PIX_KEY,
  MIDIA_FIRE_POLAROID_BASE_PRICE,
  MIDIA_FIRE_POLAROID_EXTRA_PRICE,
  MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
  MIDIA_FIRE_POLAROID_MAX_PHOTOS,
  MIDIA_FIRE_QUADRO_MAX_PHOTOS,
  MIDIA_FIRE_QUADRO_UNIT_PRICE,
  MIDIA_FIRE_WHATSAPP_DISPLAY,
  MIDIA_FIRE_WHATSAPP_LEADER,
  MidiaFireBoothPhoto,
  MidiaFirePhotoSource,
  MidiaFireProductKind,
} from '../../utils/midiaFireBridge.js';
import heroBannerImg from '../../assets/images/loja_combo_natal_hero_1798080772310.jpg';
import comboCardImg from '../../assets/images/loja_combo_card_4x3_1798080770202.jpg';
import polaroidCardImg from '../../assets/images/loja_caixinha_polaroid_limpa_1798080792401.jpg';
import quadroCardImg from '../../assets/images/loja_quadro_natal_modelo_1798080771061.jpg';

type StoreView = 'home' | 'product' | 'checkout' | 'payment' | 'done';
type ProductSlug = 'combo' | 'polaroid' | 'quadro';

interface StorePhotoItem {
  id: string;
  label: string;
  source: MidiaFirePhotoSource;
  dataUrl: string;
  isUploaded?: boolean;
}

interface CatalogItem {
  slug: ProductSlug;
  kicker?: string;
  title: string;
  meta: string;
  priceLabel: string;
  image: string;
  alt: string;
}

const CATALOG_ITEMS: CatalogItem[] = [
  {
    slug: 'combo',
    kicker: 'Recomendado',
    title: 'Combo Natal',
    meta: 'Caixinha Polaroid + Quadro A4',
    priceLabel: 'R$ 20,00+',
    image: comboCardImg,
    alt: 'Combo com Quadro decorativo de Natal A4 e Caixinha Polaroid em formato de câmera',
  },
  {
    slug: 'polaroid',
    title: 'Caixinha Polaroid',
    meta: '5 fotos · extra +R$ 2,00',
    priceLabel: 'R$ 10,00',
    image: polaroidCardImg,
    alt: 'Caixinha em formato de câmera com fotos Polaroid natalinas',
  },
  {
    slug: 'quadro',
    title: 'Quadro Natal A4',
    meta: 'Papel Cartão · 21 × 29,7 cm',
    priceLabel: 'R$ 10,00',
    image: quadroCardImg,
    alt: 'Quadro decorativo de Natal com borda de Papel Cartão tamanho A4',
  },
];

export const PublicMidiaFireStorePage: React.FC = () => {
  const [view, setView] = useState<StoreView>('home');
  const [activeProduct, setActiveProduct] = useState<ProductSlug>('combo');
  const [bagOpen, setBagOpen] = useState(false);

  // Active order configuration
  const [hasPolaroid, setHasPolaroid] = useState<boolean>(false);
  const [hasQuadro, setHasQuadro] = useState<boolean>(false);

  // Shared photos (Booth + uploads)
  const [boothPhotos, setBoothPhotos] = useState<MidiaFireBoothPhoto[]>([]);
  const [uploadedPhotos, setUploadedPhotos] = useState<StorePhotoItem[]>([]);
  const [polaroidSelectedIds, setPolaroidSelectedIds] = useState<string[]>([]);
  const [quadroSelectedIds, setQuadroSelectedIds] = useState<string[]>([]);

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Payment & submission
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pixCopied, setPixCopied] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<LojaFireOrder | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadingUploadFor, setLoadingUploadFor] = useState<MidiaFireProductKind | null>(null);

  const polaroidInputRef = useRef<HTMLInputElement | null>(null);
  const quadroInputRef = useRef<HTMLInputElement | null>(null);
  const catalogRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const loaded = loadBoothPhotosForStore();
    setBoothPhotos(loaded.photos);
    if (loaded.photos.length > 0) {
      const preId =
        loaded.selectedIds.find((id) => loaded.photos.some((p) => p.id === id)) ||
        loaded.photos[0].id;
      setQuadroSelectedIds([preId]);
      setPolaroidSelectedIds(
        loaded.photos.slice(0, MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS).map((p) => p.id)
      );
      setHasQuadro(true);
      setActiveProduct('quadro');
    }
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [notice]);

  const allPhotos = useMemo<StorePhotoItem[]>(() => {
    const fromBooth: StorePhotoItem[] = boothPhotos.map((p) => ({
      id: p.id,
      label: p.label || 'Foto da Cabine',
      source: p.source,
      dataUrl: p.dataUrl,
    }));
    return [...fromBooth, ...uploadedPhotos];
  }, [boothPhotos, uploadedPhotos]);

  const photoById = useMemo(() => new Map(allPhotos.map((p) => [p.id, p])), [allPhotos]);

  const polaroidPhotos = useMemo(
    () =>
      polaroidSelectedIds
        .map((id) => photoById.get(id))
        .filter((item): item is StorePhotoItem => Boolean(item)),
    [polaroidSelectedIds, photoById]
  );

  const quadroPhotos = useMemo(
    () =>
      quadroSelectedIds
        .map((id) => photoById.get(id))
        .filter((item): item is StorePhotoItem => Boolean(item)),
    [quadroSelectedIds, photoById]
  );

  const totals = useMemo(
    () =>
      calculateMidiaFireTotals({
        hasPolaroid,
        polaroidCount: polaroidPhotos.length,
        hasQuadro,
        quadroCount: quadroPhotos.length,
      }),
    [hasPolaroid, polaroidPhotos.length, hasQuadro, quadroPhotos.length]
  );

  const bagItemCount =
    (totals.polaroidActive ? 1 : 0) + (totals.quadroActive ? quadroPhotos.length : 0);

  const openProduct = (slug: ProductSlug) => {
    setBagOpen(false);
    setActiveProduct(slug);
    if (slug === 'combo') {
      setHasPolaroid(true);
      setHasQuadro(true);
    } else if (slug === 'polaroid') {
      setHasPolaroid(true);
      if (quadroSelectedIds.length === 0) setHasQuadro(false);
    } else {
      setHasQuadro(true);
      if (polaroidSelectedIds.length === 0) setHasPolaroid(false);
    }
    setView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleProductInOrder = (kind: MidiaFireProductKind) => {
    if (kind === 'polaroid') {
      setHasPolaroid(true);
      if (hasQuadro) setActiveProduct('combo');
    } else {
      setHasQuadro(true);
      if (hasPolaroid) setActiveProduct('combo');
    }
  };

  const removeProductFromBag = (kind: MidiaFireProductKind) => {
    if (kind === 'polaroid') {
      setHasPolaroid(false);
      if (hasQuadro) setActiveProduct('quadro');
    } else {
      setHasQuadro(false);
      if (hasPolaroid) setActiveProduct('polaroid');
    }
  };

  const togglePolaroidPhoto = (id: string) => {
    setHasPolaroid(true);
    setPolaroidSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MIDIA_FIRE_POLAROID_MAX_PHOTOS) {
        setNotice(`Máximo de ${MIDIA_FIRE_POLAROID_MAX_PHOTOS} fotos por caixinha.`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const toggleQuadroPhoto = (id: string) => {
    setHasQuadro(true);
    setQuadroSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MIDIA_FIRE_QUADRO_MAX_PHOTOS) {
        setNotice(`Máximo de ${MIDIA_FIRE_QUADRO_MAX_PHOTOS} quadros por pedido.`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleUploadFiles = async (
    target: MidiaFireProductKind,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const currentIds = target === 'polaroid' ? polaroidSelectedIds : quadroSelectedIds;
    const maxAllowed =
      target === 'polaroid' ? MIDIA_FIRE_POLAROID_MAX_PHOTOS : MIDIA_FIRE_QUADRO_MAX_PHOTOS;
    const availableSlots = Math.max(0, maxAllowed - currentIds.length);
    if (availableSlots <= 0) {
      setNotice(`Limite de ${maxAllowed} fotos atingido.`);
      return;
    }

    const toProcess = files.slice(0, availableSlots);
    setLoadingUploadFor(target);
    try {
      const added: StorePhotoItem[] = [];
      for (const file of toProcess) {
        const objectUrl = URL.createObjectURL(file);
        try {
          const compressed = await compressOrderPhotoForUpload(objectUrl);
          added.push({
            id: `up_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            label: file.name.replace(/\.[^/.]+$/, '').slice(0, 28) || 'Foto',
            source: 'upload',
            dataUrl: compressed,
            isUploaded: true,
          });
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }

      if (added.length > 0) {
        setUploadedPhotos((prev) => [...prev, ...added]);
        const newIds = added.map((a) => a.id);
        if (target === 'polaroid') {
          setHasPolaroid(true);
          setPolaroidSelectedIds((prev) =>
            [...prev, ...newIds].slice(0, MIDIA_FIRE_POLAROID_MAX_PHOTOS)
          );
        } else {
          setHasQuadro(true);
          setQuadroSelectedIds((prev) =>
            [...prev, ...newIds].slice(0, MIDIA_FIRE_QUADRO_MAX_PHOTOS)
          );
        }
      }
    } catch {
      setNotice('Erro ao ler a imagem. Use JPG ou PNG.');
    } finally {
      setLoadingUploadFor(null);
    }
  };

  const handleRemoveUploadedPhoto = (id: string) => {
    setUploadedPhotos((prev) => prev.filter((item) => item.id !== id));
    setPolaroidSelectedIds((prev) => prev.filter((item) => item !== id));
    setQuadroSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const goToCheckout = () => {
    if (!totals.polaroidActive && !totals.quadroActive) {
      setNotice('Selecione ao menos 1 foto.');
      return;
    }
    setBagOpen(false);
    setFormError(null);
    setView('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customerName.trim();
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (cleanName.length < 3) {
      setFormError('Informe seu nome completo.');
      return;
    }
    if (phoneDigits.length < 10) {
      setFormError('Informe um WhatsApp válido com DDD.');
      return;
    }
    if (!totals.polaroidActive && !totals.quadroActive) {
      setView('home');
      return;
    }
    setFormError(null);
    setSubmitError(null);
    setView('payment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCopyPixAndSubmitOrder = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);

    const copied = await copyTextSafely(MIDIA_FIRE_PIX_KEY);
    if (copied) setPixCopied(true);

    try {
      const prepareList = async (
        items: StorePhotoItem[],
        kind: MidiaFireProductKind
      ): Promise<{ filename: string; dataUrl: string }[]> => {
        const out: { filename: string; dataUrl: string }[] = [];
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          let safeDataUrl = item.dataUrl;
          if (!safeDataUrl.startsWith('data:image/jpeg') || safeDataUrl.length > 740000) {
            safeDataUrl = await compressOrderPhotoForUpload(safeDataUrl);
          }
          const isExtra =
            kind === 'polaroid' && i >= MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS;
          out.push({
            filename: encodeMidiaFirePhotoFilename(
              item.source,
              i,
              item.label,
              kind,
              isExtra
            ),
            dataUrl: safeDataUrl,
          });
        }
        return out;
      };

      const preparedPolaroids = totals.polaroidActive
        ? await prepareList(polaroidPhotos, 'polaroid')
        : [];
      const preparedQuadros = totals.quadroActive
        ? await prepareList(quadroPhotos, 'quadro')
        : [];

      const deliveryNote = buildMidiaFireDeliveryNote({
        hasPolaroid: totals.polaroidActive,
        polaroidCount: preparedPolaroids.length,
        hasQuadro: totals.quadroActive,
        quadroCount: preparedQuadros.length,
      });

      const order = await api.submitLojaFireOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        hasPolaroid: totals.polaroidActive,
        polaroidPhotos: preparedPolaroids,
        hasQuadro: totals.quadroActive,
        quadroPhotos: preparedQuadros,
        isRecommendedCombo: totals.isRecommendedCombo,
        pixKey: MIDIA_FIRE_PIX_KEY,
        orderCodePrefix: 'MF',
        deliveryNote,
      });

      setCreatedOrder(order);
      setView('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSubmitError('Falha ao enviar o pedido. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPixOnly = async () => {
    const ok = await copyTextSafely(MIDIA_FIRE_PIX_KEY);
    if (ok) {
      setPixCopied(true);
      window.setTimeout(() => setPixCopied(false), 3000);
    }
  };

  const handleResetToStore = () => {
    setCreatedOrder(null);
    setPixCopied(false);
    setSubmitError(null);
    setView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPhotoBooth = () => {
    setBagOpen(false);
    navigateToPublicRoute('cabine-natal');
  };

  const activeCatalogMeta =
    CATALOG_ITEMS.find((i) => i.slug === activeProduct) || CATALOG_ITEMS[0];
  const pdpImage =
    activeProduct === 'polaroid'
      ? polaroidCardImg
      : activeProduct === 'quadro'
      ? quadroCardImg
      : comboCardImg;

  const showPolaroidSection =
    activeProduct === 'polaroid' || activeProduct === 'combo' || hasPolaroid;
  const showQuadroSection =
    activeProduct === 'quadro' || activeProduct === 'combo' || hasQuadro;

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#050B16] text-[#F4F1E8] flex flex-col overflow-x-hidden"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={polaroidInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleUploadFiles('polaroid', e)}
        className="sr-only"
      />
      <input
        ref={quadroInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleUploadFiles('quadro', e)}
        className="sr-only"
      />

      {/* Minimal 3-Zone Header */}
      <header className="sticky top-0 z-30 h-16 bg-[#050B16]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-full px-5 sm:px-8 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setBagOpen(false);
              if (view === 'done') handleResetToStore();
              else setView('home');
            }}
            className="text-base sm:text-lg font-bold tracking-[0.14em] text-[#F4F1E8] whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: '"Cinzel", Georgia, serif' }}
          >
            MIDIA FIRE
          </button>

          <nav className="hidden md:flex items-center gap-8 text-sm text-slate-300">
            <button
              type="button"
              onClick={() => {
                setBagOpen(false);
                setView('home');
                window.setTimeout(() => {
                  catalogRef.current?.scrollIntoView({ behavior: 'smooth' });
                }, 40);
              }}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Produtos
            </button>
            <button
              type="button"
              onClick={() => openProduct('combo')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Combo
            </button>
            <button
              type="button"
              onClick={openPhotoBooth}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cabine
            </button>
          </nav>

          <button
            type="button"
            onClick={() => {
              if (view === 'done') handleResetToStore();
              else setBagOpen(true);
            }}
            aria-label="Abrir sacola"
            className="flex items-center gap-2 text-sm font-medium text-[#F4F1E8] hover:text-[#DFBE6F] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
          >
            <ShoppingBag className="w-[18px] h-[18px] stroke-[1.75]" />
            <span>
              {view === 'done' ? 'Loja' : bagItemCount > 0 ? `Sacola (${bagItemCount})` : 'Sacola'}
            </span>
          </button>
        </div>
      </header>

      {/* Quiet Toast */}
      {notice && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-[#0E1B33] border border-[#DFBE6F]/40 text-xs sm:text-sm text-[#F4F1E8] shadow-xl flex items-center gap-3 whitespace-nowrap">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <main className="flex-1 flex flex-col">
        {/* ============================================================
            STOREFRONT HOME: Full-bleed Hero + Unboxed 3-Column Catalog
            ============================================================ */}
        {view === 'home' && (
          <>
            {/* Editorial Campaign Hero */}
            <section className="relative w-full min-h-[460px] sm:min-h-[540px] lg:min-h-[600px] flex items-end md:items-center overflow-hidden bg-[#040914]">
              <img
                src={heroBannerImg}
                alt="Quadro decorativo de Natal A4 e Caixinha Polaroid em formato de câmera"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-[72%_center] md:object-center"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050B16] via-[#050B16]/55 to-transparent md:bg-gradient-to-r md:from-[#050B16]/95 md:via-[#050B16]/55 md:to-transparent"
              />

              <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 py-12 sm:py-20">
                <div className="max-w-md space-y-5">
                  <p className="text-xs tracking-[0.2em] uppercase text-[#DFBE6F]">
                    Natal 2026
                  </p>
                  <h1
                    className="text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.08] tracking-tight text-[#F4F1E8] text-balance"
                    style={{ fontFamily: '"Cinzel", Georgia, serif' }}
                  >
                    Lembranças para guardar
                  </h1>
                  <p className="text-sm sm:text-base text-slate-300">
                    Caixinha Polaroid e Quadro A4 em Papel Cartão.
                  </p>
                  <div className="flex items-center gap-6 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        catalogRef.current?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="min-h-[46px] px-7 bg-[#DFBE6F] hover:bg-[#EBCE86] text-[#050B16] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Ver produtos
                    </button>
                    <button
                      type="button"
                      onClick={openPhotoBooth}
                      className="text-sm text-slate-200 hover:text-[#DFBE6F] underline underline-offset-8 decoration-white/30 hover:decoration-[#DFBE6F] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Cabine de fotos
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Unboxed 3-Column Storefront Collection */}
            <section
              ref={catalogRef}
              id="produtos"
              className="max-w-7xl mx-auto w-full px-5 sm:px-8 py-16 sm:py-24 scroll-mt-16"
            >
              <div className="flex items-baseline justify-between gap-4 pb-8 border-b border-white/[0.08]">
                <h2
                  className="text-xl sm:text-2xl font-semibold text-[#F4F1E8]"
                  style={{ fontFamily: '"Cinzel", Georgia, serif' }}
                >
                  Coleção de Natal
                </h2>
                {boothPhotos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openProduct('quadro')}
                    className="text-xs sm:text-sm text-[#DFBE6F] hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
                  >
                    {boothPhotos.length} foto(s) da cabine prontas
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-12 pt-10 items-stretch">
                {CATALOG_ITEMS.map((item) => (
                  <article key={item.slug} className="group flex flex-col">
                    <button
                      type="button"
                      onClick={() => openProduct(item.slug)}
                      className="block w-full aspect-[4/3] overflow-hidden bg-[#0A1529] cursor-pointer"
                    >
                      <img
                        src={item.image}
                        alt={item.alt}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                    </button>

                    <div className="pt-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <h3 className="text-base sm:text-lg font-semibold text-[#F4F1E8]">
                            {item.title}
                          </h3>
                          <span className="text-sm sm:text-base font-medium font-mono tabular-nums text-[#DFBE6F] shrink-0">
                            {item.priceLabel}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-400">
                          {item.kicker ? (
                            <>
                              <span className="text-[#DFBE6F]">{item.kicker}</span>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                            </>
                          ) : null}
                          {item.meta}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => openProduct(item.slug)}
                        className="self-start text-sm font-medium text-[#F4F1E8] hover:text-[#DFBE6F] border-b border-white/25 hover:border-[#DFBE6F] pb-1 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Comprar
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}

        {/* ============================================================
            PRODUCT DETAIL VIEW (PDP — Clean 2-Column Split)
            ============================================================ */}
        {view === 'product' && (
          <section className="max-w-7xl mx-auto w-full px-5 sm:px-8 py-8 sm:py-12 pb-28 lg:pb-20">
            <button
              type="button"
              onClick={() => setView('home')}
              className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-[#F4F1E8] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
              {/* Left: Sticky Product Photography */}
              <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#0A1529]">
                  <img
                    src={pdpImage}
                    alt={activeCatalogMeta.alt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-center gap-3 overflow-x-auto pb-1">
                  {CATALOG_ITEMS.map((item) => {
                    const isCurrent = activeProduct === item.slug;
                    return (
                      <button
                        key={item.slug}
                        type="button"
                        onClick={() => {
                          setActiveProduct(item.slug);
                          if (item.slug === 'combo') {
                            setHasPolaroid(true);
                            setHasQuadro(true);
                          } else if (item.slug === 'polaroid') {
                            setHasPolaroid(true);
                            if (quadroSelectedIds.length === 0) setHasQuadro(false);
                          } else {
                            setHasQuadro(true);
                            if (polaroidSelectedIds.length === 0) setHasPolaroid(false);
                          }
                        }}
                        className={`text-xs pb-1.5 whitespace-nowrap shrink-0 border-b transition-colors cursor-pointer ${
                          isCurrent
                            ? 'text-[#DFBE6F] border-[#DFBE6F]'
                            : 'text-slate-400 border-transparent hover:text-white'
                        }`}
                      >
                        {item.title}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Contiguous Purchase Module */}
              <div className="lg:col-span-6 space-y-8">
                <div className="space-y-2 pb-6 border-b border-white/[0.08]">
                  {activeCatalogMeta.kicker && (
                    <p className="text-xs tracking-[0.14em] uppercase text-[#DFBE6F]">
                      {activeCatalogMeta.kicker}
                    </p>
                  )}
                  <h1
                    className="text-3xl sm:text-4xl font-semibold text-[#F4F1E8]"
                    style={{ fontFamily: '"Cinzel", Georgia, serif' }}
                  >
                    {activeCatalogMeta.title}
                  </h1>
                  <div className="flex items-baseline gap-3 pt-1">
                    <span className="text-2xl font-medium font-mono tabular-nums text-[#DFBE6F]">
                      {totals.totalAmount > 0
                        ? formatBRL(totals.totalAmount)
                        : activeCatalogMeta.priceLabel}
                    </span>
                    <span className="text-xs text-slate-400">{activeCatalogMeta.meta}</span>
                  </div>
                </div>

                {/* Polaroid Photo Selector */}
                {showPolaroidSection && (
                  <div className="space-y-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-[#F4F1E8]">
                          Caixinha Polaroid
                        </h2>
                        <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                          {polaroidPhotos.length}/{MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS} inclusas
                          {totals.polaroidExtras > 0
                            ? ` · +${totals.polaroidExtras} extra (+${formatBRL(
                                totals.polaroidExtras * MIDIA_FIRE_POLAROID_EXTRA_PRICE
                              )})`
                            : ` · extra +R$ 2,00 (máx. ${MIDIA_FIRE_POLAROID_MAX_PHOTOS})`}
                        </p>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        {showQuadroSection && (
                          <button
                            type="button"
                            onClick={() => removeProductFromBag('polaroid')}
                            className="text-xs text-slate-500 hover:text-rose-300 cursor-pointer whitespace-nowrap"
                          >
                            Remover
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={
                            loadingUploadFor !== null ||
                            polaroidSelectedIds.length >= MIDIA_FIRE_POLAROID_MAX_PHOTOS
                          }
                          onClick={() => polaroidInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DFBE6F] hover:text-[#EBCE86] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          {loadingUploadFor === 'polaroid' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>Subir fotos</span>
                        </button>
                      </div>
                    </div>

                    {allPhotos.length === 0 ? (
                      <div className="flex flex-wrap gap-3 py-2">
                        <button
                          type="button"
                          onClick={() => polaroidInputRef.current?.click()}
                          className="min-h-[44px] px-5 bg-[#0A1529] hover:bg-[#10203D] border border-white/15 text-sm text-[#F4F1E8] transition-colors cursor-pointer"
                        >
                          Escolher do celular
                        </button>
                        <button
                          type="button"
                          onClick={openPhotoBooth}
                          className="min-h-[44px] px-4 text-sm text-slate-300 hover:text-[#DFBE6F] underline underline-offset-4 cursor-pointer"
                        >
                          Tirar na cabine
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                        {allPhotos.map((photo) => {
                          const idx = polaroidSelectedIds.indexOf(photo.id);
                          const isSel = idx >= 0;
                          const isExtra =
                            isSel && idx >= MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS;
                          return (
                            <div key={`p_${photo.id}`} className="relative group">
                              <button
                                type="button"
                                onClick={() => togglePolaroidPhoto(photo.id)}
                                className={`relative block w-full aspect-[4/5] overflow-hidden bg-black cursor-pointer transition-opacity ${
                                  isSel
                                    ? 'ring-2 ring-[#DFBE6F]'
                                    : 'opacity-70 hover:opacity-100'
                                }`}
                              >
                                <img
                                  src={photo.dataUrl}
                                  alt={photo.label}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                {isSel && (
                                  <span className="absolute top-1.5 right-1.5 min-w-[22px] h-[22px] px-1 bg-[#DFBE6F] text-[#050B16] text-[11px] font-bold flex items-center justify-center">
                                    {idx + 1}
                                  </span>
                                )}
                                {isExtra && (
                                  <span className="absolute bottom-0 inset-x-0 bg-[#050B16]/85 text-[#DFBE6F] text-[10px] font-medium py-0.5 text-center">
                                    +R$ 2
                                  </span>
                                )}
                              </button>
                              {photo.isUploaded && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveUploadedPhoto(photo.id)}
                                  aria-label="Remover foto"
                                  className="absolute top-1.5 left-1.5 p-1 bg-black/70 text-white hover:text-rose-300 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {showPolaroidSection && showQuadroSection && (
                  <div className="border-t border-white/[0.08]" />
                )}

                {/* Quadro A4 Photo Selector */}
                {showQuadroSection && (
                  <div className="space-y-4">
                    <div className="flex items-baseline justify-between gap-4">
                      <div>
                        <h2 className="text-sm font-semibold text-[#F4F1E8]">
                          Quadro Natal A4
                        </h2>
                        <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                          {quadroPhotos.length} foto(s) · 1 foto = 1 quadro (R$ 10,00 cada)
                        </p>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        {showPolaroidSection && (
                          <button
                            type="button"
                            onClick={() => removeProductFromBag('quadro')}
                            className="text-xs text-slate-500 hover:text-rose-300 cursor-pointer whitespace-nowrap"
                          >
                            Remover
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={
                            loadingUploadFor !== null ||
                            quadroSelectedIds.length >= MIDIA_FIRE_QUADRO_MAX_PHOTOS
                          }
                          onClick={() => quadroInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#DFBE6F] hover:text-[#EBCE86] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          {loadingUploadFor === 'quadro' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>Subir fotos</span>
                        </button>
                      </div>
                    </div>

                    {allPhotos.length === 0 ? (
                      <div className="flex flex-wrap gap-3 py-2">
                        <button
                          type="button"
                          onClick={() => quadroInputRef.current?.click()}
                          className="min-h-[44px] px-5 bg-[#0A1529] hover:bg-[#10203D] border border-white/15 text-sm text-[#F4F1E8] transition-colors cursor-pointer"
                        >
                          Escolher do celular
                        </button>
                        <button
                          type="button"
                          onClick={openPhotoBooth}
                          className="min-h-[44px] px-4 text-sm text-slate-300 hover:text-[#DFBE6F] underline underline-offset-4 cursor-pointer"
                        >
                          Tirar na cabine
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                        {allPhotos.map((photo) => {
                          const idx = quadroSelectedIds.indexOf(photo.id);
                          const isSel = idx >= 0;
                          return (
                            <div key={`q_${photo.id}`} className="relative group">
                              <button
                                type="button"
                                onClick={() => toggleQuadroPhoto(photo.id)}
                                className={`relative block w-full aspect-[4/5] overflow-hidden bg-black cursor-pointer transition-opacity ${
                                  isSel
                                    ? 'ring-2 ring-[#DFBE6F]'
                                    : 'opacity-70 hover:opacity-100'
                                }`}
                              >
                                <img
                                  src={photo.dataUrl}
                                  alt={photo.label}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                                {isSel && (
                                  <span className="absolute top-1.5 right-1.5 min-w-[22px] h-[22px] px-1 bg-[#DFBE6F] text-[#050B16] text-[11px] font-bold flex items-center justify-center">
                                    {idx + 1}
                                  </span>
                                )}
                              </button>
                              {photo.isUploaded && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveUploadedPhoto(photo.id)}
                                  aria-label="Remover foto"
                                  className="absolute top-1.5 left-1.5 p-1 bg-black/70 text-white hover:text-rose-300 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Quiet Single-Line Upsell to Complete Combo */}
                {(!showPolaroidSection || !showQuadroSection) && (
                  <div className="pt-4 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() =>
                        toggleProductInOrder(showPolaroidSection ? 'quadro' : 'polaroid')
                      }
                      className="inline-flex items-center gap-2 text-sm text-slate-300 hover:text-[#DFBE6F] transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-[#DFBE6F]" />
                      <span>
                        {showPolaroidSection
                          ? `Adicionar Quadro Natal A4 (+${formatBRL(MIDIA_FIRE_QUADRO_UNIT_PRICE)})`
                          : `Adicionar Caixinha Polaroid (+${formatBRL(MIDIA_FIRE_POLAROID_BASE_PRICE)})`}
                      </span>
                    </button>
                  </div>
                )}

                {/* Primary Purchase Action */}
                <div className="pt-6 border-t border-white/[0.08] space-y-3">
                  <button
                    type="button"
                    disabled={totals.totalAmount === 0}
                    onClick={goToCheckout}
                    className="w-full min-h-[52px] px-6 bg-[#DFBE6F] hover:bg-[#EBCE86] disabled:opacity-35 text-[#050B16] text-sm font-semibold transition-colors cursor-pointer tabular-nums"
                  >
                    {totals.totalAmount > 0
                      ? `Finalizar pedido · ${formatBRL(totals.totalAmount)}`
                      : 'Selecione ao menos 1 foto'}
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ============================================================
            CHECKOUT
            ============================================================ */}
        {view === 'checkout' && (
          <section className="max-w-5xl mx-auto w-full px-5 sm:px-8 py-10 sm:py-16">
            <button
              type="button"
              onClick={() => setView('product')}
              className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 hover:text-[#F4F1E8] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>

            <h1
              className="text-2xl sm:text-3xl font-semibold text-[#F4F1E8] pb-8 border-b border-white/[0.08]"
              style={{ fontFamily: '"Cinzel", Georgia, serif' }}
            >
              Finalizar pedido
            </h1>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-12 pt-10 items-start">
              <form onSubmit={handleCheckoutSubmit} className="md:col-span-7 space-y-6">
                <div className="space-y-2">
                  <label htmlFor="mf-name" className="block text-xs text-slate-400">
                    Nome completo
                  </label>
                  <input
                    id="mf-name"
                    type="text"
                    required
                    maxLength={120}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Seu nome"
                    className="w-full min-h-[48px] px-4 bg-[#0A1529] border border-white/15 focus:border-[#DFBE6F] focus:outline-none text-sm text-[#F4F1E8] placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="mf-phone" className="block text-xs text-slate-400">
                    WhatsApp
                  </label>
                  <input
                    id="mf-phone"
                    type="tel"
                    required
                    inputMode="tel"
                    maxLength={16}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(formatPhoneBR(e.target.value))}
                    placeholder="(92) 99999-9999"
                    className="w-full min-h-[48px] px-4 bg-[#0A1529] border border-white/15 focus:border-[#DFBE6F] focus:outline-none text-sm text-[#F4F1E8] placeholder:text-slate-500 font-mono tabular-nums"
                  />
                </div>

                {formError && (
                  <p className="text-xs text-rose-300">{formError}</p>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[52px] px-6 bg-[#DFBE6F] hover:bg-[#EBCE86] text-[#050B16] text-sm font-semibold transition-colors cursor-pointer"
                >
                  Ir para pagamento Pix
                </button>
              </form>

              <aside className="md:col-span-5 space-y-5">
                <h2 className="text-xs tracking-[0.14em] uppercase text-slate-400">
                  Resumo
                </h2>

                {totals.polaroidActive && (
                  <div className="space-y-2.5 pb-4 border-b border-white/[0.08]">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-[#F4F1E8]">
                        Caixinha Polaroid ({polaroidPhotos.length})
                      </span>
                      <span className="font-mono tabular-nums text-[#DFBE6F]">
                        {formatBRL(totals.polaroidTotal)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {polaroidPhotos.map((p, idx) => (
                        <img
                          key={`ck_p_${p.id}_${idx}`}
                          src={p.dataUrl}
                          alt={p.label}
                          referrerPolicy="no-referrer"
                          className="w-10 h-12 object-cover bg-black"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {totals.quadroActive && (
                  <div className="space-y-2.5 pb-4 border-b border-white/[0.08]">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-[#F4F1E8]">
                        {quadroPhotos.length}× Quadro Natal A4
                      </span>
                      <span className="font-mono tabular-nums text-[#DFBE6F]">
                        {formatBRL(totals.quadroTotal)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {quadroPhotos.map((p, idx) => (
                        <img
                          key={`ck_q_${p.id}_${idx}`}
                          src={p.dataUrl}
                          alt={p.label}
                          referrerPolicy="no-referrer"
                          className="w-10 h-12 object-cover bg-black"
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-sm text-slate-300">Total</span>
                  <span className="text-2xl font-medium font-mono tabular-nums text-[#DFBE6F]">
                    {formatBRL(totals.totalAmount)}
                  </span>
                </div>
              </aside>
            </div>
          </section>
        )}

        {/* ============================================================
            PIX PAYMENT
            ============================================================ */}
        {view === 'payment' && (
          <section className="max-w-lg mx-auto w-full px-5 sm:px-8 py-12 sm:py-20 space-y-8">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setView('checkout')}
              className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-[#F4F1E8] cursor-pointer disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>

            <div className="space-y-2">
              <p className="text-xs tracking-[0.14em] uppercase text-[#DFBE6F]">
                Pix
              </p>
              <h1
                className="text-3xl font-semibold text-[#F4F1E8]"
                style={{ fontFamily: '"Cinzel", Georgia, serif' }}
              >
                Pagamento
              </h1>
            </div>

            <div className="space-y-3 py-5 border-y border-white/[0.08] text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Cliente</span>
                <span className="text-[#F4F1E8] truncate">{customerName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">WhatsApp</span>
                <span className="font-mono tabular-nums text-slate-200">{customerPhone}</span>
              </div>
              <div className="flex justify-between gap-2 pt-3 border-t border-white/[0.08] items-baseline">
                <span className="text-slate-300">Total</span>
                <span className="text-2xl font-medium font-mono tabular-nums text-[#DFBE6F]">
                  {formatBRL(totals.totalAmount)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-slate-400">
                Chave Pix · {MIDIA_FIRE_PIX_BENEFICIARY}
              </p>
              <div className="p-4 bg-[#0A1529] border border-[#DFBE6F]/35 font-mono text-sm text-[#F4F1E8] break-all select-all flex items-center justify-between gap-3">
                <span>{MIDIA_FIRE_PIX_KEY}</span>
                {pixCopied && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
              </div>
            </div>

            {submitError && <p className="text-xs text-rose-300">{submitError}</p>}

            <div className="space-y-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCopyPixAndSubmitOrder()}
                className="w-full min-h-[54px] px-6 bg-[#DFBE6F] hover:bg-[#EBCE86] disabled:opacity-50 text-[#050B16] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enviando...</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar Pix e enviar pedido</span>
                  </>
                )}
              </button>

              <a
                href={buildMidiaFireReceiptWhatsAppUrl({
                  customerName,
                  customerPhone,
                  totalAmount: totals.totalAmount,
                  summary: buildMidiaFireDeliveryNote({
                    hasPolaroid: totals.polaroidActive,
                    polaroidCount: polaroidPhotos.length,
                    hasQuadro: totals.quadroActive,
                    quadroCount: quadroPhotos.length,
                  }),
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[48px] px-6 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Enviar comprovante via WhatsApp</span>
              </a>
              <p className="text-center text-xs text-slate-400">
                {MIDIA_FIRE_WHATSAPP_LEADER} · {MIDIA_FIRE_WHATSAPP_DISPLAY}
              </p>
            </div>
          </section>
        )}

        {/* ============================================================
            CONFIRMATION
            ============================================================ */}
        {view === 'done' && createdOrder && (
          <section className="max-w-md mx-auto w-full px-5 sm:px-8 py-16 sm:py-24 text-center space-y-6">
            <CheckCircle2 className="w-10 h-10 text-[#DFBE6F] mx-auto stroke-[1.6]" />

            <div className="space-y-2">
              <p className="text-xs font-mono tabular-nums text-[#DFBE6F]">
                {createdOrder.orderCode}
              </p>
              <h1
                className="text-2xl sm:text-3xl font-semibold text-[#F4F1E8]"
                style={{ fontFamily: '"Cinzel", Georgia, serif' }}
              >
                Pedido enviado
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed pt-1">
                Seu pedido foi enviado para a equipe, aguarde o contato do nosso vendedor.
              </p>
            </div>

            <div className="py-4 border-y border-white/[0.08] flex items-baseline justify-between text-sm">
              <span className="text-slate-400">Total</span>
              <span className="text-lg font-medium font-mono tabular-nums text-[#DFBE6F]">
                {formatBRL(createdOrder.totalAmount)}
              </span>
            </div>

            <div className="space-y-3 pt-2">
              <a
                href={buildMidiaFireReceiptWhatsAppUrl({
                  orderCode: createdOrder.orderCode,
                  customerName: createdOrder.customerName,
                  customerPhone: createdOrder.customerPhone,
                  totalAmount: createdOrder.totalAmount,
                  summary: createdOrder.deliveryNote,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[52px] px-5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Enviar comprovante via WhatsApp</span>
              </a>
              <p className="text-xs text-slate-400">
                {MIDIA_FIRE_WHATSAPP_LEADER} · {MIDIA_FIRE_WHATSAPP_DISPLAY}
              </p>

              <button
                type="button"
                onClick={() => void handleCopyPixOnly()}
                className="w-full min-h-[48px] bg-[#DFBE6F] hover:bg-[#EBCE86] text-[#050B16] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {pixCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{pixCopied ? 'Pix copiado' : 'Copiar Pix novamente'}</span>
              </button>
              <button
                type="button"
                onClick={handleResetToStore}
                className="w-full min-h-[44px] text-sm text-slate-300 hover:text-white cursor-pointer"
              >
                Voltar à loja
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Slide-Over Shopping Bag Drawer */}
      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            onClick={() => setBagOpen(false)}
            className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 w-full max-w-sm bg-[#081224] border-l border-white/10 h-full flex flex-col">
            <div className="h-16 px-6 flex items-center justify-between border-b border-white/[0.08]">
              <h2
                className="text-base font-semibold tracking-wide text-[#F4F1E8]"
                style={{ fontFamily: '"Cinzel", Georgia, serif' }}
              >
                Sacola
              </h2>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                aria-label="Fechar sacola"
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {!totals.polaroidActive && !totals.quadroActive ? (
                <div className="py-12 text-center space-y-4">
                  <p className="text-sm text-slate-400">Sua sacola está vazia.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setBagOpen(false);
                      setView('home');
                    }}
                    className="text-sm text-[#DFBE6F] underline underline-offset-4 cursor-pointer"
                  >
                    Ver produtos
                  </button>
                </div>
              ) : (
                <>
                  {totals.polaroidActive && (
                    <div className="space-y-2.5 pb-5 border-b border-white/[0.08]">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium text-[#F4F1E8]">
                            Caixinha Polaroid
                          </div>
                          <div className="text-xs text-slate-400 tabular-nums">
                            {polaroidPhotos.length} fotos
                            {totals.polaroidExtras > 0 ? ` (+${totals.polaroidExtras} extra)` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-mono tabular-nums text-[#DFBE6F]">
                            {formatBRL(totals.polaroidTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeProductFromBag('polaroid')}
                            aria-label="Remover Caixinha Polaroid"
                            className="text-slate-500 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {totals.quadroActive && (
                    <div className="space-y-2.5 pb-5 border-b border-white/[0.08]">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium text-[#F4F1E8]">
                            Quadro Natal A4
                          </div>
                          <div className="text-xs text-slate-400 tabular-nums">
                            {quadroPhotos.length}× unidade(s)
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm font-mono tabular-nums text-[#DFBE6F]">
                            {formatBRL(totals.quadroTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeProductFromBag('quadro')}
                            aria-label="Remover Quadro Natal A4"
                            className="text-slate-500 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {totals.totalAmount > 0 && (
              <div className="p-6 border-t border-white/[0.08] space-y-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-slate-300">Subtotal</span>
                  <span className="text-xl font-medium font-mono tabular-nums text-[#DFBE6F]">
                    {formatBRL(totals.totalAmount)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={goToCheckout}
                  className="w-full min-h-[48px] bg-[#DFBE6F] hover:bg-[#EBCE86] text-[#050B16] text-sm font-semibold cursor-pointer"
                >
                  Finalizar pedido
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Minimal Mobile Buy Bar on PDP only */}
      {view === 'product' && totals.totalAmount > 0 && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-[#050B16]/95 backdrop-blur-md border-t border-white/10 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-center justify-between gap-4">
          <div className="text-lg font-medium font-mono tabular-nums text-[#DFBE6F]">
            {formatBRL(totals.totalAmount)}
          </div>
          <button
            type="button"
            onClick={goToCheckout}
            className="min-h-[44px] px-6 bg-[#DFBE6F] text-[#050B16] text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Finalizar pedido
          </button>
        </div>
      )}

      {/* Clean Editorial Footer */}
      <footer className="border-t border-white/[0.08] py-8 px-5 sm:px-8 text-center space-y-1">
        <p className="text-xs text-slate-300">Natal IEADAM Petrópolis B 2026</p>
        <p className="text-[11px] text-slate-500">
          desenvolvido por Pedro Henrique - Mídia PTB
        </p>
      </footer>
    </div>
  );
};
