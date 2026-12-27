import React, { useEffect, useRef } from 'react';
import { Tv, Square, CheckCircle2, Laptop } from 'lucide-react';
import { useApp } from '../../context/AppContext.js';

export const TransmissionView: React.FC = () => {
  const { isTransmitting, transmissionStream, toggleTransmission } = useApp();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (videoRef.current && transmissionStream) {
      videoRef.current.srcObject = transmissionStream;
    }
  }, [transmissionStream, isTransmitting]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isTransmitting
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                : 'bg-ptb-gold-soft border-ptb-gold-border text-ptb-gold-text'
            }`}
          >
            <Tv className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-ptb-text">Transmissão</h1>
            <p className="text-xs text-ptb-text-secondary mt-0.5">
              Transmissão de tela dedicada para projetor ou TV do telão.
            </p>
          </div>
        </div>

        <button
          onClick={() => toggleTransmission()}
          className={`flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
            isTransmitting
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold'
          }`}
        >
          {isTransmitting ? (
            <>
              <Square className="w-4 h-4 fill-current" />
              <span>Parar transmissão</span>
            </>
          ) : (
            <>
              <Tv className="w-4 h-4" />
              <span>Transmitir tela</span>
            </>
          )}
        </button>
      </div>

      <div className="p-5 bg-ptb-card border border-ptb-border rounded-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-ptb-border">
          <div>
            <h2 className="text-sm font-bold text-ptb-text">
              Transmissão para o Telão
            </h2>
            <p className="text-xs text-ptb-text-secondary mt-0.5">
              Projete fotos, avisos, escalas e vídeos no telão via computador.
            </p>
          </div>
          {isTransmitting ? (
            <div className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-[11px] font-bold text-rose-400 flex items-center gap-1.5 border border-rose-500/30 shrink-0">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>AO VIVO</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 shrink-0 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Pronto</span>
            </div>
          )}
        </div>

        {isTransmitting ? (
          <div className="space-y-3">
            <div className="relative aspect-video max-w-3xl mx-auto rounded-xl overflow-hidden bg-black border border-rose-500/40 flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-contain"
              />
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/80 text-[11px] font-bold text-rose-400 flex items-center gap-1.5 border border-rose-500/30">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span>AO VIVO</span>
              </div>
            </div>
            <p className="text-xs text-center text-ptb-text-secondary">
              Transmitindo a tela selecionada para o telão.
            </p>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-ptb-bg/60 border border-ptb-border text-xs text-ptb-text-secondary flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <Laptop className="w-4 h-4 text-ptb-gold-text shrink-0" />
              <span>
                Conecte o computador da cabine via HDMI e clique em <strong>Transmitir tela</strong>.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
