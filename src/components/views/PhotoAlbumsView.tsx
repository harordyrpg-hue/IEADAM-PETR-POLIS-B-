import React from 'react';
import { Palette, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { ConfraPhotoAdminPanel } from './ConfraPhotoAdminPanel.js';

export const PhotoAlbumsView: React.FC = () => {
  const { user, setActiveTab } = useApp();
  const canUseStudio = user?.role === 'super_admin' || user?.canCreateAlbums !== false;

  return (
    <div className="animate-in fade-in duration-200 space-y-4">
      {canUseStudio && (
        <button
          type="button"
          onClick={() => setActiveTab('album_studio')}
          className="w-full ptb-card p-3.5 sm:px-4 flex items-center justify-between gap-3 hover:bg-ptb-surface transition-colors text-left cursor-pointer border border-[#f5b50a]/45"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl ptb-icon-gold flex items-center justify-center shrink-0">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-ptb-text">Estúdio de Álbuns</div>
              <div className="text-xs text-ptb-text-secondary truncate">
                Monte álbuns com modelos, cores, fontes e pastas do drive
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f5b50a] text-[#191b20] text-xs font-bold shrink-0 whitespace-nowrap">
            <span>Abrir Estúdio</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </button>
      )}
      <ConfraPhotoAdminPanel />
    </div>
  );
};

