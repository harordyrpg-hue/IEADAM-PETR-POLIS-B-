import React, { Suspense, lazy, useState, useEffect } from 'react';
import { AppProvider, useApp } from '../../context/AppContext.js';
import { Header } from './Header.js';
import { Sidebar } from './Sidebar.js';
import { ScreenTransmissionWidget } from './ScreenTransmissionWidget.js';
import { LoginView } from '../auth/LoginView.js';
import { isSecretariaRole, sanitizeTabForUser } from '../../utils/accessControl.js';
import {
  X,
  CheckCircle2,
  AlertCircle,
  Info,
  AlertTriangle,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  RefreshCw,
  LogOut,
} from 'lucide-react';

const UploadModal = lazy(() =>
  import('../upload/UploadModal.js').then((m) => ({ default: m.UploadModal }))
);
const FileDetailModal = lazy(() =>
  import('../files/FileDetailModal.js').then((m) => ({ default: m.FileDetailModal }))
);
const PhotoLightbox = lazy(() =>
  import('../files/PhotoLightbox.js').then((m) => ({ default: m.PhotoLightbox }))
);
const VideoPlayerModal = lazy(() =>
  import('../files/VideoPlayerModal.js').then((m) => ({ default: m.VideoPlayerModal }))
);
const AudioPlayerModal = lazy(() =>
  import('../files/AudioPlayerModal.js').then((m) => ({ default: m.AudioPlayerModal }))
);
const ShareModal = lazy(() =>
  import('../files/ShareModal.js').then((m) => ({ default: m.ShareModal }))
);
const DashboardView = lazy(() =>
  import('../views/DashboardView.js').then((m) => ({ default: m.DashboardView }))
);
const CentralFilesView = lazy(() =>
  import('../views/CentralFilesView.js').then((m) => ({ default: m.CentralFilesView }))
);
const PhotoAlbumsView = lazy(() =>
  import('../views/PhotoAlbumsView.js').then((m) => ({ default: m.PhotoAlbumsView }))
);
const AlbumStudioView = lazy(() =>
  import('../studio/AlbumStudioView.js').then((m) => ({ default: m.AlbumStudioView }))
);
const PhotoBoothView = lazy(() =>
  import('../views/PhotoBoothView.js').then((m) => ({ default: m.PhotoBoothView }))
);
const BibleBingoAdminView = lazy(() =>
  import('../views/BibleBingoAdminView.js').then((m) => ({ default: m.BibleBingoAdminView }))
);
const StoreView = lazy(() =>
  import('../views/StoreView.js').then((m) => ({ default: m.StoreView }))
);
const EventsView = lazy(() =>
  import('../views/EventsView.js').then((m) => ({ default: m.EventsView }))
);
const ScheduleView = lazy(() =>
  import('../views/ScheduleView.js').then((m) => ({ default: m.ScheduleView }))
);
const RecentsView = lazy(() =>
  import('../views/RecentsView.js').then((m) => ({ default: m.RecentsView }))
);
const FavoritesView = lazy(() =>
  import('../views/FavoritesView.js').then((m) => ({ default: m.FavoritesView }))
);
const SharesView = lazy(() =>
  import('../views/SharesView.js').then((m) => ({ default: m.SharesView }))
);
const TrashView = lazy(() =>
  import('../views/TrashView.js').then((m) => ({ default: m.TrashView }))
);
const UsersView = lazy(() =>
  import('../views/UsersView.js').then((m) => ({ default: m.UsersView }))
);
const AdminView = lazy(() =>
  import('../views/AdminView.js').then((m) => ({ default: m.AdminView }))
);
const HistoryView = lazy(() =>
  import('../views/HistoryView.js').then((m) => ({ default: m.HistoryView }))
);
const SettingsView = lazy(() =>
  import('../views/SettingsView.js').then((m) => ({ default: m.SettingsView }))
);
const SharedResourceView = lazy(() =>
  import('../views/SharedResourceView.js').then((m) => ({ default: m.SharedResourceView }))
);
const ChurchAdminView = lazy(() =>
  import('../views/ChurchAdminView.js').then((m) => ({ default: m.ChurchAdminView }))
);
const StorageView = lazy(() =>
  import('../views/StorageView.js').then((m) => ({ default: m.StorageView }))
);
const TransmissionView = lazy(() =>
  import('../views/TransmissionView.js').then((m) => ({ default: m.TransmissionView }))
);
const ProfileView = lazy(() =>
  import('../views/ProfileView.js').then((m) => ({ default: m.ProfileView }))
);
const PublicEventsAdminView = lazy(() =>
  import('../views/PublicEventsAdminView.js').then((m) => ({ default: m.PublicEventsAdminView }))
);
const SecretariatView = lazy(() =>
  import('../views/SecretariatView.js').then((m) => ({ default: m.SecretariatView }))
);
const FinancialView = lazy(() =>
  import('../views/FinancialView.js').then((m) => ({ default: m.FinancialView }))
);
const SurveysAndProjectsView = lazy(() =>
  import('../views/SurveysAndProjectsView.js').then((m) => ({ default: m.SurveysAndProjectsView }))
);
const PublicEventRegistrationPage = lazy(() =>
  import('../public/PublicEventRegistrationPage.js').then((m) => ({
    default: m.PublicEventRegistrationPage,
  }))
);

