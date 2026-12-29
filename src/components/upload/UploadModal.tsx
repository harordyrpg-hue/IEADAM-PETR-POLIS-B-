import React, { useState, useRef, useCallback } from 'react';
import {
  X,
  Upload,
  File as FileIcon,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Folder as FolderIcon,
  Calendar,
  Tag,
  Plus,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { api } from '../../services/api.js';
import { formatBytes } from '../../utils/formatters.js';
import { UploadQueueItem } from '../../types.js';

export const UploadModal: React.FC = () => {
  const {
    isUploadOpen,
    closeUpload,
    uploadFolderId,
    uploadEventId,
    folders,
    events,
    upsertLocalFile,
    notify,
  } = useApp();

  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const queueRef = useRef<UploadQueueItem[]>([]);
  const isProcessingRef = useRef<boolean>(false);
  const [selectedFolder, setSelectedFolder] = useState<string | null>(uploadFolderId);
  const [selectedEvent, setSelectedEvent] = useState<string | null>(uploadEventId);
  const [customTags, setCustomTags] = useState<string[]>(['culto', '2026']);
  const [tagInput, setTagInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const updateQueueState = useCallback((updater: (prev: UploadQueueItem[]) => UploadQueueItem[]) => {
    setQueue((prev) => {
      const next = updater(prev);
      queueRef.current = next;
      return next;
    });
  }, []);

  // Sync state when opened with prefill
  React.useEffect(() => {
    if (isUploadOpen) {
      setSelectedFolder(uploadFolderId);
      setSelectedEvent(uploadEventId || events[0]?.id || null);
    }
  }, [isUploadOpen, uploadFolderId, uploadEventId, events]);

  const runWorker = useCallback(async () => {
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;

    try {
      while (true) {
        const waitingItem = queueRef.current.find((item) => item.status === 'waiting');
        if (!waitingItem) break;

        updateQueueState((prev) =>
          prev.map((it) => (it.id === waitingItem.id ? { ...it, status: 'uploading', progress: 0 } : it))
        );

        try {
          const createdFile = await api.uploadFile(
            waitingItem.file,
            {
              folderId: waitingItem.folderId,
              eventId: waitingItem.eventId,
              tags: waitingItem.tags,
            },
            (progress, speed) => {
              updateQueueState((prev) =>
                prev.map((it) =>
                  it.id === waitingItem.id
                    ? {
                        ...it,
                        progress,
                        speed,
                        status: progress === 100 ? 'processing' : 'uploading',
                      }
                    : it
                )
              );
            }
          );

          upsertLocalFile(createdFile);

          updateQueueState((prev) =>
            prev.map((it) => (it.id === waitingItem.id ? { ...it, status: 'completed', progress: 100 } : it))
          );
        } catch (err: any) {
          updateQueueState((prev) =>
            prev.map((it) =>
              it.id === waitingItem.id
                ? { ...it, status: 'error', error: err?.message || 'Erro no upload' }
                : it
            )
          );
        }
      }
    } finally {
      isProcessingRef.current = false;
    }
  }, [upsertLocalFile, updateQueueState]);

  if (!isUploadOpen) return null;

  const handleAddFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!selectedEvent) {
      notify('Selecione um evento de cobertura para enviar mídias.', 'error');
      return;
    }

    const newItems: UploadQueueItem[] = Array.from(files).map((f) => ({
      id: `up_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      file: f,
      progress: 0,
      status: 'waiting',
      folderId: selectedFolder,
      eventId: selectedEvent,
      tags: [...customTags],
    }));

    updateQueueState((prev) => [...prev, ...newItems]);
    void runWorker();
  };

  const retryUpload = (itemId: string) => {
    updateQueueState((prev) =>
      prev.map((it) => (it.id === itemId ? { ...it, status: 'waiting', progress: 0, error: undefined } : it))
    );
    void runWorker();
  };

  const removeQueueItem = (itemId: string) => {
    updateQueueState((prev) => prev.filter((it) => it.id !== itemId));
  };

  const handleAddTag = () => {
    const clean = tagInput.trim().toLowerCase();
    if (clean && !customTags.includes(clean)) {
      setCustomTags([...customTags, clean]);
      setTagInput('');
    }
  };

  const removeTag = (t: string) => {
    setCustomTags(customTags.filter((tag) => tag !== t));
  };

  // Drag and drop handlers
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleAddFiles(e.dataTransfer.files);
  };

  const hasCompleted = queue.some((i) => i.status === 'completed');
  const isUploadingAny = queue.some((i) => i.status === 'uploading' || i.status === 'processing');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-ptb-card border border-ptb-border rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-ptb-text animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-ptb-border bg-ptb-card/60">
          <div>
            <h2 className="text-base font-semibold text-ptb-text flex items-center gap-2">
              <Upload className="w-4 h-4 text-ptb-gold-text" />
              Upload de Arquivos Originais
            </h2>
            <p className="text-xs text-ptb-text-secondary mt-0.5">
              Preservação de qualidade 100% original sem compressão (fotos, vídeos 4K, artes, áudios).
            </p>
          </div>
          <button
            onClick={closeUpload}
            className="p-1.5 text-ptb-text-secondary hover:text-ptb-text rounded-lg hover:bg-ptb-surface transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Target Location Configuration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {/* Folder Select */}
            <div>
              <label className="block text-ptb-text-mid font-medium mb-1.5 flex items-center gap-1.5">
                <FolderIcon className="w-3.5 h-3.5 text-ptb-gold-text" />
                Pasta vinculada (opcional):
              </label>
              <select
                value={selectedFolder || ''}
                onChange={(e) => setSelectedFolder(e.target.value || null)}
                className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg px-3 py-2 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
              >
                <option value="">Somente no evento</option>
                {folders.filter((f) => !f.inTrash).map((f) => (
                  <option key={f.id} value={f.id}>
                    📁 {f.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Event Link (required) */}
            <div>
              <label className="block text-ptb-text-mid font-medium mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-ptb-gold-text" />
                Evento de Cobertura (obrigatório):
              </label>
              <select
                value={selectedEvent || ''}
                onChange={(e) => setSelectedEvent(e.target.value || null)}
                className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg px-3 py-2 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
              >
                {events.length === 0 && (
                  <option value="">Nenhum evento cadastrado</option>
                )}
                {events.map((e) => (
                  <option key={e.id} value={e.id}>
                    📅 {e.name} ({e.date})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tags Configuration */}
          <div>
            <label className="block text-ptb-text-mid text-xs font-medium mb-1.5 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-ptb-gold-text" />
              Tags do Arquivo:
            </label>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {customTags.map((t) => (
                <span
                  key={t}
                  className="flex items-center gap-1 text-[11px] bg-ptb-surface border border-ptb-border-strong px-2 py-0.5 rounded text-ptb-text-mid"
                >
                  #{t}
                  <button onClick={() => removeTag(t)} className="text-ptb-text-secondary hover:text-ptb-text-soft">
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddTag())}
                placeholder="Adicionar tag (ex: culto, batismo, pregacao)..."
                className="flex-1 bg-ptb-surface border border-ptb-border-strong rounded-lg px-3 py-1.5 text-xs text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="px-3 py-1.5 text-xs bg-ptb-surface-hover hover:bg-ptb-border-strong rounded-lg font-medium text-ptb-text-soft transition-colors"
              >
                Adicionar
              </button>
            </div>
          </div>

          {/* Dropzone Area */}
          {!selectedEvent ? (
            <div className="border border-dashed border-ptb-border rounded-xl p-6 text-center text-xs text-ptb-text-secondary bg-ptb-surface/30">
              Cadastre ou selecione um evento de cobertura acima para enviar mídias. Novos envios para o drive do site estão desativados.
            </div>
          ) : (
            <div
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-ptb-gold bg-ptb-gold-soft'
                  : 'border-ptb-border-strong/80 hover:border-ptb-gold-border bg-ptb-surface/40 hover:bg-ptb-surface/70'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => handleAddFiles(e.target.files)}
              />
            <div className="flex flex-col items-center justify-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-ptb-gold-soft text-ptb-gold-text flex items-center justify-center mb-1">
                <Upload className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-ptb-text-soft">
                Arraste seus arquivos aqui ou clique para selecionar
              </p>
              <p className="text-xs text-ptb-text-secondary">
                Suporte para fotos RAW/JPG/PNG, vídeos ProRes/4K/MP4, áudios multitrack WAV, PDFs e documentos.
              </p>
            </div>
          </div>
          )}

          {/* Upload Queue List */}
          {queue.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-ptb-text-secondary border-b border-ptb-border pb-1">
                <span>Fila de Transferência ({queue.length})</span>
                {hasCompleted && (
                  <button
                    onClick={() => updateQueueState((prev) => prev.filter((i) => i.status !== 'completed'))}
                    className="text-ptb-gold-text hover:underline text-[11px]"
                  >
                    Limpar concluídos
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-ptb-surface/70 border border-ptb-border-strong/70 text-xs flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileIcon className="w-4 h-4 text-ptb-text-secondary shrink-0" />
                        <span className="font-medium text-ptb-text-soft truncate">{item.file.name}</span>
                        <span className="text-[11px] text-ptb-text-secondary font-mono-numbers shrink-0">
                          ({formatBytes(item.file.size)})
                        </span>
                      </div>

                      {/* Status indicator */}
                      <div className="flex items-center gap-2 shrink-0">
                        {item.status === 'waiting' && (
                          <span className="text-ptb-text-secondary">Aguardando...</span>
                        )}
                        {item.status === 'uploading' && (
                          <span className="text-ptb-gold-text font-mono-numbers">
                            {item.progress}% {item.speed ? `· ${item.speed}` : ''}
                          </span>
                        )}
                        {item.status === 'processing' && (
                          <span className="text-ptb-gold-text animate-pulse">Gravando original...</span>
                        )}
                        {item.status === 'completed' && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Concluído
                          </span>
                        )}
                        {item.status === 'error' && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-red-700 dark:text-red-400 flex items-center gap-1" title={item.error}>
                              <AlertCircle className="w-3.5 h-3.5" /> Falha
                            </span>
                            <button
                              onClick={() => retryUpload(item.id)}
                              className="text-ptb-gold-text hover:text-ptb-gold-text underline font-medium"
                            >
                              Tentar novamente
                            </button>
                          </div>
                        )}
                        <button
                          onClick={() => removeQueueItem(item.id)}
                          className="text-ptb-text-secondary hover:text-ptb-text-soft ml-1 p-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Progress Bar for active item */}
                    {item.status === 'uploading' && (
                      <div className="w-full h-1.5 bg-ptb-surface-hover rounded-full overflow-hidden">
                        <div
                          className="h-full bg-ptb-gold transition-all duration-200"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-ptb-border bg-ptb-card/60">
          <div className="text-xs text-ptb-text-secondary">
            {isUploadingAny ? 'Enviando arquivos para o servidor...' : 'Arquivos são armazenados sem compressão.'}
          </div>
          <button
            onClick={closeUpload}
            className="px-4 py-2 text-xs font-semibold bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft rounded-lg transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
