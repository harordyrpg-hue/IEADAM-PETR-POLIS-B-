import React, { useEffect, useState } from 'react';
import { ClipboardEdit, ClipboardList } from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { api } from '../../services/api.js';
import {
  FutureSurveyFormStatus,
  FutureSurveyResponse,
  MediaSurveyFormStatus,
  MediaSurveyResponse,
} from '../../types.js';
import { HubHeader, HubMenuRow } from '../ui/HubMenuRow.js';
import { getDefaultTabForUser } from '../../utils/accessControl.js';
import { MediaSurveyAdminView } from './MediaSurveyAdminView.js';
import { FutureProjectsSurveyAdminView } from './FutureProjectsSurveyAdminView.js';

export type SurveysSubTab = 'hub' | 'media' | 'future_projects';

interface SurveysAndProjectsViewProps {
  initialSubTab?: 'media' | 'future_projects';
}

const SHORT_STATUS_LABELS: Record<MediaSurveyFormStatus | FutureSurveyFormStatus, string> = {
  aberto: 'Aberta',
  pausado: 'Pausada',
  encerrado: 'Encerrada',
};

export const SurveysAndProjectsView: React.FC<SurveysAndProjectsViewProps> = ({
  initialSubTab = 'media',
}) => {
  const { user, setActiveTab } = useApp();
  const [subTab, setSubTab] = useState<SurveysSubTab>(
    initialSubTab === 'future_projects' ? 'future_projects' : 'hub'
  );

  const [mediaStatus, setMediaStatus] = useState<MediaSurveyFormStatus>('aberto');
  const [mediaResponses, setMediaResponses] = useState<MediaSurveyResponse[]>([]);
  const [futureStatus, setFutureStatus] = useState<FutureSurveyFormStatus>('aberto');
  const [futureResponses, setFutureResponses] = useState<FutureSurveyResponse[]>([]);

  useEffect(() => {
    setSubTab(initialSubTab === 'future_projects' ? 'future_projects' : 'hub');
  }, [initialSubTab]);

  useEffect(() => {
    const unsubMediaSettings = api.subscribeMediaSurveySettings((s) => {
      setMediaStatus(s.status);
    });
    const unsubMediaResponses = api.subscribeMediaSurveyResponses((list) => {
      setMediaResponses(list);
    });
    const unsubFutureSettings = api.subscribeFutureSurveySettings((s) => {
      setFutureStatus(s.status);
    });
    const unsubFutureResponses = api.subscribeFutureSurveyResponses((list) => {
      setFutureResponses(list);
    });

    return () => {
      unsubMediaSettings();
      unsubMediaResponses();
      unsubFutureSettings();
      unsubFutureResponses();
    };
  }, []);

  if (subTab === 'media') {
    return <MediaSurveyAdminView onBackToHub={() => setSubTab('hub')} />;
  }

  if (subTab === 'future_projects') {
    return <FutureProjectsSurveyAdminView onBackToHub={() => setSubTab('hub')} />;
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-20 animate-in fade-in duration-200">
      <HubHeader
        title="Pesquisas"
        backLabel="Voltar para o início"
        onBack={() => setActiveTab(getDefaultTabForUser(user))}
      />

      <div className="space-y-2.5">
        <HubMenuRow
          icon={ClipboardList}
          title="Pesquisa de Mídia"
          description={`${SHORT_STATUS_LABELS[mediaStatus]} · ${mediaResponses.length} resposta${
            mediaResponses.length === 1 ? '' : 's'
          }`}
          onClick={() => setSubTab('media')}
        />

        <HubMenuRow
          icon={ClipboardEdit}
          title="Projetos Futuros"
          description={`Louvor · ${SHORT_STATUS_LABELS[futureStatus]} · ${
            futureResponses.length
          } resposta${futureResponses.length === 1 ? '' : 's'}`}
          onClick={() => setSubTab('future_projects')}
        />
      </div>
    </div>
  );
};
