export type MidiaFirePhotoSource = 'cabine_post' | 'cabine_story' | 'upload';
export type MidiaFireProductKind = 'polaroid' | 'quadro';

export interface MidiaFireBoothPhoto {
  id: string;
  label: string;
  source: MidiaFirePhotoSource;
  designName?: string;
  dataUrl: string;
  createdAt: number;
}

export const MIDIA_FIRE_PIX_KEY = 'a11624f4-9db8-49e4-9e8c-370c2a9793ed';
export const MIDIA_FIRE_PIX_BENEFICIARY = 'Geração Fire';
export const MIDIA_FIRE_WHATSAPP_NUMBER = '559281968573';
export const MIDIA_FIRE_WHATSAPP_DISPLAY = '+55 92 8196-8573';
export const MIDIA_FIRE_WHATSAPP_LEADER = 'Líder Emilly';

export function buildMidiaFireReceiptWhatsAppUrl(params: {
  customerName?: string;
  customerPhone?: string;
  totalAmount?: number;
  orderCode?: string;
  summary?: string;
}): string {
  const lines: string[] = [
    `Olá, ${MIDIA_FIRE_WHATSAPP_LEADER}! Segue o comprovante do meu pedido na Loja de Ano Novo 2027 (MIDIA FIRE):`,
  ];
  if (params.orderCode) lines.push(`• Pedido: ${params.orderCode}`);
  if (params.customerName?.trim()) lines.push(`• Nome: ${params.customerName.trim()}`);
  if (params.customerPhone?.trim()) lines.push(`• WhatsApp: ${params.customerPhone.trim()}`);
  if (params.summary?.trim()) lines.push(`• Produto: ${params.summary.trim()}`);
  if (typeof params.totalAmount === 'number' && params.totalAmount > 0) {
    lines.push(
      `• Valor: ${params.totalAmount.toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
      })}`
    );
  }
  const text = encodeURIComponent(lines.join('\n'));
  return `https://wa.me/${MIDIA_FIRE_WHATSAPP_NUMBER}?text=${text}`;
}

export const MIDIA_FIRE_STORE_TITLE = 'Loja de Ano Novo 2027';
export const MIDIA_FIRE_POLAROID_BASE_PRICE = 10;
export const MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS = 5;
export const MIDIA_FIRE_POLAROID_EXTRA_PRICE = 2;
export const MIDIA_FIRE_POLAROID_MAX_PHOTOS = 20;

export const MIDIA_FIRE_QUADRO_UNIT_PRICE = 10;
export const MIDIA_FIRE_QUADRO_MAX_PHOTOS = 1;
export const MIDIA_FIRE_LEGACY_QUADRO_MAX_PHOTOS = 7;

// Backwards-compatible aliases used by earlier modules
export const MIDIA_FIRE_UNIT_PRICE = MIDIA_FIRE_QUADRO_UNIT_PRICE;
export const MIDIA_FIRE_MAX_PHOTOS = MIDIA_FIRE_QUADRO_MAX_PHOTOS;

export type AnoNovoProductSlug =
  | 'combo_quadro_5_fotos'
  | 'fotos_5_reveladas'
  | 'quadro_moldura';

export interface AnoNovoProductDef {
  slug: AnoNovoProductSlug;
  name: string;
  subtitle: string;
  description: string;
  basePrice: number;
  priceShortLabel: string;
  badge?: string;
  includesFrame: boolean;
  includesRevealedPhotos: boolean;
  includedPhotos: number;
  extraPhotoPrice: number;
  sizeLabel?: string;
}

export const ANO_NOVO_PRODUCTS: AnoNovoProductDef[] = [
  {
    slug: 'combo_quadro_5_fotos',
    name: 'Quadro + 5 fotos reveladas',
    subtitle: 'O presente completo',
    description:
      '1 quadro com moldura em papel cartão branco (A4 · 21 × 29,7 cm) + 5 fotos reveladas. Foto extra: +R$ 2,00 cada.',
    basePrice: 20,
    priceShortLabel: 'R$ 20',
    badge: 'Recomendado',
    includesFrame: true,
    includesRevealedPhotos: true,
    includedPhotos: MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
    extraPhotoPrice: MIDIA_FIRE_POLAROID_EXTRA_PRICE,
    sizeLabel: 'A4 (21 × 29,7 cm) · Papel cartão branco',
  },
  {
    slug: 'fotos_5_reveladas',
    name: '5 fotos reveladas',
    subtitle: 'Suas melhores fotos',
    description:
      'Pacote com 5 fotos reveladas para guardar seus melhores momentos. Foto extra: +R$ 2,00 cada.',
    basePrice: 10,
    priceShortLabel: 'R$ 10',
    includesFrame: false,
    includesRevealedPhotos: true,
    includedPhotos: MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
    extraPhotoPrice: MIDIA_FIRE_POLAROID_EXTRA_PRICE,
    sizeLabel: '5 fotos inclusas',
  },
  {
    slug: 'quadro_moldura',
    name: 'Quadro com moldura',
    subtitle: 'Papel cartão branco · 1 foto',
    description:
      'Quadro com moldura em papel cartão branco com 1 foto no tamanho atual (A4 · 21 × 29,7 cm).',
    basePrice: 10,
    priceShortLabel: 'R$ 10',
    includesFrame: true,
    includesRevealedPhotos: false,
    includedPhotos: 0,
    extraPhotoPrice: 0,
    sizeLabel: 'A4 (21 × 29,7 cm) · Papel cartão branco',
  },
];

