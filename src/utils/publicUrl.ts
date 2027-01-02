/**
 * Resolves the public/shared origin for shareable links.
 * In AI Studio preview (`ais-dev-*`), links copied directly from `window.location.origin`
 * point to the private developer preview (which blocks external users and iPhone/WhatsApp
 * browsers via Google auth/cookie checks). Rewriting `ais-dev-` -> `ais-pre-` produces the
 * public Shared App URL automatically while preserving custom domains or localhost.
 */
export function getPublicAppOrigin(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (origin.includes('://ais-dev-')) {
    return origin.replace('://ais-dev-', '://ais-pre-');
  }
  return origin;
}

export function isRunningOnDevPreviewOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.origin.includes('://ais-dev-');
}

export function buildPublicUrl(pathAndQuery: string): string {
  const origin = getPublicAppOrigin();
  const normalized = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  return origin ? `${origin}${normalized}` : normalized;
}

/**
 * Copies text reliably on desktop browsers, iOS Safari, and embedded iframes.
 */
export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below (needed in some iOS Safari / iframe contexts)
  }

  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      textarea.setSelectionRange(0, text.length);
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    }
  } catch {
    return false;
  }

  return false;
}

const PUBLIC_ROUTE_KEYS = [
  'loja',
  'cabine',
  'fotos',
  'page',
  'view',
  'tab',
  'igreja',
  'site',
  'portal',
  'publico',
  'pesquisa',
  'galeria',
  'album',
  'inscricao',
  'evento',
  'bingo',
];

export type PublicRouteTarget =
  | 'cabine-natal'
  | 'loja-midia-fire'
  | 'projetos-futuros'
  | 'bingo'
  | 'bingo-sorteio'
  | 'bingo-cartelas'
  | 'home';

/**
 * Navigates cleanly between public SPA routes (`/?cabine=natal`, `/?loja=midia-fire`, `/`)
 * by stripping any conflicting pathname, query params, and hash before firing `popstate`.
 * Prevents stale URL locks such as `/?loja=midia-fire#cabine-natal` or `/cabine-natal#loja-midia-fire`.
 */
export function navigateToPublicRoute(target: PublicRouteTarget): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    for (const key of PUBLIC_ROUTE_KEYS) {
      url.searchParams.delete(key);
    }
    url.pathname = '/';
    url.hash = '';

    if (target === 'cabine-natal') {
      url.searchParams.set('cabine', 'natal');
    } else if (target === 'loja-midia-fire') {
      url.searchParams.set('loja', 'midia-fire');
    } else if (target === 'projetos-futuros') {
      url.searchParams.set('pesquisa', 'louvor');
    } else if (target === 'bingo') {
      url.searchParams.set('bingo', '1');
    } else if (target === 'bingo-sorteio') {
      url.searchParams.set('bingo', 'sorteio');
    } else if (target === 'bingo-cartelas') {
      url.searchParams.set('bingo', 'cartelas');
    }

    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.pushState({}, '', nextUrl);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch {
    window.location.hash =
      target === 'cabine-natal'
        ? '#cabine-natal'
        : target === 'loja-midia-fire'
        ? '#loja-midia-fire'
        : target === 'projetos-futuros'
        ? '#projetos-futuros'
        : target === 'bingo'
        ? '#bingo'
        : target === 'bingo-sorteio'
        ? '#bingo-sorteio'
        : target === 'bingo-cartelas'
        ? '#bingo-cartelas'
        : '';
  }
}

