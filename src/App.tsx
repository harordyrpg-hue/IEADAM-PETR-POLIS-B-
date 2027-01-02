/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, Suspense, lazy, useEffect, useState } from 'react';

const CHUNK_RELOAD_KEY = 'ptb_chunk_reload_once';

function isDynamicImportError(error: unknown): boolean {
  const msg = String((error as any)?.message || error || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk')
  );
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      const mod = await loader();
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch {}
      return mod;
    } catch (err) {
      if (isDynamicImportError(err)) {
        try {
          if (!sessionStorage.getItem(CHUNK_RELOAD_KEY)) {
            sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch {}
        // One in-place retry before surfacing error boundary
        return loader();
      }
      throw err;
    }
  });
}

const PublicChurchPage = lazyWithRetry(() =>
  import('./components/public/PublicChurchPage.js').then((m) => ({
    default: m.PublicChurchPage,
  }))
);

const PublicEventRegistrationPage = lazyWithRetry(() =>
  import('./components/public/PublicEventRegistrationPage.js').then((m) => ({
    default: m.PublicEventRegistrationPage,
  }))
);

const PublicMediaSurveyPage = lazyWithRetry(() =>
  import('./components/public/PublicMediaSurveyPage.js').then((m) => ({
    default: m.PublicMediaSurveyPage,
  }))
);

const PublicFutureProjectsSurveyPage = lazyWithRetry(() =>
  import('./components/public/PublicFutureProjectsSurveyPage.js').then((m) => ({
    default: m.PublicFutureProjectsSurveyPage,
  }))
);

const PublicConfraGalleryPage = lazyWithRetry(() =>
  import('./components/public/PublicConfraGalleryPage.js').then((m) => ({
    default: m.PublicConfraGalleryPage,
  }))
);

const PublicNatalPhotoPage = lazyWithRetry(() =>
  import('./components/public/PublicNatalPhotoPage.js').then((m) => ({
    default: m.PublicNatalPhotoPage,
  }))
);

const PublicMidiaFireStorePage = lazyWithRetry(() =>
  import('./components/public/PublicMidiaFireStorePage.js').then((m) => ({
    default: m.PublicMidiaFireStorePage,
  }))
);

const PublicSchedulePage = lazyWithRetry(() =>
  import('./components/public/PublicSchedulePage.js').then((m) => ({
    default: m.PublicSchedulePage,
  }))
);

const PublicBibleBingoPage = lazyWithRetry(() =>
  import('./components/public/PublicBibleBingoPage.js').then((m) => ({
    default: m.PublicBibleBingoPage,
  }))
);

const AuthenticatedShell = lazyWithRetry(() => import('./components/layout/AuthenticatedShell.js'));

