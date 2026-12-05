import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { christmasAudio } from './christmasAudioEngine.js';
import { StoryBeat } from './storyData.js';

interface PixelDialogueBoxProps {
  beat: StoryBeat;
  formattedText: string;
  canGoBack: boolean;
  nextLabel: string;
  overlayMode?: boolean; // true = floating inside 16:9 frame (desktop); false = stacked neatly below on mobile
  onNext: () => void;
  onBack: () => void;
  onTypingStateChange?: (isTyping: boolean) => void;
}

export const PixelDialogueBox: React.FC<PixelDialogueBoxProps> = ({
  beat,
  formattedText,
  canGoBack,
  nextLabel,
  overlayMode = true,
  onNext,
  onBack,
  onTypingStateChange,
}) => {
  const [visibleCount, setVisibleCount] = useState(0);
  const fullText = formattedText;
  const isFinished = visibleCount >= fullText.length;

  useEffect(() => {
    setVisibleCount(0);
    onTypingStateChange?.(true);
  }, [beat.id, fullText]);

  useEffect(() => {
    if (visibleCount >= fullText.length) {
      onTypingStateChange?.(false);
      return;
    }
    const timer = window.setTimeout(() => {
      const nextCount = visibleCount + 1;
      setVisibleCount(nextCount);
      if (nextCount % 3 === 1) {
        christmasAudio.playSfx('blip');
      }
    }, 22);
    return () => window.clearTimeout(timer);
  }, [visibleCount, fullText, onTypingStateChange]);

  const handleAdvanceOrReveal = () => {
    if (!isFinished) {
      setVisibleCount(fullText.length);
      onTypingStateChange?.(false);
    } else {
      christmasAudio.playSfx('select');
      onNext();
    }
  };

  const speakerBadgeColor =
    beat.speakerRole === 'angel'
      ? 'text-amber-300'
      : beat.speakerRole === 'scripture'
      ? 'text-sky-300'
      : beat.speakerRole === 'mary'
      ? 'text-blue-300'
      : beat.speakerRole === 'crowd'
      ? 'text-rose-300'
      : beat.speakerRole === 'centurion'
      ? 'text-amber-200'
      : beat.speakerRole === 'message'
      ? 'text-yellow-300'
      : 'text-[#a5b0f5]';

  return (
    <div className={overlayMode ? 'w-full' : 'w-full space-y-2.5'}>
      {/* Black Retro Stepped Pixel Dialogue Box matching Until Then reference */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleAdvanceOrReveal}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleAdvanceOrReveal();
          }
        }}
        aria-label={isFinished ? 'Avançar diálogo' : 'Revelar texto completo'}
        className="relative cursor-pointer select-none bg-[#06070f]/95 text-[#f4f4f8] px-4 py-3 sm:px-5 sm:py-3.5 transition-transform active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        style={{
          border: '3px solid #06070f',
          boxShadow:
            'inset 0 0 0 2px #8e97eb, 0 0 0 2px #06070f, 0 10px 26px rgba(0,0,0,0.65)',
        }}
      >
        {/* Pixel corner notches */}
        <span className="pointer-events-none absolute top-0 left-0 w-1.5 h-1.5 bg-[#06070f]" />
        <span className="pointer-events-none absolute top-0 right-0 w-1.5 h-1.5 bg-[#06070f]" />
        <span className="pointer-events-none absolute bottom-0 left-0 w-1.5 h-1.5 bg-[#06070f]" />
        <span className="pointer-events-none absolute bottom-0 right-0 w-1.5 h-1.5 bg-[#06070f]" />

        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          {beat.speaker && (
            <span className={`font-pixel text-[11px] sm:text-xs tracking-wide ${speakerBadgeColor}`}>
              {beat.speaker}
            </span>
          )}
          {beat.verseRef && (
            <span className="font-mono text-[10px] sm:text-[11px] text-slate-400">
              {beat.verseRef}
            </span>
          )}
        </div>

        <p className="font-mono text-xs sm:text-[14px] leading-relaxed text-[#f5f6fc] pr-5 min-h-[2.8em]">
          {fullText.slice(0, visibleCount)}
          {!isFinished && (
            <span className="inline-block w-2 h-3.5 bg-[#a5b0f5] ml-0.5 align-middle animate-pulse" />
          )}
        </p>

        {/* Bottom-right bobbing downward pixel arrow */}
        <span
          aria-hidden="true"
          className={`absolute bottom-2.5 right-3 font-pixel text-[11px] leading-none ${
            isFinished ? 'text-[#c2cafc] animate-bounce' : 'text-slate-600'
          }`}
        >
          ▼
        </span>
      </div>

      {/* Tactile Retro Navigation Controls */}
      <div className="flex items-center justify-between gap-2.5 pt-2">
        <button
          type="button"
          onClick={() => {
            christmasAudio.playSfx('select');
            onBack();
          }}
          disabled={!canGoBack}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 font-pixel text-[11px] sm:text-xs bg-[#0c0e1d] hover:bg-[#171b36] text-slate-200 border-2 border-[#4d568f] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>VOLTAR</span>
        </button>

        <div className="hidden sm:block text-[11px] font-mono text-slate-400">
          {isFinished ? 'Espaço ou Enter para avançar' : 'Clique na caixa para acelerar o texto'}
        </div>

        <button
          type="button"
          onClick={handleAdvanceOrReveal}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 font-pixel text-[11px] sm:text-xs bg-[#facc15] hover:bg-[#fde047] text-[#090b16] border-2 border-[#06070f] shadow-[3px_3px_0_#8e97eb] active:translate-y-0.5 cursor-pointer transition-colors"
        >
          <span>{isFinished ? nextLabel : 'COMPLETAR'}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
};
