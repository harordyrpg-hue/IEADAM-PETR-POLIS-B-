import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import mobileArtUrl from '../../assets/images/david_dream_epic_mobile_1796497059959.jpg';
import desktopArtUrl from '../../assets/images/david_dream_epic_desktop_1796497061195.jpg';
import { renderDavidDreamCinematicVfx } from './david/davidDreamScene.js';

export const PublicDavidDreamPage: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imageError, setImageError] = useState(false);

  // Continuous 60 FPS animated VFX canvas synced seamlessly to full mobile/desktop viewport
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.round(rect.width * dpr));
      const nextH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(container);

    let rafId = 0;
    const startTime = performance.now();

    const loop = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = canvas.width / dpr;
        const cssH = canvas.height / dpr;
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const elapsedSec = prefersReducedMotion ? 0 : (now - startTime) / 1000;
        renderDavidDreamCinematicVfx(ctx, cssW, cssH, elapsedSec, cssH > cssW);
        ctx.restore();
      }
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(loop);
      }
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      resizeObserver.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <main
      ref={containerRef}
      className="fixed inset-0 w-full h-[100dvh] min-h-[100dvh] overflow-hidden bg-[#040710] text-slate-100 select-none"
    >
      {/* Full-Screen Semi-Realistic Gamer Splash Art (Mobile 9:16 + Desktop 16:9) with Subtle Camera Motion */}
      {!imageError ? (
        <div className="absolute inset-0 w-full h-full animate-david-breathe">
          <picture className="block w-full h-full">
            <source media="(max-aspect-ratio: 1/1)" srcSet={mobileArtUrl} />
            <img
              src={desktopArtUrl}
              alt="Eduardo à esquerda e Pedro à direita com roupas casuais contemplando um jardim com leão manso, árvore central com cordeiro, pássaros e o Trono de Deus com arco-íris esmeralda, relâmpagos, anjos e o Cordeiro"
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="w-full h-full object-cover object-center"
            />
          </picture>
        </div>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-[#07162b] via-[#0b332c] to-[#050811] flex items-center justify-center">
          <Sparkles className="w-12 h-12 text-emerald-300/60" />
        </div>
      )}

      {/* Real-Time 60 FPS Animated Atmospheric VFX Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      />

      {/* Bottom Shadow Scrim for Clean Gamer Title Contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-36 sm:h-40 bg-gradient-to-t from-[#03050c]/95 via-[#040712]/65 to-transparent"
      />

      {/* Sleek Chamfered Gamer HUD Title Plaque — Eduardo e Pedro / Retrato do sonho de David */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-[max(0.85rem,env(safe-area-inset-bottom))] z-20 px-4 flex justify-center">
        <div className="relative w-full max-w-sm sm:max-w-md">
          <div
            className="p-[2px] bg-gradient-to-r from-amber-500/40 via-amber-300/90 to-amber-500/40 shadow-[0_14px_38px_rgba(0,0,0,0.85)]"
            style={{
              clipPath:
                'polygon(16px 0%, calc(100% - 16px) 0%, 100% 50%, calc(100% - 16px) 100%, 16px 100%, 0% 50%)',
            }}
          >
            <div
              className="bg-[#060914]/92 backdrop-blur-md px-7 py-3 sm:py-3.5 text-center"
              style={{
                clipPath:
                  'polygon(15px 0%, calc(100% - 15px) 0%, 100% 50%, calc(100% - 15px) 100%, 15px 100%, 0% 50%)',
              }}
            >
              <div className="flex items-center justify-center gap-2.5 mb-1" aria-hidden="true">
                <span className="h-[1px] w-8 bg-gradient-to-r from-transparent to-emerald-400/80" />
                <span className="w-1.5 h-1.5 rotate-45 bg-amber-300" />
                <span className="h-[1px] w-8 bg-gradient-to-l from-transparent to-emerald-400/80" />
              </div>

              <h1 className="font-gamer-display text-base sm:text-xl font-bold tracking-[0.12em] uppercase text-amber-100 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                Eduardo e Pedro
              </h1>
              <p className="text-xs sm:text-sm font-semibold tracking-[0.1em] text-emerald-300 mt-0.5">
                Retrato do sonho de David
              </p>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
};
