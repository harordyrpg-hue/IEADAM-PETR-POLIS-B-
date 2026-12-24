import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ImagePlus,
  Loader2,
  Plus,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { LojaFireOrder } from '../../types.js';
import { compressOrderPhotoForUpload } from '../../utils/confraPhotoRenderer.js';
import { copyTextSafely } from '../../utils/publicUrl.js';
import {
  buildMidiaFireDeliveryNote,
  calculateMidiaFireTotals,
  encodeMidiaFirePhotoFilename,
  formatBRL,
  formatPhoneBR,
  loadBoothPhotosForStore,
  MIDIA_FIRE_COMBO_PRODUCT,
  MIDIA_FIRE_PIX_BENEFICIARY,
  MIDIA_FIRE_PIX_KEY,
  MIDIA_FIRE_POLAROID_BASE_PRICE,
  MIDIA_FIRE_POLAROID_EXTRA_PRICE,
  MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
  MIDIA_FIRE_POLAROID_MAX_PHOTOS,
  MIDIA_FIRE_POLAROID_PRODUCT,
  MIDIA_FIRE_PRODUCT,
  MIDIA_FIRE_QUADRO_MAX_PHOTOS,
  MIDIA_FIRE_QUADRO_UNIT_PRICE,
  MidiaFireBoothPhoto,
  MidiaFirePhotoSource,
  MidiaFireProductKind,
} from '../../utils/midiaFireBridge.js';
import quadroProductImg from '../../assets/images/midia_fire_quadro_a4_limpo_1798079923675.jpg';
import polaroidProductImg from '../../assets/images/midia_fire_caixinha_polaroid_natal_1798080154148.jpg';

type StoreStep = 'catalog' | 'checkout' | 'payment' | 'done';
type CatalogChoice = 'combo' | 'polaroid' | 'quadro';

interface StorePhotoItem {
  id: string;
  label: string;
  source: MidiaFirePhotoSource;
  dataUrl: string;
  originText: string;
  isUploaded?: boolean;
}

function originLabelForSource(source: MidiaFirePhotoSource): string {
  if (source === 'cabine_post') return 'Cabine · Post (4:5)';
  if (source === 'cabine_story') return 'Cabine · Story/Status (9:16)';
  return 'Upload';
}

