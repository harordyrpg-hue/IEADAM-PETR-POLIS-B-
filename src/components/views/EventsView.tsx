import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  CalendarPlus,
  Download,
  Image as ImageIcon,
  Film,
  Palette,
  Music,
  FileText,
  Upload,
  Archive,
  ChevronRight,
  ArrowLeft,
  Users,
  Edit2,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { ChurchEvent } from '../../types.js';
import { formatBytes, formatDate } from '../../utils/formatters.js';
import { api } from '../../services/api.js';
import { EventModal } from '../events/EventModal.js';
import { FileCard } from '../files/FileCard.js';

export const EventsView: React.FC = () => {
  const {
    events,
    allFiles,
    filesLoading,
    ensureMediaLoaded,
    removeLocalEvent,
    openUpload,
    selectedFileIds,
    toggleSelectFile,
    activeEventId,
    setActiveEventId,
    notify,
    requestConfirm,
  } = useApp();

  useEffect(() => {
    ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<ChurchEvent | null>(null);
  const [eventMediaFilter, setEventMediaFilter] = useState<string>('all');

  const selectedEventDetails = useMemo(() => {
    if (!activeEventId) return null;
    const evt = events.find((e) => e.id === activeEventId);
    if (!evt) return null;
    const files = allFiles.filter((f) => !f.inTrash && f.eventId === activeEventId);
    return { event: evt, files };
  }, [activeEventId, events, allFiles]);

  const loadEventFiles = () => {};

  const handleDownloadFullEventZip = async (evtId: string, eventName: string) => {
    notify(`Compactando todos os arquivos de "${eventName}" em ZIP organizado...`, 'info');
    const evt = events.find((e) => e.id === evtId);
    if (evt) {
      await api.downloadEventZip(evt);
    }
  };

  const handleDeleteEvent = async (evtId: string, evtName?: string) => {
    const confirmed = await requestConfirm({
      title: 'Excluir evento',
      message: `Deseja realmente excluir o evento${evtName ? ` "${evtName}"` : ''}? Os arquivos vinculados não serão apagados do armazenamento, mas o evento será removido.`,
      confirmLabel: 'Excluir evento',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.deleteEvent(evtId);
      removeLocalEvent(evtId);
      notify('Evento removido com sucesso', 'info');
      setActiveEventId(null);
    } catch {
      notify('Erro ao remover evento', 'error');
    }
  };

  // Filtered files inside event
  const displayedFiles = selectedEventDetails?.files.filter((f) => {
    if (eventMediaFilter === 'all') return true;
    return f.type === eventMediaFilter;
  }) || [];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* View 1: Event Detail Inside */}
      {selectedEventDetails ? (
        <div className="space-y-6">
          {/* Back button & Event Header */}
          <div className="flex items-center justify-between pb-3 border-b border-ptb-border">
            <button
              onClick={() => setActiveEventId(null)}
              className="flex items-center gap-1.5 text-xs text-ptb-text-secondary hover:text-ptb-text transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar para todos os eventos</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setEditingEvent(selectedEventDetails.event);
                  setIsEventModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid text-xs font-medium flex items-center gap-1.5"
              >
                <Edit2 className="w-3.5 h-3.5" />
                <span>Editar</span>
              </button>

              <button
                onClick={() => handleDeleteEvent(selectedEventDetails.event.id, selectedEventDetails.event.name)}
                className="p-1.5 rounded-lg bg-ptb-surface hover:bg-red-500/20 text-ptb-text-secondary hover:text-red-400 text-xs cursor-pointer"
                title="Excluir evento"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Event Cover Banner & Info */}
          <div className="rounded-2xl overflow-hidden bg-ptb-card border border-ptb-border">
            <div className="relative h-40 sm:h-56 w-full bg-black">
              {selectedEventDetails.event.coverUrl ? (
                <img
                  src={selectedEventDetails.event.coverUrl}
                  alt={selectedEventDetails.event.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-ptb-card">
                  <Calendar className="w-12 h-12 text-ptb-gold-text/30" />
                </div>
              )}
              <div className="absolute inset-0 bg-linear-to-t from-ptb-card via-ptb-card/20 to-transparent" />
              <div className="absolute top-3 left-3 flex items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-lg bg-ptb-gold text-ptb-on-gold font-bold text-[11px]">
                  {selectedEventDetails.event.category}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-black/75 text-ptb-text-soft font-mono tabular-nums text-[11px]">
                  {formatDate(selectedEventDetails.event.date)}
                </span>
              </div>
            </div>

            <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-ptb-text truncate">
                  {selectedEventDetails.event.name}
                </h1>
                {selectedEventDetails.event.description && (
                  <p className="text-xs text-ptb-text-secondary max-w-2xl">
                    {selectedEventDetails.event.description}
                  </p>
                )}
                <p className="text-[11px] text-ptb-text-secondary">
                  Responsáveis: <span className="text-ptb-text-soft">{selectedEventDetails.event.responsibles.join(', ')}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => openUpload(null, selectedEventDetails.event.id)}
                  className="px-3.5 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Adicionar mídias</span>
                </button>

                <button
                  onClick={() =>
                    handleDownloadFullEventZip(
                      selectedEventDetails.event.id,
                      selectedEventDetails.event.name
                    )
                  }
                  className="px-4 min-h-[38px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold rounded-xl text-xs font-bold flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
                >
                  <Archive className="w-4 h-4" />
                  <span>Baixar ZIP Completo</span>
                </button>
              </div>
            </div>
          </div>

          {/* Hairline Media Count Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-ptb-surface border border-ptb-border rounded-2xl overflow-hidden text-xs">
            <button
              onClick={() => setEventMediaFilter(eventMediaFilter === 'photo' ? 'all' : 'photo')}
              className={`p-3.5 text-left transition-colors cursor-pointer ${
                eventMediaFilter === 'photo'
                  ? 'bg-ptb-gold-soft text-ptb-gold-text'
                  : 'bg-ptb-card hover:bg-ptb-surface/60 text-ptb-text-mid'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <ImageIcon className="w-4 h-4 text-ptb-gold-text" />
                <span className="font-medium">Fotos</span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums">
                {selectedEventDetails.files.filter((f) => f.type === 'photo').length}
              </span>
            </button>

            <button
              onClick={() => setEventMediaFilter(eventMediaFilter === 'video' ? 'all' : 'video')}
              className={`p-3.5 text-left transition-colors cursor-pointer ${
                eventMediaFilter === 'video'
                  ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                  : 'bg-ptb-card hover:bg-ptb-surface/60 text-ptb-text-mid'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Film className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span className="font-medium">Vídeos</span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums">
                {selectedEventDetails.files.filter((f) => f.type === 'video').length}
              </span>
            </button>

            <button
              onClick={() => setEventMediaFilter(eventMediaFilter === 'art' ? 'all' : 'art')}
              className={`p-3.5 text-left transition-colors cursor-pointer ${
                eventMediaFilter === 'art'
                  ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                  : 'bg-ptb-card hover:bg-ptb-surface/60 text-ptb-text-mid'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Palette className="w-4 h-4 text-purple-700 dark:text-purple-400" />
                <span className="font-medium">Artes</span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums">
                {selectedEventDetails.files.filter((f) => f.type === 'art').length}
              </span>
            </button>

            <button
              onClick={() => setEventMediaFilter(eventMediaFilter === 'audio' ? 'all' : 'audio')}
              className={`p-3.5 text-left transition-colors cursor-pointer ${
                eventMediaFilter === 'audio'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-ptb-card hover:bg-ptb-surface/60 text-ptb-text-mid'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <Music className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span className="font-medium">Áudios</span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums">
                {selectedEventDetails.files.filter((f) => f.type === 'audio').length}
              </span>
            </button>
          </div>

          {/* Files grid */}
          <div>
            <div className="flex items-center justify-between mb-3 text-xs">
              <span className="font-semibold text-ptb-text-soft">
                Arquivos do Evento ({displayedFiles.length})
                {eventMediaFilter !== 'all' && (
                  <button
                    onClick={() => setEventMediaFilter('all')}
                    className="text-ptb-gold-text ml-2 hover:underline font-normal"
                  >
                    (Limpar filtro)
                  </button>
                )}
              </span>
            </div>

            {displayedFiles.length === 0 ? (
              <div className="p-8 text-center bg-ptb-card border border-ptb-border rounded-xl text-ptb-text-secondary text-xs">
                Nenhum arquivo nesta categoria ainda. Envie mídias para este evento.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {displayedFiles.map((file) => (
                  <FileCard
                    key={file.id}
                    file={file}
                    isSelected={selectedFileIds.includes(file.id)}
                    onSelect={toggleSelectFile}
                    onRefresh={loadEventFiles}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* View 2: All Church Events Grid */
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
            <div>
              <h1 className="text-xl font-bold text-ptb-text">
                Eventos e Coberturas
              </h1>
              <p className="text-xs text-ptb-text-secondary mt-0.5">
                Acervo de fotos, vídeos, áudios e artes por culto ou conferência.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => ensureMediaLoaded(true)}
                disabled={filesLoading}
                className="flex items-center justify-center gap-1.5 px-3 min-h-[40px] bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border-strong text-ptb-text-soft rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${filesLoading ? 'animate-spin' : ''}`} />
                <span>Atualizar</span>
              </button>

              <button
                onClick={() => {
                  setEditingEvent(null);
                  setIsEventModalOpen(true);
                }}
                className="flex items-center justify-center gap-2 px-4 min-h-[40px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-xl text-xs transition-all shrink-0 cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>Novo evento</span>
              </button>
            </div>
          </div>

          {events.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border">
              <Calendar className="w-12 h-12 text-ptb-text-muted mx-auto mb-3" />
              <h3 className="text-sm font-semibold text-ptb-text-soft">Nenhum evento cadastrado</h3>
              <p className="text-xs text-ptb-text-secondary mt-1 max-w-sm mx-auto">
                Crie o primeiro evento para organizar fotos, vídeos e artes do próximo culto de domingo.
              </p>
              <button
                onClick={() => setIsEventModalOpen(true)}
                className="mt-4 px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-lg text-xs"
              >
                Cadastrar primeiro evento
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {events.map((evt) => (
                <div
                  key={evt.id}
                  onClick={() => setActiveEventId(evt.id)}
                  className="group rounded-2xl overflow-hidden bg-ptb-card border border-ptb-border hover:border-ptb-border-strong cursor-pointer transition-all flex flex-col justify-between"
                >
                  <div className="relative h-44 w-full overflow-hidden bg-black">
                    {evt.coverUrl ? (
                      <img
                        src={evt.coverUrl}
                        alt={evt.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-ptb-card">
                        <Calendar className="w-10 h-10 text-ptb-gold-text/30" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-linear-to-t from-ptb-bg via-ptb-bg/30 to-transparent" />

                    <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded bg-ptb-gold-soft text-ptb-on-gold text-[10px] font-bold uppercase tracking-wider">
                      {evt.category}
                    </span>

                    <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                      {evt.time && (
                        <span className="px-2 py-0.5 rounded bg-ptb-gold text-ptb-on-gold font-extrabold text-[10px] font-mono tabular-nums">
                          {evt.time}
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-black/80 text-[11px] text-ptb-text-soft font-mono tabular-nums">
                        {formatDate(evt.date)}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <h3 className="font-semibold text-ptb-text text-sm group-hover:text-ptb-gold-text transition-colors line-clamp-1">
                        {evt.name}
                      </h3>
                      <p className="text-xs text-ptb-text-secondary mt-1 line-clamp-2">
                        {evt.description}
                      </p>

                      {/* Event Media Inventory Breakdown */}
                      <div className="grid grid-cols-4 gap-1.5 mt-3 pt-3 border-t border-ptb-border text-[11px] text-ptb-text-secondary font-mono tabular-nums">
                        <div className="flex items-center gap-1">
                          <ImageIcon className="w-3 h-3 text-ptb-gold-text shrink-0" />
                          <span>{evt.stats?.photos || 0}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Film className="w-3 h-3 text-blue-700 dark:text-blue-400 shrink-0" />
                          <span>{evt.stats?.videos || 0}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Palette className="w-3 h-3 text-purple-700 dark:text-purple-400 shrink-0" />
                          <span>{evt.stats?.arts || 0}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Music className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          <span>{evt.stats?.audios || 0}</span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-ptb-border flex items-center justify-between text-xs">
                      <span className="text-[11px] text-ptb-text-secondary truncate max-w-[150px]">
                        {evt.responsibles ? evt.responsibles.join(', ') : 'Equipe de Mídia'}
                      </span>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadFullEventZip(evt.id, evt.name);
                        }}
                        className="flex items-center gap-1 text-[11px] text-ptb-gold-text hover:text-ptb-gold-text font-bold px-2 py-1 rounded hover:bg-ptb-surface"
                        title="Baixar todo o material do evento em ZIP"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Baixar ZIP</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Event creation & editing modal */}
      <EventModal
        isOpen={isEventModalOpen}
        event={editingEvent}
        onClose={() => {
          setIsEventModalOpen(false);
          setEditingEvent(null);
        }}
        onSuccess={() => {}}
      />
    </div>
  );
};
