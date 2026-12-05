import React, { useEffect, useRef } from 'react';
import {
  computeDavidPixelDimensions,
  renderDavidDreamRpgScene,
} from './david/davidDreamScene.js';

export const PublicDavidDreamPage: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number>(0);

  // Full-screen responsive RPG Pixel Art loop (30 FPS, crisp square pixels)
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncGridResolution = () => {
      const rect = container.getBoundingClientRect();
      const { width, height } = computeDavidPixelDimensions(rect.width, rect.height);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
    };

    syncGridResolution();
    const resizeObserver = new ResizeObserver(syncGridResolution);
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTick = 0;

    const loop = (now: number) => {
      if (now - lastTick >= 33) {
        lastTick = now;
        frameRef.current += 1;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          renderDavidDreamRpgScene(ctx, canvas.width, canvas.height, frameRef.current);
        }
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      resizeObserver.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <main
      ref={containerRef}
      className="fixed inset-0 w-full h-[100dvh] min-h-[100dvh] overflow-hidden bg-[#04050c] text-slate-100 select-none"
    >
      {/* Full-Screen Animated RPG Pixel Art Canvas */}
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
        style={{ imageRendering: 'pixelated' }}
      />

      {/* Retro RPG Story Box docked at the bottom — Eduardo e Pedro / Retrato do sonho de David */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 px-3 sm:px-6 flex justify-center">
        <div
          className="relative w-full max-w-xl bg-[#05060c]/95 text-[#f5f6fc] px-4 py-3 sm:px-5 sm:py-3.5"
          style={{
            border: '3px solid #04050a',
            boxShadow:
              'inset 0 0 0 2px #8e97eb, 0 0 0 2px #04050a, 0 12px 28px rgba(0,0,0,0.85)',
          }}
        >
          {/* Stepped pixel corner notches */}
          <span className="pointer-events-none absolute -top-[3px] -left-[3px] w-1.5 h-1.5 bg-[#04050a]" />
          <span className="pointer-events-none absolute -top-[3px] -right-[3px] w-1.5 h-1.5 bg-[#04050a]" />
          <span className="pointer-events-none absolute -bottom-[3px] -left-[3px] w-1.5 h-1.5 bg-[#04050a]" />
          <span className="pointer-events-none absolute -bottom-[3px] -right-[3px] w-1.5 h-1.5 bg-[#04050a]" />

          <div className="mb-1.5 pb-1 border-b border-[#8e97eb]/25">
            <span className="font-pixel text-[11px] sm:text-xs tracking-wider uppercase text-[#facc15] drop-shadow-[0_2px_0_#020307]">
              Eduardo e Pedro
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <h1 className="font-pixel text-xs sm:text-sm leading-relaxed text-[#f8f9ff] drop-shadow-[0_2px_0_#020307]">
              Retrato do sonho de David
            </h1>
            <span
              aria-hidden="true"
              className="font-pixel text-[11px] leading-none text-white animate-bounce shrink-0"
            >
              ▼
            </span>
          </div>
        </div>
      </footer>
    </main>
  );
};