export const MIDIA_FIRE_COMBO_PRODUCT = {
  id: 'combo_quadro_5_fotos',
  name: 'Quadro + 5 fotos reveladas',
  description: 'O presente completo · Quadro em papel cartão branco (A4) + 5 fotos reveladas',
  basePrice: 20,
} as const;

export const MIDIA_FIRE_POLAROID_PRODUCT = {
  id: 'fotos_5_reveladas',
  name: '5 fotos reveladas',
  description: 'Suas melhores fotos · 5 fotos inclusas',
  includedPhotos: MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
  extraPhotoPrice: MIDIA_FIRE_POLAROID_EXTRA_PRICE,
  maxPhotos: MIDIA_FIRE_POLAROID_MAX_PHOTOS,
  sizeLabel: '5 fotos inclusas',
  price: MIDIA_FIRE_POLAROID_BASE_PRICE,
} as const;

export const MIDIA_FIRE_PRODUCT = {
  id: 'quadro_moldura',
  name: 'Quadro com moldura',
  description: 'Papel cartão branco · 1 foto no tamanho atual (A4 · 21 × 29,7 cm)',
  sizeLabel: 'A4 (21 × 29,7 cm)',
  borderLabel: 'Papel cartão branco',
  price: MIDIA_FIRE_QUADRO_UNIT_PRICE,
  deliveryNote: 'Ano Novo 2027 · Loja de Ano Novo MIDIA FIRE',
} as const;

export function getAnoNovoProduct(slug?: string | null): AnoNovoProductDef {
  return ANO_NOVO_PRODUCTS.find((p) => p.slug === slug) || ANO_NOVO_PRODUCTS[0];
}

export function calculateAnoNovoOrderTotals(params: {
  productSlug: AnoNovoProductSlug;
  revealedPhotosCount: number;
  hasFramePhoto: boolean;
}): {
  product: AnoNovoProductDef;
  extraPhotos: number;
  revealedTotal: number;
  frameTotal: number;
  totalAmount: number;
  isValidSelection: boolean;
  missingMessage: string | null;
} {
  const product = getAnoNovoProduct(params.productSlug);
  const revealedCount = product.includesRevealedPhotos
    ? Math.max(0, Math.floor(params.revealedPhotosCount || 0))
    : 0;
  const extraPhotos = product.includesRevealedPhotos
    ? Math.max(0, revealedCount - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS)
    : 0;
  const revealedTotal = product.includesRevealedPhotos
    ? MIDIA_FIRE_POLAROID_BASE_PRICE + extraPhotos * MIDIA_FIRE_POLAROID_EXTRA_PRICE
    : 0;
  const frameTotal = product.includesFrame ? MIDIA_FIRE_QUADRO_UNIT_PRICE : 0;
  const totalAmount = frameTotal + revealedTotal;

  if (product.includesFrame && !params.hasFramePhoto) {
    return {
      product,
      extraPhotos,
      revealedTotal,
      frameTotal,
      totalAmount,
      isValidSelection: false,
      missingMessage: 'Adicione a foto do quadro para continuar.',
    };
  }
  if (product.includesRevealedPhotos && revealedCount < MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS) {
    const missing = MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS - revealedCount;
    return {
      product,
      extraPhotos,
      revealedTotal,
      frameTotal,
      totalAmount,
      isValidSelection: false,
      missingMessage: `Adicione mais ${missing} foto${missing > 1 ? 's' : ''} para revelar (mínimo 5).`,
    };
  }
  if (product.includesRevealedPhotos && revealedCount > MIDIA_FIRE_POLAROID_MAX_PHOTOS) {
    return {
      product,
      extraPhotos,
      revealedTotal,
      frameTotal,
      totalAmount,
      isValidSelection: false,
      missingMessage: `Limite máximo de ${MIDIA_FIRE_POLAROID_MAX_PHOTOS} fotos por pedido.`,
    };
  }

  return {
    product,
    extraPhotos,
    revealedTotal,
    frameTotal,
    totalAmount,
    isValidSelection: true,
    missingMessage: null,
  };
}

