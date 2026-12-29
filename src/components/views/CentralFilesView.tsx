import React, { useEffect, useState } from 'react';
import {
  Archive,
  Clock,
  Film,
  FileText,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Music,
  Palette,
  Share2,
  Star,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { FilesManagerView } from './FilesManagerView.js';
import { PhotosView } from './PhotosView.js';
import { VideosView } from './VideosView.js';
import { ArtsView } from './ArtsView.js';
import { AudiosView } from './AudiosView.js';
import { DocumentsView } from './DocumentsView.js';
import { RecentsView } from './RecentsView.js';
import { FavoritesView } from './FavoritesView.js';
import { SharesView } from './SharesView.js';
import { TrashView } from './TrashView.js';
import { MediaDriveView, MediaDriveSection } from './MediaDriveView.js';
import { HubHeader } from '../ui/HubMenuRow.js';

export type CentralFilesSection =
  | 'drive'
  | 'all'
  | 'photos'
  | 'videos'
  | 'arts'
  | 'audios'
  | 'documents'
  | 'recents'
  | 'favorites'
  | 'shares'
  | 'trash';

interface CentralFilesViewProps {
  initialSection?: CentralFilesSection;
  isNewFolderOpen: boolean;
  setIsNewFolderOpen: (open: boolean) => void;
}

export const CentralFilesView: React.FC<CentralFilesViewProps> = ({
  initialSection = 'drive',
  isNewFolderOpen,
  setIsNewFolderOpen,
}) => {
  const { storageStats, driveInitialSection, driveInitialId, clearDriveTarget } = useApp();
  const [section, setSection] = useState<CentralFilesSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  if (section === 'drive') {
    return (
      <MediaDriveViewWithDeepLink
        initialSection={driveInitialSection}
        initialDriveId={driveInitialId}
        onClearDeepLink={clearDriveTarget}
        onOpenLegacyFiles={() => setSection('all')}
      />
    );
  }

  const legacySections: {
    id: Exclude<CentralFilesSection, 'drive'>;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    {
      id: 'all',
      label: 'Todos',
      icon: FolderOpen,
      count: storageStats?.counts.totalFiles,
    },
    {
      id: 'recents',
      label: 'Recentes',
      icon: Clock,
    },
    {
      id: 'favorites',
      label: 'Favoritos',
      icon: Star,
    },
    {
      id: 'shares',
      label: 'Compartilhados',
      icon: Share2,
      count: storageStats?.counts.totalShares,
    },
    {
      id: 'trash',
      label: 'Lixeira',
      icon: Trash2,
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
      label: 'Artes',
      icon: Palette,
      count: storageStats?.breakdown.arts.count,
    },
    {
      id: 'audios',
      label: 'Áudios',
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
        <HubHeader
          title="Arquivos antigos"
          backLabel="Voltar para Drive da Mídia"
          onBack={() => setSection('drive')}
          rightSlot={
            <button
              type="button"
              onClick={() => {
                setSection('all');
                setIsNewFolderOpen(true);
              }}
              className="min-h-[38px] flex items-center gap-1.5 px-3.5 py-2 ptb-card hover:bg-ptb-surface hover:border-ptb-gold-border text-ptb-text font-semibold rounded-xl text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4 text-ptb-gold-text" />
              <span>Nova pasta</span>
            </button>
          }
        />

        <div className="flex items-center gap-2 text-xs text-ptb-text-secondary">
          <Archive className="w-3.5 h-3.5 text-ptb-gold-text shrink-0" />
          <span>
            Acervo enviado anteriormente (somente consulta, organização e download).
          </span>
        </div>

        <nav
          aria-label="Categorias de Arquivos antigos"
          className="flex flex-wrap items-center gap-1 p-1 bg-ptb-card border border-ptb-border rounded-xl w-fit max-w-full"
        >
          {legacySections.map((item) => {
            const Icon = item.icon;
            const isActive = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-2 px-3 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
                      isActive
                        ? 'bg-ptb-bg/15 text-ptb-on-gold'
                        : 'bg-ptb-surface text-ptb-text-secondary'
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
      {section === 'recents' && <RecentsView />}
      {section === 'favorites' && <FavoritesView />}
      {section === 'shares' && <SharesView />}
      {section === 'trash' && <TrashView />}
      {section === 'photos' && <PhotosView />}
      {section === 'videos' && <VideosView />}
      {section === 'arts' && <ArtsView />}
      {section === 'audios' && <AudiosView />}
      {section === 'documents' && <DocumentsView />}
    </div>
  );
};

interface DeepLinkBridgeProps {
  initialSection: MediaDriveSection;
  initialDriveId: string | null;
  onClearDeepLink: () => void;
  onOpenLegacyFiles: () => void;
}

const MediaDriveViewWithDeepLink: React.FC<DeepLinkBridgeProps> = ({
  initialSection,
  initialDriveId,
  onClearDeepLink,
  onOpenLegacyFiles,
}) => {
  return (
    <MediaDriveView
      initialSection={initialSection}
      initialDriveId={initialDriveId}
      onConsumeDeepLink={onClearDeepLink}
      onOpenLegacyFiles={onOpenLegacyFiles}
    />
  );
};