const PageLoadingFallback: React.FC = () => (
  <div className="min-h-screen min-h-[100dvh] bg-neutral-950 flex flex-col items-center justify-center p-6 text-neutral-100">
    <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-amber-500 font-bold text-lg flex items-center justify-center border border-amber-500/30 animate-pulse mb-3">
      PTB
    </div>
    <p className="text-xs font-semibold text-neutral-300">Carregando...</p>
    <p className="text-[11px] text-neutral-500 mt-1">IEADAM Petrópolis B · PT-B Mídia</p>
  </div>
);

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[PT-B Mídia AppErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen min-h-[100dvh] bg-neutral-950 text-neutral-100 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-800 rounded-3xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/20 text-amber-400 font-bold text-base flex items-center justify-center mx-auto border border-amber-500/30">
              PTB
            </div>
            <h1 className="text-lg font-bold text-neutral-100">
              Não foi possível carregar esta página
            </h1>
            <p className="text-xs text-neutral-400 leading-relaxed">
              Caso esteja abrindo pelo WhatsApp no iPhone, toque para recarregar ou abra o link no Safari.
            </p>
            <button
              type="button"
              onClick={() => {
                try {
                  sessionStorage.removeItem(CHUNK_RELOAD_KEY);
                } catch {}
                window.location.reload();
              }}
              className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-bold text-xs cursor-pointer"
            >
              Recarregar Página
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

type ActiveRouteState =
  | { kind: 'auth' }
  | { kind: 'church' }
  | { kind: 'media_survey' }
  | { kind: 'future_survey' }
  | { kind: 'confra_gallery' }
  | { kind: 'natal_photo' }
  | { kind: 'midia_fire_store' }
  | { kind: 'public_schedule' }
  | { kind: 'bible_bingo'; mode: 'hub' | 'sorteio' | 'cartelas' }
  | { kind: 'public_event'; eventId: string };

function resolvePublicRoute(): ActiveRouteState {
  if (typeof window === 'undefined') return { kind: 'auth' };
  try {
    const path = window.location.pathname.toLowerCase();
    const rawHash = window.location.hash;
    const hash = rawHash.toLowerCase();
    const sp = new URLSearchParams(window.location.search);

    // 1. Explicit #hash ALWAYS takes priority (prevents stale ?loja= or /cabine-natal locks)
    if (hash) {
      if (
        hash === '#loja-midia-fire' ||
        hash.startsWith('#loja-midia-fire') ||
        hash === '#loja' ||
        hash.startsWith('#loja/') ||
        hash === '#midia-fire' ||
        hash.startsWith('#midia-fire')
      ) {
        return { kind: 'midia_fire_store' };
      }
      if (
        hash === '#cabine-natal' ||
        hash.startsWith('#cabine-natal') ||
        hash === '#cabinenatal' ||
        hash.startsWith('#cabinenatal') ||
        hash === '#natal-fotos' ||
        hash.startsWith('#natal-fotos') ||
        hash === '#natalfotos' ||
        hash.startsWith('#natalfotos')
      ) {
        return { kind: 'natal_photo' };
      }
      if (hash === '#bingo-sorteio' || hash.startsWith('#bingo/sorteio')) {
        return { kind: 'bible_bingo', mode: 'sorteio' };
      }
      if (
        hash === '#bingo-cartelas' ||
        hash === '#bingo-cartela' ||
        hash.startsWith('#bingo/cartelas') ||
        hash.startsWith('#bingo/cartela')
      ) {
        return { kind: 'bible_bingo', mode: 'cartelas' };
      }
      if (hash === '#bingo' || hash.startsWith('#bingo')) {
        return { kind: 'bible_bingo', mode: 'hub' };
      }
      if (hash === '#escala' || hash.startsWith('#escala')) {
        return { kind: 'public_schedule' };
      }
      if (
        hash === '#galeria' ||
        hash.startsWith('#galeria') ||
        hash === '#albuns' ||
        hash.startsWith('#albuns')
      ) {
        return { kind: 'confra_gallery' };
      }
      if (
        hash === '#projetos-futuros' ||
        hash.startsWith('#projetos-futuros') ||
        hash === '#pesquisa-louvor' ||
        hash.startsWith('#pesquisa-louvor')
      ) {
        return { kind: 'future_survey' };
      }
      if (hash === '#pesquisa' || hash.startsWith('#pesquisa')) {
        return { kind: 'media_survey' };
      }
      if (
        hash === '#igreja' ||
        hash.startsWith('#igreja') ||
        hash === '#site' ||
        hash.startsWith('#site') ||
        hash === '#portal' ||
        hash === '#publico'
      ) {
        return { kind: 'church' };
      }
      if (rawHash.startsWith('#inscricao=') || rawHash.startsWith('#evento=')) {
        const eventId = rawHash.replace(/#(inscricao|evento)=/, '');
        if (eventId) return { kind: 'public_event', eventId };
      }
    }

    // 2. Query parameters
    if (
      sp.get('loja') === 'midia-fire' ||
      sp.get('loja') === 'natal' ||
      sp.get('page') === 'loja-midia-fire' ||
      sp.get('view') === 'loja-midia-fire' ||
      sp.get('tab') === 'loja-midia-fire'
    ) {
      return { kind: 'midia_fire_store' };
    }
    if (
      sp.get('cabine') === 'natal' ||
      sp.get('fotos') === 'natal' ||
      sp.get('page') === 'cabine-natal' ||
      sp.get('view') === 'cabine-natal' ||
      sp.get('tab') === 'cabine-natal'
    ) {
      return { kind: 'natal_photo' };
    }
    if (
      sp.has('bingo') ||
      sp.get('tab') === 'bingo' ||
      sp.get('view') === 'bingo' ||
      sp.get('page') === 'bingo'
    ) {
      const bingoVal = (sp.get('bingo') || '').toLowerCase();
      if (bingoVal === 'sorteio' || bingoVal === 'roleta') {
        return { kind: 'bible_bingo', mode: 'sorteio' };
      }
      if (bingoVal === 'cartelas' || bingoVal === 'cartela' || bingoVal === 'participar') {
        return { kind: 'bible_bingo', mode: 'cartelas' };
      }
      return { kind: 'bible_bingo', mode: 'hub' };
    }
    if (
      sp.has('escala') ||
      sp.get('tab') === 'escala' ||
      sp.get('view') === 'escala' ||
      sp.get('page') === 'escala'
    ) {
      return { kind: 'public_schedule' };
    }
    if (
      sp.has('galeria') ||
      sp.has('albuns') ||
      sp.has('album') ||
      sp.get('tab') === 'galeria' ||
      sp.get('view') === 'galeria' ||
      sp.get('page') === 'galeria'
    ) {
      return { kind: 'confra_gallery' };
    }
    if (
      sp.get('pesquisa') === 'louvor' ||
      sp.get('pesquisa') === 'projetos-futuros' ||
      sp.get('tab') === 'projetos-futuros' ||
      sp.get('view') === 'projetos-futuros' ||
      sp.get('page') === 'projetos-futuros'
    ) {
      return { kind: 'future_survey' };
    }
    if (
      sp.has('pesquisa') ||
      sp.get('tab') === 'pesquisa' ||
      sp.get('view') === 'pesquisa' ||
      sp.get('page') === 'pesquisa'
    ) {
      return { kind: 'media_survey' };
    }
    if (
      sp.has('site') ||
      sp.has('igreja') ||
      sp.has('portal') ||
      sp.has('publico') ||
      sp.get('tab') === 'igreja' ||
      sp.get('view') === 'igreja' ||
      sp.get('view') === 'church' ||
      sp.get('page') === 'church'
    ) {
      return { kind: 'church' };
    }
    const queryInscricao = sp.get('inscricao') || sp.get('evento');
    if (queryInscricao) {
      return { kind: 'public_event', eventId: queryInscricao };
    }

    // 3. Clean pathnames
    if (
      path === '/loja-midia-fire' ||
      path.startsWith('/loja-midia-fire') ||
      path === '/loja' ||
      path.startsWith('/loja/') ||
      path === '/midia-fire' ||
      path.startsWith('/midia-fire')
    ) {
      return { kind: 'midia_fire_store' };
    }
    if (
      path === '/cabine-natal' ||
      path.startsWith('/cabine-natal') ||
      path === '/cabinenatal' ||
      path.startsWith('/cabinenatal') ||
      path === '/natal-fotos' ||
      path.startsWith('/natal-fotos') ||
      path === '/natalfotos' ||
      path.startsWith('/natalfotos')
    ) {
      return { kind: 'natal_photo' };
    }
    if (path === '/bingo/sorteio' || path.startsWith('/bingo/sorteio') || path === '/bingo-sorteio') {
      return { kind: 'bible_bingo', mode: 'sorteio' };
    }
    if (
      path === '/bingo/cartelas' ||
      path.startsWith('/bingo/cartelas') ||
      path === '/bingo/cartela' ||
      path === '/bingo-cartelas'
    ) {
      return { kind: 'bible_bingo', mode: 'cartelas' };
    }
    if (path === '/bingo' || path.startsWith('/bingo')) {
      return { kind: 'bible_bingo', mode: 'hub' };
    }
    if (path === '/escala' || path.startsWith('/escala')) {
      return { kind: 'public_schedule' };
    }
    if (
      path === '/galeria' ||
      path.startsWith('/galeria') ||
      path === '/albuns' ||
      path.startsWith('/albuns') ||
      (path.startsWith('/album/') && path.length > '/album/'.length)
    ) {
      return { kind: 'confra_gallery' };
    }
    if (
      path === '/projetos-futuros' ||
      path.startsWith('/projetos-futuros') ||
      path === '/pesquisa-louvor' ||
      path.startsWith('/pesquisa-louvor')
    ) {
      return { kind: 'future_survey' };
    }
    if (path === '/pesquisa' || path.startsWith('/pesquisa')) {
      return { kind: 'media_survey' };
    }
    if (path === '/igreja' || path.startsWith('/igreja') || path === '/site' || path.startsWith('/site')) {
      return { kind: 'church' };
    }
  } catch {}
  return { kind: 'auth' };
}

export default function App() {
  const [route, setRoute] = useState<ActiveRouteState>(resolvePublicRoute);

  useEffect(() => {
    const handleRouteCheck = () => {
      setRoute(resolvePublicRoute());
    };

    window.addEventListener('popstate', handleRouteCheck);
    window.addEventListener('hashchange', handleRouteCheck);
    return () => {
      window.removeEventListener('popstate', handleRouteCheck);
      window.removeEventListener('hashchange', handleRouteCheck);
    };
  }, []);

  return (
    <AppErrorBoundary>
      <Suspense fallback={<PageLoadingFallback />}>
        {route.kind === 'midia_fire_store' ? (
          <PublicMidiaFireStorePage />
        ) : route.kind === 'bible_bingo' ? (
          <PublicBibleBingoPage initialMode={route.mode} />
        ) : route.kind === 'public_schedule' ? (
          <PublicSchedulePage />
        ) : route.kind === 'natal_photo' ? (
          <PublicNatalPhotoPage />
        ) : route.kind === 'confra_gallery' ? (
          <PublicConfraGalleryPage />
        ) : route.kind === 'future_survey' ? (
          <PublicFutureProjectsSurveyPage />
        ) : route.kind === 'media_survey' ? (
          <PublicMediaSurveyPage />
        ) : route.kind === 'church' ? (
          <PublicChurchPage />
        ) : route.kind === 'public_event' ? (
          <PublicEventRegistrationPage
            eventId={route.eventId}
            onExit={() => {
              try {
                const url = new URL(window.location.href);
                url.searchParams.delete('inscricao');
                url.searchParams.delete('evento');
                url.hash = '';
                window.history.replaceState({}, '', url.pathname);
              } catch {}
              setRoute({ kind: 'auth' });
            }}
          />
        ) : (
          <AuthenticatedShell />
        )}
      </Suspense>
    </AppErrorBoundary>
  );
}

