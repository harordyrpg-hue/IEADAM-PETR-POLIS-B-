import React, { useEffect, useMemo } from 'react';
import { RefreshCw, Star } from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { FileRecord } from '../../types.js';
import { FileCard } from '../files/FileCard.js';
import { FileListRow } from '../files/FileListRow.js';
import { api } from '../../services/api.js';

export const FavoritesView: React.FC = () => {
  const {
    viewMode,
    selectedFileIds,
    toggleSelectFile,
    searchQuery,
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
  const loadFavorites = () => {};

  const files = useMemo(() => {
    let list = allFiles.filter((f) => !f.inTrash && f.isFavorite);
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

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Favoritos
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Mídias e documentos marcados para acesso rápido ({files.length} arquivos).
          </p>
        </div>

        <button
          type="button"
          onClick={() => ensureMediaLoaded(true)}
          disabled={loading}
          className="flex items-center justify-center gap-1.5 px-3 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border-strong text-ptb-text-soft rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Atualizar</span>
        </button>
      </div>

      {loading ? (
        <div className="py-16 text-center text-ptb-text-muted text-xs">Carregando favoritos...</div>
      ) : files.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border text-ptb-text-secondary text-xs">
          Nenhum arquivo favoritado ainda. Clique na estrela de qualquer arquivo para adicioná-lo aqui.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              isSelected={selectedFileIds.includes(file.id)}
              onSelect={toggleSelectFile}
              onRefresh={loadFavorites}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-ptb-border bg-ptb-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-ptb-border text-[11px] font-medium text-ptb-text-secondary bg-ptb-bg/50">
                  <th className="w-10 px-3 py-3 text-center"></th>
                  <th className="px-3 py-3">Nome</th>
                  <th className="px-3 py-3 hidden sm:table-cell">Categoria</th>
                  <th className="px-3 py-3 text-right">Tamanho</th>
                  <th className="px-3 py-3 hidden md:table-cell">Resolução</th>
                  <th className="px-3 py-3 hidden lg:table-cell">Responsável</th>
                  <th className="px-3 py-3 hidden md:table-cell">Data</th>
                  <th className="px-3 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {files.map((file) => (
                  <FileListRow
                    key={file.id}
                    file={file}
                    isSelected={selectedFileIds.includes(file.id)}
                    onSelect={toggleSelectFile}
                    onRefresh={loadFavorites}
                  />
                ))}
              </tbody>
            </table>
          </div>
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
    </div>
  );
};
