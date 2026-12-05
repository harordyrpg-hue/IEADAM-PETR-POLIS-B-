import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { christmasAudio } from './christmas/christmasAudioEngine.js';
import {
  DAVID_PIXEL_H,
  DAVID_PIXEL_W,
  renderDavidDreamPixelScene,
} from './david/davidDreamScene.js';

const PIXEL_BOX_STYLE: React.CSSProperties = {
  border: '3px solid #04050a',
  boxShadow:
    'inset 0 0 0 2px #8e97eb, 0 0 0 2px #04050a, 0 14px 32px rgba(0,0,0,0.82)',
};

export const PublicDavidDreamPage: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<number>(0);
  const [audioEnabled, setAudioEnabled] = useState(false);

  useEffect(() => {
    return () => {
      christmasAudio.stop();
    };
  }, []);

  // Continuous 30 FPS 2D Pixel Art animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTick = 0;

    const loop = (now: number) => {
      if (now - lastTick >= 33) {
        lastTick = now;
        frameRef.current += 1;

        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            renderDavidDreamPixelScene(ctx, frameRef.current);
          }
        }
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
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
    <div className="min-h-screen min-h-[100dvh] bg-[#04060d] text-slate-100 flex flex-col items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-4xl space-y-3">
        {/* Clean 16:9 2D Pixel Art Animation Viewport */}
        <div
          className="relative overflow-hidden bg-[#030408] rounded-xl"
          style={{
            border: '4px solid #030408',
            boxShadow:
              'inset 0 0 0 2px #4c5694, 0 0 0 2px #030408, 0 22px 48px rgba(0,0,0,0.85)',
          }}
        >
          <div className="relative aspect-[16/9] w-full overflow-hidden">
            <canvas
              ref={canvasRef}
              width={DAVID_PIXEL_W}
              height={DAVID_PIXEL_H}
              className="w-full h-full object-cover select-none"
              style={{ imageRendering: 'pixelated' }}
            />

            {/* Subtle top-right ambient sound toggle */}
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-label={audioEnabled ? 'Silenciar música ambiente' : 'Ativar música ambiente'}
              className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#05060c]/90 hover:bg-[#0e1226] border-2 border-[#8e97eb] text-[10px] font-pixel text-slate-100 cursor-pointer transition-colors"
            >
              {audioEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>SOM</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>MUDO</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Bottom Retro Pixel Caption Plaque: Pedro e Eduardo / Sonho do David */}
        <div
          className="relative bg-[#05060c] px-5 py-4 sm:py-5 text-center space-y-1.5"
          style={PIXEL_BOX_STYLE}
        >
          <span className="pointer-events-none absolute -top-[3px] -left-[3px] w-1.5 h-1.5 bg-[#04050a]" />
          <span className="pointer-events-none absolute -top-[3px] -right-[3px] w-1.5 h-1.5 bg-[#04050a]" />
          <span className="pointer-events-none absolute -bottom-[3px] -left-[3px] w-1.5 h-1.5 bg-[#04050a]" />
          <span className="pointer-events-none absolute -bottom-[3px] -right-[3px] w-1.5 h-1.5 bg-[#04050a]" />

          <h1 className="font-pixel text-sm sm:text-lg text-[#facc15] tracking-wider drop-shadow-[0_2px_0_#422006]">
            PEDRO E EDUARDO
          </h1>
          <p className="font-pixel text-xs sm:text-sm text-[#a7f3d0] tracking-wide drop-shadow-[0_2px_0_#022c22]">
            Sonho do David
          </p>
        </div>
      </div>
    </div>
  );
};