export const PublicMidiaFireStorePage: React.FC = () => {
  const [step, setStep] = useState<StoreStep>('catalog');

  // Active products in cart (Combo activates both Polaroid Box + Quadro A4)
  const [hasPolaroid, setHasPolaroid] = useState<boolean>(true);
  const [hasQuadro, setHasQuadro] = useState<boolean>(true);

  // Shared pool of photos (from Booth + uploaded by user)
  const [boothPhotos, setBoothPhotos] = useState<MidiaFireBoothPhoto[]>([]);
  const [uploadedPhotos, setUploadedPhotos] = useState<StorePhotoItem[]>([]);

  // Per-product selected photo IDs
  const [polaroidSelectedIds, setPolaroidSelectedIds] = useState<string[]>([]);
  const [quadroSelectedIds, setQuadroSelectedIds] = useState<string[]>([]);

  // Checkout customer form
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Payment & order submission state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pixCopied, setPixCopied] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<LojaFireOrder | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadingUploadFor, setLoadingUploadFor] = useState<MidiaFireProductKind | null>(null);

  const polaroidInputRef = useRef<HTMLInputElement | null>(null);
  const quadroInputRef = useRef<HTMLInputElement | null>(null);
  const configSectionRef = useRef<HTMLDivElement | null>(null);

  // Load any photos brought from the Christmas Photo Booth
  useEffect(() => {
    const loaded = loadBoothPhotosForStore();
    setBoothPhotos(loaded.photos);
    if (loaded.photos.length > 0) {
      const preId = loaded.selectedIds.find((id) => loaded.photos.some((p) => p.id === id)) || loaded.photos[0].id;
      setQuadroSelectedIds([preId]);
      setPolaroidSelectedIds(
        loaded.photos.slice(0, MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS).map((p) => p.id)
      );
    }
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const allPhotos = useMemo<StorePhotoItem[]>(() => {
    const fromBooth: StorePhotoItem[] = boothPhotos.map((p) => ({
      id: p.id,
      label: p.label || 'Foto da Cabine',
      source: p.source,
      dataUrl: p.dataUrl,
      originText: originLabelForSource(p.source),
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

  const activeChoice: CatalogChoice =
    hasPolaroid && hasQuadro ? 'combo' : hasPolaroid ? 'polaroid' : 'quadro';

  const totalSelectedCount =
    (hasPolaroid ? polaroidPhotos.length : 0) + (hasQuadro ? quadroPhotos.length : 0);

  const handleSelectCatalogChoice = (choice: CatalogChoice, shouldScroll = true) => {
    if (choice === 'combo') {
      setHasPolaroid(true);
      setHasQuadro(true);
    } else if (choice === 'polaroid') {
      setHasPolaroid(true);
      setHasQuadro(false);
    } else {
      setHasPolaroid(false);
      setHasQuadro(true);
    }
    if (shouldScroll) {
      window.setTimeout(() => {
        configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const togglePolaroidPhoto = (id: string) => {
    setPolaroidSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MIDIA_FIRE_POLAROID_MAX_PHOTOS) {
        setNotice(
          `Máximo de ${MIDIA_FIRE_POLAROID_MAX_PHOTOS} fotos na Caixinha (${MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS} inclusas + até 2 extras).`
        );
        return prev;
      }
      return [...prev, id];
    });
  };

  const toggleQuadroPhoto = (id: string) => {
    setQuadroSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= MIDIA_FIRE_QUADRO_MAX_PHOTOS) {
        setNotice(`Máximo de ${MIDIA_FIRE_QUADRO_MAX_PHOTOS} quadros A4 por pedido.`);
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
      setNotice(
        target === 'polaroid'
          ? `Limite de ${MIDIA_FIRE_POLAROID_MAX_PHOTOS} fotos atingido na Caixinha Polaroid.`
          : `Limite de ${MIDIA_FIRE_QUADRO_MAX_PHOTOS} quadros A4 atingido neste pedido.`
      );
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
            label: file.name.replace(/\.[^/.]+$/, '').slice(0, 32) || 'Foto enviada',
            source: 'upload',
            dataUrl: compressed,
            originText: 'Upload',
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
          setPolaroidSelectedIds((prev) =>
            [...prev, ...newIds].slice(0, MIDIA_FIRE_POLAROID_MAX_PHOTOS)
          );
        } else {
          setQuadroSelectedIds((prev) =>
            [...prev, ...newIds].slice(0, MIDIA_FIRE_QUADRO_MAX_PHOTOS)
          );
        }
        setNotice(
          `${added.length} foto(s) adicionada(s) ${
            target === 'polaroid' ? 'à Caixinha Polaroid' : 'aos Quadros A4'
          }.`
        );
      }
    } catch {
      setNotice('Não foi possível ler uma das imagens. Tente arquivos JPG ou PNG.');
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
      setNotice('Escolha pelo menos 1 foto para a Caixinha Polaroid ou para um Quadro A4.');
      configSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    setFormError(null);
    setStep('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customerName.trim();
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (cleanName.length < 3) {
      setFormError('Informe seu nome completo para identificar o pedido.');
      return;
    }
    if (phoneDigits.length < 10) {
      setFormError('Informe um telefone / WhatsApp válido com DDD.');
      return;
    }
    if (!totals.polaroidActive && !totals.quadroActive) {
      setFormError('Adicione pelo menos 1 foto ao pedido.');
      setStep('catalog');
      return;
    }
    setFormError(null);
    setSubmitError(null);
    setStep('payment');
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
      setStep('done');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSubmitError(
        'Não foi possível enviar o pedido agora. Verifique sua conexão e toque novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPixOnly = async () => {
    const ok = await copyTextSafely(MIDIA_FIRE_PIX_KEY);
    if (ok) {
      setPixCopied(true);
      setNotice('Chave Pix copiada!');
      window.setTimeout(() => setPixCopied(false), 3000);
    }
  };

  const handleStartNewOrder = () => {
    setCreatedOrder(null);
    setPixCopied(false);
    setSubmitError(null);
    setStep('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPhotoBooth = () => {
    window.location.hash = '#cabine-natal';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      className="min-h-screen min-h-[100dvh] bg-[#060E1F] text-[#F5F2EA] flex flex-col overflow-x-hidden"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif' }}
    >
      {/* Hidden Upload Inputs */}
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

      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#060E1F]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#loja-midia-fire"
            onClick={(e) => {
              e.preventDefault();
              if (step !== 'done') setStep('catalog');
              else handleStartNewOrder();
            }}
            className="text-base sm:text-lg font-bold tracking-wide text-[#F5F2EA] whitespace-nowrap shrink-0"
            style={{ fontFamily: '"Cinzel", Georgia, serif' }}
          >
            Loja MIDIA FIRE
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={openPhotoBooth}
              className="hover:text-[#E5C16C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Cabine de Natal
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('catalog');
                window.setTimeout(() => {
                  configSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                }, 60);
              }}
              className="hover:text-[#E5C16C] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Montar Pedido
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (step === 'catalog') goToCheckout();
                else if (step === 'checkout') setStep('catalog');
                else if (step === 'payment') setStep('checkout');
                else handleStartNewOrder();
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#E5C16C] hover:bg-[#EDD089] text-[#060E1F] text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <ShoppingBag className="w-4 h-4 stroke-[2.2] shrink-0" />
              <span>
                {step === 'done'
                  ? 'Novo Pedido'
                  : totals.totalAmount > 0
                  ? `${formatBRL(totals.totalAmount)}`
                  : 'Meu Pedido'}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 pb-28 sm:pb-16">
        {notice && (
          <div className="mb-6 p-3.5 rounded-xl bg-[#0D2142] border border-[#E5C16C]/35 text-xs sm:text-sm text-[#F5F2EA] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#E5C16C] shrink-0" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Fechar aviso"
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ============================================================
            STEP 1: CATALOG (Combo Recomendado + Caixinha Polaroid + Quadro A4)
            ============================================================ */}
        {step === 'catalog' && (
          <div className="space-y-12">
            {/* Editorial Store Hero */}
            <section className="max-w-2xl space-y-2.5">
              <p className="text-xs font-medium text-[#E5C16C]">
                Edição Especial de Natal · IEADAM Petrópolis B
              </p>
              <h1
                className="text-3xl sm:text-5xl font-bold text-[#F5F2EA] tracking-tight leading-[1.1] text-balance"
                style={{ fontFamily: '"Cinzel", Georgia, serif' }}
              >
                Lembranças de Natal para guardar
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Escolha a Caixinha de fotos Polaroid, o Quadro decorativo A4 ou leve o combo recomendado com os dois juntos.
              </p>
            </section>

            {/* 3-Card Catalog Grid */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
              {/* 1. RECOMENDADO: Combo Caixinha Polaroid + Quadro A4 */}
              <button
                type="button"
                onClick={() => handleSelectCatalogChoice('combo')}
                className={`group rounded-2xl overflow-hidden border text-left flex flex-col transition-all cursor-pointer bg-[#0B1831] ${
                  activeChoice === 'combo'
                    ? 'border-[#E5C16C] ring-2 ring-[#E5C16C]/35'
                    : 'border-white/15 hover:border-[#E5C16C]/60'
                }`}
              >
                <div className="aspect-[4/3] w-full grid grid-cols-2 gap-px bg-[#060E1F] overflow-hidden shrink-0">
                  <img
                    src={polaroidProductImg}
                    alt="Caixinha de fotos Polaroid"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <img
                    src={quadroProductImg}
                    alt="Quadro decorativo de Natal A4"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#E5C16C]">
                      Recomendado · Completo
                    </div>
                    <h2 className="text-lg font-bold text-[#F5F2EA]">
                      {MIDIA_FIRE_COMBO_PRODUCT.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {MIDIA_FIRE_COMBO_PRODUCT.description}.
                    </p>
                  </div>
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xl font-bold font-mono tabular-nums text-[#E5C16C]">
                        {formatBRL(MIDIA_FIRE_COMBO_PRODUCT.basePrice)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1.5">inicial</span>
                    </div>
                    <span className="text-xs font-semibold text-[#F5F2EA] flex items-center gap-1">
                      {activeChoice === 'combo' ? (
                        <>
                          <Check className="w-4 h-4 text-[#E5C16C]" />
                          <span>Selecionado</span>
                        </>
                      ) : (
                        <span>Escolher</span>
                      )}
                    </span>
                  </div>
                </div>
              </button>

              {/* 2. Caixinha de fotos Polaroid */}
              <button
                type="button"
                onClick={() => handleSelectCatalogChoice('polaroid')}
                className={`group rounded-2xl overflow-hidden border text-left flex flex-col transition-all cursor-pointer bg-[#0B1831] ${
                  activeChoice === 'polaroid'
                    ? 'border-[#E5C16C] ring-2 ring-[#E5C16C]/35'
                    : 'border-white/10 hover:border-white/30'
                }`}
              >
                <div className="aspect-[4/3] w-full bg-[#060E1F] overflow-hidden shrink-0">
                  <img
                    src={polaroidProductImg}
                    alt="Caixinha de fotos Polaroid natalina"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-slate-400">
                      5 fotos inclusas · +R$ 2,00/extra
                    </div>
                    <h2 className="text-lg font-bold text-[#F5F2EA]">
                      {MIDIA_FIRE_POLAROID_PRODUCT.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {MIDIA_FIRE_POLAROID_PRODUCT.description}. Adicione até{' '}
                      {MIDIA_FIRE_POLAROID_MAX_PHOTOS} fotos por pedido.
                    </p>
                  </div>
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xl font-bold font-mono tabular-nums text-[#E5C16C]">
                        {formatBRL(MIDIA_FIRE_POLAROID_BASE_PRICE)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1.5">a caixa</span>
                    </div>
                    <span className="text-xs font-semibold text-[#F5F2EA] flex items-center gap-1">
                      {activeChoice === 'polaroid' ? (
                        <>
                          <Check className="w-4 h-4 text-[#E5C16C]" />
                          <span>Selecionado</span>
                        </>
                      ) : (
                        <span>Escolher</span>
                      )}
                    </span>
                  </div>
                </div>
              </button>

              {/* 3. Quadro decorativo de Natal A4 */}
              <button
                type="button"
                onClick={() => handleSelectCatalogChoice('quadro')}
                className={`group rounded-2xl overflow-hidden border text-left flex flex-col transition-all cursor-pointer bg-[#0B1831] ${
                  activeChoice === 'quadro'
                    ? 'border-[#E5C16C] ring-2 ring-[#E5C16C]/35'
                    : 'border-white/10 hover:border-white/30'
                }`}
              >
                <div className="aspect-[4/3] w-full bg-[#060E1F] overflow-hidden shrink-0">
                  <img
                    src={quadroProductImg}
                    alt="Quadro decorativo de Natal com borda de Papel Cartão tamanho A4"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-slate-400">
                      Tamanho A4 · 21 × 29,7 cm
                    </div>
                    <h2 className="text-lg font-bold text-[#F5F2EA]">
                      {MIDIA_FIRE_PRODUCT.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {MIDIA_FIRE_PRODUCT.description}. Cada foto escolhida vira 1 quadro.
                    </p>
                  </div>
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xl font-bold font-mono tabular-nums text-[#E5C16C]">
                        {formatBRL(MIDIA_FIRE_QUADRO_UNIT_PRICE)}
                      </span>
                      <span className="text-[11px] text-slate-400 ml-1.5">por quadro</span>
                    </div>
                    <span className="text-xs font-semibold text-[#F5F2EA] flex items-center gap-1">
                      {activeChoice === 'quadro' ? (
                        <>
                          <Check className="w-4 h-4 text-[#E5C16C]" />
                          <span>Selecionado</span>
                        </>
                      ) : (
                        <span>Escolher</span>
                      )}
                    </span>
                  </div>
                </div>
              </button>
            </section>

            {/* Photo Configuration Panels */}
            <section
              ref={configSectionRef}
              className="pt-8 border-t border-white/10 space-y-8 scroll-mt-20"
            >
              {/* Quick Link to Booth if user wants more photos */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h2
                    className="text-xl sm:text-2xl font-bold text-[#F5F2EA]"
                    style={{ fontFamily: '"Cinzel", Georgia, serif' }}
                  >
                    Selecione suas fotos
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400">
                    Use fotos da Cabine de Natal ou suba imagens direto do seu celular.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openPhotoBooth}
                  className="self-start sm:self-auto min-h-[42px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-[#F5F2EA] text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 text-[#E5C16C]" />
                  <span>Abrir Cabine de Natal</span>
                </button>
              </div>

              {/* A. CAIXINHA DE FOTOS POLAROID PICKER */}
              {hasPolaroid && (
                <div className="p-5 sm:p-6 rounded-2xl bg-[#0B1831] border border-white/10 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-white/10">
                    <div className="space-y-1">
                      <h3 className="text-base sm:text-lg font-bold text-[#F5F2EA]">
                        Caixinha de fotos Polaroid
                      </h3>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {polaroidPhotos.length} de {MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS} fotos inclusas ({formatBRL(MIDIA_FIRE_POLAROID_BASE_PRICE)})
                        {polaroidPhotos.length > MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS
                          ? ` + ${polaroidPhotos.length - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS} extra(s) (+${formatBRL(
                              (polaroidPhotos.length - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS) *
                                MIDIA_FIRE_POLAROID_EXTRA_PRICE
                            )})`
                          : ` · foto extra +${formatBRL(MIDIA_FIRE_POLAROID_EXTRA_PRICE)} (máx. ${MIDIA_FIRE_POLAROID_MAX_PHOTOS})`}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-lg font-bold font-mono tabular-nums text-[#E5C16C]">
                        {formatBRL(totals.polaroidTotal)}
                      </span>
                      <button
                        type="button"
                        disabled={
                          loadingUploadFor !== null ||
                          polaroidSelectedIds.length >= MIDIA_FIRE_POLAROID_MAX_PHOTOS
                        }
                        onClick={() => polaroidInputRef.current?.click()}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#E5C16C] hover:bg-[#EDD089] disabled:opacity-45 text-[#060E1F] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {loadingUploadFor === 'polaroid' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 stroke-[2.3]" />
                        )}
                        <span>Subir fotos</span>
                      </button>
                    </div>
                  </div>

                  {allPhotos.length === 0 ? (
                    <div className="py-8 text-center space-y-3">
                      <ImagePlus className="w-7 h-7 text-[#E5C16C] mx-auto" />
                      <p className="text-xs sm:text-sm text-slate-400">
                        Envie até 5 fotos (ou até 7 pagando +{formatBRL(MIDIA_FIRE_POLAROID_EXTRA_PRICE)} por extra) para montar sua caixinha.
                      </p>
                      <button
                        type="button"
                        onClick={() => polaroidInputRef.current?.click()}
                        className="min-h-[42px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-[#F5F2EA] cursor-pointer"
                      >
                        Escolher fotos do celular
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                      {allPhotos.map((photo) => {
                        const selIdx = polaroidSelectedIds.indexOf(photo.id);
                        const isSel = selIdx >= 0;
                        const isExtra =
                          isSel && selIdx >= MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS;
                        return (
                          <div
                            key={`pol_${photo.id}`}
                            className={`rounded-xl overflow-hidden border bg-[#060E1F] flex flex-col transition-all ${
                              isSel
                                ? 'border-[#E5C16C] ring-2 ring-[#E5C16C]/35'
                                : 'border-white/10 hover:border-white/25'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => togglePolaroidPhoto(photo.id)}
                              className="relative aspect-[4/5] w-full overflow-hidden bg-black cursor-pointer"
                            >
                              <img
                                src={photo.dataUrl}
                                alt={photo.label}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <div
                                className={`absolute top-2 right-2 min-w-[26px] h-[26px] px-1.5 rounded-lg flex items-center justify-center text-[11px] font-bold border ${
                                  isSel
                                    ? 'bg-[#E5C16C] border-[#E5C16C] text-[#060E1F]'
                                    : 'bg-black/55 border-white/40 text-transparent'
                                }`}
                              >
                                {isSel ? selIdx + 1 : ''}
                              </div>
                            </button>
                            <div className="p-2 flex items-center justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-[#F5F2EA] truncate">
                                  {photo.label}
                                </div>
                                <div
                                  className={`text-[10px] truncate ${
                                    isExtra ? 'text-[#E5C16C] font-semibold' : 'text-slate-400'
                                  }`}
                                >
                                  {isExtra
                                    ? `Extra +${formatBRL(MIDIA_FIRE_POLAROID_EXTRA_PRICE)}`
                                    : isSel
                                    ? 'Inclusa na caixa'
                                    : photo.originText}
                                </div>
                              </div>
                              {photo.isUploaded && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveUploadedPhoto(photo.id)}
                                  aria-label="Remover foto enviada"
                                  className="p-1 text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!hasQuadro && (
                    <div className="pt-3 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => handleSelectCatalogChoice('combo', false)}
                        className="text-xs font-semibold text-[#E5C16C] hover:text-[#EDD089] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar Quadro decorativo A4 (+{formatBRL(MIDIA_FIRE_QUADRO_UNIT_PRICE)})</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* B. QUADRO DECORATIVO A4 PICKER */}
              {hasQuadro && (
                <div className="p-5 sm:p-6 rounded-2xl bg-[#0B1831] border border-white/10 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-white/10">
                    <div className="space-y-1">
                      <h3 className="text-base sm:text-lg font-bold text-[#F5F2EA]">
                        Quadro decorativo de Natal (A4)
                      </h3>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {quadroPhotos.length} quadro(s) selecionado(s) · 1 foto = 1 quadro A4 (21 × 29,7 cm) por {formatBRL(MIDIA_FIRE_QUADRO_UNIT_PRICE)} cada
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-lg font-bold font-mono tabular-nums text-[#E5C16C]">
                        {formatBRL(totals.quadroTotal)}
                      </span>
                      <button
                        type="button"
                        disabled={
                          loadingUploadFor !== null ||
                          quadroSelectedIds.length >= MIDIA_FIRE_QUADRO_MAX_PHOTOS
                        }
                        onClick={() => quadroInputRef.current?.click()}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#E5C16C] hover:bg-[#EDD089] disabled:opacity-45 text-[#060E1F] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        {loadingUploadFor === 'quadro' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 stroke-[2.3]" />
                        )}
                        <span>Subir fotos</span>
                      </button>
                    </div>
                  </div>

                  {allPhotos.length === 0 ? (
                    <div className="py-8 text-center space-y-3">
                      <ImagePlus className="w-7 h-7 text-[#E5C16C] mx-auto" />
                      <p className="text-xs sm:text-sm text-slate-400">
                        Cada foto enviada vira 1 quadro decorativo A4 ({formatBRL(MIDIA_FIRE_QUADRO_UNIT_PRICE)} cada).
                      </p>
                      <button
                        type="button"
                        onClick={() => quadroInputRef.current?.click()}
                        className="min-h-[42px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-[#F5F2EA] cursor-pointer"
                      >
                        Escolher fotos do celular
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
                      {allPhotos.map((photo) => {
                        const selIdx = quadroSelectedIds.indexOf(photo.id);
                        const isSel = selIdx >= 0;
                        return (
                          <div
                            key={`qdr_${photo.id}`}
                            className={`rounded-xl overflow-hidden border bg-[#060E1F] flex flex-col transition-all ${
                              isSel
                                ? 'border-[#E5C16C] ring-2 ring-[#E5C16C]/35'
                                : 'border-white/10 hover:border-white/25'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => toggleQuadroPhoto(photo.id)}
                              className="relative aspect-[4/5] w-full overflow-hidden bg-black cursor-pointer"
                            >
                              <img
                                src={photo.dataUrl}
                                alt={photo.label}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                              <div
                                className={`absolute top-2 right-2 min-w-[26px] h-[26px] px-1.5 rounded-lg flex items-center justify-center text-[11px] font-bold border ${
                                  isSel
                                    ? 'bg-[#E5C16C] border-[#E5C16C] text-[#060E1F]'
                                    : 'bg-black/55 border-white/40 text-transparent'
                                }`}
                              >
                                {isSel ? selIdx + 1 : ''}
                              </div>
                            </button>
                            <div className="p-2 flex items-center justify-between gap-1.5">
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-[#F5F2EA] truncate">
                                  {photo.label}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {isSel
                                    ? `1 Quadro A4 · ${formatBRL(MIDIA_FIRE_QUADRO_UNIT_PRICE)}`
                                    : photo.originText}
                                </div>
                              </div>
                              {photo.isUploaded && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveUploadedPhoto(photo.id)}
                                  aria-label="Remover foto enviada"
                                  className="p-1 text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!hasPolaroid && (
                    <div className="pt-3 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => handleSelectCatalogChoice('combo', false)}
                        className="text-xs font-semibold text-[#E5C16C] hover:text-[#EDD089] flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adicionar Caixinha de fotos Polaroid (+{formatBRL(MIDIA_FIRE_POLAROID_BASE_PRICE)})</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Desktop Checkout Bar */}
              <div className="hidden sm:flex items-center justify-between gap-4 p-5 rounded-2xl bg-[#0B1831] border border-white/10">
                <div className="space-y-0.5">
                  <div className="text-xs text-slate-400">
                    {totals.isRecommendedCombo
                      ? 'Combo Recomendado selecionado'
                      : totals.polaroidActive
                      ? 'Caixinha de fotos Polaroid'
                      : totals.quadroActive
                      ? 'Quadro decorativo A4'
                      : 'Selecione pelo menos 1 foto'}
                  </div>
                  <div className="text-base font-bold text-[#F5F2EA] flex flex-wrap items-center gap-x-2 tabular-nums">
                    {totals.polaroidActive && (
                      <span>
                        Polaroid ({polaroidPhotos.length} fotos): {formatBRL(totals.polaroidTotal)}
                      </span>
                    )}
                    {totals.polaroidActive && totals.quadroActive && (
                      <span className="text-slate-500" aria-hidden="true">·</span>
                    )}
                    {totals.quadroActive && (
                      <span>
                        {quadroPhotos.length}× Quadro A4: {formatBRL(totals.quadroTotal)}
                      </span>
                    )}
                    {(totals.polaroidActive || totals.quadroActive) && (
                      <>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span className="text-[#E5C16C] font-mono text-lg">
                          Total {formatBRL(totals.totalAmount)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={totals.totalAmount === 0}
                  onClick={goToCheckout}
                  className="min-h-[48px] px-7 rounded-xl bg-[#E5C16C] hover:bg-[#EDD089] disabled:opacity-40 text-[#060E1F] font-bold text-sm cursor-pointer transition-colors whitespace-nowrap"
                >
                  Continuar para Pedido
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ============================================================
            STEP 2: CHECKOUT (Name + Phone/WhatsApp + Organized Recap)
            ============================================================ */}
        {step === 'checkout' && (
          <div className="max-w-3xl mx-auto space-y-6">
            <button
              type="button"
              onClick={() => setStep('catalog')}
              className="text-xs sm:text-sm font-semibold text-slate-300 hover:text-[#E5C16C] flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar para as fotos</span>
            </button>

            <div className="space-y-1">
              <h1
                className="text-2xl sm:text-3xl font-bold text-[#F5F2EA]"
                style={{ fontFamily: '"Cinzel", Georgia, serif' }}
              >
                Solicitação de Pedido
              </h1>
              <p className="text-xs sm:text-sm text-slate-400">
                Informe seus dados para nossa equipe entrar em contato e combinar a entrega.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleCheckoutSubmit}
                className="md:col-span-7 p-5 sm:p-6 rounded-2xl bg-[#0B1831] border border-white/10 space-y-5"
              >
                <div className="space-y-1.5">
                  <label htmlFor="mf-name" className="block text-xs font-semibold text-slate-200">
                    Seu nome completo *
                  </label>
                  <input
                    id="mf-name"
                    type="text"
                    required
                    maxLength={120}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ex: Maria Clara Santos"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#060E1F] border border-white/15 focus:border-[#E5C16C] focus:outline-none text-sm text-[#F5F2EA] placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="mf-phone" className="block text-xs font-semibold text-slate-200">
                    Telefone / WhatsApp *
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
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#060E1F] border border-white/15 focus:border-[#E5C16C] focus:outline-none text-sm text-[#F5F2EA] placeholder:text-slate-500 font-mono tabular-nums"
                  />
                </div>

                {formError && (
                  <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl p-3">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[50px] px-6 rounded-xl bg-[#E5C16C] hover:bg-[#EDD089] text-[#060E1F] font-bold text-sm cursor-pointer transition-colors"
                >
                  Finalizar Pedido
                </button>
              </form>

              <aside className="md:col-span-5 p-5 rounded-2xl bg-[#0B1831] border border-white/10 space-y-4">
                <h2 className="text-sm font-bold text-[#F5F2EA]">Resumo do pedido</h2>

                {totals.polaroidActive && (
                  <div className="space-y-2 pb-3 border-b border-white/10">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F5F2EA]">
                        Caixinha Polaroid ({polaroidPhotos.length} fotos)
                      </span>
                      <span className="font-mono tabular-nums text-[#E5C16C]">
                        {formatBRL(totals.polaroidTotal)}
                      </span>
                    </div>
                    {totals.polaroidExtras > 0 && (
                      <div className="text-[11px] text-slate-400">
                        5 inclusas ({formatBRL(MIDIA_FIRE_POLAROID_BASE_PRICE)}) +{' '}
                        {totals.polaroidExtras} extra(s) (+
                        {formatBRL(totals.polaroidExtras * MIDIA_FIRE_POLAROID_EXTRA_PRICE)})
                      </div>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {polaroidPhotos.map((p, idx) => (
                        <img
                          key={`sum_p_${p.id}_${idx}`}
                          src={p.dataUrl}
                          alt={p.label}
                          referrerPolicy="no-referrer"
                          className="w-10 h-12 rounded-md object-cover bg-black"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {totals.quadroActive && (
                  <div className="space-y-2 pb-3 border-b border-white/10">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#F5F2EA]">
                        {quadroPhotos.length}× Quadro A4 (21 × 29,7 cm)
                      </span>
                      <span className="font-mono tabular-nums text-[#E5C16C]">
                        {formatBRL(totals.quadroTotal)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {quadroPhotos.map((p, idx) => (
                        <img
                          key={`sum_q_${p.id}_${idx}`}
                          src={p.dataUrl}
                          alt={p.label}
                          referrerPolicy="no-referrer"
                          className="w-10 h-12 rounded-md object-cover bg-black"
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-xs font-medium text-slate-300">Total</span>
                  <span className="text-xl font-bold font-mono tabular-nums text-[#E5C16C]">
                    {formatBRL(totals.totalAmount)}
                  </span>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* ============================================================
            STEP 3: PAYMENT VIA PIX
            ============================================================ */}
        {step === 'payment' && (
          <div className="max-w-xl mx-auto space-y-6">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setStep('checkout')}
              className="text-xs sm:text-sm font-semibold text-slate-300 hover:text-[#E5C16C] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Editar dados</span>
            </button>

            <div className="p-6 sm:p-7 rounded-2xl bg-[#0B1831] border border-white/10 space-y-6">
              <div className="space-y-1.5 text-center">
                <p className="text-xs font-medium text-[#E5C16C]">Pagamento via Pix</p>
                <h1
                  className="text-2xl sm:text-3xl font-bold text-[#F5F2EA]"
                  style={{ fontFamily: '"Cinzel", Georgia, serif' }}
                >
                  Confirmar Pagamento
                </h1>
                <p className="text-xs sm:text-sm text-slate-400">
                  Ao copiar o Pix abaixo, seu pedido já é enviado para nossa equipe.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#060E1F] border border-white/10 space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Cliente</span>
                  <span className="font-semibold text-[#F5F2EA] truncate">{customerName}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">WhatsApp</span>
                  <span className="font-mono tabular-nums text-slate-200">{customerPhone}</span>
                </div>
                {totals.polaroidActive && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">
                      Caixinha Polaroid ({polaroidPhotos.length} fotos)
                    </span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {formatBRL(totals.polaroidTotal)}
                    </span>
                  </div>
                )}
                {totals.quadroActive && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">
                      {quadroPhotos.length}× Quadro de Natal A4
                    </span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {formatBRL(totals.quadroTotal)}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-white/10 flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#F5F2EA]">Valor total</span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-[#E5C16C]">
                    {formatBRL(totals.totalAmount)}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#060E1F] border border-[#E5C16C]/35 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span>Pix Copie e Cole ({MIDIA_FIRE_PIX_BENEFICIARY})</span>
                  {pixCopied && (
                    <span className="text-emerald-400 font-semibold">Copiado</span>
                  )}
                </div>
                <div className="text-sm sm:text-base font-mono text-[#F5F2EA] break-all select-all">
                  {MIDIA_FIRE_PIX_KEY}
                </div>
              </div>

              {submitError && (
                <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl p-3">
                  {submitError}
                </p>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleCopyPixAndSubmitOrder()}
                className="w-full min-h-[54px] px-6 rounded-xl bg-[#E5C16C] hover:bg-[#EDD089] disabled:opacity-55 text-[#060E1F] font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                    <span>Enviando pedido...</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 stroke-[2.3] shrink-0" />
                    <span>Copiar Pix e Enviar Pedido</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            STEP 4: ORDER CONFIRMED
            ============================================================ */}
        {step === 'done' && createdOrder && (
          <div className="max-w-lg mx-auto py-6">
            <div className="p-6 sm:p-8 rounded-2xl bg-[#0B1831] border border-white/10 text-center space-y-6">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-400" />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono tabular-nums text-[#E5C16C]">
                  Pedido {createdOrder.orderCode}
                </div>
                <h1
                  className="text-2xl font-bold text-[#F5F2EA] text-balance"
                  style={{ fontFamily: '"Cinzel", Georgia, serif' }}
                >
                  Pedido enviado com sucesso
                </h1>
                <p className="text-sm text-slate-200 leading-relaxed">
                  Seu pedido foi enviado para a equipe, aguarde o contato do nosso vendedor.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[#060E1F] border border-white/10 text-xs sm:text-sm space-y-1.5 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Cliente</span>
                  <span className="font-semibold text-[#F5F2EA]">{createdOrder.customerName}</span>
                </div>
                {createdOrder.hasPolaroid && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Caixinha Polaroid</span>
                    <span className="text-slate-200">
                      {createdOrder.polaroidCount} fotos
                    </span>
                  </div>
                )}
                {createdOrder.hasQuadro && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Quadros de Natal A4</span>
                    <span className="text-slate-200">{createdOrder.quadroCount}×</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1.5 border-t border-white/10">
                  <span className="text-slate-400">Total</span>
                  <span className="font-mono font-bold tabular-nums text-[#E5C16C]">
                    {formatBRL(createdOrder.totalAmount)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopyPixOnly()}
                  className="w-full min-h-[48px] px-5 rounded-xl bg-[#E5C16C] hover:bg-[#EDD089] text-[#060E1F] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pixCopied ? (
                    <Check className="w-4 h-4 stroke-[2.5]" />
                  ) : (
                    <Copy className="w-4 h-4 stroke-[2.2]" />
                  )}
                  <span>{pixCopied ? 'Pix copiado!' : 'Copiar Pix novamente'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleStartNewOrder}
                    className="min-h-[44px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-[#F5F2EA] text-xs font-semibold cursor-pointer"
                  >
                    Voltar à Loja
                  </button>
                  <button
                    type="button"
                    onClick={openPhotoBooth}
                    className="min-h-[44px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-[#F5F2EA] text-xs font-semibold cursor-pointer"
                  >
                    Cabine de Natal
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Compact Sticky Bar (<= 15% height) */}
      {step === 'catalog' && totalSelectedCount > 0 && (
        <div className="sm:hidden fixed inset-x-0 bottom-0 z-30 bg-[#081327]/95 backdrop-blur-md border-t border-white/10 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] text-slate-400 truncate">
                {totals.polaroidActive && `Polaroid (${polaroidPhotos.length})`}
                {totals.polaroidActive && totals.quadroActive && ' + '}
                {totals.quadroActive && `${quadroPhotos.length}× A4`}
              </div>
              <div className="text-base font-bold font-mono tabular-nums text-[#E5C16C]">
                {formatBRL(totals.totalAmount)}
              </div>
            </div>
            <button
              type="button"
              onClick={goToCheckout}
              className="min-h-[44px] px-5 rounded-xl bg-[#E5C16C] hover:bg-[#EDD089] text-[#060E1F] text-sm font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      <footer className="border-t border-white/10 py-6 px-4 text-center space-y-1">
        <p className="text-xs font-medium text-slate-300">
          Loja MIDIA FIRE · Natal IEADAM Petrópolis B 2026
        </p>
        <p className="text-[11px] text-slate-500">
          desenvolvido por Pedro Henrique - Mídia PTB
        </p>
      </footer>
    </div>
  );
};
