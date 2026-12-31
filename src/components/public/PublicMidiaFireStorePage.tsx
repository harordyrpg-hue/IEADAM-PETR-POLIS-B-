import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  Plus,
  Star,
  X,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { LojaFireOrder } from '../../types.js';
import { compressOrderPhotoForUpload } from '../../utils/confraPhotoRenderer.js';
import { copyTextSafely } from '../../utils/publicUrl.js';
import {
  ANO_NOVO_PRODUCTS,
  AnoNovoProductSlug,
  buildMidiaFireReceiptWhatsAppUrl,
  calculateAnoNovoOrderTotals,
  encodeMidiaFirePhotoFilename,
  formatBRL,
  formatPhoneBR,
  getAnoNovoProduct,
  loadBoothPhotosForStore,
  MIDIA_FIRE_PIX_BENEFICIARY,
  MIDIA_FIRE_PIX_KEY,
  MIDIA_FIRE_POLAROID_EXTRA_PRICE,
  MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
  MIDIA_FIRE_POLAROID_MAX_PHOTOS,
  MIDIA_FIRE_WHATSAPP_DISPLAY,
  MIDIA_FIRE_WHATSAPP_LEADER,
  MidiaFireBoothPhoto,
  MidiaFirePhotoSource,
} from '../../utils/midiaFireBridge.js';

type StoreView = 'catalog' | 'order' | 'pix';

interface ChosenPhoto {
  id: string;
  label: string;
  source: MidiaFirePhotoSource;
  dataUrl: string;
}

const SERIF_FONT = "'Lora', Georgia, serif";
const SANS_FONT = "'Poppins', system-ui, -apple-system, sans-serif";

const ProductPreviewArt: React.FC<{ slug: AnoNovoProductSlug }> = ({ slug }) => {
  const miniCardAngles = ['-6deg', '-3deg', '0deg', '3deg', '6deg'];

  const renderFrame = (compact = false) => (
    <div
      className={`bg-white rounded-[4px] shadow-[0_6px_16px_rgba(92,68,26,0.16)] flex flex-col shrink-0 ${
        compact ? 'w-[66px] sm:w-[74px] p-[5px] pb-[13px]' : 'w-[82px] sm:w-[90px] p-[6px] pb-[16px]'
      }`}
    >
      <div className="w-full aspect-[3/4] rounded-[2px] bg-gradient-to-br from-[#C4B49F] to-[#8C7B67]" />
    </div>
  );

  const renderFannedPrints = (compact = false) => (
    <div className="flex items-center justify-center shrink-0">
      {miniCardAngles.map((deg, idx) => (
        <div
          key={idx}
          className={`bg-white rounded-[3px] shadow-[0_4px_10px_rgba(92,68,26,0.14)] ${
            compact
              ? 'w-[34px] sm:w-[38px] p-[3px] pb-[8px] -mx-[3px]'
              : 'w-[40px] sm:w-[46px] p-[3.5px] pb-[9px] -mx-[3px]'
          }`}
          style={{
            transform: `rotate(${deg}) translateY(${Math.abs(idx - 2) * 1.5}px)`,
            zIndex: idx === 2 ? 3 : 2 - Math.abs(idx - 2),
          }}
        >
          <div className="w-full aspect-[3/4] rounded-[1.5px] bg-gradient-to-br from-[#C7B7A3] to-[#8F7D68]" />
        </div>
      ))}
    </div>
  );

  return (
    <div className="w-full rounded-[14px] bg-[#F5EDE1] h-[132px] sm:h-[144px] px-4 flex items-center justify-center gap-4 sm:gap-5 overflow-hidden select-none">
      {slug === 'combo_quadro_5_fotos' && (
        <>
          {renderFrame(true)}
          {renderFannedPrints(true)}
        </>
      )}
      {slug === 'fotos_5_reveladas' && renderFannedPrints(false)}
      {slug === 'quadro_moldura' && renderFrame(false)}
    </div>
  );
};

