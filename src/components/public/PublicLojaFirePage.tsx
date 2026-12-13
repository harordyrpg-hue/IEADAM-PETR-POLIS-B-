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
  Images,
  ShoppingBag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfraFireSettings, LojaFireOrder } from '../../types.js';
import { api } from '../../services/api.js';
import {
  copyTextSafely,
  LOJA_FIRE_GALLERY_TRANSFER_KEY,
  navigatePublicConfraSection,
} from '../../utils/publicUrl.js';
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

  // Selected products (user can choose 1 or both)
  const [selectPolaroid, setSelectPolaroid] = useState(false);
  const [selectQuadro, setSelectQuadro] = useState(false);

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
  const [galleryTransferPhotos, setGalleryTransferPhotos] = useState<OrderDraftPhoto[]>([]);

  // Image fallback flags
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

    // Pick up any photo sent directly from GALERIA CONFRA FIRE 2026
    try {
      const rawTransfer = sessionStorage.getItem(LOJA_FIRE_GALLERY_TRANSFER_KEY);
      if (rawTransfer) {
        const parsed = JSON.parse(rawTransfer);
        if (Array.isArray(parsed) && parsed.length > 0 && active) {
          const valid = parsed.filter(
            (p) => p && typeof p.dataUrl === 'string' && p.dataUrl.startsWith('data:image/')
          );
          if (valid.length > 0) {
            setGalleryTransferPhotos(valid.slice(0, MAX_PHOTOS_PER_PRODUCT));
          }
        }
      }
    } catch {}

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
        setView('catalog');
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [trackedOrderId, view]);

  // Rehydrate confirmed order photos on reload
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

  const goToCheckout = () => {
    setFormError(null);
    setView('checkout');
    try {
      sessionStorage.setItem(LOJA_ACTIVE_VIEW_KEY, 'checkout');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {}
  };

  const applyTransferredGalleryPhotos = async (
    targetPolaroid: boolean,
    targetQuadro: boolean
  ) => {
    if (galleryTransferPhotos.length === 0) return;
    setCompressingTarget(targetPolaroid ? 'polaroid' : 'quadro');
    try {
      const compressedList: OrderDraftPhoto[] = [];
      for (let i = 0; i < galleryTransferPhotos.length; i++) {
        const g = galleryTransferPhotos[i];
        let framed: string;
        try {
          framed = await renderConfraPhotoDesign(g.dataUrl, 'design3', 1440);
        } catch {
          framed = g.dataUrl;
        }
        const compressed = await compressOrderPhotoForUpload(framed);
        compressedList.push({
          id: `${g.id}_${Date.now()}_${i}`,
          filename: g.filename || `galeria_${i + 1}.jpg`,
          dataUrl: compressed,
        });
      }
      if (targetPolaroid && polaroidPhotosRef.current.length === 0) {
        setPolaroidPhotos(compressedList.slice(0, MAX_PHOTOS_PER_PRODUCT));
        polaroidPhotosRef.current = compressedList.slice(0, MAX_PHOTOS_PER_PRODUCT);
      }
      if (targetQuadro && quadroPhotosRef.current.length === 0) {
        setQuadroPhotos(compressedList.slice(0, MAX_PHOTOS_PER_PRODUCT));
        quadroPhotosRef.current = compressedList.slice(0, MAX_PHOTOS_PER_PRODUCT);
      }
      setGalleryTransferPhotos([]);
      try {
        sessionStorage.removeItem(LOJA_FIRE_GALLERY_TRANSFER_KEY);
      } catch {}
    } catch {
    } finally {
      setCompressingTarget(null);
    }
  };

  const handleChoosePolaroidOnly = () => {
    setSelectPolaroid(true);
    setSelectQuadro(false);
    goToCheckout();
    void applyTransferredGalleryPhotos(true, false);
  };

  const handleChooseQuadroOnly = () => {
    setSelectPolaroid(false);
    setSelectQuadro(true);
    goToCheckout();
    void applyTransferredGalleryPhotos(false, true);
  };

  const handleChooseBothProducts = () => {
    setSelectPolaroid(true);
    setSelectQuadro(true);
    goToCheckout();
    void applyTransferredGalleryPhotos(true, true);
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

  const handleAddFiles = async (
    target: 'polaroid' | 'quadro',
    pickedFiles: File[]
  ) => {
    if (pickedFiles.length === 0) return;
    setFormError(null);

    const currentList = target === 'polaroid' ? polaroidPhotosRef.current : quadroPhotosRef.current;
    const remaining = MAX_PHOTOS_PER_PRODUCT - currentList.length;
    if (remaining <= 0) {
      setFormError(`Limite máximo de ${MAX_PHOTOS_PER_PRODUCT} fotos atingido.`);
      return;
    }

    const files = pickedFiles.slice(0, remaining);
    if (pickedFiles.length > remaining) {
      setFormError(
        `Adicionadas ${remaining} foto(s) (limite máximo de ${MAX_PHOTOS_PER_PRODUCT}).`
      );
    }

    setCompressingTarget(target);
    try {
      const processed: OrderDraftPhoto[] = [];
      for (const file of files) {
        const objectUrl = URL.createObjectURL(file);
        try {
          let framed: string;
          try {
            framed = await renderConfraPhotoDesign(objectUrl, 'design3', 1440);
          } catch {
            const rawUrl = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () =>
                typeof reader.result === 'string'
                  ? resolve(reader.result)
                  : reject(new Error('Falha ao ler foto.'));
              reader.onerror = () => reject(new Error('Erro ao abrir foto.'));
              reader.readAsDataURL(file);
            });
            framed = await renderConfraPhotoDesign(rawUrl, 'design3', 1440);
          }
          const compressed = await compressOrderPhotoForUpload(framed);
          processed.push({
            id: `ph_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            filename: file.name || `foto_${Date.now()}.jpg`,
            dataUrl: compressed,
          });
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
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
      setFormError(err?.message || 'Não foi possível processar uma das fotos.');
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
      setFormError(`Limite máximo de ${MAX_PHOTOS_PER_PRODUCT} fotos atingido.`);
      return;
    }

    setCompressingTarget(target);
    try {
      const toImport = boothPhotos.slice(0, remaining);
      const processed: OrderDraftPhoto[] = [];
      for (let i = 0; i < toImport.length; i++) {
        const compressed = await compressOrderPhotoForUpload(toImport[i].framedUrl);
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
      showFormValidationError('Selecione pelo menos um produto.');
      return;
    }
    if (!customerName.trim()) {
      showFormValidationError('Informe seu nome.');
      return;
    }
    if (customerPhone.replace(/\D/g, '').length < 10) {
      showFormValidationError('Informe um telefone com DDD.');
      return;
    }
    if (selectPolaroid && polaroidPhotos.length === 0) {
      showFormValidationError('Escolha pelo menos 1 foto (até 7) para a Caixa de Polaroid.');
      return;
    }
    if (selectQuadro && quadroPhotos.length === 0) {
      showFormValidationError('Escolha pelo menos 1 foto (até 7) para o Quadro.');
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
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          void handleAddFiles('polaroid', picked);
        }}
        className="sr-only"
      />
      <input
        ref={polaroidCamRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          void handleAddFiles('polaroid', picked);
        }}
        className="sr-only"
      />
      <input
        ref={quadroFileRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          void handleAddFiles('quadro', picked);
        }}
        className="sr-only"
      />
      <input
        ref={quadroCamRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const picked = e.target.files ? Array.from(e.target.files) : [];
          e.target.value = '';
          void handleAddFiles('quadro', picked);
        }}
        className="sr-only"
      />

      {/* Top Credit Bar */}
      <div className="bg-[#120F0B] border-b border-amber-300/15 px-4 py-2 text-center">
        <p className="text-xs font-semibold text-amber-200 leading-snug">
          Feito pela equipe de mídia
        </p>
        <p className="text-[11px] text-stone-300 leading-snug">
          Programador: Pedro Henrique
        </p>
      </div>

      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 bg-[#090705]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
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
              className="min-h-[40px] px-2 -ml-2 rounded-xl text-xs sm:text-sm font-semibold text-stone-300 hover:text-amber-300 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{view === 'checkout' ? 'Produtos' : 'Cabine'}</span>
            </button>

            <button
              type="button"
              onClick={() => navigatePublicConfraSection('galeria')}
              className="min-h-[40px] px-2 rounded-xl text-xs sm:text-sm font-semibold text-stone-300 hover:text-amber-300 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Images className="w-4 h-4 text-amber-300" />
              <span>Galeria</span>
            </button>
          </div>

          <span
            className="text-base font-extrabold tracking-tight text-amber-300 whitespace-nowrap shrink-0"
            style={{ fontFamily: '"Outfit", sans-serif' }}
          >
            LOJA FIRE
          </span>

          <div className="min-w-[80px] flex justify-end shrink-0">
            {view === 'checkout' ? (
              <span className="text-sm font-mono tabular-nums text-amber-300 font-bold">
                {formatBRL(cartTotal)}
              </span>
            ) : view === 'confirmed' && confirmedOrder ? (
              <span className="text-sm font-mono tabular-nums text-amber-300 font-bold">
                {formatBRL(confirmedOrder.totalAmount)}
              </span>
            ) : lastSavedOrderId ? (
              <button
                type="button"
                onClick={handleReopenLastOrder}
                className="text-xs font-semibold text-amber-200 hover:text-amber-300 underline whitespace-nowrap cursor-pointer"
              >
                Meu Pedido
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-[max(3rem,env(safe-area-inset-bottom))]">
        {/* ======================================================
            VIEW 1: CATÁLOGO ESSENCIAL
            ====================================================== */}
        {view === 'catalog' && (
          <div className="space-y-6">
            <div className="space-y-1">
              <h1
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F7F3EA]"
                style={{ fontFamily: '"Outfit", sans-serif' }}
              >
                Escolha seu pedido
              </h1>
              <p className="text-sm text-stone-400">
                Entrega dia <strong className="text-stone-200">15/12 às 19:30 (terça-feira) na igreja</strong>.
              </p>
            </div>

            {galleryTransferPhotos.length > 0 && (
              <div className="rounded-2xl bg-[#14110E] border border-emerald-500/35 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center -space-x-2 shrink-0">
                    {galleryTransferPhotos.slice(0, 3).map((item, idx) => (
                      <img
                        key={item.id || idx}
                        src={item.dataUrl}
                        alt={`Foto selecionada ${idx + 1}`}
                        className="w-11 h-11 rounded-xl object-cover border-2 border-[#14110E] ring-1 ring-white/15 bg-[#1B1712]"
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-emerald-300">
                      {galleryTransferPhotos.length === 1
                        ? '1 foto da Galeria pronta para o seu pedido'
                        : `${galleryTransferPhotos.length} fotos da Galeria prontas para o seu pedido`}
                    </div>
                    <p className="text-xs text-stone-400 truncate">
                      {galleryTransferPhotos.length === 1
                        ? 'Escolha Polaroid, Quadro ou o Recomendado abaixo para já incluir esta foto.'
                        : 'Escolha Polaroid, Quadro ou o Recomendado abaixo para já incluir suas fotos.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setGalleryTransferPhotos([]);
                    try {
                      sessionStorage.removeItem(LOJA_FIRE_GALLERY_TRANSFER_KEY);
                    } catch {}
                  }}
                  aria-label="Limpar fotos da galeria"
                  className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/15 text-stone-300 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* NOSSO RECOMENDADO */}
            <article className="rounded-2xl overflow-hidden bg-[#14110E] border border-amber-300/35">
              <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr] items-stretch">
                <div className="relative aspect-[4/3] md:aspect-auto md:min-h-[260px] bg-[#1B1712] overflow-hidden">
                  {!comboImgError ? (
                    <img
                      src={lojaComboRecomendadoImg}
                      alt="Nosso Recomendado: Caixa de Polaroid e uma foto"
                      referrerPolicy="no-referrer"
                      onError={() => setComboImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-amber-300/70 p-6">
                      <ShoppingBag className="w-8 h-8" />
                      <span className="text-sm font-semibold">Caixa de Polaroid e uma foto</span>
                    </div>
                  )}
                </div>

                <div className="p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-amber-300">
                      Nosso Recomendado
                    </div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h2
                        className="text-xl sm:text-2xl font-extrabold text-[#F7F3EA]"
                        style={{ fontFamily: '"Outfit", sans-serif' }}
                      >
                        Caixa de Polaroid e uma foto
                      </h2>
                      <span className="text-xl font-extrabold font-mono tabular-nums text-amber-300 shrink-0">
                        R$ 20,00
                      </span>
                    </div>
                    <p className="text-sm text-stone-300">
                      Caixa com até 7 fotos + 1 quadro decorativo borda preta.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleChooseBothProducts}
                    className="w-full min-h-[48px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] font-extrabold text-sm transition-colors cursor-pointer"
                  >
                    Pedir Recomendado · R$ 20,00
                  </button>
                </div>
              </div>
            </article>

            {/* 2 PRODUTOS SEPARADOS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
              {/* Caixa de Polaroid */}
              <article className="flex flex-col rounded-2xl overflow-hidden bg-[#14110E] border border-white/10">
                <div className="relative aspect-[4/3] w-full bg-[#1B1712] overflow-hidden">
                  {!polaroidImgError ? (
                    <img
                      src={lojaPolaroidBoxImg}
                      alt="Caixa de Polaroid com fotos"
                      referrerPolicy="no-referrer"
                      onError={() => setPolaroidImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-amber-300/70 p-6">
                      <ImagePlus className="w-8 h-8" />
                      <span className="text-sm font-semibold">Caixa de Polaroid</span>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2
                        className="text-lg font-bold text-[#F7F3EA]"
                        style={{ fontFamily: '"Outfit", sans-serif' }}
                      >
                        Caixa de Polaroid com fotos
                      </h2>
                      <span className="text-base font-bold font-mono tabular-nums text-amber-300 shrink-0">
                        R$ 10,00
                      </span>
                    </div>
                    <p className="text-sm text-stone-400">
                      Até 7 fotos personalizadas com a arte do Confra.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleChoosePolaroidOnly}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] font-bold text-sm transition-colors cursor-pointer"
                  >
                    Escolher Polaroid
                  </button>
                </div>
              </article>

              {/* Quadro Decorativo */}
              <article className="flex flex-col rounded-2xl overflow-hidden bg-[#14110E] border border-white/10">
                <div className="relative aspect-[4/3] w-full bg-[#1B1712] overflow-hidden">
                  {!quadroImgError ? (
                    <img
                      src={lojaBlackFrameImg}
                      alt="Quadro decorativo para parede borda cor preta"
                      referrerPolicy="no-referrer"
                      onError={() => setQuadroImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-amber-300/70 p-6">
                      <Frame className="w-8 h-8" />
                      <span className="text-sm font-semibold">Quadro borda preta</span>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2
                        className="text-lg font-bold text-[#F7F3EA]"
                        style={{ fontFamily: '"Outfit", sans-serif' }}
                      >
                        Quadro borda cor preta
                      </h2>
                      <span className="text-base font-bold font-mono tabular-nums text-amber-300 shrink-0">
                        R$ 10,00
                      </span>
                    </div>
                    <p className="text-sm text-stone-400">
                      Cada foto escolhida soma R$ 10,00 (até 7 fotos).
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleChooseQuadroOnly}
                    className="w-full min-h-[46px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#090705] font-bold text-sm transition-colors cursor-pointer"
                  >
                    Escolher Quadro
                  </button>
                </div>
              </article>
            </div>
          </div>
        )}

        {/* ======================================================
            VIEW 2: DADOS, FOTOS & CARRINHO
            ====================================================== */}
        {view === 'checkout' && (
          <form onSubmit={handleSubmitOrder} className="space-y-6">
            <h1
              className="text-2xl font-extrabold tracking-tight text-[#F7F3EA]"
              style={{ fontFamily: '"Outfit", sans-serif' }}
            >
              Seu Pedido
            </h1>

            {formError && (
              <div
                ref={errorBannerRef}
                className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs sm:text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.9fr] gap-6 items-start">
              <div className="space-y-5">
                {/* 1. Produtos */}
                <section className="rounded-2xl bg-[#14110E] border border-white/10 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#F7F3EA]">
                    1. Produtos (pode escolher os dois)
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectPolaroid((v) => !v)}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 min-h-[60px] ${
                        selectPolaroid
                          ? 'bg-amber-400/10 border-amber-400 text-[#F7F3EA]'
                          : 'bg-[#1B1712] border-white/10 text-stone-300 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold">Caixa de Polaroid</div>
                        <div className="text-xs text-stone-400">R$ 10,00 · até 7 fotos</div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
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
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center justify-between gap-3 min-h-[60px] ${
                        selectQuadro
                          ? 'bg-amber-400/10 border-amber-400 text-[#F7F3EA]'
                          : 'bg-[#1B1712] border-white/10 text-stone-300 hover:border-white/25'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold">Quadro borda preta</div>
                        <div className="text-xs text-stone-400">R$ 10,00/foto · até 7</div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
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

                {/* 2. Nome e Telefone */}
                <section className="rounded-2xl bg-[#14110E] border border-white/10 p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#F7F3EA]">2. Seus dados</h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1">
                      <label htmlFor="loja-customer-name" className="block text-xs text-stone-300">
                        Nome
                      </label>
                      <input
                        id="loja-customer-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Seu nome"
                        className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#1B1712] border border-white/15 focus:border-amber-400 focus:outline-none text-sm text-[#F7F3EA] placeholder:text-stone-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="loja-customer-phone" className="block text-xs text-stone-300">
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

                {/* 3A. Fotos Polaroid */}
                {selectPolaroid && (
                  <section className="rounded-2xl bg-[#14110E] border border-white/10 p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#F7F3EA]">
                        Fotos — Caixa de Polaroid
                      </h2>
                      <span className="text-xs font-mono tabular-nums font-bold text-amber-300">
                        {polaroidPhotos.length}/{MAX_PHOTOS_PER_PRODUCT}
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
                          {compressingTarget === 'polaroid' ? 'Preparando...' : 'Galeria'}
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
                        <span>Câmera</span>
                      </button>

                      {boothPhotos.length > 0 && polaroidPhotos.length < MAX_PHOTOS_PER_PRODUCT && (
                        <button
                          type="button"
                          disabled={compressingTarget === 'polaroid'}
                          onClick={() => handleImportFromBooth('polaroid')}
                          className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-amber-300/35 text-amber-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <ImagePlus className="w-4 h-4" />
                          <span>Usar da Cabine ({boothPhotos.length})</span>
                        </button>
                      )}
                    </div>

                    {polaroidPhotos.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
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
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* 3B. Fotos Quadro */}
                {selectQuadro && (
                  <section className="rounded-2xl bg-[#14110E] border border-white/10 p-5 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-bold text-[#F7F3EA]">
                        Fotos — Quadro borda preta (+R$ 10/foto)
                      </h2>
                      <span className="text-xs font-mono tabular-nums font-bold text-amber-300">
                        {quadroPhotos.length}/{MAX_PHOTOS_PER_PRODUCT}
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
                          {compressingTarget === 'quadro' ? 'Preparando...' : 'Galeria'}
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
                        <span>Câmera</span>
                      </button>

                      {boothPhotos.length > 0 && quadroPhotos.length < MAX_PHOTOS_PER_PRODUCT && (
                        <button
                          type="button"
                          disabled={compressingTarget === 'quadro'}
                          onClick={() => handleImportFromBooth('quadro')}
                          className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-amber-300/35 text-amber-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <ImagePlus className="w-4 h-4" />
                          <span>Usar da Cabine ({boothPhotos.length})</span>
                        </button>
                      )}

                      {selectPolaroid && polaroidPhotos.length > 0 && quadroPhotos.length === 0 && (
                        <button
                          type="button"
                          onClick={handleReuseFirstPolaroidInQuadro}
                          className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-amber-200 text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Check className="w-4 h-4 text-amber-300" />
                          <span>Mesma foto da Polaroid</span>
                        </button>
                      )}
                    </div>

                    {quadroPhotos.length > 0 && (
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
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
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* RESUMO, PIX E ENTREGA */}
              <aside className="lg:sticky lg:top-20 rounded-2xl bg-[#14110E] border border-white/15 p-5 space-y-4">
                <h2 className="text-base font-bold text-[#F7F3EA]">Resumo</h2>

                <div className="space-y-2.5 text-sm border-b border-white/10 pb-3.5">
                  {selectPolaroid && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-stone-300">
                        Caixa Polaroid ({polaroidPhotos.length})
                      </span>
                      <span className="font-mono tabular-nums font-bold text-[#F7F3EA]">
                        {formatBRL(POLAROID_PRICE)}
                      </span>
                    </div>
                  )}

                  {selectQuadro && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-stone-300">
                        Quadro ({quadroPhotos.length}×)
                      </span>
                      <span className="font-mono tabular-nums font-bold text-[#F7F3EA]">
                        {formatBRL(quadroTotal)}
                      </span>
                    </div>
                  )}

                  {!selectPolaroid && !selectQuadro && (
                    <div className="text-xs text-stone-400">Nenhum produto marcado.</div>
                  )}
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-semibold text-stone-300">Total</span>
                  <span className="text-2xl font-extrabold font-mono tabular-nums text-amber-300">
                    {formatBRL(cartTotal)}
                  </span>
                </div>

                {/* Pix */}
                <div className="rounded-xl bg-[#1B1712] p-3.5 space-y-2">
                  <div className="text-xs text-stone-400">
                    Mesmo Pix da inscrição do Confra
                  </div>
                  <div className="text-xs font-mono text-[#F7F3EA] break-all select-all">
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

                <div className="flex items-start gap-2 text-xs text-stone-300">
                  <CalendarClock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <span>
                    Entrega: <strong>15/12 às 19:30 (terça-feira) na igreja</strong>.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting || compressingTarget !== null}
                  className="w-full min-h-[50px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#090705] font-extrabold text-sm transition-colors cursor-pointer"
                >
                  {submitting ? 'Enviando...' : 'Concluir Pedido'}
                </button>
              </aside>
            </div>
          </form>
        )}

        {/* ======================================================
            VIEW 3: PEDIDO ANOTADO
            ====================================================== */}
        {view === 'confirmed' && confirmedOrder && (
          <div className="max-w-xl mx-auto">
            <div className="rounded-2xl bg-[#14110E] border border-amber-300/25 p-6 space-y-5">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-xs font-mono tabular-nums text-amber-300 font-bold">
                    Pedido #{confirmedOrder.orderCode}
                  </div>
                  <h1
                    className="text-2xl font-extrabold text-[#F7F3EA]"
                    style={{ fontFamily: '"Outfit", sans-serif' }}
                  >
                    PEDIDO ANOTADO
                  </h1>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-4 border-y border-white/10 text-sm">
                <div>
                  <div className="text-xs text-stone-400">Cliente</div>
                  <div className="font-bold text-[#F7F3EA] mt-0.5">
                    {confirmedOrder.customerName}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-stone-400">
                    {confirmedOrder.customerPhone}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-stone-400">Total</div>
                  <div className="text-xl font-extrabold font-mono tabular-nums text-amber-300 mt-0.5">
                    {formatBRL(confirmedOrder.totalAmount)}
                  </div>
                  <div
                    className={`text-xs font-semibold ${
                      confirmedOrder.paymentStatus === 'paid'
                        ? 'text-emerald-400'
                        : 'text-amber-200'
                    }`}
                  >
                    {confirmedOrder.paymentStatus === 'paid'
                      ? 'Pago'
                      : 'Aguardando conferência do Pix'}
                  </div>
                </div>
              </div>

              {/* Produtos */}
              <div className="space-y-3">
                {confirmedOrder.hasPolaroid && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[#F7F3EA]">
                        Caixa de Polaroid ({confirmedOrder.polaroidCount} fotos)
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
                        Quadro borda preta ({confirmedOrder.quadroCount}×)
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

              {/* Pix */}
              <div className="rounded-xl bg-[#1B1712] p-4 space-y-2.5">
                <div className="text-xs text-stone-400">
                  Pix (mesmo da inscrição do Confra)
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

              <div className="flex items-start gap-2.5 text-sm text-stone-300">
                <CalendarClock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  Entrega: <strong>15/12 às 19:30 (terça-feira) na igreja</strong>.
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleStartNewOrder}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#1B1712] hover:bg-white/10 border border-white/15 text-[#F7F3EA] text-sm font-bold transition-colors cursor-pointer"
                >
                  Novo Pedido
                </button>
                <button
                  type="button"
                  onClick={() => navigatePublicConfraSection('galeria')}
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-[#F7F3EA] text-sm font-bold transition-colors cursor-pointer"
                >
                  Ir para Galeria 2026
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
