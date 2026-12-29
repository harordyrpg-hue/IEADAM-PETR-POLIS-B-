import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import {
  User,
  FileRecord,
  Folder,
  ChurchEvent,
  StorageStats,
  ViewTab,
  TeamTask,
  TeamNote,
  TeamTaskStatus,
  FinancialTransaction,
  FinancialBill,
  FinancialPaymentMethod,
  MediaDrive,
} from '../types.js';
import {
  loadPublicGalleryAlbums,
  subscribePublicGalleryAlbums,
} from '../utils/driveFolderUtils.js';
import {
  api,
  getCachedEntry,
  setCachedEntry,
  hasFirestoreQuotaExceeded,
  onFirestoreQuotaAlert,
  PaginatedResult,
  QUOTA_ALERT_MESSAGE,
} from '../services/api.js';
import { sanitizeTabForUser } from '../utils/accessControl.js';

interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ConfirmDialogState extends ConfirmOptions {
  resolve: (accepted: boolean) => void;
}

interface AppContextType {
  user: User | null;
  authLoading: boolean;
  loginWithEmail: (email: string, pass: string) => Promise<User>;
  registerWithEmail: (name: string, email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updateUserProfile: (updates: { name?: string; avatar?: string }) => Promise<void>;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  activeTab: ViewTab;
  setActiveTab: (tab: ViewTab) => void;
  storageStats: StorageStats | null;
  refreshStats: (forceRefresh?: boolean) => Promise<void>;
  allFiles: FileRecord[];
  filesLoading: boolean;
  hasMoreFiles: boolean;
  loadingMoreFiles: boolean;
  loadMoreFiles: () => Promise<void>;
  ensureMediaLoaded: (forceRefresh?: boolean) => Promise<void>;
  upsertLocalFile: (file: FileRecord) => void;
  patchLocalFile: (id: string, updates: Partial<FileRecord>) => void;
  removeLocalFile: (id: string) => void;
  isRealtimeActive: boolean;
  firestoreQuotaExceeded: boolean;
  quotaAlertMessage: string;
  folders: Folder[];
  refreshFolders: (forceRefresh?: boolean) => Promise<void>;
  upsertLocalFolder: (folder: Folder) => void;
  patchLocalFolder: (id: string, updates: Partial<Folder>) => void;
  removeLocalFolder: (id: string) => void;
  trashLocalFolderSubtree: (folderId: string, permanent?: boolean) => void;
  restoreLocalFolderSubtree: (folderId: string) => void;
  events: ChurchEvent[];
  refreshEvents: (forceRefresh?: boolean) => Promise<void>;
  upsertLocalEvent: (evt: ChurchEvent) => void;
  patchLocalEvent: (id: string, updates: Partial<ChurchEvent>) => void;
  removeLocalEvent: (id: string) => void;
  teamTasks: TeamTask[];
  teamNotes: TeamNote[];
  tasksLoading: boolean;
  ensureTasksAndNotesLoaded: (forceRefresh?: boolean) => Promise<void>;
  createTeamTask: (data: Partial<TeamTask>) => Promise<TeamTask>;
  updateTeamTask: (id: string, updates: Partial<TeamTask>) => Promise<void>;
  toggleTaskComplete: (id: string, currentStatus: TeamTaskStatus) => Promise<void>;
  deleteTeamTask: (id: string) => Promise<void>;
  createBatchTeamTasks: (tasksData: Partial<TeamTask>[]) => Promise<TeamTask[]>;
  batchUpdateTaskStatus: (taskIds: string[], newStatus: TeamTaskStatus) => Promise<void>;
  batchDeleteTeamTasks: (taskIds: string[]) => Promise<void>;
  createTeamNote: (data: Partial<TeamNote>) => Promise<TeamNote>;
  updateTeamNote: (id: string, updates: Partial<TeamNote>) => Promise<void>;
  deleteTeamNote: (id: string) => Promise<void>;
  financialTransactions: FinancialTransaction[];
  financialBills: FinancialBill[];
  financesLoading: boolean;
  ensureFinancesLoaded: (forceRefresh?: boolean) => Promise<void>;
  createFinancialTransaction: (data: Partial<FinancialTransaction>) => Promise<FinancialTransaction>;
  updateFinancialTransaction: (id: string, updates: Partial<FinancialTransaction>) => Promise<void>;
  deleteFinancialTransaction: (id: string) => Promise<void>;
  createFinancialBill: (data: Partial<FinancialBill>) => Promise<FinancialBill>;
  updateFinancialBill: (id: string, updates: Partial<FinancialBill>) => Promise<void>;
  deleteFinancialBill: (id: string) => Promise<void>;
  settleFinancialBill: (bill: FinancialBill, paymentMethod?: FinancialPaymentMethod, createTx?: boolean) => Promise<FinancialTransaction | null>;
  canAccessFinances: boolean;
  activeFolderId: string | null;
  setActiveFolderId: (id: string | null) => void;
  activeEventId: string | null;
  setActiveEventId: (id: string | null) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedTag: string | null;
  setSelectedTag: (tag: string | null) => void;
  viewMode: 'grid' | 'list';
  setViewMode: (mode: 'grid' | 'list') => void;
  sortField: 'name' | 'size' | 'date' | 'type';
  setSortField: (field: 'name' | 'size' | 'date' | 'type') => void;
  sortOrder: 'asc' | 'desc';
  setSortOrder: (order: 'asc' | 'desc') => void;
  selectedFileIds: string[];
  toggleSelectFile: (id: string) => void;
  selectAllFiles: (ids: string[]) => void;
  clearFileSelection: () => void;
  isUploadOpen: boolean;
  openUpload: (folderId?: string | null, eventId?: string | null) => void;
  closeUpload: () => void;
  uploadFolderId: string | null;
  uploadEventId: string | null;
  detailFile: FileRecord | null;
  setDetailFile: (file: FileRecord | null) => void;
  lightboxFile: FileRecord | null;
  setLightboxFile: (file: FileRecord | null) => void;
  videoPlayerFile: FileRecord | null;
  setVideoPlayerFile: (file: FileRecord | null) => void;
  audioPlayerFile: FileRecord | null;
  setAudioPlayerFile: (file: FileRecord | null) => void;
  shareTarget: { type: 'file' | 'folder' | 'event'; id: string; name: string } | null;
  setShareTarget: (target: { type: 'file' | 'folder' | 'event'; id: string; name: string } | null) => void;
  toasts: Toast[];
  notify: (message: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  confirmDialog: ConfirmOptions | null;
  requestConfirm: (options: ConfirmOptions) => Promise<boolean>;
  resolveConfirm: (accepted: boolean) => void;
  openExternalUrl: (url: string) => void;
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  isTransmitting: boolean;
  transmissionStream: MediaStream | null;
  startTransmission: () => Promise<void>;
  stopTransmission: () => void;
  toggleTransmission: () => Promise<void>;
  myDrive: MediaDrive | null;
  myAlbumsCount: number;
  driveInitialSection: 'home' | 'albums' | 'folders' | 'links' | 'favorites';
  driveInitialId: string | null;
  openDriveSection: (
    section?: 'home' | 'albums' | 'folders' | 'links' | 'favorites',
    driveId?: string | null
  ) => void;
  clearDriveTarget: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activeTab, setActiveTabState] = useState<ViewTab>('dashboard');
  const setActiveTab = useCallback(
    (nextTab: ViewTab) => {
      setActiveTabState(sanitizeTabForUser(nextTab, user));
    },
    [user]
  );

  useEffect(() => {
    if (!user) return;
    setActiveTabState((prev) => sanitizeTabForUser(prev, user));
  }, [user]);
  const [allFiles, setAllFiles] = useState<FileRecord[]>([]);
  const [filesLoading, setFilesLoading] = useState<boolean>(false);
  const [hasMoreFiles, setHasMoreFiles] = useState<boolean>(false);
  const [nextFileCursor, setNextFileCursor] = useState<string | null>(null);
  const [loadingMoreFiles, setLoadingMoreFiles] = useState<boolean>(false);
  const [isRealtimeActive] = useState<boolean>(false);
  const [firestoreQuotaExceeded, setFirestoreQuotaExceeded] = useState<boolean>(() =>
    hasFirestoreQuotaExceeded()
  );
  const [quotaAlertMessage, setQuotaAlertMessage] = useState<string>(QUOTA_ALERT_MESSAGE);
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [rawEvents, setRawEvents] = useState<ChurchEvent[]>([]);
  const [teamTasks, setTeamTasks] = useState<TeamTask[]>([]);
  const [teamNotes, setTeamNotes] = useState<TeamNote[]>([]);
  const [tasksLoading, setTasksLoading] = useState<boolean>(false);
  const [financialTransactions, setFinancialTransactions] = useState<FinancialTransaction[]>([]);
  const [financialBills, setFinancialBills] = useState<FinancialBill[]>([]);
  const [financesLoading, setFinancesLoading] = useState<boolean>(false);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortField, setSortField] = useState<'name' | 'size' | 'date' | 'type'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);

  // Modals & Panels
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [uploadFolderId, setUploadFolderId] = useState<string | null>(null);
  const [uploadEventId, setUploadEventId] = useState<string | null>(null);

  const [detailFile, setDetailFile] = useState<FileRecord | null>(null);
  const [lightboxFile, setLightboxFile] = useState<FileRecord | null>(null);
  const [videoPlayerFile, setVideoPlayerFile] = useState<FileRecord | null>(null);
  const [audioPlayerFile, setAudioPlayerFile] = useState<FileRecord | null>(null);
  const [shareTarget, setShareTarget] = useState<{ type: 'file' | 'folder' | 'event'; id: string; name: string } | null>(null);

  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [myDrive, setMyDrive] = useState<MediaDrive | null>(null);
  const [myAlbumsCount, setMyAlbumsCount] = useState<number>(0);
  const [driveInitialSection, setDriveInitialSection] = useState<
    'home' | 'albums' | 'folders' | 'links' | 'favorites'
  >('home');
  const [driveInitialId, setDriveInitialId] = useState<string | null>(null);

  // Per-user theme persistence on this device (one user's choice never changes another's)
  const getThemeStorageKey = useCallback((u: User | null | undefined): string | null => {
    if (!u) return null;
    const keyPart = (u.uid || '').trim() || (u.email || '').trim().toLowerCase();
    return keyPart ? `ptb_theme_${keyPart}` : null;
  }, []);

  useEffect(() => {
    const key = getThemeStorageKey(user);
    if (!key) {
      setTheme('dark');
      return;
    }
    try {
      const saved = localStorage.getItem(key);
      if (saved === 'light' || saved === 'dark') {
        setTheme(saved);
      } else {
        setTheme('dark');
      }
    } catch {
      setTheme('dark');
    }
  }, [user?.uid, user?.email, getThemeStorageKey]);

  // Sync theme with html document element
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      const key = getThemeStorageKey(user);
      if (key) {
        try {
          localStorage.setItem(key, next);
        } catch {}
      }
      return next;
    });
  }, [user, getThemeStorageKey]);

  const notify = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `toast_${Date.now()}_${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const requestConfirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState((prev) => {
        if (prev) {
          prev.resolve(false);
        }
        return { ...options, resolve };
      });
    });
  }, []);

  const resolveConfirm = useCallback((accepted: boolean) => {
    setConfirmState((prev) => {
      if (prev) {
        prev.resolve(accepted);
      }
      return null;
    });
  }, []);

  const openExternalUrl = useCallback(
    (url: string) => {
      try {
        const link = document.createElement('a');
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          link.remove();
        }, 500);
      } catch {
        notify('Não foi possível abrir o link automaticamente. Use o botão de copiar link.', 'info');
      }
    },
    [notify]
  );

  const allFilesRef = React.useRef<FileRecord[]>([]);
  const foldersRef = React.useRef<Folder[]>([]);
  const rawEventsRef = React.useRef<ChurchEvent[]>([]);
  allFilesRef.current = allFiles;
  foldersRef.current = folders;
  rawEventsRef.current = rawEvents;

  const mediaLoadedRef = React.useRef<boolean>(false);
  const mediaPromiseRef = React.useRef<Promise<void> | null>(null);
  const tasksLoadedRef = React.useRef<boolean>(false);
  const tasksPromiseRef = React.useRef<Promise<void> | null>(null);
  const financesLoadedRef = React.useRef<boolean>(false);
  const financesPromiseRef = React.useRef<Promise<void> | null>(null);
  const nextFileCursorRef = React.useRef<string | null>(null);
  nextFileCursorRef.current = nextFileCursor;

  const refreshStats = useCallback(async (forceRefresh = false) => {
    try {
      const stats = await api.getStorageStats({
        files: allFilesRef.current.length > 0 ? allFilesRef.current : undefined,
        folders: foldersRef.current.length > 0 ? foldersRef.current : undefined,
        events: rawEventsRef.current.length > 0 ? rawEventsRef.current : undefined,
        includeExtras: forceRefresh,
      });
      setStorageStats(stats);
    } catch (err) {
      console.warn('Storage stats refresh deferred:', err);
    }
  }, []);

  const refreshFolders = useCallback(async (forceRefresh = false) => {
    try {
      const data = await api.getAllFolders(forceRefresh);
      setFolders(data);
    } catch (err) {
      console.warn('Folders refresh deferred:', err);
    }
  }, []);

  const refreshEvents = useCallback(async (forceRefresh = false) => {
    try {
      const data = await api.getEvents(forceRefresh, allFilesRef.current);
      setRawEvents(data);
    } catch (err) {
      console.warn('Events refresh deferred:', err);
    }
  }, []);

  const ensureMediaLoaded = useCallback(
    async (forceRefresh = false) => {
      if (!user) return;
      if (!forceRefresh && mediaLoadedRef.current) return;
      if (!forceRefresh && mediaPromiseRef.current) {
        return mediaPromiseRef.current;
      }

      const task = (async () => {
        if (allFilesRef.current.length === 0 || forceRefresh) {
          setFilesLoading(true);
        }
        try {
          const [filesPage, foldersList, eventsList] = await Promise.all([
            api.getFilesPage({ pageSize: 50, forceRefresh }),
            api.getAllFolders(forceRefresh),
            api.getEvents(forceRefresh),
          ]);
          setAllFiles(filesPage.items);
          setHasMoreFiles(filesPage.hasMore);
          setNextFileCursor(filesPage.nextCursor);
          setFolders(foldersList);
          setRawEvents(eventsList);
          mediaLoadedRef.current = true;
        } catch (err) {
          console.warn('Media lazy load deferred:', err);
        } finally {
          setFilesLoading(false);
          mediaPromiseRef.current = null;
        }
      })();

      mediaPromiseRef.current = task;
      return task;
    },
    [user]
  );

  const loadMoreFiles = useCallback(async () => {
    if (!user || loadingMoreFiles) return;
    const cursor = nextFileCursorRef.current;
    if (!cursor) {
      setHasMoreFiles(false);
      return;
    }
    setLoadingMoreFiles(true);
    try {
      const nextPage = await api.getFilesPage({ pageSize: 50, cursor });
      setAllFiles((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        const merged = [...prev];
        for (const item of nextPage.items) {
          if (!seen.has(item.id)) {
            merged.push(item);
            seen.add(item.id);
          }
        }
        return merged;
      });
      setHasMoreFiles(nextPage.hasMore);
      setNextFileCursor(nextPage.nextCursor);
    } catch (err) {
      console.warn('Load more files failed:', err);
      notify('Não foi possível carregar mais arquivos.', 'error');
    } finally {
      setLoadingMoreFiles(false);
    }
  }, [user, loadingMoreFiles, notify]);

  const ensureTasksAndNotesLoaded = useCallback(
    async (forceRefresh = false) => {
      if (!user) return;
      if (!forceRefresh && tasksLoadedRef.current) return;
      if (!forceRefresh && tasksPromiseRef.current) {
        return tasksPromiseRef.current;
      }

      const task = (async () => {
        setTasksLoading(true);
        try {
          const [tasksList, notesList] = await Promise.all([
            api.getTeamTasks(forceRefresh),
            api.getTeamNotes(forceRefresh),
          ]);
          setTeamTasks(tasksList);
          setTeamNotes(notesList);
          tasksLoadedRef.current = true;
        } catch (err) {
          console.warn('Tasks/notes lazy load deferred:', err);
        } finally {
          setTasksLoading(false);
          tasksPromiseRef.current = null;
        }
      })();

      tasksPromiseRef.current = task;
      return task;
    },
    [user]
  );

  const ensureFinancesLoaded = useCallback(
    async (forceRefresh = false) => {
      if (!user) return;
      const isFinanceAuthorized =
        user.role === 'super_admin' ||
        (user.role === 'media_admin' && user.canManageFinances !== false) ||
        (user.role === 'secretaria' && user.canManageFinances !== false);
      if (!isFinanceAuthorized) return;
      if (!forceRefresh && financesLoadedRef.current) return;
      if (!forceRefresh && financesPromiseRef.current) {
        return financesPromiseRef.current;
      }

      const task = (async () => {
        setFinancesLoading(true);
        try {
          const [txList, billsList] = await Promise.all([
            api.getFinancialTransactions(forceRefresh),
            api.getFinancialBills(forceRefresh),
          ]);
          setFinancialTransactions(txList);
          setFinancialBills(billsList);
          financesLoadedRef.current = true;
        } catch (err) {
          console.warn('Finances lazy load deferred:', err);
        } finally {
          setFinancesLoading(false);
          financesPromiseRef.current = null;
        }
      })();

      financesPromiseRef.current = task;
      return task;
    },
    [user]
  );

  // Immediate local-state updaters (avoid re-reading full collections after saving)
  const upsertLocalFile = useCallback((file: FileRecord) => {
    setAllFiles((prev) => [file, ...prev.filter((f) => f.id !== file.id)]);
  }, []);

  const patchLocalFile = useCallback((id: string, updates: Partial<FileRecord>) => {
    setAllFiles((prev) => prev.map((f) => (f.id === id ? { ...f, ...updates } : f)));
  }, []);

  const removeLocalFile = useCallback((id: string) => {
    setAllFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const upsertLocalFolder = useCallback((folder: Folder) => {
    setFolders((prev) => [folder, ...prev.filter((f) => f.id !== folder.id)]);
  }, []);

  const patchLocalFolder = useCallback((id: string, updates: Partial<Folder>) => {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, ...updates } : f)));
  }, []);

  const removeLocalFolder = useCallback((id: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const trashLocalFolderSubtree = useCallback((folderId: string, permanent = false) => {
    const currentFolders = foldersRef.current;
    const subtreeIds = new Set<string>([folderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of currentFolders) {
        if (f.parentId && subtreeIds.has(f.parentId) && !subtreeIds.has(f.id)) {
          subtreeIds.add(f.id);
          added = true;
        }
      }
    }
    const now = new Date().toISOString();
    if (permanent) {
      setFolders((prev) => prev.filter((f) => !subtreeIds.has(f.id)));
      setAllFiles((prev) => prev.filter((f) => !f.folderId || !subtreeIds.has(f.folderId)));
    } else {
      setFolders((prev) =>
        prev.map((f) =>
          subtreeIds.has(f.id) ? { ...f, inTrash: true, trashedAt: now, updatedAt: now } : f
        )
      );
      setAllFiles((prev) =>
        prev.map((f) =>
          f.folderId && subtreeIds.has(f.folderId)
            ? { ...f, inTrash: true, trashedAt: now, updatedAt: now }
            : f
        )
      );
    }
  }, []);

  const restoreLocalFolderSubtree = useCallback((folderId: string) => {
    const currentFolders = foldersRef.current;
    const targetFolder = currentFolders.find((f) => f.id === folderId);
    const subtreeIds = new Set<string>([folderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of currentFolders) {
        if (f.parentId && subtreeIds.has(f.parentId) && !subtreeIds.has(f.id)) {
          subtreeIds.add(f.id);
          added = true;
        }
      }
    }
    if (targetFolder?.parentId) {
      subtreeIds.add(targetFolder.parentId);
    }
    const now = new Date().toISOString();
    setFolders((prev) =>
      prev.map((f) =>
        subtreeIds.has(f.id) ? { ...f, inTrash: false, trashedAt: null, updatedAt: now } : f
      )
    );
    setAllFiles((prev) =>
      prev.map((f) =>
        f.folderId && subtreeIds.has(f.folderId)
          ? { ...f, inTrash: false, trashedAt: null, updatedAt: now }
          : f
      )
    );
  }, []);

  const upsertLocalEvent = useCallback((evt: ChurchEvent) => {
    setRawEvents((prev) => [evt, ...prev.filter((e) => e.id !== evt.id)]);
  }, []);

  const patchLocalEvent = useCallback((id: string, updates: Partial<ChurchEvent>) => {
    setRawEvents((prev) => prev.map((e) => (e.id === id ? { ...e, ...updates } : e)));
  }, []);

  const removeLocalEvent = useCallback((id: string) => {
    setRawEvents((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const events = useMemo(() => {
    const activeFiles = allFiles.filter((f) => !f.inTrash);
    return rawEvents.map((evt) => {
      const eventFiles = activeFiles.filter((f) => f.eventId === evt.id);
      return {
        ...evt,
        stats: {
          totalFiles: eventFiles.length,
          photos: eventFiles.filter((f) => f.type === 'photo').length,
          videos: eventFiles.filter((f) => f.type === 'video').length,
          arts: eventFiles.filter((f) => f.type === 'art').length,
          audios: eventFiles.filter((f) => f.type === 'audio').length,
          docs: eventFiles.filter((f) => f.type === 'document').length,
          totalBytes: eventFiles.reduce((acc, f) => acc + (f.size || 0), 0),
        },
      };
    });
  }, [rawEvents, allFiles]);

  // Quota monitor (max 1x per session, discreet header indicator) & auth synchronization
  useEffect(() => {
    const unsubQuota = onFirestoreQuotaAlert((msg) => {
      setFirestoreQuotaExceeded(true);
      setQuotaAlertMessage(msg);
    });

    const initialLocalSession = api.getCurrentSessionUser();
    if (initialLocalSession?.email && initialLocalSession.status !== 'blocked') {
      setUser(initialLocalSession);
    }

    const unsubscribe = api.onAuthStateChanged(async (sessionUser) => {
      if (sessionUser) {
        if (sessionUser.status === 'blocked') {
          await api.logout();
          notify('Sua conta foi suspensa temporariamente pelo Administrador.', 'error');
          setUser(null);
        } else {
          setUser(sessionUser);
          try {
            localStorage.setItem('ptb_session_user', JSON.stringify(sessionUser));
          } catch {}
        }
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    });

    return () => {
      unsubQuota();
      unsubscribe();
    };
  }, [notify]);

  // Hydrate browser cache synchronously on login (0 Firestore reads on login; views lazy-load on open)
  useEffect(() => {
    mediaLoadedRef.current = false;
    mediaPromiseRef.current = null;
    tasksLoadedRef.current = false;
    tasksPromiseRef.current = null;
    financesLoadedRef.current = false;
    financesPromiseRef.current = null;

    if (!user) {
      setAllFiles([]);
      setHasMoreFiles(false);
      setNextFileCursor(null);
      setFolders([]);
      setRawEvents([]);
      setTeamTasks([]);
      setTeamNotes([]);
      setFinancialTransactions([]);
      setFinancialBills([]);
      setMyDrive(null);
      setMyAlbumsCount(0);
      setDriveInitialId(null);
      setDriveInitialSection('home');
      setFilesLoading(false);
      return;
    }

    const cachedFilesPage = getCachedEntry<PaginatedResult<FileRecord>>('files_page_50', false);
    if (cachedFilesPage && Array.isArray(cachedFilesPage.items)) {
      setAllFiles(cachedFilesPage.items);
      setHasMoreFiles(Boolean(cachedFilesPage.hasMore));
      setNextFileCursor(cachedFilesPage.nextCursor || null);
    }

    const cachedFolders = getCachedEntry<Folder[]>('folders_snapshot', false);
    if (cachedFolders) setFolders(cachedFolders);

    const cachedEvents = getCachedEntry<ChurchEvent[]>('events_snapshot', false);
    if (cachedEvents) setRawEvents(cachedEvents);

    const cachedTasks = getCachedEntry<TeamTask[]>('team_tasks_snapshot', false);
    if (cachedTasks) setTeamTasks(cachedTasks);

    const cachedNotes = getCachedEntry<TeamNote[]>('team_notes_snapshot', false);
    if (cachedNotes) setTeamNotes(cachedNotes);

    const cachedTx = getCachedEntry<FinancialTransaction[]>('financial_records_snapshot', false);
    if (cachedTx) setFinancialTransactions(cachedTx);

    const cachedBills = getCachedEntry<FinancialBill[]>('financial_bills_snapshot', false);
    if (cachedBills) setFinancialBills(cachedBills);

    setFilesLoading(false);

    let active = true;
    const refreshMyDriveAndAlbums = async () => {
      try {
        const [{ drives }, albums] = await Promise.all([
          api.listMediaDrives(''),
          loadPublicGalleryAlbums(),
        ]);
        if (!active) return;
        const ownDrive =
          drives.find(
            (d) =>
              d.ownerUid === user.uid ||
              (user.authUid ? d.ownerAuthUid === user.authUid : false)
          ) || null;
        setMyDrive(ownDrive);
        if (ownDrive) {
          const ids = new Set<string>();
          if (ownDrive.ownerUid) ids.add(ownDrive.ownerUid);
          if (ownDrive.ownerAuthUid) ids.add(ownDrive.ownerAuthUid);
          const count = albums.filter(
            (a) => (a.ownerUid && ids.has(a.ownerUid)) || (a.createdByUid && ids.has(a.createdByUid))
          ).length;
          setMyAlbumsCount(count);
        } else {
          setMyAlbumsCount(0);
        }
      } catch {}
    };

    void refreshMyDriveAndAlbums();

    // Real-time subscriptions for team_notes, events (Coberturas), media drives, and public albums
    const unsubNotes = api.subscribeTeamNotes((notesList) => {
      setTeamNotes(notesList);
      setCachedEntry('team_notes_snapshot', notesList);
    });
    const unsubEvents = api.subscribeAllEvents((eventsList) => {
      setRawEvents(eventsList);
    });
    const unsubDrives = api.subscribeMediaDrives(user, () => {
      void refreshMyDriveAndAlbums();
    });
    const unsubAlbums = subscribePublicGalleryAlbums(() => {
      void refreshMyDriveAndAlbums();
    });

    return () => {
      active = false;
      unsubNotes();
      unsubEvents();
      unsubDrives();
      unsubAlbums();
    };
  }, [user]);

  // Dynamically compute real-time storage stats from allFiles
  useEffect(() => {
    const totalBytes = allFiles.reduce((acc, f) => acc + (f.size || 0), 0);
    const quota = 2 * 1024 * 1024 * 1024 * 1024; // 2 TB Church Storage Quota
    const usedPercentage = quota > 0 ? (totalBytes / quota) * 100 : 0;
    const availableBytes = Math.max(0, quota - totalBytes);

    const breakdown = {
      photos: { count: 0, bytes: 0 },
      videos: { count: 0, bytes: 0 },
      arts: { count: 0, bytes: 0 },
      audios: { count: 0, bytes: 0 },
      documents: { count: 0, bytes: 0 },
      others: { count: 0, bytes: 0 },
      trash: { count: 0, bytes: 0 },
    };

    allFiles.forEach((f) => {
      if (f.inTrash) {
        breakdown.trash.count++;
        breakdown.trash.bytes += f.size || 0;
      } else {
        if (f.type === 'photo') {
          breakdown.photos.count++;
          breakdown.photos.bytes += f.size || 0;
        } else if (f.type === 'video') {
          breakdown.videos.count++;
          breakdown.videos.bytes += f.size || 0;
        } else if (f.type === 'art') {
          breakdown.arts.count++;
          breakdown.arts.bytes += f.size || 0;
        } else if (f.type === 'audio') {
          breakdown.audios.count++;
          breakdown.audios.bytes += f.size || 0;
        } else if (f.type === 'document') {
          breakdown.documents.count++;
          breakdown.documents.bytes += f.size || 0;
        } else {
          breakdown.others.count++;
          breakdown.others.bytes += f.size || 0;
        }
      }
    });

    setStorageStats((prev) => ({
      totalBytesUsed: totalBytes,
      totalQuota: quota,
      availableBytes,
      usedPercentage,
      counts: {
        totalFiles: allFiles.filter((f) => !f.inTrash).length,
        totalFolders: folders.filter((f) => !f.inTrash).length,
        totalEvents: events.length,
        totalUsers: prev?.counts.totalUsers || 1,
        totalShares: prev?.counts.totalShares || 0,
      },
      breakdown,
      recentActivities: prev?.recentActivities || [],
    }));
  }, [allFiles, folders, events]);

  const loginWithEmail = async (email: string, pass: string): Promise<User> => {
    const profile = await api.loginWithEmail(email, pass);
    setUser(profile);
    notify(`Bem-vindo, ${profile.name}!`, 'success');
    return profile;
  };

  const registerWithEmail = async (name: string, email: string, pass: string) => {
    const profile = await api.registerWithEmail(name, email, pass);
    setUser(profile);
    notify(`Conta criada com sucesso! Bem-vindo, ${profile.name}!`, 'success');
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
    notify('Sessão encerrada com sucesso.', 'info');
  };

  const resetPassword = async (email: string) => {
    await api.resetPassword(email);
    notify('Link de redefinição de senha enviado para o e-mail informado.', 'success');
  };

  const openUpload = (folderId: string | null = null, eventId: string | null = null) => {
    setUploadFolderId(folderId);
    setUploadEventId(eventId);
    setIsUploadOpen(true);
  };

  const closeUpload = () => {
    setIsUploadOpen(false);
    setUploadFolderId(null);
    setUploadEventId(null);
  };

  const toggleSelectFile = (id: string) => {
    setSelectedFileIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllFiles = (ids: string[]) => {
    setSelectedFileIds(ids);
  };

  const clearFileSelection = () => {
    setSelectedFileIds([]);
  };

  // Team Schedule & Task Actions (update local state directly without re-reading Firestore)
  const createTeamTask = async (data: Partial<TeamTask>): Promise<TeamTask> => {
    try {
      const task = await api.createTeamTask(data);
      setTeamTasks((prev) => [task, ...prev.filter((t) => t.id !== task.id)]);
      notify(`Afazer "${task.title}" adicionado à escala!`, 'success');
      return task;
    } catch (err: any) {
      notify('Erro ao criar afazer na agenda.', 'error');
      throw err;
    }
  };

  const updateTeamTask = async (id: string, updates: Partial<TeamTask>): Promise<void> => {
    try {
      await api.updateTeamTask(id, updates);
      const updatedAt = new Date().toISOString();
      setTeamTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...updates, updatedAt } : t))
      );
      notify('Afazer atualizado!', 'success');
    } catch (err: any) {
      notify('Erro ao atualizar afazer.', 'error');
      throw err;
    }
  };

  const toggleTaskComplete = async (id: string, currentStatus: TeamTaskStatus): Promise<void> => {
    try {
      await api.toggleTaskComplete(id, currentStatus);
      const newStatus: TeamTaskStatus = currentStatus === 'concluido' ? 'pendente' : 'concluido';
      const now = new Date().toISOString();
      setTeamTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: newStatus,
                completedAt: newStatus === 'concluido' ? now : null,
                updatedAt: now,
              }
            : t
        )
      );
      notify(currentStatus === 'concluido' ? 'Afazer reaberto.' : 'Afazer concluído com sucesso!', 'success');
    } catch (err: any) {
      notify('Erro ao alterar status do afazer.', 'error');
      throw err;
    }
  };

  const deleteTeamTask = async (id: string): Promise<void> => {
    try {
      await api.deleteTeamTask(id);
      setTeamTasks((prev) => prev.filter((t) => t.id !== id));
      notify('Afazer removido da escala.', 'info');
    } catch (err: any) {
      notify('Erro ao remover afazer.', 'error');
      throw err;
    }
  };

  const createBatchTeamTasks = async (tasksData: Partial<TeamTask>[]): Promise<TeamTask[]> => {
    try {
      const created = await api.createBatchTeamTasks(tasksData);
      setTeamTasks((prev) => {
        const createdIds = new Set(created.map((t) => t.id));
        return [...created, ...prev.filter((t) => !createdIds.has(t.id))];
      });
      notify(`Escala gerada com sucesso! ${created.length} afazeres atribuídos à equipe.`, 'success');
      return created;
    } catch (err: any) {
      notify('Erro ao gerar escala da equipe em lote.', 'error');
      throw err;
    }
  };

  const batchUpdateTaskStatus = async (taskIds: string[], newStatus: TeamTaskStatus): Promise<void> => {
    try {
      await api.batchUpdateTaskStatus(taskIds, newStatus);
      const idSet = new Set(taskIds);
      const updatedAt = new Date().toISOString();
      setTeamTasks((prev) =>
        prev.map((t) => (idSet.has(t.id) ? { ...t, status: newStatus, updatedAt } : t))
      );
      const label = newStatus === 'concluido' ? 'concluídos' : newStatus === 'em_andamento' ? 'em andamento' : 'pendentes';
      notify(`${taskIds.length} afazeres atualizados para ${label}!`, 'success');
    } catch (err: any) {
      notify('Erro ao atualizar tarefas em lote.', 'error');
      throw err;
    }
  };

  const batchDeleteTeamTasks = async (taskIds: string[]): Promise<void> => {
    try {
      await api.batchDeleteTeamTasks(taskIds);
      const idSet = new Set(taskIds);
      setTeamTasks((prev) => prev.filter((t) => !idSet.has(t.id)));
      notify(`${taskIds.length} afazeres removidos da escala.`, 'info');
    } catch (err: any) {
      notify('Erro ao excluir tarefas em lote.', 'error');
      throw err;
    }
  };

  // Team Collaborative Notes Actions (local update)
  const createTeamNote = async (data: Partial<TeamNote>): Promise<TeamNote> => {
    try {
      const note = await api.createTeamNote(data);
      setTeamNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
      notify('Anotação colaborativa criada!', 'success');
      return note;
    } catch (err: any) {
      notify('Erro ao salvar anotação.', 'error');
      throw err;
    }
  };

  const updateTeamNote = async (id: string, updates: Partial<TeamNote>): Promise<void> => {
    try {
      await api.updateTeamNote(id, updates);
      const updatedAt = new Date().toISOString();
      setTeamNotes((prev) =>
        prev.map((n) => (n.id === id ? { ...n, ...updates, updatedAt } : n))
      );
      notify('Anotação atualizada!', 'success');
    } catch (err: any) {
      notify('Erro ao atualizar anotação.', 'error');
      throw err;
    }
  };

  const deleteTeamNote = async (id: string): Promise<void> => {
    try {
      await api.deleteTeamNote(id);
      setTeamNotes((prev) => prev.filter((n) => n.id !== id));
      notify('Anotação excluída.', 'info');
    } catch (err: any) {
      notify('Erro ao excluir anotação.', 'error');
      throw err;
    }
  };

  const canAccessFinances = !!(
    user &&
    (user.role === 'super_admin' ||
      (user.role === 'media_admin' && user.canManageFinances !== false) ||
      (user.role === 'secretaria' && user.canManageFinances !== false))
  );

  // Financial Actions (Livro Caixa & Contas - local update)
  const createFinancialTransaction = async (data: Partial<FinancialTransaction>): Promise<FinancialTransaction> => {
    try {
      const tx = await api.createFinancialTransaction(data);
      setFinancialTransactions((prev) => [tx, ...prev.filter((t) => t.id !== tx.id)]);
      notify(data.type === 'entrada' ? 'Entrada de caixa registrada!' : 'Saída de caixa registrada!', 'success');
      return tx;
    } catch (err: any) {
      notify('Erro ao registrar lançamento financeiro.', 'error');
      throw err;
    }
  };

  const updateFinancialTransaction = async (id: string, updates: Partial<FinancialTransaction>): Promise<void> => {
    try {
      await api.updateFinancialTransaction(id, updates);
      const updatedAt = new Date().toISOString();
      setFinancialTransactions((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...updates, updatedAt } : t))
      );
      notify('Lançamento atualizado!', 'success');
    } catch (err: any) {
      notify('Erro ao atualizar lançamento.', 'error');
      throw err;
    }
  };

  const deleteFinancialTransaction = async (id: string): Promise<void> => {
    try {
      await api.deleteFinancialTransaction(id);
      setFinancialTransactions((prev) => prev.filter((t) => t.id !== id));
      notify('Lançamento excluído do caixa.', 'info');
    } catch (err: any) {
      notify('Erro ao excluir lançamento.', 'error');
      throw err;
    }
  };

  const createFinancialBill = async (data: Partial<FinancialBill>): Promise<FinancialBill> => {
    try {
      const bill = await api.createFinancialBill(data);
      setFinancialBills((prev) => [bill, ...prev.filter((b) => b.id !== bill.id)]);
      notify(bill.type === 'a_pagar' ? 'Conta a pagar cadastrada!' : 'Conta a receber cadastrada!', 'success');
      return bill;
    } catch (err: any) {
      notify('Erro ao cadastrar conta/previsão.', 'error');
      throw err;
    }
  };

  const updateFinancialBill = async (id: string, updates: Partial<FinancialBill>): Promise<void> => {
    try {
      await api.updateFinancialBill(id, updates);
      const updatedAt = new Date().toISOString();
      setFinancialBills((prev) =>
        prev.map((b) => (b.id === id ? { ...b, ...updates, updatedAt } : b))
      );
      notify('Conta/Previsão atualizada!', 'success');
    } catch (err: any) {
      notify('Erro ao atualizar conta.', 'error');
      throw err;
    }
  };

  const deleteFinancialBill = async (id: string): Promise<void> => {
    try {
      await api.deleteFinancialBill(id);
      setFinancialBills((prev) => prev.filter((b) => b.id !== id));
      notify('Conta/Previsão removida.', 'info');
    } catch (err: any) {
      notify('Erro ao excluir conta.', 'error');
      throw err;
    }
  };

  const settleFinancialBill = async (
    bill: FinancialBill,
    paymentMethod: FinancialPaymentMethod = 'pix',
    createTx: boolean = true
  ): Promise<FinancialTransaction | null> => {
    try {
      const tx = await api.settleFinancialBill(bill, paymentMethod, createTx);
      const now = new Date().toISOString();
      setFinancialBills((prev) =>
        prev.map((b) =>
          b.id === bill.id ? { ...b, status: 'pago', paidAt: now, updatedAt: now } : b
        )
      );
      if (tx) {
        setFinancialTransactions((prev) => [tx, ...prev.filter((t) => t.id !== tx.id)]);
      }
      notify(bill.type === 'a_pagar' ? 'Conta liquidada com sucesso!' : 'Recebimento confirmado com sucesso!', 'success');
      return tx;
    } catch (err: any) {
      notify('Erro ao liquidar conta.', 'error');
      throw err;
    }
  };

  // Screen Transmission to Projector / External Screen (Desktop only)
  const [isTransmitting, setIsTransmitting] = useState(false);
  const [transmissionStream, setTransmissionStream] = useState<MediaStream | null>(null);

  const stopTransmission = useCallback(() => {
    if (transmissionStream) {
      transmissionStream.getTracks().forEach((track) => {
        track.stop();
      });
    }
    setTransmissionStream(null);
    setIsTransmitting(false);
    notify('Transmissão para a tela encerrada.', 'info');
  }, [transmissionStream, notify]);

  const startTransmission = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      notify('Transmissão de tela: opção exclusiva para computador/notebook (conectado ao telão ou projetor da igreja).', 'info');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: 'monitor',
        },
        audio: false,
      });

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          stopTransmission();
        };
      }

      setTransmissionStream(stream);
      setIsTransmitting(true);
      notify('Transmissão para a tela iniciada com sucesso!', 'success');
    } catch (err: any) {
      if (err.name !== 'NotAllowedError') {
        notify('Erro ao iniciar transmissão para a tela.', 'error');
      }
    }
  }, [notify, stopTransmission]);

  const toggleTransmission = useCallback(async () => {
    if (isTransmitting) {
      stopTransmission();
    } else {
      await startTransmission();
    }
  }, [isTransmitting, startTransmission, stopTransmission]);

  useEffect(() => {
    return () => {
      if (transmissionStream) {
        transmissionStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [transmissionStream]);

  const updateUserProfile = useCallback(
    async (updates: { name?: string; avatar?: string }) => {
      if (!user) return;
      await api.updateUser(user.uid, updates);
      const updated: User = {
        ...user,
        ...(updates.name ? { name: updates.name } : {}),
        ...(updates.avatar ? { avatar: updates.avatar } : {}),
        updatedAt: new Date().toISOString(),
      };
      setUser(updated);
      try {
        localStorage.setItem('ptb_session_user', JSON.stringify(updated));
      } catch {}
    },
    [user]
  );

  const openDriveSection = useCallback(
    (
      section: 'home' | 'albums' | 'folders' | 'links' | 'favorites' = 'home',
      driveId?: string | null
    ) => {
      setDriveInitialSection(section);
      setDriveInitialId(driveId ?? null);
      setActiveTab('files');
    },
    [setActiveTab]
  );

  const clearDriveTarget = useCallback(() => {
    setDriveInitialSection('home');
    setDriveInitialId(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        loginWithEmail,
        registerWithEmail,
        logout,
        resetPassword,
        updateUserProfile,
        theme,
        toggleTheme,
        activeTab,
        setActiveTab,
        storageStats,
        refreshStats,
        allFiles,
        filesLoading,
        hasMoreFiles,
        loadingMoreFiles,
        loadMoreFiles,
        ensureMediaLoaded,
        upsertLocalFile,
        patchLocalFile,
        removeLocalFile,
        isRealtimeActive,
        firestoreQuotaExceeded,
        quotaAlertMessage,
        folders,
        refreshFolders,
        upsertLocalFolder,
        patchLocalFolder,
        removeLocalFolder,
        trashLocalFolderSubtree,
        restoreLocalFolderSubtree,
        events,
        refreshEvents,
        upsertLocalEvent,
        patchLocalEvent,
        removeLocalEvent,
        teamTasks,
        teamNotes,
        tasksLoading,
        ensureTasksAndNotesLoaded,
        createTeamTask,
        updateTeamTask,
        toggleTaskComplete,
        deleteTeamTask,
        createBatchTeamTasks,
        batchUpdateTaskStatus,
        batchDeleteTeamTasks,
        createTeamNote,
        updateTeamNote,
        deleteTeamNote,
        financialTransactions,
        financialBills,
        financesLoading,
        ensureFinancesLoaded,
        createFinancialTransaction,
        updateFinancialTransaction,
        deleteFinancialTransaction,
        createFinancialBill,
        updateFinancialBill,
        deleteFinancialBill,
        settleFinancialBill,
        canAccessFinances,
        activeFolderId,
        setActiveFolderId,
        activeEventId,
        setActiveEventId,
        searchQuery,
        setSearchQuery,
        selectedTag,
        setSelectedTag,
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
        isUploadOpen,
        openUpload,
        closeUpload,
        uploadFolderId,
        uploadEventId,
        detailFile,
        setDetailFile,
        lightboxFile,
        setLightboxFile,
        videoPlayerFile,
        setVideoPlayerFile,
        audioPlayerFile,
        setAudioPlayerFile,
        shareTarget,
        setShareTarget,
        toasts,
        notify,
        dismissToast,
        confirmDialog: confirmState
          ? {
              title: confirmState.title,
              message: confirmState.message,
              confirmLabel: confirmState.confirmLabel,
              cancelLabel: confirmState.cancelLabel,
              danger: confirmState.danger,
            }
          : null,
        requestConfirm,
        resolveConfirm,
        openExternalUrl,
        mobileMenuOpen,
        setMobileMenuOpen,
        isTransmitting,
        transmissionStream,
        startTransmission,
        stopTransmission,
        toggleTransmission,
        myDrive,
        myAlbumsCount,
        driveInitialSection,
        driveInitialId,
        openDriveSection,
        clearDriveTarget,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
