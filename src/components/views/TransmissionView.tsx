import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronRight, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { getDefaultTabForUser } from '../../utils/accessControl.js';
import { formatDate } from '../../utils/formatters.js';
import { EventModal } from '../events/EventModal.js';
import { HubHeader } from '../ui/HubMenuRow.js';

export const TransmissionView: React.FC = () => {
  const {
    user,
    isTransmitting,
    transmissionStream,
    toggleTransmission,
    events,
    ensureMediaLoaded,
    setActiveEventId,
    setActiveTab,
  } = useApp();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);

  useEffect(() => {
    ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  useEffect(() => {
    if (videoRef.current && transmissionStream) {
      videoRef.current.srcObject = transmissionStream;
    }
  }, [transmissionStream, isTransmitting]);

  return (
    <div className="space-y-6 max-w-2xl mx-auto animate-in fade-in duration-200">
      <HubHeader
        title="Transmissão"
        backLabel="Voltar para o início"
        onBack={() => setActiveTab(getDefaultTabForUser(user))}
      />

      {/* Telão Highlight Card */}
      <section className="ptb-highlight-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          {isTransmitting ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-400">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span>AO VIVO</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>Pronto</span>
            </div>
          )}

          <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
            Telão
          </h2>
          <p className="text-xs sm:text-sm ptb-highlight-muted">
            {isTransmitting
              ? 'Transmitindo a tela selecionada para o telão.'
              : 'Conecte o computador da cabine via HDMI.'}
          </p>
        </div>

        {isTransmitting && (
          <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black border border-rose-500/40 flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
          </div>
        )}

        <button
          type="button"
          onClick={() => void toggleTransmission()}
          className={`w-full min-h-[48px] rounded-[14px] font-bold text-sm transition-colors active:scale-[0.99] cursor-pointer ${
            isTransmitting
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20]'
          }`}
        >
          {isTransmitting ? 'Parar transmissão' : 'Transmitir tela'}
        </button>
      </section>

      {/* Coberturas Section (updates automatically — no Refresh button) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-sm font-bold text-ptb-text">Coberturas</h2>
          {events.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveEventId(null);
                setActiveTab('events');
              }}
              className="text-xs font-semibold text-ptb-gold-text hover:underline cursor-pointer"
            >
              Ver todas ({events.length})
            </button>
          )}
        </div>

        {events.length === 0 ? (
          <div className="ptb-card p-6 text-center text-sm font-bold text-ptb-text">
            Nenhum evento cadastrado
          </div>
        ) : (
          <div className="space-y-2.5">
            {events.map((evt) => (
              <button
                key={evt.id}
                type="button"
                onClick={() => {
                  setActiveEventId(evt.id);
                  setActiveTab('events');
                }}
                className="w-full ptb-card px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl ptb-icon-gold flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-ptb-text truncate">
                      {evt.name}
                    </div>
                    <div className="text-xs text-ptb-text-secondary truncate mt-0.5">
                      {formatDate(evt.date)}
                      {evt.category ? ` · ${evt.category}` : ''}
                      {typeof evt.stats?.totalFiles === 'number'
                        ? ` · ${evt.stats.totalFiles} ${
                            evt.stats.totalFiles === 1 ? 'arquivo' : 'arquivos'
                          }`
                        : ''}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setIsEventModalOpen(true)}
          className="w-full min-h-[48px] rounded-[16px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Novo evento</span>
        </button>
      </section>

      <EventModal
        isOpen={isEventModalOpen}
        event={null}
        onClose={() => setIsEventModalOpen(false)}
        onSuccess={() => {}}
      />
    </div>
  );
};
