import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Volume2, VolumeX } from 'lucide-react';
import mobileArtUrl from '../../assets/images/david_dream_mobile_1796495670969.jpg';
import desktopArtUrl from '../../assets/images/david_dream_desktop_1796495670936.jpg';
import { christmasAudio } from './christmas/christmasAudioEngine.js';
import { renderDavidDreamVfxOverlay } from './david/davidDreamScene.js';

export const PublicDavidDreamPage: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    return () => {
      christmasAudio.stop();
    };
  }, []);

  // Keep transparent VFX canvas matched cleanly to the viewport & render at 60 FPS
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
        renderDavidDreamVfxOverlay(ctx, cssW, cssH, elapsedSec, cssH > cssW);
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

  const handleToggleAudio = () => {
    setAudioEnabled((prev) => {
      const next = !prev;
      if (next) {
        christmasAudio.unlock();
        christmasAudio.setMusicVolume(0.36);
        christmasAudio.setMusicMuted(false);
        christmasAudio.setTheme('eden_nature');
        christmasAudio.setSfxVolume(0.45);
        christmasAudio.playSfx('chime');
      } else {
        christmasAudio.setMusicMuted(true);
        christmasAudio.setSfxVolume(0);
      }
      return next;
    });
  };

  return (
    <main
      ref={containerRef}
      className="fixed inset-0 w-full h-[100dvh] min-h-[100dvh] overflow-hidden bg-[#040710] text-slate-100 select-none"
    >
      {/* Full-bleed Painterly Fantasy RPG Illustration */}
      {!imageError ? (
        <div className="absolute inset-0 w-full h-full animate-david-breathe">
          <picture className="block w-full h-full">
            <source media="(max-aspect-ratio: 1/1)" srcSet={mobileArtUrl} />
            <img
              src={desktopArtUrl}
              alt="Eduardo à esquerda e Pedro à direita contemplando um jardim paradisíaco com leão manso, árvore central com cordeiro, pássaros e o Trono de Deus com arco-íris esmeralda, relâmpagos, anjos e o Cordeiro"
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

      {/* Animated Atmospheric VFX Overlay (Volumetric Rays, Lightning, Birds, Motes) */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full"
      />

      {/* Subtle Vignette & Top/Bottom Contrast Scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#03050c]/65 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 sm:h-48 bg-gradient-to-t from-[#03050c]/95 via-[#040712]/65 to-transparent"
      />

      {/* Unobtrusive Top-Right Audio Control (Safe-Area Aware, 44px+ touch target) */}
      <div className="absolute top-[max(0.85rem,env(safe-area-inset-top))] right-[max(0.85rem,env(safe-area-inset-right))] z-20">
        <button
          type="button"
          onClick={handleToggleAudio}
          aria-label={audioEnabled ? 'Silenciar música ambiente' : 'Ativar música ambiente'}
          className="min-h-[44px] min-w-[44px] px-4 py-2 rounded-xl bg-[#070b17]/75 hover:bg-[#0d1429]/90 backdrop-blur-md border border-amber-300/35 text-xs font-semibold text-slate-100 flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          {audioEnabled ? (
            <>
              <Volume2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Som</span>
            </>
          ) : (
            <>
              <VolumeX className="w-4 h-4 text-slate-300 shrink-0" />
              <span>Mudo</span>
            </>
          )}
        </button>
      </div>

      {/* Bottom Gamer Title Overlay — Pedro e Eduardo / Sonho do David */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 px-4 flex justify-center">
        <div className="w-full max-w-md rounded-2xl bg-[#060914]/78 backdrop-blur-md border border-amber-300/30 px-5 py-3.5 sm:py-4 text-center shadow-[0_14px_40px_rgba(0,0,0,0.75)]">
          {/* Symmetric Ornamental Hairline */}
          <div className="flex items-center justify-center gap-2.5 mb-1.5" aria-hidden="true">
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-amber-300/70" />
            <span className="w-1.5 h-1.5 rotate-45 bg-emerald-300" />
            <span className="h-px w-10 bg-gradient-to-l from-transparent to-amber-300/70" />
          </div>

          <h1 className="font-gamer-display text-lg sm:text-2xl font-bold tracking-wider text-amber-200 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            Pedro e Eduardo
          </h1>
          <p className="text-xs sm:text-sm font-medium tracking-wide text-emerald-300/95 mt-0.5">
            Sonho do David
          </p>
        </div>
      </footer>
    </main>
  );
};