const ViewLoadingFallback: React.FC = () => (
  <div className="min-h-[240px] flex flex-col items-center justify-center p-6 text-ptb-text-secondary">
    <div className="w-10 h-10 rounded-xl ptb-icon-gold font-bold text-sm tracking-wider animate-pulse flex items-center justify-center mb-2">
      PTB
    </div>
    <p className="text-xs">Carregando...</p>
  </div>
);

const MainLayout: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    toasts,
    dismissToast,
    confirmDialog,
    resolveConfirm,
    user,
    authLoading,
    canAccessFinances,
  } = useApp();

  useEffect(() => {
    if (!confirmDialog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        resolveConfirm(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmDialog, resolveConfirm]);

  const [isNewFolderOpen, setIsNewFolderOpen] = useState(false);
  const [scheduleInitialSubTab, setScheduleInitialSubTab] = useState<'menu' | 'my_schedule'>('menu');
  const [sharedToken, setSharedToken] = useState<string | null>(null);
  const [publicEventId, setPublicEventId] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab !== 'schedule' && scheduleInitialSubTab !== 'menu') {
      setScheduleInitialSubTab('menu');
    }
  }, [activeTab, scheduleInitialSubTab]);

  // Check URL hash and query params for public registration and shared resource links
  useEffect(() => {
    const handleRouteCheck = () => {
      const searchParams = new URLSearchParams(window.location.search);
      const queryInscricao = searchParams.get('inscricao') || searchParams.get('evento');
      if (queryInscricao) {
        setPublicEventId(queryInscricao);
        return;
      }

      const hash = window.location.hash;
      if (hash.startsWith('#inscricao=') || hash.startsWith('#evento=')) {
        const hashId = hash.replace(/#(inscricao|evento)=/, '');
        setPublicEventId(hashId);
        return;
      }
      setPublicEventId(null);

      if (hash.startsWith('#share=')) {
        const token = hash.replace('#share=', '');
        setSharedToken(token);
      } else {
        setSharedToken(null);
      }
    };

    handleRouteCheck();
    window.addEventListener('hashchange', handleRouteCheck);
    window.addEventListener('popstate', handleRouteCheck);
    return () => {
      window.removeEventListener('hashchange', handleRouteCheck);
      window.removeEventListener('popstate', handleRouteCheck);
    };
  }, []);

  if (publicEventId) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicEventRegistrationPage
          eventId={publicEventId}
          onExit={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete('inscricao');
            url.searchParams.delete('evento');
            url.hash = '';
            window.history.replaceState({}, '', url.pathname);
            setPublicEventId(null);
          }}
        />
      </Suspense>
    );
  }

  if (sharedToken) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <SharedResourceView
          token={sharedToken}
          onExit={() => {
            window.location.hash = '';
            setSharedToken(null);
          }}
        />
      </Suspense>
    );
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-ptb-bg flex flex-col items-center justify-center p-4 text-ptb-text">
        <div className="flex flex-col items-center gap-3">
          <div className="flex items-center justify-center w-12 h-12 rounded-xl ptb-icon-gold font-bold text-lg tracking-wider animate-pulse">
            PTB
          </div>
          <h2 className="text-base font-semibold text-ptb-text">PT-B Mídia</h2>
          <p className="text-xs text-ptb-text-secondary">Conectando ao servidor PT-B Mídia...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const isSecretaria = isSecretariaRole(user?.role);

  const renderActiveView = () => {
    const safeTab = sanitizeTabForUser(activeTab, user);
    switch (safeTab) {
      case 'dashboard':
        return (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
            onOpenMySchedule={() => {
              setScheduleInitialSubTab('my_schedule');
              setActiveTab('schedule');
            }}
          />
        );
      case 'files':
        return (
          <CentralFilesView
            initialSection="drive"
            isNewFolderOpen={isNewFolderOpen}
            setIsNewFolderOpen={setIsNewFolderOpen}
          />
        );
      case 'photos':
      case 'videos':
      case 'arts':
      case 'audios':
      case 'documents':
        return (
          <CentralFilesView
            initialSection={safeTab}
            isNewFolderOpen={isNewFolderOpen}
            setIsNewFolderOpen={setIsNewFolderOpen}
          />
        );
      case 'albums':
        return <PhotoAlbumsView />;
      case 'album_studio':
        return <AlbumStudioView />;
      case 'photo_booth':
        return <PhotoBoothView />;
      case 'bingo':
        return <BibleBingoAdminView />;
      case 'store':
        return <StoreView />;
      case 'events':
        return <EventsView />;
      case 'schedule':
        return <ScheduleView initialSubTab={scheduleInitialSubTab} />;
      case 'recents':
        return <RecentsView />;
      case 'favorites':
        return <FavoritesView />;
      case 'shares':
        return <SharesView />;
      case 'trash':
        return <TrashView />;
      case 'users':
        return user?.role === 'super_admin' ? (
          <UsersView />
        ) : (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
          />
        );
      case 'admin':
        return user?.role === 'super_admin' ? (
          <AdminView />
        ) : (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
          />
        );
      case 'history':
        return user?.role === 'super_admin' ? (
          <HistoryView />
        ) : (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
          />
        );
      case 'settings':
        return user?.role === 'super_admin' ? (
          <SettingsView />
        ) : (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
          />
        );
      case 'church':
        return user?.role === 'super_admin' || user?.canManageChurchPage === true ? (
          <ChurchAdminView />
        ) : (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
          />
        );
      case 'storage':
        return user?.role === 'super_admin' ? (
          <StorageView />
        ) : (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
          />
        );
      case 'transmission':
        return <TransmissionView />;
      case 'profile':
        return <ProfileView />;
      case 'secretariat':
      case 'attendance':
        return <SecretariatView />;
      case 'finances':
        return canAccessFinances ? (
          <FinancialView />
        ) : (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
          />
        );
      case 'registrations':
        return <PublicEventsAdminView />;
      case 'survey':
        return <SurveysAndProjectsView initialSubTab="media" />;
      case 'future_projects':
        return <SurveysAndProjectsView initialSubTab="future_projects" />;
      default:
        return isSecretaria ? (
          <SecretariatView />
        ) : (
          <DashboardView
            onNewFolderClick={() => {
              setActiveTab('files');
              setIsNewFolderOpen(true);
            }}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-ptb-bg text-ptb-text flex flex-col font-sans selection:bg-ptb-gold/30 selection:text-ptb-gold-text transition-colors">
      <Header />

      <div className="flex-1 flex min-w-0">
        <Sidebar />

        <main className="flex-1 md:pl-64 min-w-0 pb-10 md:pb-12">
          <div className="max-w-7xl w-full mx-auto p-3.5 sm:p-6 lg:p-8">
            <Suspense fallback={<ViewLoadingFallback />}>{renderActiveView()}</Suspense>
          </div>
        </main>
      </div>

      {!isSecretaria && (
        <Suspense fallback={null}>
          <UploadModal />
          <FileDetailModal />
          <PhotoLightbox />
          <VideoPlayerModal />
          <AudioPlayerModal />
          <ShareModal />
        </Suspense>
      )}
      <ScreenTransmissionWidget />

      {confirmDialog && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => resolveConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="global-confirm-title"
        >
          <div
            className="w-full max-w-md ptb-card shadow-2xl p-5 space-y-4 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  confirmDialog.danger !== false
                    ? 'bg-red-500/15 text-red-700 dark:text-red-400 border border-red-500/30'
                    : 'ptb-icon-gold'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 id="global-confirm-title" className="text-sm font-bold text-ptb-text">
                  {confirmDialog.title}
                </h3>
                <p className="text-xs text-ptb-text-secondary mt-1 leading-relaxed whitespace-pre-line">
                  {confirmDialog.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => resolveConfirm(false)}
                className="min-h-[40px] px-4 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text text-xs font-semibold rounded-xl border border-ptb-border transition-colors cursor-pointer"
              >
                {confirmDialog.cancelLabel || 'Cancelar'}
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => resolveConfirm(true)}
                className={`min-h-[40px] px-4 py-2 text-xs font-bold rounded-xl transition-colors cursor-pointer ${
                  confirmDialog.danger !== false
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : 'ptb-btn-gold'
                }`}
              >
                {confirmDialog.confirmLabel || 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="fixed top-20 right-4 z-[80] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl shadow-xl border text-xs font-medium backdrop-blur-md animate-in slide-in-from-top-2 duration-200 ${
              toast.type === 'success'
                ? 'bg-ptb-card/95 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : toast.type === 'error'
                ? 'bg-ptb-card/95 border-red-500/40 text-red-700 dark:text-red-300'
                : 'bg-ptb-card/95 border-ptb-border text-ptb-text'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
              {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />}
              {toast.type === 'info' && <Info className="w-4 h-4 text-ptb-gold-text shrink-0" />}
              <span>{toast.message}</span>
            </div>
            <button
              onClick={() => dismissToast(toast.id)}
              className="p-0.5 text-ptb-text-secondary hover:text-ptb-text rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AuthenticatedShell: React.FC = () => (
  <AppProvider>
    <MainLayout />
  </AppProvider>
);

export default AuthenticatedShell;
