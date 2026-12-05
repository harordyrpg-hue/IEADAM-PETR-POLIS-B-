import React, { useEffect, useRef } from 'react';
import { ChristmasAvatarGender } from '../../../types.js';
import { CharacterPose, drawPixelCharacter } from './pixelCharacters.js';

/**
 * Miniature animated pixel avatar preview for the Welcome Screen & Closing Screen
 */
export const PixelAvatarPreview: React.FC<{
  gender: ChristmasAvatarGender;
  size?: number;
  selected?: boolean;
  pose?: CharacterPose;
  className?: string;
}> = ({ gender, size = 96, selected = false, pose = 'idle', className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let frame = 0;
    let lastTick = 0;

    const render = (now: number) => {
      if (now - lastTick >= 65) {
        frame += 1;
        lastTick = now;
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = false;
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            // Soft starry pedestal glow
            if (selected) {
              ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
              ctx.fillRect(12, 54, 40, 8);
            } else {
              ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
              ctx.fillRect(14, 54, 36, 7);
            }

            drawPixelCharacter(
              ctx,
              gender === 'feminino' ? 'visitante_fem' : 'visitante_masc',
              {
                x: 32,
                y: 60,
                scale: 0.54,
                pose,
                expression: selected ? 'happy' : 'calm',
                frame,
                rimColor: selected ? '#fef08a' : undefined,
              }
            );
          }
        }
      }
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [gender, selected, pose]);

  return (
    <canvas
      ref={canvasRef}
      width={64}
      height={64}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={className}
      aria-hidden="true"
    />
  );
};
