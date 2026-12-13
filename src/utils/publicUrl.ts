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

export type PublicConfraSection = 'galeria' | 'fotos' | 'loja-fire';

export const LOJA_FIRE_GALLERY_TRANSFER_KEY = 'loja_fire_gallery_photos_v1';

export function navigatePublicConfraSection(section: PublicConfraSection): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const lowerPath = url.pathname.toLowerCase();
    if (
      lowerPath === '/galeria' ||
      lowerPath.startsWith('/galeria') ||
      lowerPath === '/fotos' ||
      lowerPath.startsWith('/fotos') ||
      lowerPath === '/loja-fire' ||
      lowerPath.startsWith('/loja-fire') ||
      lowerPath === '/lojafire' ||
      lowerPath.startsWith('/lojafire')
    ) {
      url.pathname = '/';
    }

    url.searchParams.delete('galeria');
    url.searchParams.delete('fotos');
    url.searchParams.delete('loja');
    url.searchParams.delete('page');
    url.searchParams.delete('view');
    url.searchParams.delete('tab');

    if (section === 'galeria') {
      url.searchParams.set('galeria', 'confrafire');
      url.hash = '#galeria';
    } else if (section === 'loja-fire') {
      url.searchParams.set('loja', 'fire');
      url.hash = '#loja-fire';
    } else {
      url.searchParams.set('fotos', 'confrafire');
      url.hash = '#fotos';
    }

    window.history.pushState({}, '', `${url.pathname}${url.search}${url.hash}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch {
    window.location.hash =
      section === 'galeria' ? '#galeria' : section === 'loja-fire' ? '#loja-fire' : '#fotos';
  }
}

