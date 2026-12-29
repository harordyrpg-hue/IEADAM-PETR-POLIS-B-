import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ChevronRight,
  Edit2,
  ExternalLink,
  FolderOpen,
  Images,
  Link2,
  Plus,
  Search,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { MediaDrive, MediaDriveItem, MediaDriveItemKind, User } from '../../types.js';
import { api } from '../../services/api.js';
import { getDefaultTabForUser } from '../../utils/accessControl.js';
import {
  PublicGalleryAlbum,
  buildAlbumPublicPath,
  formatAlbumDatePtBr,
  getCachedPublicGalleryAlbums,
  loadPublicGalleryAlbums,
  resolveAlbumEventDate,
  savePublicGalleryAlbums,
  subscribePublicGalleryAlbums,
} from '../../utils/driveFolderUtils.js';
import { buildPublicUrl } from '../../utils/publicUrl.js';
import { HubHeader, HubMenuRow } from '../ui/HubMenuRow.js';

export type MediaDriveSection = 'home' | 'albums' | 'folders' | 'links' | 'favorites';

interface MediaDriveViewProps {
  initialSection?: MediaDriveSection;
  initialDriveId?: string | null;
  onConsumeDeepLink?: () => void;
  onOpenLegacyFiles: () => void;
}

function getPersonInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function getShortDisplayName(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  return parts[0] || name || 'Mídia';
}

function isAlbumOwnedByDrive(album: PublicGalleryAlbum, drive: MediaDrive): boolean {
  const ids = new Set<string>();
  if (drive.ownerUid) ids.add(drive.ownerUid);
  if (drive.ownerAuthUid) ids.add(drive.ownerAuthUid);
  if (ids.size === 0) return false;
  return Boolean(
    (album.ownerUid && ids.has(album.ownerUid)) ||
      (album.createdByUid && ids.has(album.createdByUid))
  );
}

