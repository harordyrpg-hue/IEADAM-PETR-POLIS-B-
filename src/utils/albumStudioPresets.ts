import type {
  AlbumColorValue,
  AlbumExtraButton,
  AlbumFontFamily,
  AlbumStatus,
  AlbumStudioConfig,
  AlbumTemplateId,
} from '../types.js';

export interface AlbumTemplatePreset {
  id: AlbumTemplateId;
  label: string;
  previewBg: string;
  previewIsLight: boolean;
  defaultTitle: string;
  defaultDescription: string;
  studio: AlbumStudioConfig;
}

export const ALBUM_FONT_OPTIONS: {
  id: AlbumFontFamily;
  label: string;
  cssFamily: string;
}[] = [
  { id: 'Poppins', label: 'Poppins', cssFamily: "'Poppins', sans-serif" },
  { id: 'Lora', label: 'Lora', cssFamily: "'Lora', Georgia, serif" },
  { id: 'Work Sans', label: 'Work Sans', cssFamily: "'Work Sans', sans-serif" },
  { id: 'Caladea', label: 'Caladea', cssFamily: "'Caladea', Georgia, serif" },
];

export function getAlbumFontCss(font?: AlbumFontFamily | string | null): string {
  const found = ALBUM_FONT_OPTIONS.find((f) => f.id === font);
  return found ? found.cssFamily : "'Poppins', sans-serif";
}

export const ALBUM_TEMPLATES: AlbumTemplatePreset[] = [
  {
    id: 'claro',
    label: 'Claro',
    previewBg: '#FAF9F8',
    previewIsLight: true,
    defaultTitle: 'Culto Especial',
    defaultDescription: 'Fotos e vídeos oficiais · Petrópolis B',
    studio: {
      templateId: 'claro',
      fontFamily: 'Poppins',
      background: { mode: 'solid', primary: '#FAF9F8', secondary: '#EFEAE7' },
      buttonColor: { mode: 'solid', primary: '#1E1A1D', secondary: '#3A3136' },
      textColor: { mode: 'solid', primary: '#1F1A1C', secondary: '#5E5357' },
      coverImages: [],
      primaryButtonLabel: 'Abrir álbum →',
      extraTexts: [],
      extraButtons: [],
    },
  },
  {
    id: 'escuro',
    label: 'Escuro',
    previewBg: '#121318',
    previewIsLight: false,
    defaultTitle: 'Noite de Adoração',
    defaultDescription: 'Fotos e vídeos oficiais · Petrópolis B',
    studio: {
      templateId: 'escuro',
      fontFamily: 'Poppins',
      background: { mode: 'gradient', primary: '#121318', secondary: '#1B1E28' },
      buttonColor: { mode: 'solid', primary: '#F5B50A', secondary: '#D99B06' },
      textColor: { mode: 'solid', primary: '#F5F5F7', secondary: '#A5ABB8' },
      coverImages: [],
      primaryButtonLabel: 'Abrir álbum →',
      extraTexts: [],
      extraButtons: [],
    },
  },
  {
    id: 'ano-novo-2027',
    label: 'Ano Novo 2027',
    previewBg: 'linear-gradient(155deg, #271E4F 0%, #3A2A6B 60%, #1F173E 100%)',
    previewIsLight: false,
    defaultTitle: 'Feliz 2027',
    defaultDescription: 'Fotos e vídeos · Culto da Virada',
    studio: {
      templateId: 'ano-novo-2027',
      fontFamily: 'Lora',
      background: { mode: 'gradient', primary: '#271E4F', secondary: '#3A2A6B' },
      buttonColor: { mode: 'solid', primary: '#F5B50A', secondary: '#DF9B04' },
      textColor: { mode: 'solid', primary: '#FAF7FF', secondary: '#D1C7EA' },
      coverImages: [],
      primaryButtonLabel: 'Abrir álbum →',
      extraTexts: [],
      extraButtons: [],
    },
  },
  {
    id: 'jovens',
    label: 'Jovens',
    previewBg: 'linear-gradient(155deg, #0D2D34 0%, #154B53 58%, #091E24 100%)',
    previewIsLight: false,
    defaultTitle: 'Culto de Jovens',
    defaultDescription: 'Momentos da juventude · Petrópolis B',
    studio: {
      templateId: 'jovens',
      fontFamily: 'Work Sans',
      background: { mode: 'gradient', primary: '#0D2D34', secondary: '#154B53' },
      buttonColor: { mode: 'solid', primary: '#F5B50A', secondary: '#D49807' },
      textColor: { mode: 'solid', primary: '#F4FBFC', secondary: '#A9CDD3' },
      coverImages: [],
      primaryButtonLabel: 'Abrir álbum →',
      extraTexts: [],
      extraButtons: [],
    },
  },
  {
    id: 'ceia',
    label: 'Ceia',
    previewBg: 'linear-gradient(160deg, #FBF6F5 0%, #F1E4E3 100%)',
    previewIsLight: true,
    defaultTitle: 'Culto de Santa Ceia',
    defaultDescription: 'Comunhão e adoração · Petrópolis B',
    studio: {
      templateId: 'ceia',
      fontFamily: 'Caladea',
      background: { mode: 'gradient', primary: '#FBF6F5', secondary: '#F1E4E3' },
      buttonColor: { mode: 'solid', primary: '#7A203A', secondary: '#5E162B' },
      textColor: { mode: 'solid', primary: '#2B161C', secondary: '#6C4F57' },
      coverImages: [],
      primaryButtonLabel: 'Abrir álbum →',
      extraTexts: [],
      extraButtons: [],
    },
  },
  {
    id: 'congresso',
    label: 'Congresso',
    previewBg: 'linear-gradient(155deg, #531320 0%, #2C0B12 100%)',
    previewIsLight: false,
    defaultTitle: 'Congresso Geral',
    defaultDescription: 'Cobertura completa · Petrópolis B',
    studio: {
      templateId: 'congresso',
      fontFamily: 'Poppins',
      background: { mode: 'gradient', primary: '#531320', secondary: '#2C0B12' },
      buttonColor: { mode: 'solid', primary: '#F5B50A', secondary: '#E0A106' },
      textColor: { mode: 'solid', primary: '#FFF7F8', secondary: '#DFB6BE' },
      coverImages: [],
      primaryButtonLabel: 'Abrir álbum →',
      extraTexts: [],
      extraButtons: [],
    },
  },
];

