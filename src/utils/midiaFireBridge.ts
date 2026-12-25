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

export const MIDIA_FIRE_PIX_KEY = 'fireegeracao@gmail.com';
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
    `Olá, ${MIDIA_FIRE_WHATSAPP_LEADER}! Segue o comprovante do meu pedido na Loja MIDIA FIRE:`,
  ];
  if (params.orderCode) lines.push(`• Pedido: ${params.orderCode}`);
  if (params.customerName?.trim()) lines.push(`• Nome: ${params.customerName.trim()}`);
  if (params.customerPhone?.trim()) lines.push(`• Telefone: ${params.customerPhone.trim()}`);
  if (params.summary?.trim()) lines.push(`• Itens: ${params.summary.trim()}`);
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

export const MIDIA_FIRE_POLAROID_BASE_PRICE = 10;
export const MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS = 5;
export const MIDIA_FIRE_POLAROID_EXTRA_PRICE = 2;
export const MIDIA_FIRE_POLAROID_MAX_PHOTOS = 7;

export const MIDIA_FIRE_QUADRO_UNIT_PRICE = 10;
export const MIDIA_FIRE_QUADRO_MAX_PHOTOS = 7;

// Backwards-compatible aliases used by earlier modules
export const MIDIA_FIRE_UNIT_PRICE = MIDIA_FIRE_QUADRO_UNIT_PRICE;
export const MIDIA_FIRE_MAX_PHOTOS = MIDIA_FIRE_QUADRO_MAX_PHOTOS;

export const MIDIA_FIRE_PRODUCT = {
  id: 'quadro_decorativo_natal_a4',
  name: 'Quadro decorativo de Natal',
  description: 'Quadro decorativo com borda de Papel Cartão, tema natalino, tamanho A4',
  sizeLabel: 'A4 (21 × 29,7 cm)',
  borderLabel: 'Borda de Papel Cartão',
  price: MIDIA_FIRE_QUADRO_UNIT_PRICE,
  deliveryNote: 'Natal 2026 · Quadro decorativo A4 (Papel Cartão) e/ou Caixinha Polaroid',
} as const;

export const MIDIA_FIRE_POLAROID_PRODUCT = {
  id: 'caixinha_polaroid_natal',
  name: 'Caixinha de fotos Polaroid',
  description: 'Uma caixa com 5 fotos Polaroid',
  includedPhotos: MIDIA_FIRE_POLAROID_INCLUDED_PHOTOS,
  extraPhotoPrice: MIDIA_FIRE_POLAROID_EXTRA_PRICE,
  maxPhotos: MIDIA_FIRE_POLAROID_MAX_PHOTOS,
  sizeLabel: 'Caixinha · 5 fotos inclusas',
  price: MIDIA_FIRE_POLAROID_BASE_PRICE,
} as const;

export const MIDIA_FIRE_COMBO_PRODUCT = {
  id: 'combo_recomendado_natal',
  name: 'Caixinha Polaroid + Quadro A4',
  description: 'Uma caixa com 5 fotos Polaroid e 1 quadro decorativo de Natal tamanho A4',
  basePrice: MIDIA_FIRE_POLAROID_BASE_PRICE + MIDIA_FIRE_QUADRO_UNIT_PRICE,
} as const;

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
    ? Math.min(MIDIA_FIRE_QUADRO_MAX_PHOTOS, Math.max(0, params.quadroCount))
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
}): string {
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
  memorySelectedIds = preselectedIds.slice(0, MIDIA_FIRE_QUADRO_MAX_PHOTOS);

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
        ? 'Polaroid_Extra'
        : 'Polaroid_Caixa'
      : 'A4_21x29.7cm';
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
  const isPolaroid = productType === 'polaroid' || raw.startsWith('Polaroid_');
  const isExtraPolaroid = raw.startsWith('Polaroid_Extra');

  if (parts.length >= 3) {
    const originRaw = parts[1];
    const originLabel =
      originRaw === 'Cabine_Post_4x5'
        ? 'Cabine · Post (4:5)'
        : originRaw === 'Cabine_Story_9x16'
        ? 'Cabine · Story/Status (9:16)'
        : 'Upload do cliente';
    return {
      sizeLabel: isPolaroid ? 'Foto Polaroid (Caixinha)' : 'Quadro A4 (21 × 29,7 cm)',
      originLabel,
      cleanName: parts.slice(2).join(' ').replace(/_/g, ' '),
      isExtraPolaroid,
    };
  }
  return {
    sizeLabel: isPolaroid ? 'Foto Polaroid (Caixinha)' : 'Quadro A4 (21 × 29,7 cm)',
    originLabel: 'Foto enviada',
    cleanName: raw.replace(/_/g, ' ') || (isPolaroid ? 'Polaroid' : 'Quadro A4'),
    isExtraPolaroid,
  };
}

export function isMidiaFireOrder(order: { orderCode?: string; deliveryNote?: string }): boolean {
  const code = (order.orderCode || '').toUpperCase();
  const note = (order.deliveryNote || '').toLowerCase();
  return (
    code.startsWith('MF-') ||
    note.includes('papel cartão') ||
    note.includes('natal 2026')
  );
}
