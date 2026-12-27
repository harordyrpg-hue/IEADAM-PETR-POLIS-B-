import React, { useState, useEffect } from 'react';
import {
  FolderOpen,
  Image as ImageIcon,
  Film,
  Palette,
  Music,
  FileText,
  Upload,
  FolderPlus,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { FilesManagerView } from './FilesManagerView.js';
import { PhotosView } from './PhotosView.js';
import { VideosView } from './VideosView.js';
import { ArtsView } from './ArtsView.js';
import { AudiosView } from './AudiosView.js';
import { DocumentsView } from './DocumentsView.js';

export type CentralFilesSection =
  | 'all'
  | 'photos'
  | 'videos'
  | 'arts'
  | 'audios'
  | 'documents';

interface CentralFilesViewProps {
  initialSection?: CentralFilesSection;
  isNewFolderOpen: boolean;
  setIsNewFolderOpen: (open: boolean) => void;
}

export const CentralFilesView: React.FC<CentralFilesViewProps> = ({
  initialSection = 'all',
  isNewFolderOpen,
  setIsNewFolderOpen,
}) => {
  const { storageStats, openUpload } = useApp();
  const [section, setSection] = useState<CentralFilesSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const sections: {
    id: CentralFilesSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    {
      id: 'all',
      label: 'Todos os Arquivos',
      icon: FolderOpen,
      count: storageStats?.counts.totalFiles,
    },
    {
      id: 'photos',
      label: 'Fotos',
      icon: ImageIcon,
      count: storageStats?.breakdown.photos.count,
    },
    {
      id: 'videos',
      label: 'Vídeos',
      icon: Film,
      count: storageStats?.breakdown.videos.count,
    },
    {
      id: 'arts',
      label: 'Artes Gráficas',
      icon: Palette,
      count: storageStats?.breakdown.arts.count,
    },
    {
      id: 'audios',
      label: 'Áudios & Louvor',
      icon: Music,
      count: storageStats?.breakdown.audios.count,
    },
    {
      id: 'documents',
      label: 'Documentos',
      icon: FileText,
      count: storageStats?.breakdown.documents.count,
    },
  ];

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-col gap-3 pb-4 border-b border-ptb-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-ptb-gold-soft border border-ptb-gold-border text-ptb-gold-text flex items-center justify-center shrink-0">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-ptb-text">Central de Arquivos</h1>
              <p className="text-xs text-ptb-text-secondary mt-0.5">
                Arquivos, fotos, vídeos, artes gráficas, áudios &amp; louvor e documentos em um só lugar.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openUpload()}
              className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 ptb-btn-gold font-bold rounded-xl text-xs transition-colors active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Enviar arquivos</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSection('all');
                setIsNewFolderOpen(true);
              }}
              className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border text-ptb-text font-semibold rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4 text-ptb-gold-text" />
              <span>Nova Pasta</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('photos')}
              className="min-h-[40px] flex items-center gap-1.5 px-3.5 py-2 ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border text-ptb-text font-semibold rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <ImageIcon className="w-4 h-4 text-ptb-gold-text" />
              <span>Ver Fotos</span>
            </button>
          </div>
        </div>

        <nav
          aria-label="Categorias da Central de Arquivos"
          className="flex flex-wrap items-center gap-1 p-1 bg-ptb-card border border-ptb-border rounded-xl w-fit max-w-full"
        >
          {sections.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-ptb-gold text-ptb-on-gold font-bold'
                    : 'text-ptb-text-mid hover:text-ptb-text hover:bg-ptb-surface'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                      isActive ? 'bg-ptb-bg/15 text-ptb-on-gold' : 'bg-ptb-surface text-ptb-text-secondary'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {section === 'all' && (
        <FilesManagerView
          isNewFolderOpen={isNewFolderOpen}
          setIsNewFolderOpen={setIsNewFolderOpen}
        />
      )}
      {section === 'photos' && <PhotosView />}
      {section === 'videos' && <VideosView />}
      {section === 'arts' && <ArtsView />}
      {section === 'audios' && <AudiosView />}
      {section === 'documents' && <DocumentsView />}
    </div>
  );
};