export function getAlbumTemplateById(id?: string | null): AlbumTemplatePreset {
  return ALBUM_TEMPLATES.find((t) => t.id === id) || ALBUM_TEMPLATES[2];
}

export function cloneTemplateStudio(id?: string | null): AlbumStudioConfig {
  const tpl = getAlbumTemplateById(id);
  return {
    templateId: tpl.studio.templateId,
    fontFamily: tpl.studio.fontFamily,
    background: { ...tpl.studio.background },
    buttonColor: { ...tpl.studio.buttonColor },
    textColor: { ...tpl.studio.textColor },
    coverImages: [...tpl.studio.coverImages],
    primaryButtonLabel: tpl.studio.primaryButtonLabel,
    extraTexts: [...tpl.studio.extraTexts],
    extraButtons: [...tpl.studio.extraButtons],
  };
}

// ==========================================
// COLOR & CONTRAST / LEGIBILITY HELPERS
// ==========================================
export function normalizeHexColor(raw: string | undefined | null, fallback = '#1F1A1C'): string {
  const s = String(raw || '').trim();
  const six = /^#?([0-9a-fA-F]{6})$/.exec(s);
  if (six) return `#${six[1].toUpperCase()}`;
  const three = /^#?([0-9a-fA-F]{3})$/.exec(s);
  if (three) {
    const [r, g, b] = three[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHexColor(hex, '#000000').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, '0').toUpperCase())
      .join('')
  );
}

export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h: Math.round(h * 360), s, v };
}

export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let rp = 0;
  let gp = 0;
  let bp = 0;
  if (hh < 60) [rp, gp, bp] = [c, x, 0];
  else if (hh < 120) [rp, gp, bp] = [x, c, 0];
  else if (hh < 180) [rp, gp, bp] = [0, c, x];
  else if (hh < 240) [rp, gp, bp] = [0, x, c];
  else if (hh < 300) [rp, gp, bp] = [x, 0, c];
  else [rp, gp, bp] = [c, 0, x];
  return {
    r: Math.round((rp + m) * 255),
    g: Math.round((gp + m) * 255),
    b: Math.round((bp + m) * 255),
  };
}