export const PublicMidiaFireStorePage: React.FC = () => {
  const [view, setView] = useState<StoreView>('catalog');
  const [selectedSlug, setSelectedSlug] = useState<AnoNovoProductSlug>('combo_quadro_5_fotos');

  // Booth photos available in current session (optional shortcut)
  const [boothPhotos, setBoothPhotos] = useState<MidiaFireBoothPhoto[]>([]);
  const [boothPickerTarget, setBoothPickerTarget] = useState<'frame' | 'revealed' | null>(null);

  // Selected order photos
  const [framePhoto, setFramePhoto] = useState<ChosenPhoto | null>(null);
  const [revealedPhotos, setRevealedPhotos] = useState<ChosenPhoto[]>([]);
  const [uploadingFor, setUploadingFor] = useState<'frame' | 'revealed' | null>(null);

  // Customer info
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Submission & Pix screen
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<LojaFireOrder | null>(null);
  const [copiedPixKey, setCopiedPixKey] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const frameInputRef = useRef<HTMLInputElement | null>(null);
  const revealedInputRef = useRef<HTMLInputElement | null>(null);

  // Keep page title & cream background cohesive while on this public page
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prevTitle = document.title;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlBg = html.style.backgroundColor;
    const prevBodyBg = body.style.backgroundColor;
    const prevScheme = html.style.colorScheme;

    document.title = 'Loja de Ano Novo 2027 · MIDIA FIRE';
    html.style.backgroundColor = '#FCF8F0';
    html.style.colorScheme = 'light';
    body.style.backgroundColor = '#FCF8F0';

    return () => {
      document.title = prevTitle;
      html.style.backgroundColor = prevHtmlBg;
      body.style.backgroundColor = prevBodyBg;
      html.style.colorScheme = prevScheme;
    };
  }, []);

  useEffect(() => {
    const loaded = loadBoothPhotosForStore();
    if (loaded.photos.length > 0) {
      setBoothPhotos(loaded.photos);
    }
  }, []);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(id);
  }, [notice]);

  const activeProduct = useMemo(() => getAnoNovoProduct(selectedSlug), [selectedSlug]);

  const pricing = useMemo(
    () =>
      calculateAnoNovoOrderTotals({
        productSlug: selectedSlug,
        revealedPhotosCount: revealedPhotos.length,
        hasFramePhoto: Boolean(framePhoto),
      }),
    [selectedSlug, revealedPhotos.length, framePhoto]
  );

  const handleSelectProduct = (slug: AnoNovoProductSlug) => {
    setSelectedSlug(slug);
    setFormError(null);
    setView('order');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUploadFramePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingFor('frame');
    setFormError(null);
    const objectUrl = URL.createObjectURL(file);
    try {
      const compressed = await compressOrderPhotoForUpload(objectUrl);
      setFramePhoto({
        id: `frame_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: file.name.replace(/\.[^/.]+$/, '').slice(0, 32) || 'foto_quadro',
        source: 'upload',
        dataUrl: compressed,
      });
    } catch {
      setFormError('Não foi possível ler a foto do quadro. Use JPG ou PNG.');
    } finally {
      URL.revokeObjectURL(objectUrl);
      setUploadingFor(null);
    }
  };

  const handleUploadRevealedPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const availableSlots = Math.max(0, MIDIA_FIRE_POLAROID_MAX_PHOTOS - revealedPhotos.length);
    if (availableSlots <= 0) {
      setNotice(`Limite máximo de ${MIDIA_FIRE_POLAROID_MAX_PHOTOS} fotos por pedido.`);
      return;
    }

    const toProcess = files.slice(0, availableSlots);
    setUploadingFor('revealed');
    setFormError(null);
    try {
      const added: ChosenPhoto[] = [];
      for (const file of toProcess) {
        const objectUrl = URL.createObjectURL(file);
        try {
          const compressed = await compressOrderPhotoForUpload(objectUrl);
          added.push({
            id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            label: file.name.replace(/\.[^/.]+$/, '').slice(0, 32) || 'foto',
            source: 'upload',
            dataUrl: compressed,
          });
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      }
      if (added.length > 0) {
        setRevealedPhotos((prev) => [...prev, ...added].slice(0, MIDIA_FIRE_POLAROID_MAX_PHOTOS));
      }
      if (files.length > availableSlots) {
        setNotice(`Limite de ${MIDIA_FIRE_POLAROID_MAX_PHOTOS} fotos atingido.`);
      }
    } catch {
      setFormError('Não foi possível ler uma das fotos. Use JPG ou PNG.');
    } finally {
      setUploadingFor(null);
    }
  };

  const handlePickBoothPhoto = (booth: MidiaFireBoothPhoto) => {
    const chosen: ChosenPhoto = {
      id: `booth_${booth.id}_${Date.now()}`,
      label: booth.label || 'foto_cabine',
      source: booth.source,
      dataUrl: booth.dataUrl,
    };
    if (boothPickerTarget === 'frame') {
      setFramePhoto(chosen);
      setBoothPickerTarget(null);
      setFormError(null);
      return;
    }
    if (boothPickerTarget === 'revealed') {
      if (revealedPhotos.length >= MIDIA_FIRE_POLAROID_MAX_PHOTOS) {
        setNotice(`Limite de ${MIDIA_FIRE_POLAROID_MAX_PHOTOS} fotos atingido.`);
        return;
      }
      setRevealedPhotos((prev) => [...prev, chosen].slice(0, MIDIA_FIRE_POLAROID_MAX_PHOTOS));
      setFormError(null);
      setNotice('Foto da cabine adicionada!');
    }
  };

  const handleRemoveRevealedPhoto = (id: string) => {
    setRevealedPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    if (!pricing.isValidSelection) {
      setFormError(pricing.missingMessage || 'Adicione as fotos obrigatórias para continuar.');
      return;
    }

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

    setSubmitting(true);
    try {
      const prepareImage = async (item: ChosenPhoto): Promise<string> => {
        if (
          /^data:image\/jpeg;base64,/i.test(item.dataUrl) &&
          item.dataUrl.length <= 920000
        ) {
          return item.dataUrl;
        }
        return await compressOrderPhotoForUpload(item.dataUrl);
      };

      const quadroPayload: { filename: string; dataUrl: string }[] = [];
      if (activeProduct.includesFrame && framePhoto) {
        quadroPayload.push({
          filename: encodeMidiaFirePhotoFilename(
            framePhoto.source,
            0,
            framePhoto.label,
            'quadro',
            false
          ),
          dataUrl: await prepareImage(framePhoto),
        });
      }

      const revealedPayload: { filename: string; dataUrl: string }[] = [];
      if (activeProduct.includesRevealedPhotos) {
        for (let i = 0; i < revealedPhotos.length; i++) {
          const item = revealedPhotos[i];
          revealedPayload.push({
            filename: encodeMidiaFirePhotoFilename(
              item.source,
              i,
              item.label,
              'polaroid',
              i >= MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS
            ),
            dataUrl: await prepareImage(item),
          });
        }
      }

      // Server validates photo counts, calculates the canonical price, and forces paymentStatus = 'pending'
      const order = await api.submitLojaFireOrder({
        productSlug: selectedSlug,
        customerName: cleanName,
        customerPhone: customerPhone.trim(),
        quadroPhotos: quadroPayload,
        polaroidPhotos: revealedPayload,
      });

      setCreatedOrder(order);
      setCopiedPixKey(false);
      setCopiedSummary(false);
      setView('pix');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setFormError(err?.message || 'Não foi possível enviar o pedido. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPixKey = async () => {
    const pixKey = createdOrder?.pixKey || MIDIA_FIRE_PIX_KEY;
    const ok = await copyTextSafely(pixKey);
    if (ok) {
      setCopiedPixKey(true);
      setNotice('Chave Pix copiada!');
      window.setTimeout(() => setCopiedPixKey(false), 3000);
    }
  };

  const handleCopyOrderData = async () => {
    if (!createdOrder) return;
    const text = `Pix: ${createdOrder.pixKey || MIDIA_FIRE_PIX_KEY} | Valor: ${formatBRL(
      createdOrder.totalAmount
    )} | Pedido: ${createdOrder.orderCode}`;
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedSummary(true);
      setNotice('Valor, código e chave Pix copiados!');
      window.setTimeout(() => setCopiedSummary(false), 3000);
    }
  };

  const handleStartNewOrder = () => {
    setCreatedOrder(null);
    setFramePhoto(null);
    setRevealedPhotos([]);
    setFormError(null);
    setCopiedPixKey(false);
    setCopiedSummary(false);
    setView('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const emptyPlaceholderSlots = Math.max(0, MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS - revealedPhotos.length);

  return (
    <div
      className="min-h-screen min-h-[100dvh] w-full bg-[#FCF8F0] text-[#231E18] flex flex-col"
      style={{ fontFamily: SANS_FONT }}
    >
      {/* Hidden File Inputs */}
      <input
        ref={frameInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleUploadFramePhoto(e)}
        className="sr-only"
      />
      <input
        ref={revealedInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => void handleUploadRevealedPhotos(e)}
        className="sr-only"
      />

      {/* Quiet feedback toast */}
      {notice && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#231E18] text-[#FCF8F0] text-xs font-medium shadow-lg flex items-center gap-2 whitespace-nowrap"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
            className="text-white/70 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <main className="flex-1 w-full max-w-[440px] mx-auto px-5 py-7 sm:py-10 flex flex-col">
        {/* ============================================================
            TELA 1: LOJA (CATÁLOGO DE ANO NOVO 2027)
           ============================================================ */}
        {view === 'catalog' && (
          <div className="space-y-6">
            <header className="text-center space-y-1 pt-1">
              <div
                className="text-[52px] sm:text-[58px] leading-none font-normal tracking-tight tabular-nums"
                style={{ fontFamily: SERIF_FONT, color: '#B38326' }}
              >
                2027
              </div>
              <h1 className="text-[16px] sm:text-[17px] font-bold tracking-[0.06em] uppercase text-[#B38326] pt-0.5">
                Loja de Ano Novo
              </h1>
              <p className="text-xs tracking-[0.08em] uppercase text-[#6E6355]">
                MIDIA FIRE
              </p>
            </header>

            <div className="space-y-4">
              {ANO_NOVO_PRODUCTS.map((product) => {
                const isRecommended = Boolean(product.badge);
                return (
                  <button
                    key={product.slug}
                    type="button"
                    onClick={() => handleSelectProduct(product.slug)}
                    className={`w-full text-left bg-white rounded-[20px] p-4 transition-all active:scale-[0.99] cursor-pointer block ${
                      isRecommended
                        ? 'border-[1.8px] border-[#B38326] shadow-[0_10px_28px_rgba(179,131,38,0.12)] hover:shadow-[0_12px_32px_rgba(179,131,38,0.18)]'
                        : 'border border-[#E8DEC9] shadow-[0_4px_16px_rgba(92,68,26,0.05)] hover:border-[#CDB892]'
                    }`}
                  >
                    {product.badge && (
                      <div className="mb-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#9B6E19] text-white text-[11px] font-semibold leading-none">
                          <Star className="w-3 h-3 fill-white text-white" />
                          <span>{product.badge}</span>
                        </span>
                      </div>
                    )}

                    <ProductPreviewArt slug={product.slug} />

                    <div className="mt-3.5 flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-[15px] sm:text-[16px] font-bold text-[#231E18] leading-snug">
                          {product.name}
                        </h2>
                        <p className="text-xs text-[#6E6355] mt-0.5 leading-snug">
                          {product.subtitle}
                        </p>
                      </div>
                      <span className="text-[18px] sm:text-[19px] font-bold text-[#9B6E19] tabular-nums shrink-0">
                        {product.priceShortLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <footer className="text-center text-[11px] text-[#6E6355] space-y-1 pt-2 pb-4 leading-relaxed">
              <p>Foto extra (além das 5 reveladas): +R$ 2,00 cada</p>
              <p>IEADAM Petrópolis B · MIDIA FIRE</p>
            </footer>
          </div>
        )}

        {/* ============================================================
            TELA 2: SEU PEDIDO
           ============================================================ */}
        {view === 'order' && (
          <form onSubmit={handleSubmitOrder} className="space-y-4 pb-8">
            <header className="flex items-center gap-1 pb-1">
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setView('catalog');
                }}
                className="inline-flex items-center gap-1 min-h-[44px] pr-3 -ml-1.5 text-[20px] font-bold text-[#231E18] hover:text-[#9B6E19] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
                <span>Seu pedido</span>
              </button>
            </header>

            {/* Selected Product Summary Card */}
            <div className="bg-white border border-[#E8DEC9] rounded-[18px] p-4">
              <div className="flex items-baseline justify-between gap-3">
                <div className="text-[15px] font-bold text-[#231E18] leading-snug">
                  {activeProduct.name}
                </div>
                <div className="text-[16px] font-bold text-[#9B6E19] tabular-nums shrink-0">
                  {formatBRL(pricing.totalAmount)}
                </div>
              </div>
              <div className="text-xs text-[#6E6355] mt-1 tabular-nums">
                {pricing.extraPhotos > 0 ? (
                  <>
                    Base {formatBRL(activeProduct.basePrice)} + {pricing.extraPhotos}{' '}
                    {pricing.extraPhotos === 1 ? 'foto extra' : 'fotos extras'} (+
                    {formatBRL(pricing.extraPhotos * MIDIA_FIRE_POLAROID_EXTRA_PRICE)})
                  </>
                ) : (
                  activeProduct.subtitle
                )}
              </div>
            </div>

            {/* Frame Photo Card (1 required photo for products 1 and 3) */}
            {activeProduct.includesFrame && (
              <div className="bg-white border border-[#E8DEC9] rounded-[18px] p-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-[14px] font-bold text-[#231E18]">Foto do quadro</h2>
                  <span className="text-[11px] text-[#6E6355]">
                    {framePhoto ? '1 de 1' : '0 de 1 · obrigatória'}
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <div className="bg-white rounded-[6px] p-1.5 pb-4 shadow-[0_6px_18px_rgba(92,68,26,0.12)] border border-[#ECE4D5] w-[92px] shrink-0">
                    <div className="w-full aspect-[3/4] rounded-[2px] overflow-hidden bg-[#EDE4D6] flex items-center justify-center">
                      {framePhoto ? (
                        <img
                          src={framePhoto.dataUrl}
                          alt="Foto escolhida para o quadro"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Plus className="w-5 h-5 text-[#9B8D79]" />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 min-w-0">
                    <button
                      type="button"
                      disabled={uploadingFor !== null}
                      onClick={() => frameInputRef.current?.click()}
                      className="text-sm font-semibold text-[#9B6E19] hover:text-[#7E5711] disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                    >
                      {uploadingFor === 'frame' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : null}
                      <span>{framePhoto ? 'Trocar foto' : 'Escolher foto'}</span>
                    </button>

                    {boothPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setBoothPickerTarget('frame')}
                        className="text-xs font-medium text-[#6E6355] hover:text-[#231E18] underline underline-offset-4 cursor-pointer"
                      >
                        Usar foto da cabine
                      </button>
                    )}

                    <p className="text-[11px] text-[#6E6355] leading-snug">
                      Papel cartão branco · A4 (21 × 29,7 cm)
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Revealed Photos Card (min 5 required for products 1 and 2, +R$ 2 per extra) */}
            {activeProduct.includesRevealedPhotos && (
              <div className="bg-white border border-[#E8DEC9] rounded-[18px] p-4 space-y-3">
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <h2 className="text-[14px] font-bold text-[#231E18] tabular-nums">
                    {revealedPhotos.length <= MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS
                      ? `5 fotos para revelar · ${revealedPhotos.length} de 5`
                      : `${revealedPhotos.length} fotos para revelar · ${pricing.extraPhotos} ${
                          pricing.extraPhotos === 1 ? 'extra' : 'extras'
                        }`}
                  </h2>
                  {pricing.extraPhotos > 0 && (
                    <span className="text-xs font-bold text-[#9B6E19] tabular-nums">
                      +{formatBRL(pricing.extraPhotos * MIDIA_FIRE_POLAROID_EXTRA_PRICE)}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {revealedPhotos.map((photo, idx) => {
                    const isExtra = idx >= MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS;
                    return (
                      <div key={photo.id} className="relative aspect-[3/4]">
                        <img
                          src={photo.dataUrl}
                          alt={`Foto ${idx + 1} para revelar`}
                          className={`w-full h-full object-cover rounded-[8px] ${
                            isExtra ? 'ring-2 ring-[#B38326]' : ''
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveRevealedPhoto(photo.id)}
                          aria-label={`Remover foto ${idx + 1}`}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#231E18] text-white flex items-center justify-center shadow cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        {isExtra && (
                          <span className="absolute bottom-0 inset-x-0 rounded-b-[8px] bg-[#9B6E19]/90 text-white text-[9px] font-bold text-center leading-tight py-0.5 tabular-nums">
                            +R$2
                          </span>
                        )}
                      </div>
                    );
                  })}

                  {Array.from({ length: emptyPlaceholderSlots }).map((_, idx) => (
                    <button
                      key={`slot_${idx}`}
                      type="button"
                      disabled={uploadingFor !== null}
                      onClick={() => revealedInputRef.current?.click()}
                      aria-label={`Adicionar foto para revelar ${revealedPhotos.length + idx + 1}`}
                      className="aspect-[3/4] rounded-[8px] border border-dashed border-[#D3C2A3] bg-[#FAF4EA] hover:border-[#B38326] flex items-center justify-center text-[#9B8D79] hover:text-[#9B6E19] transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={
                      uploadingFor !== null ||
                      revealedPhotos.length >= MIDIA_FIRE_POLAROID_MAX_PHOTOS
                    }
                    onClick={() => revealedInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9B6E19] hover:text-[#7E5711] disabled:opacity-45 cursor-pointer"
                  >
                    {uploadingFor === 'revealed' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {revealedPhotos.length < MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS
                        ? 'Adicionar fotos'
                        : 'Adicionar foto extra (+R$ 2)'}
                    </span>
                  </button>

                  {boothPhotos.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBoothPickerTarget('revealed')}
                      className="text-xs font-medium text-[#6E6355] hover:text-[#231E18] underline underline-offset-4 cursor-pointer"
                    >
                      Usar da cabine
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-[#6E6355]">
                  Mínimo de 5 fotos. Cada foto além das 5 custa R$ 2,00.
                </p>
              </div>
            )}

            {/* Customer Name Input */}
            <div className="bg-white border border-[#E8DEC9] rounded-[16px] overflow-hidden focus-within:border-[#B38326] transition-colors">
              <input
                type="text"
                aria-label="Seu nome"
                placeholder="Seu nome"
                maxLength={140}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full min-h-[50px] px-4 bg-transparent text-[14px] text-[#231E18] placeholder:text-[#7A6F60] focus:outline-none"
              />
            </div>

            {/* Customer WhatsApp Input */}
            <div className="bg-white border border-[#E8DEC9] rounded-[16px] overflow-hidden focus-within:border-[#B38326] transition-colors">
              <input
                type="tel"
                inputMode="tel"
                aria-label="WhatsApp"
                placeholder="WhatsApp"
                maxLength={16}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(formatPhoneBR(e.target.value))}
                className="w-full min-h-[50px] px-4 bg-transparent text-[14px] text-[#231E18] placeholder:text-[#7A6F60] tabular-nums focus:outline-none"
              />
            </div>

            {formError && (
              <p
                role="alert"
                className="text-xs font-medium text-[#9F2C24] bg-[#FDF0EE] border border-[#ECC6C1] rounded-xl px-3.5 py-2.5 leading-snug"
              >
                {formError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || uploadingFor !== null}
              className="w-full min-h-[54px] px-6 rounded-full bg-[#9B6E19] hover:bg-[#845C14] disabled:opacity-55 active:scale-[0.985] text-white font-semibold text-[15px] tracking-wide flex items-center justify-center gap-2 transition-all cursor-pointer tabular-nums shadow-sm"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Registrando pedido...</span>
                </>
              ) : (
                <span>Pagar {formatBRL(pricing.totalAmount)} no Pix</span>
              )}
            </button>
          </form>
        )}

        {/* ============================================================
            TELA 3: PIX & AGUARDANDO CONFIRMAÇÃO
           ============================================================ */}
        {view === 'pix' && createdOrder && (
          <div className="space-y-5 pb-10">
            <header className="text-center space-y-2 pt-2">
              <div className="w-12 h-12 rounded-full bg-[#F3E6CD] text-[#8E6415] flex items-center justify-center mx-auto">
                <Clock className="w-6 h-6" />
              </div>
              <h1
                className="text-[28px] leading-tight italic font-normal text-[#B38326]"
                style={{ fontFamily: SERIF_FONT }}
              >
                Aguardando confirmação
              </h1>
              <p className="text-xs text-[#6E6355] max-w-[320px] mx-auto leading-relaxed">
                Seu pedido foi registrado. Faça o Pix abaixo — a confirmação é feita manualmente pela equipe após conferir o depósito no banco.
              </p>
            </header>

            {/* Server-calculated Order Summary */}
            <div className="bg-white border border-[#E8DEC9] rounded-[18px] p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EFE6D6]">
                <span className="text-xs text-[#6E6355]">Código do pedido</span>
                <span className="font-mono font-bold text-[#231E18] tracking-wide tabular-nums">
                  {createdOrder.orderCode}
                </span>
              </div>

              <div className="flex items-start justify-between gap-3 text-xs">
                <span className="text-[#6E6355] shrink-0">Produto</span>
                <span className="text-right font-semibold text-[#231E18]">
                  {createdOrder.productName || getAnoNovoProduct(createdOrder.productSlug).name}
                  {(createdOrder.extraPhotoCount || 0) > 0
                    ? ` (+${createdOrder.extraPhotoCount} foto${
                        (createdOrder.extraPhotoCount || 0) > 1 ? 's' : ''
                      } extra)`
                    : ''}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#6E6355]">Cliente</span>
                <span className="font-medium text-[#231E18] truncate">
                  {createdOrder.customerName}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#6E6355]">WhatsApp</span>
                <span className="font-mono tabular-nums text-[#231E18]">
                  {createdOrder.customerPhone}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[#6E6355]">Status</span>
                <span className="font-bold text-[#8E6415]">Aguardando confirmação</span>
              </div>

              <div className="flex items-baseline justify-between gap-2 pt-3 border-t border-[#EFE6D6]">
                <span className="text-sm font-medium text-[#231E18]">Valor total</span>
                <span className="text-2xl font-bold font-mono tabular-nums text-[#9B6E19]">
                  {formatBRL(createdOrder.totalAmount)}
                </span>
              </div>
            </div>

            {/* Pix Key Box */}
            <div className="bg-white border-[1.6px] border-[#B38326] rounded-[18px] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#231E18]">
                  Chave Pix · {MIDIA_FIRE_PIX_BENEFICIARY}
                </span>
                <span className="text-[11px] font-mono text-[#6E6355]">Chave aleatória</span>
              </div>

              <div className="bg-[#FAF4EA] border border-[#E6D7BC] rounded-xl px-3.5 py-3 font-mono text-sm font-semibold text-[#231E18] break-all select-all text-center">
                {createdOrder.pixKey || MIDIA_FIRE_PIX_KEY}
              </div>

              <button
                type="button"
                onClick={() => void handleCopyPixKey()}
                className="w-full min-h-[50px] px-5 rounded-full bg-[#9B6E19] hover:bg-[#845C14] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copiedPixKey ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedPixKey ? 'Chave Pix copiada!' : 'Copiar chave Pix'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyOrderData()}
                className="w-full min-h-[42px] px-4 rounded-full bg-transparent border border-[#B38326] text-[#875E12] hover:bg-[#F7EEDB] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedSummary ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSummary ? 'Dados copiados!' : 'Copiar valor, código e Pix'}</span>
              </button>
            </div>

            {/* Receipt WhatsApp shortcut */}
            <div className="space-y-2.5">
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
                className="w-full min-h-[48px] px-5 rounded-full bg-[#1C7C47] hover:bg-[#16663A] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Enviar comprovante no WhatsApp</span>
              </a>
              <p className="text-center text-[11px] text-[#6E6355]">
                {MIDIA_FIRE_WHATSAPP_LEADER} · {MIDIA_FIRE_WHATSAPP_DISPLAY}
              </p>

              <button
                type="button"
                onClick={handleStartNewOrder}
                className="w-full min-h-[44px] text-xs font-semibold text-[#6E6355] hover:text-[#231E18] cursor-pointer"
              >
                Voltar à loja
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Optional Booth Photo Picker Modal */}
      {boothPickerTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          onClick={() => setBoothPickerTarget(null)}
        >
          <div
            className="w-full max-w-md bg-[#FCF8F0] rounded-[22px] p-5 space-y-4 max-h-[80dvh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#231E18]">
                {boothPickerTarget === 'frame'
                  ? 'Escolher foto da cabine para o quadro'
                  : 'Adicionar fotos da cabine'}
              </h3>
              <button
                type="button"
                onClick={() => setBoothPickerTarget(null)}
                aria-label="Fechar"
                className="p-1 text-[#6E6355] hover:text-[#231E18] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 overflow-y-auto">
              {boothPhotos.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  onClick={() => handlePickBoothPhoto(bp)}
                  className="aspect-[3/4] rounded-xl overflow-hidden bg-[#E5DDD0] border border-[#D8CBB3] hover:border-[#B38326] cursor-pointer"
                >
                  <img
                    src={bp.dataUrl}
                    alt={bp.label}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
