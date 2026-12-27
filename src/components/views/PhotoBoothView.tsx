import React from 'react';
import { Camera } from 'lucide-react';
import { NatalPhotoAdminPanel } from './NatalPhotoAdminPanel.js';

export const PhotoBoothView: React.FC = () => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex items-center gap-3 pb-4 border-b border-ptb-border">
        <div className="w-10 h-10 rounded-xl bg-ptb-gold-soft border border-ptb-gold-border text-ptb-gold-text flex items-center justify-center shrink-0">
          <Camera className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-ptb-text">Cabine de Fotos</h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Gerencie a cabine de fotos de Natal.
          </p>
        </div>
      </div>

      <NatalPhotoAdminPanel />
    </div>
  );
};