export function hsvToHex(h: number, s: number, v: number): string {
  const { r, g, b } = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const chan = [r, g, b].map((c) => {
    const srgb = c / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getReadableOnColor(bgHex: string): '#141216' | '#FFFFFF' {
  const onDark = getContrastRatio(bgHex, '#FFFFFF');
  const onLight = getContrastRatio(bgHex, '#141216');
  return onDark >= onLight ? '#FFFFFF' : '#141216';
}

export function isLightBackground(bg: AlbumColorValue): boolean {
  const lum1 = getRelativeLuminance(bg.primary);
  if (bg.mode === 'gradient' && bg.secondary) {
    const lum2 = getRelativeLuminance(bg.secondary);
    return (lum1 + lum2) / 2 > 0.42;
  }
  return lum1 > 0.42;
}

export function buildColorCssBackground(val: AlbumColorValue): string {
  const primary = normalizeHexColor(val.primary, '#271E4F');
  if (val.mode === 'gradient') {
    const secondary = normalizeHexColor(val.secondary || primary, primary);
    return `linear-gradient(155deg, ${primary} 0%, ${secondary} 100%)`;
  }
  return primary;
}

export interface StudioContrastReport {
  minRatio: number;
  isIllegible: boolean;
  message: string | null;
}

export function analyzeStudioContrast(studio: AlbumStudioConfig): StudioContrastReport {
  const ratioPrimary = getContrastRatio(studio.background.primary, studio.textColor.primary);
  const ratioSecondary =
    studio.background.mode === 'gradient' && studio.background.secondary
      ? getContrastRatio(studio.background.secondary, studio.textColor.primary)
      : ratioPrimary;
  const minRatio = Math.min(ratioPrimary, ratioSecondary);

  if (minRatio < 3.5) {
    return {
      minRatio,
      isIllegible: true,
      message:
        'Atenção: a cor do texto está muito parecida com o fundo e pode ficar ilegível para o público.',
    };
  }
  if (minRatio < 4.5) {
    return {
      minRatio,
      isIllegible: true,
      message:
        'Contraste baixo: ajuste a cor do texto ou do fundo para garantir leitura fácil no celular.',
    };
  }
  return {
    minRatio,
    isIllegible: false,
    message: null,
  };
}

// ==========================================
// SECURITY VALIDATION (NO CODE / VALID LINKS)
// ==========================================
const FORBIDDEN_CODE_PATTERNS: RegExp[] = [
  /<\s*script\b/i,
  /<\/\s*script\s*>/i,
  /<\s*iframe\b/i,
  /<\s*svg\b/i,
  /<\s*style\b/i,
  /<\s*object\b/i,
  /<\s*embed\b/i,
  /<\s*link\b/i,
  /<\s*meta\b/i,
  /<\s*img\b/i,
  /<\s*form\b/i,
  /<\/?\s*[a-z][a-z0-9:-]*\b[^>]*>/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /data\s*:\s*text\/html/i,
  /\bon(?:click|load|error|mouseover|focus|blur|input|change|submit)\s*=/i,
  /\bsrcdoc\s*=/i,
  /\{\{[\s\S]*?\}\}/,
  /\$\{[\s\S]*?\}/,
];

export function containsForbiddenCode(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const text = raw.trim();
  if (!text) return false;
  return FORBIDDEN_CODE_PATTERNS.some((re) => re.test(text));
}

export function isValidStudioHttpUrl(rawUrl: unknown): boolean {
  const s = String(rawUrl || '').trim();
  if (!s || s.length > 2000) return false;
  if (containsForbiddenCode(s)) return false;
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return Boolean(parsed.hostname && parsed.hostname.includes('.'));
  } catch {
    return false;
  }
}

export function isValidStudioDriveLink(rawUrl: unknown): boolean {
  const s = String(rawUrl || '').trim();
  if (!isValidStudioHttpUrl(s)) return false;
  try {
    const parsed = new URL(s);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'drive.google.com' ||
      host.endsWith('.drive.google.com') ||
      host === 'photos.google.com' ||
      host === 'onedrive.live.com' ||
      host === '1drv.ms' ||
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      parsed.protocol === 'https:'
    );
  } catch {
    return false;
  }
}

export function sanitizeStudioExtraButtons(raw: unknown): AlbumExtraButton[] {
  if (!Array.isArray(raw)) return [];
  const out: AlbumExtraButton[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const label = String((item as any).label || '').trim().slice(0, 60);
    if (!label || containsForbiddenCode(label)) continue;
    const url = String((item as any).url || '').trim().slice(0, 2000);
    if (url && !isValidStudioHttpUrl(url)) continue;
    out.push({
      id: String((item as any).id || `btn_${out.length + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `btn_${out.length + 1}`,
      label,
      ...(url ? { url } : {}),
    });
    if (out.length >= 6) break;
  }
  return out;
}

export function formatAlbumStatusLabelPt(status: AlbumStatus | string | undefined): string {
  switch (status) {
    case 'published':
      return 'Publicado';
    case 'paused':
      return 'Pausado';
    case 'admin_disabled':
      return 'Desligado pelo admin';
    case 'admin_canceled':
      return 'Cancelado pelo admin';
    case 'draft':
    default:
      return 'Rascunho';
  }
}
