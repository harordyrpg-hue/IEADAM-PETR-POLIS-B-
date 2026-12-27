import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Upload,
  Download,
  Share2,
  ExternalLink,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { FileRecord } from '../../types.js';
import { formatBytes, formatDate } from '../../utils/formatters.js';
import { api } from '../../services/api.js';

export const DocumentsView: React.FC = () => {
  const {
    openUpload,
    setDetailFile,
    setShareTarget,
    searchQuery,
    notify,
    allFiles,
    filesLoading,
    hasMoreFiles,
    loadingMoreFiles,
    loadMoreFiles,
    ensureMediaLoaded,
  } = useApp();

  useEffect(() => {
    ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  const loading = filesLoading;

  const [previewDoc, setPreviewDoc] = useState<FileRecord | null>(null);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const docs = useMemo(() => {
    let list = allFiles.filter((f) => !f.inTrash && f.type === 'document');
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.ownerName.toLowerCase().includes(q) ||
          (f.tags && f.tags.some((t) => t.toLowerCase().includes(q))) ||
          f.extension.toLowerCase().includes(q)
      );
    }
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [allFiles, searchQuery]);

  const handleDownload = (e: React.MouseEvent, doc: FileRecord) => {
    e.stopPropagation();
    api.triggerDownload(doc, doc.name);
    notify(`Iniciando download do documento original: ${doc.name}`, 'info');
  };

  const handleShare = (e: React.MouseEvent, doc: FileRecord) => {
    e.stopPropagation();
    setShareTarget({ type: 'file', id: doc.id, name: doc.name });
  };

  const handlePreviewPdf = async (doc: FileRecord) => {
    setPreviewDoc(doc);
    setPreviewPdfUrl(null);
    setPreviewLoading(true);
    try {
      const resolved = await api.resolveMediaUrl(doc, true);
      setPreviewPdfUrl(resolved);
    } catch {
      notify('Não foi possível abrir a pré-visualização do PDF. Use o botão Baixar.', 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Documentos e Manuais
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Manuais, roteiros, escalas e apresentações ({docs.length} arquivos).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => ensureMediaLoaded(true)}
            disabled={loading}
            className="flex items-center justify-center gap-1.5 px-3 min-h-[40px] bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border-strong text-ptb-text-soft rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>

          <button
            onClick={() => openUpload()}
            className="flex items-center justify-center gap-2 px-4 min-h-[40px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-xl text-xs transition-all shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Enviar documento</span>
          </button>
        </div>
      </div>

      {/* Docs List */}
      {loading ? (
        <div className="py-16 text-center text-ptb-text-muted text-xs">Carregando documentos...</div>
      ) : docs.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border">
          <FileText className="w-12 h-12 text-ptb-text-muted mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-ptb-text-soft">Nenhum documento encontrado</h3>
          <p className="text-xs text-ptb-text-secondary mt-1 max-w-sm mx-auto">
            Envie manuais de treinamento da equipe de mídia, escalas dos voluntários e apresentações de culto.
          </p>
          <button
            onClick={() => openUpload()}
            className="mt-4 px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-lg text-xs"
          >
            Fazer upload de documento
          </button>
        </div>
      ) : (
        <div className="bg-ptb-card border border-ptb-border rounded-2xl overflow-hidden divide-y divide-ptb-border">
          {docs.map((doc) => (
            <div
              key={doc.id}
              onClick={() => (doc.extension === 'pdf' ? handlePreviewPdf(doc) : setDetailFile(doc))}
              className="group p-4 hover:bg-ptb-surface/40 cursor-pointer transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-red-500/10 text-red-400 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>

                <div className="min-w-0">
                  <span className="font-semibold text-ptb-text-soft text-xs sm:text-sm truncate block group-hover:text-ptb-gold-text">
                    {doc.name}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-ptb-text-secondary font-mono tabular-nums mt-0.5">
                    <span className="uppercase text-red-700 dark:text-red-400 font-medium">.{doc.extension}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(doc.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(doc.createdAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{doc.userName}</span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0" onClick={(e) => e.stopPropagation()}>
                {doc.extension === 'pdf' && (
                  <button
                    onClick={() => handlePreviewPdf(doc)}
                    className="px-3 min-h-[36px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft text-xs font-medium rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    <span>Visualizar</span>
                  </button>
                )}

                <button
                  onClick={(e) => handleShare(e, doc)}
                  className="p-2 text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface rounded-xl transition-colors cursor-pointer"
                  title="Compartilhar"
                >
                  <Share2 className="w-4 h-4" />
                </button>

                <button
                  onClick={(e) => handleDownload(e, doc)}
                  className="px-3 min-h-[36px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Baixar</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {hasMoreFiles && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={loadMoreFiles}
            disabled={loadingMoreFiles}
            className="px-5 min-h-[38px] rounded-xl bg-ptb-card hover:bg-ptb-surface border border-ptb-border-strong text-ptb-text-soft text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {loadingMoreFiles ? 'Carregando...' : 'Carregar mais'}
          </button>
        </div>
      )}

      {/* PDF In-Platform Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="relative w-full max-w-4xl h-[85vh] bg-ptb-card border border-ptb-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-ptb-border">
              <span className="text-xs font-semibold text-ptb-text-soft truncate">
                {previewDoc.name}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    api.triggerDownload(previewDoc, previewDoc.name);
                    notify(`Baixando PDF original: ${previewDoc.name}`, 'info');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDoc(null);
                    setPreviewPdfUrl(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid text-xs cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
            <div className="flex-1 bg-ptb-bg flex items-center justify-center">
              {previewLoading ? (
                <div className="text-xs text-ptb-text-secondary">Carregando documento PDF...</div>
              ) : previewPdfUrl ? (
                <iframe src={previewPdfUrl} className="w-full h-full border-none" title="PDF Preview" />
              ) : (
                <div className="p-6 text-center space-y-3">
                  <p className="text-xs text-ptb-text-secondary">
                    Pré-visualização indisponível neste navegador. Clique abaixo para baixar o arquivo original.
                  </p>
                  <button
                    type="button"
                    onClick={() => api.triggerDownload(previewDoc, previewDoc.name)}
                    className="px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar PDF Original</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
