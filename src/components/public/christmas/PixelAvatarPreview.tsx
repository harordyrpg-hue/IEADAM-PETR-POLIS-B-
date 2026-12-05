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
}> = ({ gender, size = 88, selected = false, pose = 'idle', className = '' }) => {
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

            if (selected) {
              ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
              ctx.fillRect(6, 34, 28, 6);
            } else {
              ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
              ctx.fillRect(8, 34, 24, 5);
            }

            drawPixelCharacter(
              ctx,
              gender === 'feminino' ? 'visitante_fem' : 'visitante_masc',
              {
                x: 20,
                y: 35,
                scale: 1.15,
                pose,
                expression: selected ? 'happy' : 'calm',
                frame,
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
      width={40}
      height={40}
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
      className={className}
      aria-hidden="true"
    />
  );
};
