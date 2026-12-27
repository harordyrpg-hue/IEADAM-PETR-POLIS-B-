import React, { useState, useEffect } from 'react';
import { ClipboardList, ClipboardEdit } from 'lucide-react';
import { MediaSurveyAdminView } from './MediaSurveyAdminView.js';
import { FutureProjectsSurveyAdminView } from './FutureProjectsSurveyAdminView.js';

export type SurveysSubTab = 'media' | 'future_projects';

interface SurveysAndProjectsViewProps {
  initialSubTab?: SurveysSubTab;
}

export const SurveysAndProjectsView: React.FC<SurveysAndProjectsViewProps> = ({
  initialSubTab = 'media',
}) => {
  const [subTab, setSubTab] = useState<SurveysSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-ptb-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ptb-gold-soft border border-ptb-gold-border text-ptb-gold-text flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-ptb-text">Pesquisas e Projetos</h1>
            <p className="text-xs text-ptb-text-secondary mt-0.5">
              Cada pesquisa e formulário fica organizado em sua própria seção separada.
            </p>
          </div>
        </div>

        <nav
          aria-label="Seções de Pesquisas e Projetos"
          className="flex flex-wrap items-center gap-1 p-1 bg-ptb-card border border-ptb-border rounded-xl"
        >
          <button
            type="button"
            onClick={() => setSubTab('media')}
            className={`inline-flex items-center gap-2 px-4 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'media'
                ? 'bg-ptb-gold text-ptb-on-gold font-bold'
                : 'text-ptb-text-mid hover:text-ptb-text hover:bg-ptb-surface'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Pesquisa de Mídia</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('future_projects')}
            className={`inline-flex items-center gap-2 px-4 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              subTab === 'future_projects'
                ? 'bg-ptb-gold text-ptb-on-gold font-bold'
                : 'text-ptb-text-mid hover:text-ptb-text hover:bg-ptb-surface'
            }`}
          >
            <ClipboardEdit className="w-3.5 h-3.5" />
            <span>Projetos Futuros (Louvor)</span>
          </button>
        </nav>
      </div>

      {subTab === 'media' ? (
        <section aria-label="Pesquisa de Mídia">
          <MediaSurveyAdminView />
        </section>
      ) : (
        <section aria-label="Pesquisas e Projetos Futuros">
          <FutureProjectsSurveyAdminView />
        </section>
      )}
    </div>
  );
};
