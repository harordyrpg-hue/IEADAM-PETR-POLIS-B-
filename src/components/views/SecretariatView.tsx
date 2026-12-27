import React from 'react';
import { Briefcase } from 'lucide-react';
import { AttendanceView } from './AttendanceView.js';

export const SecretariatView: React.FC = () => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex items-center gap-3 pb-4 border-b border-ptb-border">
        <div className="w-10 h-10 rounded-xl bg-ptb-gold-soft border border-ptb-gold-border text-ptb-gold-text flex items-center justify-center shrink-0">
          <Briefcase className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-ptb-text">Secretaria</h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Sistema de chamadas e ficha de membros.
          </p>
        </div>
      </div>

      <AttendanceView />
    </div>
  );
};