export function calculateMidiaFireTotals(params: {
  hasPolaroid: boolean;
  polaroidCount: number;
  hasQuadro: boolean;
  quadroCount: number;
}): {
  polaroidActive: boolean;
  polaroidExtras: number;
  polaroidTotal: number;
  quadroActive: boolean;
  quadroTotal: number;
  totalAmount: number;
  isRecommendedCombo: boolean;
} {
  const polaroidActive = Boolean(params.hasPolaroid && params.polaroidCount > 0);
  const clampedPol = polaroidActive
    ? Math.min(MIDIA_FIRE_POLAROID_MAX_PHOTOS, Math.max(0, params.polaroidCount))
    : 0;
  const polaroidExtras = Math.max(0, clampedPol - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS);
  const polaroidTotal = polaroidActive
    ? MIDIA_FIRE_POLAROID_BASE_PRICE + polaroidExtras * MIDIA_FIRE_POLAROID_EXTRA_PRICE
    : 0;

  const quadroActive = Boolean(params.hasQuadro && params.quadroCount > 0);
  const clampedQdr = quadroActive
    ? Math.min(MIDIA_FIRE_LEGACY_QUADRO_MAX_PHOTOS, Math.max(0, params.quadroCount))
    : 0;
  const quadroTotal = quadroActive ? clampedQdr * MIDIA_FIRE_QUADRO_UNIT_PRICE : 0;

  return {
    polaroidActive,
    polaroidExtras,
    polaroidTotal,
    quadroActive,
    quadroTotal,
    totalAmount: polaroidTotal + quadroTotal,
    isRecommendedCombo: polaroidActive && quadroActive,
  };
}

export function buildMidiaFireDeliveryNote(params: {
  hasPolaroid: boolean;
  polaroidCount: number;
  hasQuadro: boolean;
  quadroCount: number;
  storeCampaign?: 'natal_2026' | 'ano_novo_2027';
}): string {
  const isNewYear = params.storeCampaign !== 'natal_2026';
  if (isNewYear) {
    const parts: string[] = [];
    if (params.hasQuadro && params.quadroCount > 0 && params.hasPolaroid && params.polaroidCount > 0) {
      const extras = Math.max(0, params.polaroidCount - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS);
      parts.push(
        extras > 0
          ? `Quadro + ${params.polaroidCount} fotos reveladas (${extras} extra${extras > 1 ? 's' : ''})`
          : 'Quadro + 5 fotos reveladas'
      );
    } else if (params.hasPolaroid && params.polaroidCount > 0) {
      const extras = Math.max(0, params.polaroidCount - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS);
      parts.push(
        extras > 0
          ? `${params.polaroidCount} fotos reveladas (5 + ${extras} extra${extras > 1 ? 's' : ''})`
          : '5 fotos reveladas'
      );
    } else if (params.hasQuadro && params.quadroCount > 0) {
      parts.push('Quadro com moldura (papel cartão branco · 1 foto)');
    }
    return `Ano Novo 2027 · ${parts.join(' + ') || 'Loja de Ano Novo 2027'}`.slice(0, 200);
  }

  const parts: string[] = [];
  if (params.hasPolaroid && params.polaroidCount > 0) {
    const extras = Math.max(0, params.polaroidCount - MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS);
    parts.push(
      extras > 0
        ? `Caixinha Polaroid (${params.polaroidCount} fotos: 5+${extras} extras)`
        : `Caixinha Polaroid (${params.polaroidCount} fotos)`
    );
  }
  if (params.hasQuadro && params.quadroCount > 0) {
    parts.push(`${params.quadroCount}x Quadro A4 Papel Cartão`);
  }
  return `Natal 2026 · ${parts.join(' + ') || 'Loja MIDIA FIRE'}`.slice(0, 200);
}

const SESSION_KEY = 'midia_fire_booth_photos_v1';
const SELECTED_KEY = 'midia_fire_selected_ids_v1';