export const MediaDriveView: React.FC<MediaDriveViewProps> = ({
  initialSection = 'home',
  initialDriveId = null,
  onConsumeDeepLink,
  onOpenLegacyFiles,
}) => {
  const { user, setActiveTab, notify, requestConfirm } = useApp();
  const isSuperAdmin = user?.role === 'super_admin';

  const [drives, setDrives] = useState<MediaDrive[]>([]);
  const [items, setItems] = useState<MediaDriveItem[]>([]);
  const [usersForLinking, setUsersForLinking] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedDriveId, setSelectedDriveId] = useState<string | null>(
    isSuperAdmin && initialDriveId ? initialDriveId : null
  );
  const [activeSection, setActiveSection] = useState<MediaDriveSection>(initialSection);

  // Albums state (for Meus álbuns)
  const [albums, setAlbums] = useState<PublicGalleryAlbum[]>(getCachedPublicGalleryAlbums);
  const [legacyAlbumToAssign, setLegacyAlbumToAssign] = useState<string>('');
  const [assigningAlbum, setAssigningAlbum] = useState(false);

  // Super Admin: Add person modal / Edit person modal
  const [isAddPersonOpen, setIsAddPersonOpen] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [newPersonOwnerUid, setNewPersonOwnerUid] = useState('');
  const [savingPerson, setSavingPerson] = useState(false);

  const [isEditPersonOpen, setIsEditPersonOpen] = useState(false);
  const [editPersonName, setEditPersonName] = useState('');
  const [editPersonOwnerUid, setEditPersonOwnerUid] = useState('');

  // Inline "Ao adicionar" state for folders & links (Screen 3)
  const [inlineItemName, setInlineItemName] = useState('');
  const [inlineItemUrl, setInlineItemUrl] = useState('');
  const [savingInlineItem, setSavingInlineItem] = useState(false);
  const inlineNameRef = useRef<HTMLInputElement | null>(null);

  // Quick "+ Adicionar link do drive" modal (Screen 2)
  const [isAddLinkModalOpen, setIsAddLinkModalOpen] = useState(false);
  const [modalItemKind, setModalItemKind] = useState<MediaDriveItemKind>('folder');
  const [modalItemName, setModalItemName] = useState('');
  const [modalItemUrl, setModalItemUrl] = useState('');

  // Edit existing item modal
  const [editingItem, setEditingItem] = useState<MediaDriveItem | null>(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemUrl, setEditItemUrl] = useState('');
  const [editItemKind, setEditItemKind] = useState<MediaDriveItemKind>('folder');
  const [savingEditItem, setSavingEditItem] = useState(false);

  useEffect(() => {
    setActiveSection(initialSection);
    if (isSuperAdmin) {
      setSelectedDriveId(initialDriveId || null);
    }
  }, [initialSection, initialDriveId, isSuperAdmin]);

  useEffect(() => {
    if (initialDriveId || initialSection !== 'home') {
      // Clear consumed target cleanly on unmount so subsequent Sidebar visits open hub
      return () => {
        onConsumeDeepLink?.();
      };
    }
    return undefined;
  }, [initialDriveId, initialSection, onConsumeDeepLink]);

  const fetchDrivesData = useCallback(async (queryText = '') => {
    try {
      const result = await api.listMediaDrives(isSuperAdmin ? queryText : '');
      setDrives(result.drives);
      setItems(result.items);
      if (isSuperAdmin) {
        setUsersForLinking(result.usersForLinking);
      } else {
        setUsersForLinking([]);
      }
    } catch (err: any) {
      notify(err?.message || 'Erro ao carregar drives da equipe.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, notify]);

  useEffect(() => {
    if (!user) {
      setDrives([]);
      setItems([]);
      setUsersForLinking([]);
      setSelectedDriveId(null);
      return;
    }
    setLoading(true);
    void fetchDrivesData(isSuperAdmin ? searchTerm : '');
    const unsub = api.subscribeMediaDrives(user, () => {
      void fetchDrivesData(isSuperAdmin ? searchTerm : '');
    });
    return () => {
      unsub();
    };
  }, [user?.uid, isSuperAdmin, fetchDrivesData, searchTerm]);

  useEffect(() => {
    loadPublicGalleryAlbums().then(setAlbums).catch(() => {});
    const unsubAlbums = subscribePublicGalleryAlbums((updated) => {
      if (updated.length > 0) setAlbums(updated);
    });
    return () => unsubAlbums();
  }, []);

  // Regular users NEVER browse other drives — bind strictly to their own single drive
  const effectiveDrive = useMemo(() => {
    if (isSuperAdmin) {
      return drives.find((d) => d.id === selectedDriveId) || null;
    }
    if (!user) return null;
    const own = drives.find(
      (d) => d.ownerUid === user.uid || (user.authUid && d.ownerAuthUid === user.authUid)
    );
    return own || drives[0] || null;
  }, [isSuperAdmin, drives, selectedDriveId, user]);

  // If non-super-admin had no drives returned, clear any stale selected ID
  useEffect(() => {
    if (!isSuperAdmin) {
      setSelectedDriveId(effectiveDrive?.id || null);
    }
  }, [isSuperAdmin, effectiveDrive?.id]);

  const driveItems = useMemo(() => {
    if (!effectiveDrive) return [];
    return items.filter((it) => it.driveId === effectiveDrive.id);
  }, [items, effectiveDrive]);

  const folderItems = useMemo(
    () => driveItems.filter((it) => it.kind === 'folder'),
    [driveItems]
  );
  const linkItems = useMemo(
    () => driveItems.filter((it) => it.kind === 'useful_link'),
    [driveItems]
  );
  const favoriteItems = useMemo(
    () => driveItems.filter((it) => it.isFavorite),
    [driveItems]
  );

  const driveOwnedAlbums = useMemo(() => {
    if (!effectiveDrive) return [];
    return albums.filter((a) => isAlbumOwnedByDrive(a, effectiveDrive));
  }, [albums, effectiveDrive]);

  const assignableLegacyAlbums = useMemo(() => {
    if (!isSuperAdmin || !effectiveDrive || !effectiveDrive.ownerUid) return [];
    return albums.filter((a) => !isAlbumOwnedByDrive(a, effectiveDrive));
  }, [isSuperAdmin, albums, effectiveDrive]);

  const handleCreatePersonDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newPersonName.trim();
    if (!cleanName) {
      notify('Informe o nome da pessoa.', 'error');
      return;
    }
    const chosenUser = usersForLinking.find((u) => u.uid === newPersonOwnerUid) || null;
    setSavingPerson(true);
    try {
      const created = await api.createMediaDrive({
        name: cleanName,
        ownerUid: chosenUser ? chosenUser.uid : null,
        ownerUser: chosenUser,
      });
      setDrives((prev) =>
        [...prev.filter((d) => d.id !== created.id), created].sort((a, b) =>
          a.name.localeCompare(b.name, 'pt-BR')
        )
      );
      setNewPersonName('');
      setNewPersonOwnerUid('');
      setIsAddPersonOpen(false);
      notify(`Drive de ${created.name} adicionado.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao criar drive.', 'error');
    } finally {
      setSavingPerson(false);
    }
  };

  const handleSaveEditPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveDrive) return;
    const cleanName = editPersonName.trim();
    if (!cleanName) {
      notify('Informe o nome.', 'error');
      return;
    }
    const chosenUser = usersForLinking.find((u) => u.uid === editPersonOwnerUid) || null;
    setSavingPerson(true);
    try {
      const updated = await api.updateMediaDrive(effectiveDrive.id, {
        name: cleanName,
        ownerUid: chosenUser ? chosenUser.uid : null,
        ownerUser: chosenUser,
      });
      setDrives((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setIsEditPersonOpen(false);
      notify('Configurações do drive atualizadas.', 'success');
      void fetchDrivesData(searchTerm);
    } catch (err: any) {
      notify(err?.message || 'Erro ao atualizar drive.', 'error');
    } finally {
      setSavingPerson(false);
    }
  };

  const handleDeletePersonDrive = async (drive: MediaDrive) => {
    const ok = await requestConfirm({
      title: `Excluir drive de ${drive.name}`,
      message: `Deseja remover o drive de ${drive.name} e seus links cadastrados? Álbuns e arquivos antigos não serão apagados.`,
      confirmLabel: 'Excluir drive',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteMediaDrive(drive.id);
      setDrives((prev) => prev.filter((d) => d.id !== drive.id));
      setItems((prev) => prev.filter((it) => it.driveId !== drive.id));
      setSelectedDriveId(null);
      setIsEditPersonOpen(false);
      notify(`Drive de ${drive.name} removido.`, 'info');
    } catch (err: any) {
      notify(err?.message || 'Erro ao excluir drive.', 'error');
    }
  };

  const handleSaveInlineItem = async (targetKind: MediaDriveItemKind) => {
    if (!effectiveDrive) return;
    const cleanName = inlineItemName.trim();
    const cleanUrl = inlineItemUrl.trim();
    if (!cleanName && !cleanUrl) {
      inlineNameRef.current?.focus();
      notify('Preencha o nome e o link do drive abaixo.', 'info');
      return;
    }
    if (!cleanName || !cleanUrl) {
      notify('Informe o nome e o link do drive.', 'error');
      return;
    }
    setSavingInlineItem(true);
    try {
      const created = await api.addMediaDriveItem(effectiveDrive.id, {
        kind: targetKind,
        name: cleanName,
        url: cleanUrl,
      });
      setItems((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
      setInlineItemName('');
      setInlineItemUrl('');
      notify(
        targetKind === 'folder' ? 'Pasta adicionada ao drive.' : 'Link adicionado ao drive.',
        'success'
      );
    } catch (err: any) {
      notify(err?.message || 'Verifique o link informado e tente novamente.', 'error');
    } finally {
      setSavingInlineItem(false);
    }
  };

  const handleSaveModalItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveDrive) return;
    const cleanName = modalItemName.trim();
    const cleanUrl = modalItemUrl.trim();
    if (!cleanName || !cleanUrl) {
      notify('Informe o nome e o link do drive.', 'error');
      return;
    }
    setSavingInlineItem(true);
    try {
      const created = await api.addMediaDriveItem(effectiveDrive.id, {
        kind: modalItemKind,
        name: cleanName,
        url: cleanUrl,
      });
      setItems((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
      setModalItemName('');
      setModalItemUrl('');
      setIsAddLinkModalOpen(false);
      notify('Link salvo no drive.', 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao adicionar link do drive.', 'error');
    } finally {
      setSavingInlineItem(false);
    }
  };

  const handleToggleItemFavorite = async (item: MediaDriveItem) => {
    if (!effectiveDrive) return;
    const nextFav = !item.isFavorite;
    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, isFavorite: nextFav } : it)));
    try {
      await api.updateMediaDriveItem(effectiveDrive.id, item.id, { isFavorite: nextFav });
    } catch (err: any) {
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, isFavorite: item.isFavorite } : it)));
      notify(err?.message || 'Erro ao atualizar favoritos.', 'error');
    }
  };

  const handleSaveEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveDrive || !editingItem) return;
    const cleanName = editItemName.trim();
    const cleanUrl = editItemUrl.trim();
    if (!cleanName || !cleanUrl) {
      notify('Informe o nome e o link do drive.', 'error');
      return;
    }
    setSavingEditItem(true);
    try {
      const updated = await api.updateMediaDriveItem(effectiveDrive.id, editingItem.id, {
        name: cleanName,
        url: cleanUrl,
        kind: editItemKind,
      });
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
      setEditingItem(null);
      notify('Link atualizado.', 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao atualizar item.', 'error');
    } finally {
      setSavingEditItem(false);
    }
  };

  const handleDeleteItem = async (item: MediaDriveItem) => {
    if (!effectiveDrive) return;
    const ok = await requestConfirm({
      title: 'Excluir do drive',
      message: `Deseja remover "${item.name}" deste drive? A pasta original no drive não é apagada.`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteMediaDriveItem(effectiveDrive.id, item.id);
      setItems((prev) => prev.filter((it) => it.id !== item.id));
      notify('Item removido do drive.', 'info');
    } catch (err: any) {
      notify(err?.message || 'Erro ao remover item.', 'error');
    }
  };

  const handleAssignLegacyAlbum = async () => {
    if (!isSuperAdmin || !effectiveDrive?.ownerUid || !legacyAlbumToAssign) return;
    setAssigningAlbum(true);
    try {
      const nextAlbums = albums.map((a) =>
        a.slug === legacyAlbumToAssign ? { ...a, ownerUid: effectiveDrive.ownerUid } : a
      );
      const saved = await savePublicGalleryAlbums(nextAlbums);
      setAlbums(saved);
      setLegacyAlbumToAssign('');
      notify(`Álbum vinculado ao drive de ${effectiveDrive.name}.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao vincular álbum antigo.', 'error');
    } finally {
      setAssigningAlbum(false);
    }
  };

  const renderDriveItemCard = (item: MediaDriveItem) => (
    <div
      key={item.id}
      className="ptb-card px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors"
    >
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex-1 min-w-0 text-left group"
        title={`Abrir no drive: ${item.name}`}
      >
        <div className="text-[15px] font-bold text-ptb-text leading-snug truncate group-hover:text-ptb-gold-text transition-colors">
          {item.name}
        </div>
        <div className="text-xs text-ptb-text-secondary truncate mt-0.5">
          {item.kind === 'folder' ? 'Pasta do drive' : 'Link útil do drive'}
        </div>
      </a>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => void handleToggleItemFavorite(item)}
          title={item.isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
          aria-label={item.isFavorite ? 'Remover dos favoritos' : 'Favoritar'}
          className={`p-2 rounded-lg transition-colors cursor-pointer ${
            item.isFavorite
              ? 'text-[#f5b50a]'
              : 'text-ptb-text-secondary hover:text-ptb-gold-text hover:bg-ptb-surface-hover'
          }`}
        >
          <Star className={`w-4 h-4 ${item.isFavorite ? 'fill-[#f5b50a]' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => {
            setEditingItem(item);
            setEditItemName(item.name);
            setEditItemUrl(item.url);
            setEditItemKind(item.kind);
          }}
          title="Editar"
          aria-label="Editar link"
          className="p-2 rounded-lg text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface-hover transition-colors cursor-pointer"
        >
          <Edit2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => void handleDeleteItem(item)}
          title="Excluir"
          aria-label="Excluir link"
          className="p-2 rounded-lg text-ptb-text-secondary hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>

        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          title="Abrir no drive"
          aria-label="Abrir no drive"
          className="p-1.5 text-ptb-gold-text"
        >
          <ChevronRight className="w-4 h-4" />
        </a>
      </div>
    </div>
  );

  // ==========================================================
  // REGULAR USER WITH NO LINKED DRIVE YET
  // ==========================================================
  if (!loading && !isSuperAdmin && !effectiveDrive) {
    return (
      <div className="space-y-5 max-w-2xl mx-auto animate-in fade-in duration-200">
        <HubHeader
          title="Drive da Mídia"
          backLabel="Voltar para o início"
          onBack={() => setActiveTab(getDefaultTabForUser(user))}
        />

        <div className="ptb-card p-6 text-center space-y-2">
          <FolderOpen className="w-10 h-10 text-ptb-gold-text mx-auto" />
          <h2 className="text-base font-bold text-ptb-text">
            Nenhum drive vinculado à sua conta
          </h2>
          <p className="text-xs text-ptb-text-secondary max-w-sm mx-auto leading-relaxed">
            Peça ao Super Administrador para vincular seu drive particular à sua conta cadastrada.
          </p>
        </div>

        <HubMenuRow
          icon={Archive}
          title="Arquivos antigos"
          description="Recentes, favoritos, compartilhados e lixeira"
          onClick={onOpenLegacyFiles}
        />
      </div>
    );
  }

  // ==========================================================
  // SCREEN 1: SUPER ADMIN HUB ("Drive da Mídia")
  // ==========================================================
  if (isSuperAdmin && !effectiveDrive) {
    return (
      <div className="space-y-5 max-w-2xl mx-auto animate-in fade-in duration-200">
        <HubHeader
          title="Drive da Mídia"
          backLabel="Voltar para o início"
          onBack={() => setActiveTab(getDefaultTabForUser(user))}
        />

        <p className="text-xs text-ptb-text-secondary -mt-2 px-0.5">
          Área interna da equipe
        </p>

        {/* Search input ("Buscar pessoa") */}
        <div className="relative">
          <Search className="w-4 h-4 text-ptb-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar pessoa"
            aria-label="Buscar pessoa"
            className="w-full min-h-[44px] pl-10 pr-9 bg-ptb-card border border-ptb-border focus:border-[#f5b50a] rounded-[14px] text-sm text-ptb-text placeholder:text-ptb-text-muted focus:outline-none transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              aria-label="Limpar busca"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Drives Section */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold text-ptb-text px-0.5">Drives</h2>

          {loading ? (
            <div className="ptb-card p-6 text-center text-xs text-ptb-text-secondary">
              Carregando drives da equipe...
            </div>
          ) : drives.length === 0 ? (
            <div className="ptb-card p-6 text-center text-xs text-ptb-text-secondary">
              Nenhuma pessoa encontrada.
            </div>
          ) : (
            <div className="space-y-2.5">
              {drives.map((drive) => (
                <button
                  key={drive.id}
                  type="button"
                  onClick={() => {
                    setSelectedDriveId(drive.id);
                    setActiveSection('home');
                  }}
                  className="w-full ptb-card px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-full border-2 border-[#f5b50a] bg-ptb-surface flex items-center justify-center shrink-0 overflow-hidden">
                      {drive.ownerAvatar ? (
                        <img
                          src={drive.ownerAvatar}
                          alt={drive.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-extrabold text-ptb-text">
                          {getPersonInitials(drive.name)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-ptb-text leading-snug truncate">
                        Drive de {drive.name}
                      </div>
                      <div className="text-xs text-ptb-text-secondary truncate mt-0.5">
                        {drive.ownerUid
                          ? 'Abrir drive'
                          : 'Abrir drive · conta não vinculada'}
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsAddPersonOpen(true)}
            className="w-full min-h-[48px] rounded-[16px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Adicionar pessoa</span>
          </button>
        </section>

        {/* Preserved Legacy Archive Section */}
        <section className="space-y-2.5 pt-2 border-t border-ptb-border">
          <h2 className="text-sm font-bold text-ptb-text px-0.5">Acervo anterior</h2>
          <HubMenuRow
            icon={Archive}
            title="Arquivos antigos"
            description="Recentes, favoritos, compartilhados e lixeira"
            onClick={onOpenLegacyFiles}
          />
        </section>

        {/* Add Person Modal */}
        {isAddPersonOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setIsAddPersonOpen(false)}
          >
            <div
              className="w-full max-w-md ptb-card p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-ptb-gold-text" />
                  <h3 className="text-sm font-bold text-ptb-text">Adicionar pessoa ao drive</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddPersonOpen(false)}
                  className="p-1 text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleCreatePersonDrive(e)} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ptb-text-secondary block">
                    Nome
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                    placeholder="Ex.: Kamily Uchôa"
                    className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border-strong focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ptb-text-secondary block">
                    Vincular à conta cadastrada (opcional)
                  </label>
                  <select
                    value={newPersonOwnerUid}
                    onChange={(e) => setNewPersonOwnerUid(e.target.value)}
                    className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border-strong focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text focus:outline-none"
                  >
                    <option value="">Deixar para vincular depois</option>
                    {usersForLinking.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.name} ({u.email})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-ptb-text-muted leading-relaxed">
                    Somente contas já existentes podem ser vinculadas. Nenhuma conta nova é criada aqui.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAddPersonOpen(false)}
                    className="px-4 min-h-[40px] rounded-xl bg-ptb-surface text-ptb-text text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingPerson || !newPersonName.trim()}
                    className="px-5 min-h-[40px] rounded-xl bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingPerson ? 'Salvando...' : 'Criar drive'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Fallback while loading a regular user's own drive
  if (!effectiveDrive) {
    return (
      <div className="space-y-5 max-w-2xl mx-auto animate-in fade-in duration-200">
        <HubHeader
          title="Drive da Mídia"
          backLabel="Voltar para o início"
          onBack={() => setActiveTab(getDefaultTabForUser(user))}
        />
        <div className="ptb-card p-8 text-center text-xs text-ptb-text-secondary">
          Carregando seu drive...
        </div>
      </div>
    );
  }

  const shortDriveName = getShortDisplayName(effectiveDrive.name);

  // ==========================================================
  // SCREEN 3 & SUB-SECTIONS INSIDE A DRIVE
  // ==========================================================
  if (activeSection !== 'home') {
    const sectionTitles: Record<Exclude<MediaDriveSection, 'home'>, string> = {
      albums: 'Meus álbuns',
      folders: 'Arquivos particulares',
      links: 'Links úteis',
      favorites: 'Favoritos',
    };

    return (
      <div className="space-y-5 max-w-2xl mx-auto animate-in fade-in duration-200">
        <HubHeader
          title={sectionTitles[activeSection]}
          backLabel={`Voltar para Drive de ${shortDriveName}`}
          onBack={() => setActiveSection('home')}
        />

        {/* SECTION: ARQUIVOS PARTICULARES OR LINKS ÚTEIS (Screen 3) */}
        {(activeSection === 'folders' || activeSection === 'links') && (() => {
          const targetKind: MediaDriveItemKind = activeSection === 'folders' ? 'folder' : 'useful_link';
          const list = activeSection === 'folders' ? folderItems : linkItems;
          const addBtnLabel =
            activeSection === 'folders' ? '+ Adicionar pasta' : '+ Adicionar link';
          const emptyLabel =
            activeSection === 'folders'
              ? 'Nenhuma pasta do drive adicionada ainda.'
              : 'Nenhum link útil adicionado ainda.';

          return (
            <div className="space-y-4">
              {list.length === 0 ? (
                <div className="ptb-card p-6 text-center text-xs text-ptb-text-secondary">
                  {emptyLabel}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {list.map((it) => renderDriveItemCard(it))}
                </div>
              )}

              <button
                type="button"
                disabled={savingInlineItem}
                onClick={() => void handleSaveInlineItem(targetKind)}
                className="w-full min-h-[48px] rounded-[16px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm transition-colors active:scale-[0.99] cursor-pointer disabled:opacity-50"
              >
                {savingInlineItem ? 'Salvando...' : addBtnLabel}
              </button>

              {/* "Ao adicionar" inline card matching mockup */}
              <div className="space-y-2.5 pt-1">
                <h2 className="text-xs font-bold text-ptb-text px-0.5">Ao adicionar</h2>

                <div className="ptb-card p-4 space-y-2.5">
                  <label className="text-[11px] font-semibold text-ptb-text-secondary block">
                    Nome
                  </label>
                  <input
                    ref={inlineNameRef}
                    type="text"
                    value={inlineItemName}
                    onChange={(e) => setInlineItemName(e.target.value)}
                    placeholder={
                      activeSection === 'folders'
                        ? 'Ex.: Fotos de Natal'
                        : 'Ex.: Manual da equipe'
                    }
                    className="w-full bg-transparent text-sm font-medium text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
                  />
                </div>

                <div className="ptb-card p-4 space-y-2.5">
                  <label className="text-[11px] font-semibold text-ptb-text-secondary block">
                    Link do drive
                  </label>
                  <input
                    type="url"
                    inputMode="url"
                    autoCapitalize="none"
                    autoCorrect="off"
                    value={inlineItemUrl}
                    onChange={(e) => setInlineItemUrl(e.target.value)}
                    placeholder="Cole o link aqui"
                    className="w-full bg-transparent text-sm font-medium text-ptb-text placeholder:text-ptb-text-muted focus:outline-none"
                  />
                </div>

                {(inlineItemName.trim() || inlineItemUrl.trim()) && (
                  <button
                    type="button"
                    disabled={savingInlineItem}
                    onClick={() => void handleSaveInlineItem(targetKind)}
                    className="w-full min-h-[44px] rounded-[14px] bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-gold-border text-ptb-gold-text font-bold text-xs cursor-pointer"
                  >
                    {savingInlineItem ? 'Salvando...' : 'Salvar no drive'}
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* SECTION: FAVORITOS */}
        {activeSection === 'favorites' && (
          <div className="space-y-2.5">
            {favoriteItems.length === 0 ? (
              <div className="ptb-card p-6 text-center text-xs text-ptb-text-secondary">
                Nenhum item favoritado ainda. Toque na estrela de uma pasta ou link do drive para deixá-lo aqui.
              </div>
            ) : (
              favoriteItems.map((it) => renderDriveItemCard(it))
            )}
          </div>
        )}

        {/* SECTION: MEUS ÁLBUNS */}
        {activeSection === 'albums' && (
          <div className="space-y-4">
            {!effectiveDrive.ownerUid && (
              <div className="ptb-card p-4 text-xs text-ptb-text-secondary leading-relaxed">
                {isSuperAdmin
                  ? 'Vincule este drive a uma conta cadastrada para listar e gerenciar os álbuns criados pela pessoa.'
                  : 'Sua conta ainda não está vinculada aos álbuns.'}
              </div>
            )}

            {driveOwnedAlbums.length === 0 ? (
              <div className="ptb-card p-6 text-center space-y-2">
                <Images className="w-8 h-8 text-ptb-gold-text mx-auto" />
                <p className="text-sm font-bold text-ptb-text">
                  Nenhum álbum vinculado a este drive
                </p>
                <p className="text-xs text-ptb-text-secondary">
                  Os álbuns criados pela pessoa aparecem aqui automaticamente.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {driveOwnedAlbums.map((album) => {
                  const dateLabel = formatAlbumDatePtBr(resolveAlbumEventDate(album));
                  const publicHref = buildPublicUrl(buildAlbumPublicPath(album.slug));
                  return (
                    <div
                      key={album.slug}
                      className="ptb-card p-4 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => setActiveTab('albums')}
                        className="flex-1 min-w-0 text-left cursor-pointer group"
                      >
                        <div className="text-[15px] font-bold text-ptb-text group-hover:text-ptb-gold-text transition-colors truncate">
                          {album.title}
                        </div>
                        <div className="text-xs text-ptb-text-secondary mt-0.5 font-mono tabular-nums truncate">
                          {dateLabel} · {album.driveFolders.length}{' '}
                          {album.driveFolders.length === 1 ? 'pasta' : 'pastas'}
                        </div>
                      </button>

                      <a
                        href={publicHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir página do álbum"
                        className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border text-xs font-semibold text-ptb-text shrink-0"
                      >
                        <span>Abrir</span>
                        <ExternalLink className="w-3.5 h-3.5 text-ptb-gold-text" />
                      </a>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Super Admin manual legacy album assignment (NEVER inferred from responsible string) */}
            {isSuperAdmin && effectiveDrive.ownerUid && assignableLegacyAlbums.length > 0 && (
              <div className="ptb-card p-4 space-y-3 border-t border-ptb-border">
                <div className="space-y-0.5">
                  <h3 className="text-xs font-bold text-ptb-text">
                    Vincular álbum antigo a {effectiveDrive.name}
                  </h3>
                  <p className="text-[11px] text-ptb-text-secondary">
                    Escolha manualmente qual álbum antigo pertence a este drive.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={legacyAlbumToAssign}
                    onChange={(e) => setLegacyAlbumToAssign(e.target.value)}
                    disabled={assigningAlbum}
                    className="flex-1 min-h-[40px] px-3 bg-ptb-bg border border-ptb-border-strong rounded-xl text-xs text-ptb-text focus:outline-none focus:border-[#f5b50a]"
                  >
                    <option value="">Selecionar álbum existente...</option>
                    {assignableLegacyAlbums.map((a) => (
                      <option key={a.slug} value={a.slug}>
                        {a.title} ({formatAlbumDatePtBr(resolveAlbumEventDate(a))})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!legacyAlbumToAssign || assigningAlbum}
                    onClick={() => void handleAssignLegacyAlbum()}
                    className="px-4 min-h-[40px] rounded-xl bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {assigningAlbum ? 'Vinculando...' : 'Vincular'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Edit item modal */}
        {editingItem && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setEditingItem(null)}
          >
            <div
              className="w-full max-w-md ptb-card p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ptb-text">Editar link do drive</h3>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="p-1 text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={(e) => void handleSaveEditItem(e)} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ptb-text-secondary block">
                    Categoria
                  </label>
                  <select
                    value={editItemKind}
                    onChange={(e) => setEditItemKind(e.target.value as MediaDriveItemKind)}
                    className="w-full min-h-[40px] px-3 bg-ptb-bg border border-ptb-border-strong rounded-xl text-xs text-ptb-text focus:outline-none focus:border-[#f5b50a]"
                  >
                    <option value="folder">Arquivos particulares (pasta do drive)</option>
                    <option value="useful_link">Links úteis</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ptb-text-secondary block">
                    Nome
                  </label>
                  <input
                    type="text"
                    required
                    value={editItemName}
                    onChange={(e) => setEditItemName(e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-ptb-bg border border-ptb-border-strong rounded-xl text-xs text-ptb-text focus:outline-none focus:border-[#f5b50a]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-ptb-text-secondary block">
                    Link do drive
                  </label>
                  <input
                    type="url"
                    required
                    value={editItemUrl}
                    onChange={(e) => setEditItemUrl(e.target.value)}
                    className="w-full min-h-[40px] px-3 bg-ptb-bg border border-ptb-border-strong rounded-xl text-xs text-ptb-text focus:outline-none focus:border-[#f5b50a]"
                  />
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-4 min-h-[40px] rounded-xl bg-ptb-surface text-ptb-text text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingEditItem}
                    className="px-5 min-h-[40px] rounded-xl bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingEditItem ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================================
  // SCREEN 2: PERSON'S DRIVE HOME ("Drive de [Nome]")
  // ==========================================================
  return (
    <div className="space-y-5 max-w-2xl mx-auto animate-in fade-in duration-200">
      <HubHeader
        title={`Drive de ${shortDriveName}`}
        backLabel={isSuperAdmin ? 'Voltar para Drive da Mídia' : 'Voltar para o início'}
        onBack={() => {
          if (isSuperAdmin) {
            setSelectedDriveId(null);
            setActiveSection('home');
          } else {
            setActiveTab(getDefaultTabForUser(user));
          }
        }}
      />

      {/* Top Highlight Card (yellow top border accent matching mockup) */}
      <div className="ptb-highlight-card p-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full border-2 border-[#f5b50a] bg-[#242730] flex items-center justify-center shrink-0 overflow-hidden">
            {effectiveDrive.ownerAvatar ? (
              <img
                src={effectiveDrive.ownerAvatar}
                alt={effectiveDrive.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm font-extrabold text-white">
                {getPersonInitials(effectiveDrive.name)}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white leading-tight truncate">
              {effectiveDrive.name}
            </h2>
            <p className="text-xs ptb-highlight-muted mt-0.5 truncate">
              {effectiveDrive.ownerEmail
                ? `Drive particular · ${effectiveDrive.ownerEmail}`
                : 'Drive particular'}
            </p>
          </div>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => {
              setEditPersonName(effectiveDrive.name);
              setEditPersonOwnerUid(effectiveDrive.ownerUid || '');
              setIsEditPersonOpen(true);
            }}
            title="Vincular conta ou editar drive"
            className="px-3 min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <UserCheck className="w-3.5 h-3.5 text-[#f5b50a]" />
            <span className="hidden sm:inline">
              {effectiveDrive.ownerUid ? 'Conta vinculada' : 'Vincular conta'}
            </span>
          </button>
        )}
      </div>

      {/* Four Sections Menu (Screen 2 mockup) */}
      <div className="space-y-2.5">
        <HubMenuRow
          icon={Images}
          title="Meus álbuns"
          description="Álbuns que criei"
          badge={driveOwnedAlbums.length > 0 ? driveOwnedAlbums.length : undefined}
          onClick={() => setActiveSection('albums')}
        />

        <HubMenuRow
          icon={FolderOpen}
          title="Arquivos particulares"
          description="Pastas do drive"
          badge={folderItems.length > 0 ? folderItems.length : undefined}
          onClick={() => setActiveSection('folders')}
        />

        <HubMenuRow
          icon={Link2}
          title="Links úteis"
          description="Artes, modelos, documentos"
          badge={linkItems.length > 0 ? linkItems.length : undefined}
          onClick={() => setActiveSection('links')}
        />

        <HubMenuRow
          icon={Star}
          title="Favoritos"
          description="Acesso rápido"
          badge={favoriteItems.length > 0 ? favoriteItems.length : undefined}
          onClick={() => setActiveSection('favorites')}
        />
      </div>

      <button
        type="button"
        onClick={() => {
          setModalItemKind('folder');
          setModalItemName('');
          setModalItemUrl('');
          setIsAddLinkModalOpen(true);
        }}
        className="w-full min-h-[48px] rounded-[16px] bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] font-bold text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.99] cursor-pointer"
      >
        <Plus className="w-4 h-4 stroke-[2.5]" />
        <span>Adicionar link do drive</span>
      </button>

      {/* For regular users, provide direct access to Arquivos antigos below */}
      {!isSuperAdmin && (
        <div className="pt-2 border-t border-ptb-border">
          <HubMenuRow
            icon={Archive}
            title="Arquivos antigos"
            description="Recentes, favoritos, compartilhados e lixeira"
            onClick={onOpenLegacyFiles}
          />
        </div>
      )}

      {/* Modal: "+ Adicionar link do drive" */}
      {isAddLinkModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsAddLinkModalOpen(false)}
        >
          <div
            className="w-full max-w-md ptb-card p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ptb-text">Adicionar link do drive</h3>
              <button
                type="button"
                onClick={() => setIsAddLinkModalOpen(false)}
                className="p-1 text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveModalItem(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ptb-text-secondary block">
                  Onde salvar
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setModalItemKind('folder')}
                    className={`min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      modalItemKind === 'folder'
                        ? 'bg-ptb-gold-soft border-[#f5b50a] text-ptb-gold-text'
                        : 'bg-ptb-bg border-ptb-border text-ptb-text-secondary'
                    }`}
                  >
                    Arquivos particulares
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalItemKind('useful_link')}
                    className={`min-h-[38px] rounded-xl border text-xs font-semibold cursor-pointer ${
                      modalItemKind === 'useful_link'
                        ? 'bg-ptb-gold-soft border-[#f5b50a] text-ptb-gold-text'
                        : 'bg-ptb-bg border-ptb-border text-ptb-text-secondary'
                    }`}
                  >
                    Links úteis
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-ptb-text-secondary block">
                  Nome
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={modalItemName}
                  onChange={(e) => setModalItemName(e.target.value)}
                  placeholder="Ex.: Fotos de Natal"
                  className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border-strong focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-ptb-text-secondary block">
                  Link do drive
                </label>
                <input
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  value={modalItemUrl}
                  onChange={(e) => setModalItemUrl(e.target.value)}
                  placeholder="Cole o link aqui"
                  className="w-full min-h-[42px] px-3 bg-ptb-bg border border-ptb-border-strong focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddLinkModalOpen(false)}
                  className="px-4 min-h-[40px] rounded-xl bg-ptb-surface text-ptb-text text-xs font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingInlineItem}
                  className="px-5 min-h-[40px] rounded-xl bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingInlineItem ? 'Salvando...' : 'Adicionar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Super Admin Modal: Edit / Link Account / Delete Person */}
      {isSuperAdmin && isEditPersonOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsEditPersonOpen(false)}
        >
          <div
            className="w-full max-w-md ptb-card p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-ptb-text">
                Gerenciar drive de {effectiveDrive.name}
              </h3>
              <button
                type="button"
                onClick={() => setIsEditPersonOpen(false)}
                className="p-1 text-ptb-text-secondary hover:text-ptb-text cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEditPerson(e)} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-ptb-text-secondary block">
                  Nome exibido no drive
                </label>
                <input
                  type="text"
                  required
                  value={editPersonName}
                  onChange={(e) => setEditPersonName(e.target.value)}
                  className="w-full min-h-[40px] px-3 bg-ptb-bg border border-ptb-border-strong focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-ptb-text-secondary block">
                  Conta cadastrada vinculada
                </label>
                <select
                  value={editPersonOwnerUid}
                  onChange={(e) => setEditPersonOwnerUid(e.target.value)}
                  className="w-full min-h-[40px] px-3 bg-ptb-bg border border-ptb-border-strong focus:border-[#f5b50a] rounded-xl text-xs text-ptb-text focus:outline-none"
                >
                  <option value="">Sem conta vinculada</option>
                  {usersForLinking.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-ptb-text-muted leading-relaxed">
                  Somente esta conta vinculada (além do Super Administrador) verá e editará este drive.
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-ptb-border">
                <button
                  type="button"
                  onClick={() => void handleDeletePersonDrive(effectiveDrive)}
                  className="px-3 min-h-[40px] rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir drive</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditPersonOpen(false)}
                    className="px-4 min-h-[40px] rounded-xl bg-ptb-surface text-ptb-text text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingPerson}
                    className="px-5 min-h-[40px] rounded-xl bg-[#f5b50a] hover:bg-[#ffc31f] text-[#191b20] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingPerson ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
