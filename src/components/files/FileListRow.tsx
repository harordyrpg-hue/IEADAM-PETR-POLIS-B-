import React from 'react';
import {
  Image as ImageIcon,
  Film,
  Music,
  FileText,
  Palette,
  Archive,
  Download,
  Share2,
  Star,
  Trash2,
  Info,
  Check,
} from 'lucide-react';
import { FileRecord } from '../../types.js';
import { formatBytes, formatDate, getMediaCategoryLabel } from '../../utils/formatters.js';
import { useApp } from '../../context/AppContext.js';
import { api } from '../../services/api.js';

interface FileListRowProps {
  file: FileRecord;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onRefresh?: () => void;
}

export const FileListRow: React.FC<FileListRowProps> = ({
  file,
  isSelected,
  onSelect,
  onRefresh,
}) => {
  const {
    setDetailFile,
    setLightboxFile,
    setVideoPlayerFile,
    setAudioPlayerFile,
    setShareTarget,
    patchLocalFile,
    notify,
  } = useApp();

  const handleOpen = () => {
    if (file.type === 'photo') {
      setLightboxFile(file);
    } else if (file.type === 'video') {
      setVideoPlayerFile(file);
    } else if (file.type === 'audio') {
      setAudioPlayerFile(file);
    } else {
      setDetailFile(file);
    }
  };

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    api.triggerDownload(file.downloadUrl, file.name);
    notify(`Iniciando download do original: ${file.name}`, 'info');
  };

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShareTarget({ type: 'file', id: file.id, name: file.name });
  };

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextFav = !file.isFavorite;
    try {
      await api.updateFile(file.id, { isFavorite: nextFav });
      patchLocalFile(file.id, { isFavorite: nextFav, updatedAt: new Date().toISOString() });
      if (onRefresh) onRefresh();
    } catch {
      notify('Erro ao atualizar favorito', 'error');
    }
  };

  const handleTrash = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.trashFile(file.id);
      const now = new Date().toISOString();
      patchLocalFile(file.id, { inTrash: true, trashedAt: now, updatedAt: now });
      notify('Arquivo movido para a Lixeira', 'info');
      if (onRefresh) onRefresh();
    } catch {
      notify('Erro ao mover para a lixeira', 'error');
    }
  };

  const getIcon = () => {
    switch (file.type) {
      case 'photo':
        return <ImageIcon className="w-4 h-4 text-ptb-gold-text" />;
      case 'video':
        return <Film className="w-4 h-4 text-blue-700 dark:text-blue-400" />;
      case 'art':
        return <Palette className="w-4 h-4 text-purple-700 dark:text-purple-400" />;
      case 'audio':
        return <Music className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />;
      case 'document':
        return <FileText className="w-4 h-4 text-red-700 dark:text-red-400" />;
      default:
        return <Archive className="w-4 h-4 text-ptb-text-secondary" />;
    }
  };

  return (
    <tr
      onClick={handleOpen}
      className={`group border-b border-ptb-border/80 hover:bg-ptb-surface/50 cursor-pointer transition-colors text-xs ${
        isSelected ? 'bg-ptb-gold-soft' : ''
      }`}
    >
      {/* Checkbox */}
      <td className="w-10 px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={() => onSelect(file.id)}
          className={`w-4 h-4 rounded flex items-center justify-center transition-all ${
            isSelected
              ? 'bg-ptb-gold text-ptb-on-gold'
              : 'border border-ptb-border-strong group-hover:border-neutral-400'
          }`}
        >
          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
        </button>
      </td>

      {/* Name and Type */}
      <td className="px-3 py-2.5 min-w-[220px]">
        <div className="flex items-center gap-2.5">
          <div className="shrink-0">{getIcon()}</div>
          <span className="font-medium text-ptb-text-soft truncate group-hover:text-ptb-gold-text">
            {file.name}
          </span>
          {file.isFavorite && (
            <Star className="w-3 h-3 fill-amber-400 text-ptb-gold-text shrink-0" />
          )}
        </div>
      </td>

      {/* Media Type */}
      <td className="px-3 py-2.5 text-ptb-text-secondary hidden sm:table-cell whitespace-nowrap">
        {getMediaCategoryLabel(file.type)}
      </td>

      {/* Size (Tabular Figures) */}
      <td className="px-3 py-2.5 text-right font-mono-numbers text-ptb-text-mid whitespace-nowrap">
        {formatBytes(file.size)}
      </td>

      {/* Resolution or Duration */}
      <td className="px-3 py-2.5 text-ptb-text-secondary font-mono-numbers hidden md:table-cell whitespace-nowrap">
        {file.resolution || file.duration || '—'}
      </td>

      {/* Uploader */}
      <td className="px-3 py-2.5 text-ptb-text-secondary hidden lg:table-cell truncate max-w-[120px]">
        {file.userName}
      </td>

      {/* Date */}
      <td className="px-3 py-2.5 text-ptb-text-secondary font-mono-numbers hidden md:table-cell whitespace-nowrap">
        {formatDate(file.createdAt)}
      </td>

      {/* Row Actions */}
      <td className="px-3 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end gap-1 opacity-80 group-hover:opacity-100">
          <button
            onClick={handleDownload}
            title="Baixar original"
            className="p-1 text-ptb-text-secondary hover:text-ptb-gold-text hover:bg-ptb-surface rounded transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleShare}
            title="Compartilhar"
            className="p-1 text-ptb-text-secondary hover:text-ptb-text-soft hover:bg-ptb-surface rounded transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleToggleFavorite}
            title="Favoritar"
            className="p-1 text-ptb-text-secondary hover:text-ptb-gold-text hover:bg-ptb-surface rounded transition-colors"
          >
            <Star className={`w-3.5 h-3.5 ${file.isFavorite ? 'fill-amber-400 text-ptb-gold-text' : ''}`} />
          </button>
          <button
            onClick={handleTrash}
            title="Mover para lixeira"
            className="p-1 text-ptb-text-secondary hover:text-red-800 dark:hover:text-red-400 hover:bg-ptb-surface rounded transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
};