let memoryPhotos: MidiaFireBoothPhoto[] = [];
let memorySelectedIds: string[] = [];

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatPhoneBR(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function buildWhatsAppUrl(phoneRaw: string, message: string): string {
  const digits = (phoneRaw || '').replace(/\D/g, '');
  const withCountry = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}?text=${encodeURIComponent(message)}`;
}

export function saveBoothPhotosForStore(
  photos: MidiaFireBoothPhoto[],
  preselectedIds: string[] = []
): void {
  const trimmed = photos.slice(0, 10);
  memoryPhotos = trimmed;
  memorySelectedIds = preselectedIds.slice(0, MIDIA_FIRE_POLAROID_MAX_PHOTOS);

  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(SELECTED_KEY, JSON.stringify(memorySelectedIds));
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(trimmed));
  } catch {
    // Fallback cleanly to in-memory cache when sessionStorage quota is tight
  }
}

export function loadBoothPhotosForStore(): {
  photos: MidiaFireBoothPhoto[];
  selectedIds: string[];
} {
  if (memoryPhotos.length > 0) {
    return { photos: memoryPhotos, selectedIds: memorySelectedIds };
  }
  if (typeof window === 'undefined') {
    return { photos: [], selectedIds: [] };
  }
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    const rawSel = sessionStorage.getItem(SELECTED_KEY);
    const parsed = raw ? (JSON.parse(raw) as MidiaFireBoothPhoto[]) : [];
    const parsedSel = rawSel ? (JSON.parse(rawSel) as string[]) : [];
    if (Array.isArray(parsed)) {
      memoryPhotos = parsed;
      memorySelectedIds = Array.isArray(parsedSel) ? parsedSel : [];
      return { photos: memoryPhotos, selectedIds: memorySelectedIds };
    }
  } catch {}
  return { photos: [], selectedIds: [] };
}

export function encodeMidiaFirePhotoFilename(
  source: MidiaFirePhotoSource,
  index: number,
  customLabel?: string,
  productKind: MidiaFireProductKind = 'quadro',
  isExtra = false
): string {
  const sizeTag =
    productKind === 'polaroid'
      ? isExtra
        ? 'Revelada_Extra'
        : 'Revelada_Inclusa'
      : 'Quadro_A4_Moldura_Branca';
  const originTag =
    source === 'cabine_post'
      ? 'Cabine_Post_4x5'
      : source === 'cabine_story'
      ? 'Cabine_Story_9x16'
      : 'Upload';
  const cleanLabel = (customLabel || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 38);
  return `${sizeTag}__${originTag}__${cleanLabel || `foto_${index + 1}`}.jpg`.slice(0, 140);
}

export function parseMidiaFirePhotoMeta(
  filename: string,
  productType?: MidiaFireProductKind
): {
  sizeLabel: string;
  originLabel: string;
  cleanName: string;
  isExtraPolaroid: boolean;
} {
  const raw = (filename || '').replace(/\.(jpg|jpeg|png)$/i, '');
  const parts = raw.split('__');
  const isPolaroid =
    productType === 'polaroid' ||
    raw.startsWith('Polaroid_') ||
    raw.startsWith('Revelada_');
  const isExtraPolaroid =
    raw.startsWith('Polaroid_Extra') || raw.startsWith('Revelada_Extra');

  if (parts.length >= 3) {
    const originRaw = parts[1];
    const originLabel =
      originRaw === 'Cabine_Post_4x5'
        ? 'Cabine · Post (4:5)'
        : originRaw === 'Cabine_Story_9x16'
        ? 'Cabine · Story/Status (9:16)'
        : 'Upload do cliente';
    return {
      sizeLabel: isPolaroid ? 'Foto para revelar' : 'Foto do quadro (A4 · Papel cartão branco)',
      originLabel,
      cleanName: parts.slice(2).join(' ').replace(/_/g, ' '),
      isExtraPolaroid,
    };
  }
  return {
    sizeLabel: isPolaroid ? 'Foto para revelar' : 'Foto do quadro (A4 · Papel cartão branco)',
    originLabel: 'Foto enviada',
    cleanName: raw.replace(/_/g, ' ') || (isPolaroid ? 'Foto revelada' : 'Quadro'),
    isExtraPolaroid,
  };
}

export function isAnoNovo2027Order(order: {
  storeCampaign?: string;
  orderCode?: string;
  deliveryNote?: string;
}): boolean {
  if (order.storeCampaign === 'ano_novo_2027') return true;
  if (order.storeCampaign === 'natal_2026') return false;
  const code = (order.orderCode || '').toUpperCase();
  const note = (order.deliveryNote || '').toLowerCase();
  return code.startsWith('AN27-') || note.includes('ano novo 2027');
}

export function isMidiaFireOrder(order: {
  storeCampaign?: string;
  orderCode?: string;
  deliveryNote?: string;
}): boolean {
  const code = (order.orderCode || '').toUpperCase();
  const note = (order.deliveryNote || '').toLowerCase();
  return (
    order.storeCampaign === 'ano_novo_2027' ||
    order.storeCampaign === 'natal_2026' ||
    code.startsWith('MF-') ||
    code.startsWith('AN27-') ||
    note.includes('papel cartão') ||
    note.includes('natal 2026') ||
    note.includes('ano novo 2027')
  );
}
