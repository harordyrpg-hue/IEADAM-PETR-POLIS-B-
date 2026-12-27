import React, { useState, useEffect, useMemo } from 'react';
import {
  Folder as FolderIcon,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  List,
  ArrowUpDown,
  Download,
  Trash2,
  Edit2,
  ChevronRight,
  Home,
  Tag,
  Search,
  Upload,
  Archive,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { FileRecord, Folder } from '../../types.js';
import { FileCard } from '../files/FileCard.js';
import { FileListRow } from '../files/FileListRow.js';
import { BatchActionBar } from '../files/BatchActionBar.js';
import { api } from '../../services/api.js';

interface FilesManagerViewProps {
  isNewFolderOpen: boolean;
  setIsNewFolderOpen: (open: boolean) => void;
}

export const FilesManagerView: React.FC<FilesManagerViewProps> = ({
  isNewFolderOpen,
  setIsNewFolderOpen,
}) => {
  const {
    folders,
    upsertLocalFolder,
    patchLocalFolder,
    trashLocalFolderSubtree,
    activeFolderId,
    setActiveFolderId,
    viewMode,
    setViewMode,
    sortField,
    setSortField,
    sortOrder,
    setSortOrder,
    selectedFileIds,
    toggleSelectFile,
    selectAllFiles,
    clearFileSelection,
    searchQuery,
    openUpload,
    notify,
    allFiles,
    filesLoading,
    hasMoreFiles,
    loadingMoreFiles,
    loadMoreFiles,
    ensureMediaLoaded,
    requestConfirm,
  } = useApp();

  useEffect(() => {
    ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  const loading = filesLoading;

  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderColor, setNewFolderColor] = useState('#D97706');
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [editedFolderName, setEditedFolderName] = useState('');

  // Live Real-time files for current folder synchronized across all users
  const files = useMemo(() => {
    let list = allFiles.filter((f) => !f.inTrash);

    if (!activeFolderId || activeFolderId === 'root') {
      list = list.filter((f) => !f.folderId);
    } else {
      list = list.filter((f) => f.folderId === activeFolderId);
    }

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

    const isAsc = sortOrder === 'asc';
    return [...list].sort((a, b) => {
      if (sortField === 'name') return (isAsc ? 1 : -1) * a.name.localeCompare(b.name);
      if (sortField === 'size') return (isAsc ? 1 : -1) * (a.size - b.size);
      if (sortField === 'type') return (isAsc ? 1 : -1) * a.type.localeCompare(b.type);
      return (isAsc ? 1 : -1) * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    });
  }, [allFiles, activeFolderId, searchQuery, sortField, sortOrder]);

  const loadFiles = () => {};

  // Current folder and subfolders
  const currentFolder = useMemo(() => {
    return folders.find((f) => f.id === activeFolderId) || null;
  }, [folders, activeFolderId]);

  const subfolders = useMemo(() => {
    return folders.filter((f) => !f.inTrash && f.parentId === (activeFolderId || null));
  }, [folders, activeFolderId]);

  // Breadcrumbs path
  const breadcrumbs = useMemo(() => {
    const crumbs: { id: string | null; name: string }[] = [{ id: null, name: 'Meus arquivos' }];
    if (currentFolder) {
      if (currentFolder.parentId) {
        const parent = folders.find((f) => f.id === currentFolder.parentId);
        if (parent) {
          crumbs.push({ id: parent.id, name: parent.name });
        }
      }
      crumbs.push({ id: currentFolder.id, name: currentFolder.name });
    }
    return crumbs;
  }, [folders, currentFolder]);

  // Folder actions
  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;

    try {
      const created = await api.createFolder(newFolderName.trim(), activeFolderId, newFolderColor);
      upsertLocalFolder(created);
      notify(`Pasta "${newFolderName}" criada com sucesso!`, 'success');
      setNewFolderName('');
      setIsNewFolderOpen(false);
    } catch (err: any) {
      notify(err?.message ? `Erro ao criar pasta: ${err.message}` : 'Erro ao criar pasta', 'error');
    }
  };

  const handleUpdateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFolder || !editedFolderName.trim()) return;

    const nextName = editedFolderName.trim();
    try {
      await api.updateFolder(editingFolder.id, { name: nextName });
      patchLocalFolder(editingFolder.id, { name: nextName, updatedAt: new Date().toISOString() });
      notify('Pasta renomeada com sucesso!', 'success');
      setEditingFolder(null);
    } catch (err: any) {
      notify(err?.message ? `Erro ao renomear pasta: ${err.message}` : 'Erro ao renomear pasta', 'error');
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    const targetFolder = folders.find((f) => f.id === folderId);
    const folderName = targetFolder ? targetFolder.name : 'esta pasta';
    const confirmDelete = await requestConfirm({
      title: 'Mover pasta para Lixeira',
      message: `Deseja mover a pasta "${folderName}" para a Lixeira?\n\nEla ficará guardada na Lixeira e você poderá restaurá-la com todos os arquivos a qualquer momento.`,
      confirmLabel: 'Mover para Lixeira',
      danger: true,
    });
    if (!confirmDelete) return;

    try {
      await api.deleteFolder(folderId);
      trashLocalFolderSubtree(folderId, false);
      notify(`Pasta "${folderName}" movida para a Lixeira`, 'info');
      if (activeFolderId === folderId) {
        setActiveFolderId(null);
      }
    } catch {
      notify('Erro ao excluir pasta', 'error');
    }
  };

  const handleDownloadFolderZip = async (folderId: string) => {
    notify('Gerando arquivo ZIP da pasta...', 'info');
    const folder = folders.find((f) => f.id === folderId);
    if (folder) {
      await api.downloadFolderZip(folder);
    }
  };

  const handleSortToggle = (field: 'name' | 'size' | 'date' | 'type') => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* 1. Header Toolbar & Breadcrumbs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        {/* Breadcrumbs */}
        <div className="flex items-center gap-1.5 text-sm overflow-x-auto no-scrollbar py-0.5 max-w-full">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={crumb.id || 'root'}>
              {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-ptb-text-muted shrink-0" />}
              <button
                onClick={() => setActiveFolderId(crumb.id)}
                className={`flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  idx === breadcrumbs.length - 1
                    ? 'text-ptb-gold-text font-semibold'
                    : 'text-ptb-text-secondary hover:text-ptb-text-soft'
                }`}
              >
                {idx === 0 && <Home className="w-4 h-4 shrink-0" />}
                <span>{crumb.name}</span>
              </button>
            </React.Fragment>
          ))}
        </div>

        {/* View mode & Action buttons */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <button
            type="button"
            onClick={() => ensureMediaLoaded(true)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>

          <button
            onClick={() => setIsNewFolderOpen(true)}
            className="flex items-center gap-1.5 px-3 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-3.5 h-3.5 text-ptb-gold-text" />
            <span>Nova pasta</span>
          </button>

          <button
            onClick={() => openUpload(activeFolderId)}
            className="flex items-center gap-1.5 px-3.5 min-h-[38px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Enviar</span>
          </button>

          <div className="flex items-center bg-ptb-card border border-ptb-border rounded-xl p-0.5 ml-auto sm:ml-1">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-ptb-surface text-ptb-gold-text' : 'text-ptb-text-secondary hover:text-ptb-text-soft'
              }`}
              title="Visualização em Grade"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                viewMode === 'list' ? 'bg-ptb-surface text-ptb-gold-text' : 'text-ptb-text-secondary hover:text-ptb-text-soft'
              }`}
              title="Visualização em Lista"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. Subfolders Grid */}
      {subfolders.length > 0 && (
        <div className="space-y-2.5">
          <h2 className="text-xs font-semibold text-ptb-text-secondary">
            Pastas ({subfolders.length})
          </h2>
          <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {subfolders.map((folder) => {
              const folderFilesCount = allFiles.filter(
                (f) => !f.inTrash && f.folderId === folder.id
              ).length;

              return (
                <div
                  key={folder.id}
                  onClick={() => setActiveFolderId(folder.id)}
                  className="group relative p-3 rounded-xl bg-ptb-card border border-ptb-border hover:border-ptb-border-strong hover:bg-ptb-surface/60 cursor-pointer transition-all flex flex-col justify-between shadow-xs select-none"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${folder.color || '#D97706'}20`, color: folder.color || '#D97706' }}
                    >
                      <FolderIcon className="w-4 h-4 fill-current" />
                    </div>

                    {/* Folder quick actions - Always visible on mobile and desktop with clear touch targets */}
                    <div
                      className="flex items-center gap-1 opacity-90 sm:opacity-75 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadFolderZip(folder.id);
                        }}
                        title="Baixar pasta em ZIP"
                        className="p-1.5 text-ptb-text-secondary hover:text-ptb-gold-text bg-ptb-surface/70 hover:bg-ptb-surface border border-ptb-border-strong/50 rounded-lg transition-colors cursor-pointer touch-manipulation"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingFolder(folder);
                          setEditedFolderName(folder.name);
                        }}
                        title="Renomear pasta"
                        className="p-1.5 text-ptb-text-secondary hover:text-ptb-text bg-ptb-surface/70 hover:bg-ptb-surface border border-ptb-border-strong/50 rounded-lg transition-colors cursor-pointer touch-manipulation"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteFolder(folder.id);
                        }}
                        title="Excluir pasta"
                        className="p-1.5 text-ptb-text-secondary hover:text-red-800 dark:hover:text-red-400 bg-ptb-surface/70 hover:bg-ptb-surface border border-ptb-border-strong/50 rounded-lg transition-colors cursor-pointer touch-manipulation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="font-semibold text-ptb-text-soft text-xs truncate block group-hover:text-ptb-gold-text">
                      {folder.name}
                    </span>
                    <span className="text-[10px] text-ptb-text-secondary">
                      {folderFilesCount} {folderFilesCount === 1 ? 'arquivo' : 'arquivos'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Files Header & Sort Options */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-ptb-text-mid">
            Arquivos {files.length > 0 ? `(${files.length})` : ''}
          </span>
          {files.length > 0 && (
            <button
              onClick={() => {
                if (selectedFileIds.length === files.length) {
                  clearFileSelection();
                } else {
                  selectAllFiles(files.map((f) => f.id));
                }
              }}
              className="text-[11px] text-ptb-gold-text hover:underline ml-1.5 cursor-pointer"
            >
              {selectedFileIds.length === files.length ? 'Desmarcar todos' : 'Selecionar todos'}
            </button>
          )}
        </div>

        {/* Sort Controls */}
        <div className="flex items-center gap-1 sm:gap-2 text-xs text-ptb-text-secondary overflow-x-auto no-scrollbar py-0.5">
          <span className="hidden sm:inline">Ordenar:</span>
          <button
            onClick={() => handleSortToggle('name')}
            className={`px-2 py-1 rounded transition-colors ${sortField === 'name' ? 'bg-ptb-surface text-ptb-gold-text font-medium' : 'hover:text-ptb-text-soft'}`}
          >
            Nome
          </button>
          <button
            onClick={() => handleSortToggle('size')}
            className={`px-2 py-1 rounded transition-colors ${sortField === 'size' ? 'bg-ptb-surface text-ptb-gold-text font-medium' : 'hover:text-ptb-text-soft'}`}
          >
            Tamanho
          </button>
          <button
            onClick={() => handleSortToggle('date')}
            className={`px-2 py-1 rounded transition-colors ${sortField === 'date' ? 'bg-ptb-surface text-ptb-gold-text font-medium' : 'hover:text-ptb-text-soft'}`}
          >
            Data
          </button>
          <button
            onClick={() => handleSortToggle('type')}
            className={`px-2 py-1 rounded transition-colors ${sortField === 'type' ? 'bg-ptb-surface text-ptb-gold-text font-medium' : 'hover:text-ptb-text-soft'}`}
          >
            Tipo
          </button>
        </div>
      </div>

      {/* 4. Files Rendering (Grid or List) */}
      {loading ? (
        <div className="py-16 text-center text-ptb-text-muted text-xs">
          Carregando arquivos...
        </div>
      ) : files.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border">
          <FolderOpen className="w-12 h-12 text-ptb-text-muted mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-ptb-text-soft">Esta pasta está vazia</h3>
          <p className="text-xs text-ptb-text-secondary mt-1 max-w-sm mx-auto">
            Envie fotos, vídeos em 4K, artes gráficas ou documentos para armazená-los sem perda de qualidade.
          </p>
          <button
            onClick={() => openUpload(activeFolderId)}
            className="mt-4 px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-lg text-xs"
          >
            Enviar primeiro arquivo
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {files.map((file) => (
            <FileCard
              key={file.id}
              file={file}
              isSelected={selectedFileIds.includes(file.id)}
              onSelect={toggleSelectFile}
              onRefresh={loadFiles}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-ptb-border bg-ptb-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-ptb-border text-[11px] font-medium text-ptb-text-secondary bg-ptb-bg/50">
                  <th className="w-10 px-3 py-3 text-center"></th>
                  <th className="px-3 py-3">Nome</th>
                  <th className="px-3 py-3 hidden sm:table-cell">Categoria</th>
                  <th className="px-3 py-3 text-right">Tamanho</th>
                  <th className="px-3 py-3 hidden md:table-cell">Resolução / Duração</th>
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
                    onRefresh={loadFiles}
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

      {/* 5. Batch Action Bar */}
      <BatchActionBar onSuccess={loadFiles} />

      {/* New Folder Modal */}
      {isNewFolderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-ptb-card border border-ptb-border rounded-2xl p-5 shadow-2xl text-ptb-text text-xs">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <FolderPlus className="w-4 h-4 text-ptb-gold-text" />
              {activeFolderId ? `Nova Subpasta em "${currentFolder?.name}"` : 'Nova Pasta'}
            </h3>

            <form onSubmit={handleCreateFolder} className="space-y-3">
              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">Nome da pasta:</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Ex: Culto de Domingo, Conferência 2026..."
                  className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
                />
              </div>

              <div>
                <label className="block text-ptb-text-mid font-medium mb-1.5">Cor da etiqueta:</label>
                <div className="flex items-center gap-2">
                  {['#D97706', '#2563EB', '#059669', '#DC2626', '#7C3AED', '#EC4899'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewFolderColor(c)}
                      className={`w-6 h-6 rounded-full transition-transform ${newFolderColor === c ? 'scale-125 ring-2 ring-white' : ''}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-ptb-border">
                <button
                  type="button"
                  onClick={() => setIsNewFolderOpen(false)}
                  className="px-3 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-semibold rounded-lg shadow-sm"
                >
                  Criar Pasta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rename Folder Modal */}
      {editingFolder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-sm bg-ptb-card border border-ptb-border rounded-2xl p-5 shadow-2xl text-ptb-text text-xs">
            <h3 className="text-sm font-semibold mb-3">Renomear pasta</h3>

            <form onSubmit={handleUpdateFolder} className="space-y-3">
              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">Novo nome:</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={editedFolderName}
                  onChange={(e) => setEditedFolderName(e.target.value)}
                  className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-ptb-border">
                <button
                  type="button"
                  onClick={() => setEditingFolder(null)}
                  className="px-3 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-semibold rounded-lg shadow-sm"
                >
                  Salvar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
