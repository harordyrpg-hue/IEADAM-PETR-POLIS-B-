import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { christmasAudio } from './christmasAudioEngine.js';
import { StoryBeat } from './storyData.js';

interface PixelDialogueBoxProps {
  beat: StoryBeat;
  formattedText: string;
  canGoBack: boolean;
  nextLabel: string;
  onNext: () => void;
  onBack: () => void;
  onTypingStateChange?: (isTyping: boolean) => void;
  audioControlSlot?: React.ReactNode;
}

export const PixelDialogueBox: React.FC<PixelDialogueBoxProps> = ({
  beat,
  formattedText,
  canGoBack,
  nextLabel,
  onNext,
  onBack,
  onTypingStateChange,
  audioControlSlot,
}) => {
  const [visibleCount, setVisibleCount] = useState(0);
  const fullText = formattedText;
  const isFinished = visibleCount >= fullText.length;

  useEffect(() => {
    setVisibleCount(0);
    onTypingStateChange?.(true);
  }, [beat.id, fullText, onTypingStateChange]);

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
    }, 18);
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
      : 'text-[#b3bcf7]';

  return (
    <div className="w-full space-y-2.5">
      {/* Stepped Black Pixel Dialogue Box docked at the bottom */}
      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          handleAdvanceOrReveal();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleAdvanceOrReveal();
          }
        }}
        aria-label={isFinished ? 'Avançar diálogo' : 'Revelar texto completo'}
        className="relative cursor-pointer select-none bg-[#05060c] text-[#f5f6fc] px-4 py-3 sm:px-5 sm:py-3.5 transition-transform active:scale-[0.995] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        style={{
          border: '3px solid #04050a',
          boxShadow:
            'inset 0 0 0 2px #8e97eb, 0 0 0 2px #04050a, 0 12px 28px rgba(0,0,0,0.75)',
        }}
      >
        {/* Stepped corner cutouts */}
        <span className="pointer-events-none absolute -top-[3px] -left-[3px] w-1.5 h-1.5 bg-[#04050a]" />
        <span className="pointer-events-none absolute -top-[3px] -right-[3px] w-1.5 h-1.5 bg-[#04050a]" />
        <span className="pointer-events-none absolute -bottom-[3px] -left-[3px] w-1.5 h-1.5 bg-[#04050a]" />
        <span className="pointer-events-none absolute -bottom-[3px] -right-[3px] w-1.5 h-1.5 bg-[#04050a]" />

        {(beat.speaker || beat.verseRef) && (
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 pb-1.5 border-b border-[#8e97eb]/25">
            {beat.speaker && (
              <span className={`font-pixel text-[10px] sm:text-xs tracking-wider uppercase drop-shadow-[0_2px_0_#020307] ${speakerBadgeColor}`}>
                {beat.speaker}
              </span>
            )}
            {beat.verseRef && (
              <span className="font-mono text-[10px] sm:text-[11px] text-amber-200/90 tracking-wide">
                {beat.verseRef}
              </span>
            )}
          </div>
        )}

        <p className="font-pixel text-[11.5px] sm:text-[13.5px] leading-[1.72] text-[#f8f9ff] drop-shadow-[0_2px_0_#020307] pr-6 min-h-[3.4em]">
          {fullText.slice(0, visibleCount)}
          {!isFinished && (
            <span className="inline-block w-2 h-3.5 bg-[#a5b0f5] ml-1 align-middle animate-pulse" />
          )}
        </p>

        <span
          aria-hidden="true"
          className={`absolute bottom-3 right-3.5 font-pixel text-[11px] leading-none ${
            isFinished ? 'text-white animate-bounce' : 'text-slate-600'
          }`}
        >
          ▼
        </span>
      </div>

      {/* Clean Bottom Control Row: VOLTAR | Controle de Áudio | PRÓXIMO */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            christmasAudio.playSfx('select');
            onBack();
          }}
          disabled={!canGoBack}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 sm:px-4 py-2 font-pixel text-[11px] sm:text-xs bg-[#0c0e1d] hover:bg-[#171b36] text-slate-200 border-2 border-[#5b66ab] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>VOLTAR</span>
        </button>

        {audioControlSlot ? (
          <div className="flex items-center justify-center shrink-0">{audioControlSlot}</div>
        ) : (
          <div />
        )}

        <button
          type="button"
          onClick={handleAdvanceOrReveal}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 sm:px-5 py-2 font-pixel text-[11px] sm:text-xs bg-[#facc15] hover:bg-[#fde047] text-[#090b16] border-2 border-[#06070f] shadow-[3px_3px_0_#8e97eb] active:translate-y-0.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
        >
          <span>{isFinished ? nextLabel : 'COMPLETAR'}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
};
