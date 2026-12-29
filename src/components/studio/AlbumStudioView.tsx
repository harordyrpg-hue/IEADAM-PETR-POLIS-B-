import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  Edit2,
  ExternalLink,
  FolderPlus,
  ImagePlus,
  Lock,
  Monitor,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import type {
  AlbumExtraButton,
  AlbumFontFamily,
  AlbumStudioConfig,
  AlbumTemplateId,
  StudioAlbumRecord,
  User,
} from '../../types.js';
import { api } from '../../services/api.js';
import {
  ALBUM_FONT_OPTIONS,
  ALBUM_TEMPLATES,
  analyzeStudioContrast,
  cloneTemplateStudio,
  containsForbiddenCode,
  formatAlbumStatusLabelPt,
  getAlbumFontCss,
  getAlbumTemplateById,
  isValidStudioHttpUrl,
} from '../../utils/albumStudioPresets.js';
import {
  GalleryDriveFolder,
  PublicGalleryAlbum,
  buildDriveOpenUrl,
  buildStudioAlbumPublicPath,
  extractGoogleDriveFolderId,
  formatAlbumDatePtBr,
} from '../../utils/driveFolderUtils.js';
import { buildPublicUrl, copyTextSafely } from '../../utils/publicUrl.js';
import { getDefaultTabForUser } from '../../utils/accessControl.js';
import { StudioColorPicker } from './StudioColorPicker.js';
import { AlbumPublicRenderer } from './AlbumPublicRenderer.js';

type StudioScreen =
  | 'home'
  | 'how_to'
  | 'templates'
  | 'fonts'
  | 'colors'
  | 'content'
  | 'preview'
  | 'published'
  | 'admin_users'
  | 'admin_albums';

interface EditableFolderRow {
  id: string;
  name: string;
  url: string;
  folderId: string;
  createdAt: string;
}

interface AlbumDraftForm {
  id: string | null;
  slug: string;
  title: string;
  description: string;
  eventDate: string;
  ownerUid: string;
  ownerName: string;
  status: StudioAlbumRecord['status'];
  studio: AlbumStudioConfig;
  driveFolders: EditableFolderRow[];
}

async function compressCoverImageFile(file: File): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || 800) * scale));
        const height = Math.max(1, Math.round((img.height || 600) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Não foi possível processar a imagem.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const webp = canvas.toDataURL('image/webp', 0.82);
        const out = webp.startsWith('data:image/webp')
          ? webp
          : canvas.toDataURL('image/jpeg', 0.82);
        if (out.length > 520_000) {
          resolve(canvas.toDataURL('image/jpeg', 0.68));
        } else {
          resolve(out);
        }
      };
      img.onerror = () => reject(new Error('Formato de imagem inválido.'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Erro ao ler imagem selecionada.'));
    reader.readAsDataURL(file);
  });
}

function buildEmptyDraftForm(
  user: User | null,
  templateId: AlbumTemplateId = 'ano-novo-2027'
): AlbumDraftForm {
  const tpl = getAlbumTemplateById(templateId);
  return {
    id: null,
    slug: '',
    title: tpl.defaultTitle,
    description: tpl.defaultDescription,
    eventDate: new Date().toISOString().slice(0, 10),
    ownerUid: user?.uid || '',
    ownerName: user?.name || 'PTB Mídia',
    status: 'draft',
    studio: cloneTemplateStudio(templateId),
    driveFolders: [
      {
        id: `drv_slot_1`,
        name: 'Fotos',
        url: '',
        folderId: '',
        createdAt: new Date().toISOString(),
      },
      {
        id: `drv_slot_2`,
        name: 'Vídeos',
        url: '',
        folderId: '',
        createdAt: new Date().toISOString(),
      },
      {
        id: `drv_slot_3`,
        name: 'Louvor',
        url: '',
        folderId: '',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

function recordToDraftForm(record: StudioAlbumRecord): AlbumDraftForm {
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    description: record.description || '',
    eventDate: record.eventDate || new Date().toISOString().slice(0, 10),
    ownerUid: record.ownerUid,
    ownerName: record.ownerName,
    status: record.status,
    studio: {
      ...cloneTemplateStudio(record.studio?.templateId),
      ...record.studio,
      coverImages: [...(record.studio?.coverImages || [])],
      extraTexts: [...(record.studio?.extraTexts || [])],
      extraButtons: [...(record.studio?.extraButtons || [])],
    },
    driveFolders: (record.driveFolders || []).map((f) => ({
      id: f.id,
      name: f.name,
      url: f.url || buildDriveOpenUrl(f.folderId),
      folderId: f.folderId,
      createdAt: f.createdAt || new Date().toISOString(),
    })),
  };
}

export const AlbumStudioView: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { user, notify, requestConfirm, setActiveTab } = useApp();
  const isSuperAdmin = user?.role === 'super_admin';

  const [screen, setScreen] = useState<StudioScreen>('home');
  const [albums, setAlbums] = useState<StudioAlbumRecord[]>([]);
  const [canCreateAlbums, setCanCreateAlbums] = useState<boolean>(
    isSuperAdmin ? true : user?.canCreateAlbums !== false
  );
  const [usersAuthList, setUsersAuthList] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [draft, setDraft] = useState<AlbumDraftForm>(() => buildEmptyDraftForm(user));
  const [selectedTemplateId, setSelectedTemplateId] = useState<AlbumTemplateId>('ano-novo-2027');
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [activePublishedId, setActivePublishedId] = useState<string | null>(null);
  const [selectedAdminAlbumId, setSelectedAdminAlbumId] = useState<string | null>(null);

  // Content editing helpers
  const [editingFolderIdx, setEditingFolderIdx] = useState<number | null>(null);
  const [addBlockOpen, setAddBlockOpen] = useState<'folder' | 'text' | 'button' | null>(null);
  const [newBlockName, setNewBlockName] = useState('');
  const [newBlockUrl, setNewBlockUrl] = useState('');
  const [togglingUid, setTogglingUid] = useState<string | null>(null);
  const [adminUpdatingId, setAdminUpdatingId] = useState<string | null>(null);

  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await api.listStudioAlbums();
      setAlbums(data.albums);
      setCanCreateAlbums(isSuperAdmin ? true : data.canCreateAlbums);
      if (isSuperAdmin) {
        setUsersAuthList(data.usersForAuthorization);
        setSelectedAdminAlbumId((prev) =>
          prev && data.albums.some((a) => a.id === prev) ? prev : data.albums[0]?.id || null
        );
      }
    } catch {
      notify('Não foi possível carregar o Estúdio de Álbuns.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin, notify]);

  useEffect(() => {
    loadData();
    const unsub = api.subscribeStudioAlbums(user, () => {
      void loadData();
    });
    return unsub;
  }, [loadData, user]);

  const myAlbums = useMemo(() => {
    if (!user) return [];
    if (!isSuperAdmin) return albums;
    const own = albums.filter(
      (a) => a.ownerUid === user.uid || a.ownerAuthUid === user.uid
    );
    return own.length > 0 ? own : albums;
  }, [albums, isSuperAdmin, user]);

  const activePublishedRecord = useMemo(
    () => albums.find((a) => a.id === activePublishedId) || null,
    [albums, activePublishedId]
  );

  const activeAdminRecord = useMemo(
    () => albums.find((a) => a.id === selectedAdminAlbumId) || albums[0] || null,
    [albums, selectedAdminAlbumId]
  );

  const previewPublicAlbum: PublicGalleryAlbum = useMemo(() => {
    const validFolders: GalleryDriveFolder[] = draft.driveFolders
      .filter((f) => f.name.trim())
      .map((f, idx) => {
        const fid = extractGoogleDriveFolderId(f.url) || f.folderId || `preview_${idx}`;
        return {
          id: f.id || `drv_prev_${idx}`,
          name: f.name.trim(),
          folderId: fid,
          url: f.url.trim() || buildDriveOpenUrl(fid),
          createdAt: f.createdAt,
        };
      });
    return {
      id: draft.slug || 'previa',
      slug: draft.slug || 'previa',
      title: draft.title.trim() || 'Feliz 2027',
      subtitle: draft.description.trim() || 'Fotos e vídeos',
      responsible: draft.ownerName || user?.name || 'PTB Mídia',
      ownerUid: draft.ownerUid || user?.uid || null,
      eventDate: draft.eventDate,
      isStudioAlbum: true,
      status: draft.status,
      studio: draft.studio,
      createdAt: new Date().toISOString(),
      driveFolders: validFolders,
    };
  }, [draft, user]);

  const contrastReport = useMemo(() => analyzeStudioContrast(draft.studio), [draft.studio]);

  const handleBackFromView = () => {
    if (screen === 'home') {
      if (onBack) onBack();
      else setActiveTab(getDefaultTabForUser(user));
      return;
    }
    if (screen === 'how_to' || screen === 'admin_users' || screen === 'admin_albums') {
      setScreen('home');
      return;
    }
    if (screen === 'templates') {
      setScreen('home');
      return;
    }
    if (screen === 'fonts') {
      setScreen(draft.id ? 'published' : 'templates');
      return;
    }
    if (screen === 'colors') {
      setScreen('fonts');
      return;
    }
    if (screen === 'content') {
      setScreen('colors');
      return;
    }
    if (screen === 'preview') {
      setScreen('content');
      return;
    }
    if (screen === 'published') {
      setScreen('home');
    }
  };

  const startNewAlbum = () => {
    if (!canCreateAlbums && !isSuperAdmin) {
      notify('Sua autorização para criar álbuns foi removida pelo Super Administrador.', 'error');
      return;
    }
    const base = buildEmptyDraftForm(user, 'ano-novo-2027');
    setDraft(base);
    setSelectedTemplateId('ano-novo-2027');
    setEditingFolderIdx(null);
    setScreen('templates');
  };

  const applyTemplateChoice = () => {
    const tpl = getAlbumTemplateById(selectedTemplateId);
    setDraft((prev) => ({
      ...prev,
      title: prev.id ? prev.title : tpl.defaultTitle,
      description: prev.id ? prev.description : tpl.defaultDescription,
      studio: {
        ...cloneTemplateStudio(tpl.id),
        coverImages: prev.studio.coverImages,
        extraTexts: prev.studio.extraTexts,
        extraButtons: prev.studio.extraButtons,
      },
    }));
    setScreen('fonts');
  };

  const handleChooseCovers = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 4 - draft.studio.coverImages.length);
    if (remainingSlots === 0) {
      notify('Você pode adicionar até 4 fotos de capa.', 'info');
      return;
    }
    try {
      const compressed: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        if (!file.type.startsWith('image/')) continue;
        compressed.push(await compressCoverImageFile(file));
      }
      if (compressed.length === 0) {
        notify('Selecione imagens JPG, PNG ou WebP válidas.', 'error');
        return;
      }
      setDraft((prev) => ({
        ...prev,
        studio: {
          ...prev.studio,
          coverImages: [...prev.studio.coverImages, ...compressed].slice(0, 4),
        },
      }));
      notify(`${compressed.length} imagem(ns) adicionada(s) à capa.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao carregar imagem.', 'error');
    }
  };

  const validateContentForSave = (requireDriveFolder: boolean): {
    ok: boolean;
    cleanFolders?: GalleryDriveFolder[];
    error?: string;
  } => {
    const title = draft.title.trim();
    if (!title) {
      return { ok: false, error: 'Informe um título para o álbum.' };
    }
    if (
      containsForbiddenCode(title) ||
      containsForbiddenCode(draft.description) ||
      containsForbiddenCode(draft.studio.primaryButtonLabel) ||
      draft.studio.extraTexts.some((t) => containsForbiddenCode(t)) ||
      draft.studio.extraButtons.some((b) => containsForbiddenCode(b.label))
    ) {
      return { ok: false, error: 'Código ou HTML não são permitidos nos textos do álbum.' };
    }

    const cleanFolders: GalleryDriveFolder[] = [];
    const seenFolderIds = new Set<string>();
    for (const row of draft.driveFolders) {
      const name = row.name.trim();
      const rawUrl = row.url.trim();
      // Empty placeholder row (e.g. default untouched slot)
      if (!rawUrl) continue;
      if (!name) {
        return { ok: false, error: 'Informe o nome de cada pasta com link do drive.' };
      }
      if (containsForbiddenCode(name)) {
        return { ok: false, error: 'Código ou HTML não são permitidos no nome da pasta.' };
      }
      if (!isValidStudioHttpUrl(rawUrl)) {
        return { ok: false, error: `Link inválido na pasta "${name}". Use um link do drive iniciando com https://.` };
      }
      const fid = extractGoogleDriveFolderId(rawUrl);
      if (!fid) {
        return { ok: false, error: `Link do drive não reconhecido na pasta "${name}".` };
      }
      if (seenFolderIds.has(fid)) continue;
      seenFolderIds.add(fid);
      cleanFolders.push({
        id: row.id || `drv_${fid.slice(0, 12)}`,
        name: name.slice(0, 80),
        folderId: fid,
        url: buildDriveOpenUrl(fid),
        createdAt: row.createdAt || new Date().toISOString(),
      });
    }

    if (requireDriveFolder && cleanFolders.length === 0) {
      return {
        ok: false,
        error: 'Cole ao menos 1 link válido de pasta do drive antes de publicar.',
      };
    }

    return { ok: true, cleanFolders };
  };

  const handleSaveOrPublish = async (targetStatus: 'draft' | 'published') => {
    const check = validateContentForSave(targetStatus === 'published');
    if (!check.ok) {
      notify(check.error || 'Revise os campos antes de continuar.', 'error');
      return;
    }

    try {
      setSaving(true);
      let saved: StudioAlbumRecord;
      if (draft.id) {
        saved = await api.updateStudioAlbum(draft.id, {
          title: draft.title.trim(),
          description: draft.description.trim(),
          eventDate: draft.eventDate,
          studio: draft.studio,
          driveFolders: check.cleanFolders || [],
          status: targetStatus,
        });
      } else {
        saved = await api.createStudioAlbum({
          title: draft.title.trim(),
          description: draft.description.trim(),
          eventDate: draft.eventDate,
          status: targetStatus,
          studio: draft.studio,
          driveFolders: check.cleanFolders || [],
        });
      }

      setDraft(recordToDraftForm(saved));
      await loadData();
      if (targetStatus === 'published') {
        setActivePublishedId(saved.id);
        setScreen('published');
        notify('Álbum publicado na Central de Álbuns!', 'success');
      } else {
        notify('Rascunho salvo com sucesso!', 'success');
        setScreen('home');
      }
    } catch (err: any) {
      notify(err?.message || 'Erro ao salvar álbum.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePauseLink = async (album: StudioAlbumRecord) => {
    if (
      !isSuperAdmin &&
      (album.status === 'admin_disabled' || album.status === 'admin_canceled')
    ) {
      notify(
        'Este álbum foi desligado ou cancelado pelo Super Administrador e não pode ser reativado.',
        'error'
      );
      return;
    }
    const nextStatus = album.status === 'published' ? 'paused' : 'published';
    try {
      setSaving(true);
      const updated = await api.updateStudioAlbum(album.id, { status: nextStatus });
      await loadData();
      if (draft.id === updated.id) setDraft(recordToDraftForm(updated));
      notify(
        nextStatus === 'paused'
          ? 'Link pausado. O álbum saiu da Central de Álbuns.'
          : 'Álbum reativado e publicado novamente!',
        'success'
      );
    } catch (err: any) {
      notify(err?.message || 'Não foi possível alterar o estado do álbum.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDraft = async (album: StudioAlbumRecord) => {
    const confirmed = await requestConfirm({
      title: 'Excluir rascunho',
      message: `Deseja remover o rascunho "${album.title}"?`,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.deleteStudioAlbum(album.id);
      await loadData();
      if (activePublishedId === album.id) {
        setActivePublishedId(null);
        setScreen('home');
      }
      notify('Rascunho removido.', 'info');
    } catch (err: any) {
      notify(err?.message || 'Não foi possível remover o rascunho.', 'error');
    }
  };

  const handleOpenPublicPage = (slug: string) => {
    const path = buildStudioAlbumPublicPath(slug);
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleCopyAlbumLink = async (slug: string) => {
    const fullUrl = buildPublicUrl(buildStudioAlbumPublicPath(slug));
    const ok = await copyTextSafely(fullUrl);
    notify(ok ? 'Link do álbum copiado!' : fullUrl, ok ? 'success' : 'info');
  };

  const handleToggleUserAlbumPermission = async (member: User) => {
    if (member.role === 'super_admin') {
      notify('O Super Administrador sempre mantém autorização.', 'info');
      return;
    }
    const nextVal = member.canCreateAlbums === false;
    try {
      setTogglingUid(member.uid);
      const updated = await api.updateUserAlbumPermission(member.uid, nextVal);
      setUsersAuthList((prev) => prev.map((u) => (u.uid === member.uid ? updated : u)));
      notify(
        `${member.name}: ${nextVal ? 'autorizado a criar álbuns' : 'autorização removida'}.`,
        'success'
      );
    } catch (err: any) {
      notify(err?.message || 'Erro ao alterar autorização.', 'error');
    } finally {
      setTogglingUid(null);
    }
  };

  const handleAdminAlbumAction = async (
    album: StudioAlbumRecord,
    action: 'admin_disabled' | 'published' | 'admin_canceled'
  ) => {
    try {
      setAdminUpdatingId(album.id);
      await api.setStudioAlbumAdminStatus(album.id, action);
      await loadData();
      const label =
        action === 'admin_disabled'
          ? 'Álbum desligado pelo administrador.'
          : action === 'admin_canceled'
          ? 'Álbum cancelado pelo administrador.'
          : 'Álbum religado e publicado.';
      notify(label, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro na moderação do álbum.', 'error');
    } finally {
      setAdminUpdatingId(null);
    }
  };

  const moveFolderRow = (index: number, delta: -1 | 1) => {
    setDraft((prev) => {
      const next = [...prev.driveFolders];
      const targetIdx = index + delta;
      if (targetIdx < 0 || targetIdx >= next.length) return prev;
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return { ...prev, driveFolders: next };
    });
  };

  const handleConfirmAddBlock = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newBlockName.trim();
    const url = newBlockUrl.trim();
    if (!label) {
      notify('Preencha o texto ou nome antes de adicionar.', 'error');
      return;
    }
    if (containsForbiddenCode(label) || containsForbiddenCode(url)) {
      notify('Código ou HTML não são permitidos.', 'error');
      return;
    }

    if (addBlockOpen === 'folder') {
      if (!isValidStudioHttpUrl(url) || !extractGoogleDriveFolderId(url)) {
        notify('Cole um link válido de pasta do drive.', 'error');
        return;
      }
      const fid = extractGoogleDriveFolderId(url)!;
      setDraft((prev) => ({
        ...prev,
        driveFolders: [
          ...prev.driveFolders,
          {
            id: `drv_${Date.now().toString(36)}`,
            name: label.slice(0, 80),
            folderId: fid,
            url: buildDriveOpenUrl(fid),
            createdAt: new Date().toISOString(),
          },
        ],
      }));
    } else if (addBlockOpen === 'text') {
      setDraft((prev) => ({
        ...prev,
        studio: {
          ...prev.studio,
          extraTexts: [...prev.studio.extraTexts, label.slice(0, 220)].slice(0, 4),
        },
      }));
    } else if (addBlockOpen === 'button') {
      if (url && !isValidStudioHttpUrl(url)) {
        notify('Use um link válido iniciando com https:// no botão.', 'error');
        return;
      }
      const nextBtn: AlbumExtraButton = {
        id: `btn_${Date.now().toString(36)}`,
        label: label.slice(0, 60),
        ...(url ? { url } : {}),
      };
      setDraft((prev) => ({
        ...prev,
        studio: {
          ...prev.studio,
          extraButtons: [...prev.studio.extraButtons, nextBtn].slice(0, 6),
        },
      }));
    }

    setAddBlockOpen(null);
    setNewBlockName('');
    setNewBlockUrl('');
  };

  const screenTitleMap: Record<StudioScreen, string> = {
    home: 'Estúdio de Álbuns',
    how_to: 'Como montar',
    templates: '1. Modelos',
    fonts: '2. Fonte',
    colors: '2. Cores',
    content: '3. Conteúdo',
    preview: '4. Prévia',
    published: activePublishedRecord?.status === 'published' ? 'Publicado' : 'Álbum salvo',
    admin_users: 'Admin: usuários',
    admin_albums: 'Admin: álbuns',
  };

  const isInWizard =
    screen === 'templates' ||
    screen === 'fonts' ||
    screen === 'colors' ||
    screen === 'content' ||
    screen === 'preview';

  const statusDotClass = (status: StudioAlbumRecord['status']) => {
    if (status === 'published') return 'text-emerald-500';
    if (status === 'paused' || status === 'admin_disabled') return 'text-amber-500';
    if (status === 'admin_canceled') return 'text-rose-500';
    return 'text-ptb-text-secondary';
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5 pb-12 animate-in fade-in duration-200">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-ptb-border">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleBackFromView}
            className="w-9 h-9 rounded-xl border border-ptb-border bg-ptb-card hover:bg-ptb-surface flex items-center justify-center text-ptb-text transition-colors cursor-pointer shrink-0"
            aria-label="Voltar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-ptb-text truncate">
              {screenTitleMap[screen]}
            </h1>
            {isInWizard && (
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {(
                  [
                    { id: 'templates', label: '1. Modelos' },
                    { id: 'fonts', label: '2. Fonte' },
                    { id: 'colors', label: '2. Cores' },
                    { id: 'content', label: '3. Conteúdo' },
                    { id: 'preview', label: '4. Prévia' },
                  ] as { id: StudioScreen; label: string }[]
                ).map((step) => (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => setScreen(step.id)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      screen === step.id
                        ? 'bg-ptb-gold text-ptb-on-gold'
                        : 'bg-ptb-surface text-ptb-text-secondary hover:text-ptb-text'
                    }`}
                  >
                    {step.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {screen === 'home' && isSuperAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setScreen('admin_users')}
              className="min-h-[38px] px-3 rounded-xl border border-ptb-border bg-ptb-card hover:bg-ptb-surface text-xs font-semibold text-ptb-text inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Users className="w-3.5 h-3.5 text-ptb-gold-text" />
              <span>Admin: usuários</span>
            </button>
            <button
              type="button"
              onClick={() => setScreen('admin_albums')}
              className="min-h-[38px] px-3 rounded-xl border border-ptb-border bg-ptb-card hover:bg-ptb-surface text-xs font-semibold text-ptb-text inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-ptb-gold-text" />
              <span>Admin: álbuns</span>
            </button>
          </div>
        )}
      </div>

      {/* SCREEN 1: HOME (Estúdio de Álbuns) */}
      {screen === 'home' && (
        <div className="max-w-lg mx-auto space-y-5">
          {!canCreateAlbums && !isSuperAdmin ? (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex items-start gap-3">
              <Lock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-ptb-text">
                  Criação de novos álbuns bloqueada
                </p>
                <p className="text-xs text-ptb-text-secondary mt-0.5 leading-relaxed">
                  Sua autorização para criar novos álbuns foi removida pelo Super Administrador.
                </p>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={startNewAlbum}
              className="w-full min-h-[50px] px-5 rounded-2xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Criar álbum</span>
            </button>
          )}

          <div className="space-y-2.5">
            <h2 className="text-xs font-bold text-ptb-text-secondary uppercase tracking-wider px-1">
              Meus álbuns
            </h2>

            {loading ? (
              <div className="rounded-2xl border border-ptb-border bg-ptb-card p-6 text-center text-xs text-ptb-text-secondary">
                Carregando seus álbuns...
              </div>
            ) : myAlbums.length === 0 ? (
              <div className="rounded-2xl border border-ptb-border bg-ptb-card p-6 text-center space-y-1">
                <p className="text-sm font-semibold text-ptb-text">
                  Você ainda não criou nenhum álbum
                </p>
                <p className="text-xs text-ptb-text-secondary">
                  Toque em &quot;+ Criar álbum&quot; para montar seu primeiro álbum com links do drive.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {myAlbums.map((alb) => {
                  const statusLabel = formatAlbumStatusLabelPt(alb.status);
                  const subtitleInfo = alb.eventDate
                    ? `${statusLabel} · ${formatAlbumDatePtBr(alb.eventDate)}`
                    : statusLabel;
                  return (
                    <button
                      key={alb.id}
                      type="button"
                      onClick={() => {
                        setDraft(recordToDraftForm(alb));
                        setActivePublishedId(alb.id);
                        if (alb.status === 'draft') {
                          setScreen('content');
                        } else {
                          setScreen('published');
                        }
                      }}
                      className="w-full text-left rounded-2xl border border-ptb-border bg-ptb-card hover:border-ptb-gold/60 p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ptb-text truncate">{alb.title}</p>
                        <p className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                          {subtitleInfo}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-ptb-text-secondary shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setScreen('how_to')}
            className="w-full text-left rounded-2xl border border-ptb-border bg-ptb-card hover:border-ptb-gold/60 p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
          >
            <div>
              <p className="text-sm font-bold text-ptb-text">Como montar</p>
              <p className="text-xs text-ptb-text-secondary mt-0.5">4 passos</p>
            </div>
            <ChevronRight className="w-4 h-4 text-ptb-text-secondary shrink-0" />
          </button>
        </div>
      )}

      {/* HOW TO MOUNT (4 passos) */}
      {screen === 'how_to' && (
        <div className="max-w-lg mx-auto space-y-4">
          {[
            {
              step: '1',
              title: 'Escolha um modelo',
              desc: 'Selecione Claro, Escuro, Ano Novo 2027, Jovens, Ceia ou Congresso como ponto de partida.',
            },
            {
              step: '2',
              title: 'Ajuste fonte, cores e capa',
              desc: 'Troque a letra (Poppins, Lora, Work Sans ou Caladea), escolha cor única ou gradiente e envie fotos de capa.',
            },
            {
              step: '3',
              title: 'Adicione título e pastas do drive',
              desc: 'Informe título, data e cole os links das pastas do drive na ordem que quiser.',
            },
            {
              step: '4',
              title: 'Confira a prévia e publique',
              desc: 'Veja como fica no celular e no computador. Só aparece na Central de Álbuns quando você publicar.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-ptb-border bg-ptb-card p-4 flex items-start gap-3.5"
            >
              <span className="w-7 h-7 rounded-full bg-ptb-gold text-ptb-on-gold text-xs font-bold flex items-center justify-center shrink-0">
                {item.step}
              </span>
              <div>
                <h3 className="text-sm font-bold text-ptb-text">{item.title}</h3>
                <p className="text-xs text-ptb-text-secondary mt-1 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={startNewAlbum}
            className="w-full min-h-[46px] rounded-2xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-sm cursor-pointer transition-colors"
          >
            Começar agora
          </button>
        </div>
      )}

      {/* SCREEN 2: 1. MODELOS */}
      {screen === 'templates' && (
        <div className="max-w-lg mx-auto space-y-5">
          <div className="grid grid-cols-2 gap-3.5">
            {ALBUM_TEMPLATES.map((tpl) => {
              const selected = selectedTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  className="text-left group cursor-pointer focus:outline-none"
                >
                  <div
                    className={`rounded-2xl border-2 p-2.5 h-44 flex flex-col justify-between transition-all ${
                      selected
                        ? 'border-ptb-gold shadow-md'
                        : 'border-ptb-border hover:border-ptb-border-strong'
                    }`}
                    style={{
                      background: tpl.previewBg,
                      color: tpl.previewIsLight ? '#211A1D' : '#FFFFFF',
                      fontFamily: getAlbumFontCss(tpl.studio.fontFamily),
                    }}
                  >
                    <div className="flex items-center justify-between text-[9px] opacity-80">
                      <span>← Álbuns</span>
                      <span
                        className="px-1.5 py-0.5 rounded font-bold"
                        style={{
                          background: tpl.studio.buttonColor.primary,
                          color: tpl.id === 'claro' || tpl.id === 'ceia' ? '#FFFFFF' : '#141216',
                        }}
                      >
                        Ver fotos
                      </span>
                    </div>

                    <div className="space-y-1 my-auto">
                      <p className="text-xs font-extrabold leading-tight truncate">
                        {tpl.defaultTitle.toUpperCase()}
                      </p>
                      <p className="text-[9px] opacity-75 truncate">
                        Por {user?.name || 'Kamily Uchôa'}
                      </p>
                      <span
                        className="inline-block px-2 py-0.5 rounded text-[9px] font-bold mt-1"
                        style={{
                          background: tpl.studio.buttonColor.primary,
                          color: tpl.id === 'claro' || tpl.id === 'ceia' ? '#FFFFFF' : '#141216',
                        }}
                      >
                        Abrir álbum →
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1 h-9">
                      <div
                        className="rounded-md opacity-30"
                        style={{
                          backgroundColor: tpl.previewIsLight ? '#7A6C70' : '#FFFFFF',
                        }}
                      />
                      <div
                        className="rounded-md opacity-20"
                        style={{
                          backgroundColor: tpl.previewIsLight ? '#7A6C70' : '#FFFFFF',
                        }}
                      />
                    </div>
                  </div>
                  <p
                    className={`text-center text-xs font-semibold mt-1.5 ${
                      selected ? 'text-ptb-gold-text' : 'text-ptb-text-secondary'
                    }`}
                  >
                    {tpl.label}
                  </p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={applyTemplateChoice}
            className="w-full min-h-[48px] rounded-2xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-sm cursor-pointer transition-colors"
          >
            Usar modelo
          </button>
        </div>
      )}

      {/* SCREEN 3: 2. FONTE */}
      {screen === 'fonts' && (
        <div className="max-w-lg mx-auto space-y-4">
          <div className="space-y-2.5">
            {ALBUM_FONT_OPTIONS.map((font) => {
              const selected = draft.studio.fontFamily === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      studio: { ...prev.studio, fontFamily: font.id as AlbumFontFamily },
                    }))
                  }
                  className={`w-full rounded-2xl border px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    selected
                      ? 'border-ptb-gold bg-ptb-card shadow-sm'
                      : 'border-ptb-border bg-ptb-card/70 hover:border-ptb-border-strong'
                  }`}
                >
                  <span
                    className="text-base font-bold text-ptb-text truncate"
                    style={{ fontFamily: font.cssFamily }}
                  >
                    {draft.title || 'Feliz 2027'}
                  </span>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      selected ? 'text-ptb-gold-text' : 'text-ptb-text-secondary'
                    }`}
                  >
                    {font.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Live Mini Album Preview */}
          <div className="rounded-2xl overflow-hidden border border-ptb-border max-h-72 overflow-y-auto">
            <AlbumPublicRenderer
              album={previewPublicAlbum}
              studio={draft.studio}
              previewDevice="mobile"
            />
          </div>

          <button
            type="button"
            onClick={() => setScreen('colors')}
            className="w-full min-h-[48px] rounded-2xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-sm cursor-pointer transition-colors"
          >
            Continuar
          </button>
        </div>
      )}

      {/* SCREEN 4: 2. CORES & CAPA */}
      {screen === 'colors' && (
        <div className="max-w-lg mx-auto space-y-5">
          <StudioColorPicker
            studio={draft.studio}
            onChangeStudio={(updater) =>
              setDraft((prev) => ({ ...prev, studio: updater(prev.studio) }))
            }
          />

          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ptb-text">Capa e fotos</span>
              <span className="text-[11px] text-ptb-text-secondary">
                {draft.studio.coverImages.length}/4 fotos
              </span>
            </div>

            <input
              ref={coverInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="hidden"
              onChange={handleChooseCovers}
            />

            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              className="w-full min-h-[48px] rounded-2xl border border-ptb-border bg-ptb-card hover:border-ptb-gold/60 text-sm font-semibold text-ptb-text inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ImagePlus className="w-4 h-4 text-ptb-gold-text" />
              <span>+ Escolher imagens</span>
            </button>

            {draft.studio.coverImages.length > 0 && (
              <div className="grid grid-cols-4 gap-2 pt-1">
                {draft.studio.coverImages.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative aspect-square rounded-xl overflow-hidden border border-ptb-border bg-ptb-surface"
                  >
                    <img src={src} alt={`Capa ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          studio: {
                            ...prev.studio,
                            coverImages: prev.studio.coverImages.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                      aria-label={`Remover foto ${idx + 1}`}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer hover:bg-rose-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setScreen('content')}
            className="w-full min-h-[48px] rounded-2xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-sm cursor-pointer transition-colors"
          >
            Aplicar
          </button>
        </div>
      )}

      {/* SCREEN 5: 3. CONTEÚDO */}
      {screen === 'content' && (
        <div className="max-w-lg mx-auto space-y-4">
          <div className="rounded-2xl border border-ptb-border bg-ptb-card p-4 space-y-1">
            <label className="block text-[11px] font-semibold text-ptb-text-secondary">
              Título
            </label>
            <input
              type="text"
              value={draft.title}
              maxLength={120}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Feliz 2027"
              className="w-full bg-transparent text-sm font-bold text-ptb-text focus:outline-none"
            />
          </div>

          <div className="rounded-2xl border border-ptb-border bg-ptb-card p-4 space-y-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-ptb-text-secondary">
                Descrição e data
              </label>
              <input
                type="text"
                value={draft.description}
                maxLength={220}
                onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Culto da Virada"
                className="w-full bg-transparent text-sm text-ptb-text focus:outline-none"
              />
            </div>
            <div className="pt-2 border-t border-ptb-border flex items-center justify-between gap-3">
              <span className="text-xs text-ptb-text-secondary">Data do álbum</span>
              <input
                type="date"
                value={draft.eventDate}
                onChange={(e) => setDraft((prev) => ({ ...prev, eventDate: e.target.value }))}
                className="bg-ptb-surface border border-ptb-border rounded-lg px-2.5 py-1.5 text-xs text-ptb-text focus:outline-none"
              />
            </div>
            <div className="pt-2 border-t border-ptb-border flex items-center justify-between gap-3">
              <span className="text-xs text-ptb-text-secondary shrink-0">Botão principal</span>
              <input
                type="text"
                value={draft.studio.primaryButtonLabel}
                maxLength={60}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    studio: { ...prev.studio, primaryButtonLabel: e.target.value },
                  }))
                }
                placeholder="Abrir álbum →"
                className="bg-ptb-surface border border-ptb-border rounded-lg px-2.5 py-1.5 text-xs text-ptb-text text-right focus:outline-none w-44"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <h2 className="text-xs font-bold text-ptb-text-secondary px-1">Pastas do drive</h2>

            {draft.driveFolders.map((folder, idx) => {
              const isEditing = editingFolderIdx === idx;
              return (
                <div
                  key={folder.id}
                  className="rounded-2xl border border-ptb-border bg-ptb-card p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    {isEditing ? (
                      <input
                        type="text"
                        value={folder.name}
                        maxLength={80}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            driveFolders: prev.driveFolders.map((f, i) =>
                              i === idx ? { ...f, name: e.target.value } : f
                            ),
                          }))
                        }
                        placeholder="Nome da pasta"
                        className="flex-1 bg-ptb-surface border border-ptb-border rounded-lg px-2.5 py-1.5 text-sm font-bold text-ptb-text focus:outline-none"
                      />
                    ) : (
                      <span className="text-sm font-bold text-ptb-text truncate">
                        {folder.name || `Pasta ${idx + 1}`}
                      </span>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveFolderRow(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Mover pasta para cima"
                        className="p-1.5 rounded-lg text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveFolderRow(idx, 1)}
                        disabled={idx === draft.driveFolders.length - 1}
                        aria-label="Mover pasta para baixo"
                        className="p-1.5 rounded-lg text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingFolderIdx(isEditing ? null : idx)}
                        aria-label="Editar nome da pasta"
                        className="p-1.5 rounded-lg text-ptb-text-secondary hover:text-ptb-gold-text hover:bg-ptb-surface cursor-pointer"
                      >
                        {isEditing ? <Check className="w-3.5 h-3.5" /> : <Edit2 className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            driveFolders: prev.driveFolders.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label="Remover pasta"
                        className="p-1.5 rounded-lg text-ptb-text-secondary hover:text-rose-500 hover:bg-ptb-surface cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <input
                    type="url"
                    value={folder.url}
                    onChange={(e) => {
                      const val = e.target.value;
                      const extracted = extractGoogleDriveFolderId(val);
                      setDraft((prev) => ({
                        ...prev,
                        driveFolders: prev.driveFolders.map((f, i) =>
                          i === idx ? { ...f, url: val, folderId: extracted || '' } : f
                        ),
                      }));
                    }}
                    placeholder="cole o link do drive"
                    className="w-full bg-ptb-surface border border-ptb-border rounded-xl px-3 py-2 text-xs text-ptb-text placeholder:text-ptb-text-secondary focus:outline-none focus:border-ptb-gold"
                  />
                </div>
              );
            })}

            {/* Extra Texts & Extra Buttons added by user */}
            {draft.studio.extraTexts.map((txt, idx) => (
              <div
                key={`txt-${idx}`}
                className="rounded-xl border border-ptb-border bg-ptb-card px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <span className="text-xs text-ptb-text truncate">Texto: {txt}</span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      studio: {
                        ...prev.studio,
                        extraTexts: prev.studio.extraTexts.filter((_, i) => i !== idx),
                      },
                    }))
                  }
                  className="text-xs text-rose-500 font-semibold cursor-pointer shrink-0"
                >
                  Remover
                </button>
              </div>
            ))}

            {draft.studio.extraButtons.map((btn, idx) => (
              <div
                key={btn.id || idx}
                className="rounded-xl border border-ptb-border bg-ptb-card px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <span className="text-xs text-ptb-text truncate">
                  Botão: {btn.label}
                  {btn.url ? ` · ${btn.url}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      studio: {
                        ...prev.studio,
                        extraButtons: prev.studio.extraButtons.filter((_, i) => i !== idx),
                      },
                    }))
                  }
                  className="text-xs text-rose-500 font-semibold cursor-pointer shrink-0"
                >
                  Remover
                </button>
              </div>
            ))}

            {/* "+ Pasta, texto ou botão" picker or inline creator */}
            {!addBlockOpen ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setAddBlockOpen('folder');
                    setNewBlockName('');
                    setNewBlockUrl('');
                  }}
                  className="w-full min-h-[46px] rounded-2xl border border-ptb-border bg-ptb-card hover:border-ptb-gold/60 text-xs font-semibold text-ptb-text cursor-pointer transition-colors"
                >
                  + Pasta, texto ou botão
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleConfirmAddBlock}
                className="rounded-2xl border border-ptb-gold/50 bg-ptb-card p-4 space-y-3"
              >
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'folder', label: 'Pasta do drive', icon: FolderPlus },
                      { id: 'text', label: 'Texto', icon: Type },
                      { id: 'button', label: 'Botão', icon: Sparkles },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAddBlockOpen(opt.id)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 border cursor-pointer ${
                          addBlockOpen === opt.id
                            ? 'bg-ptb-gold text-ptb-on-gold border-ptb-gold'
                            : 'bg-ptb-surface text-ptb-text-secondary border-ptb-border'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={newBlockName}
                  onChange={(e) => setNewBlockName(e.target.value)}
                  placeholder={
                    addBlockOpen === 'folder'
                      ? 'Nome da pasta (ex: Fotos do Coral)'
                      : addBlockOpen === 'text'
                      ? 'Texto extra no álbum'
                      : 'Texto do botão (ex: Apresentações)'
                  }
                  className="w-full bg-ptb-surface border border-ptb-border rounded-xl px-3 py-2 text-xs text-ptb-text focus:outline-none focus:border-ptb-gold"
                />

                {addBlockOpen !== 'text' && (
                  <input
                    type="url"
                    value={newBlockUrl}
                    onChange={(e) => setNewBlockUrl(e.target.value)}
                    placeholder={
                      addBlockOpen === 'folder'
                        ? 'cole o link do drive (https://...)'
                        : 'Link do botão (opcional, https://...)'
                    }
                    className="w-full bg-ptb-surface border border-ptb-border rounded-xl px-3 py-2 text-xs text-ptb-text focus:outline-none focus:border-ptb-gold"
                  />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAddBlockOpen(null)}
                    className="flex-1 min-h-[38px] rounded-xl border border-ptb-border bg-ptb-surface text-xs font-semibold text-ptb-text cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[38px] rounded-xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold text-xs font-bold cursor-pointer"
                  >
                    Adicionar
                  </button>
                </div>
              </form>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const check = validateContentForSave(false);
              if (!check.ok) {
                notify(check.error || 'Revise os campos antes de visualizar a prévia.', 'error');
                return;
              }
              setScreen('preview');
            }}
            className="w-full min-h-[48px] rounded-2xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-sm cursor-pointer transition-colors"
          >
            Ver prévia
          </button>
        </div>
      )}

      {/* SCREEN 6: 4. PRÉVIA */}
      {screen === 'preview' && (
        <div className="space-y-4">
          <div className="max-w-lg mx-auto grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              className={`min-h-[42px] rounded-full border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                previewDevice === 'mobile'
                  ? 'border-ptb-gold bg-ptb-gold-soft text-ptb-gold-text'
                  : 'border-ptb-border bg-ptb-card text-ptb-text-secondary hover:text-ptb-text'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Celular</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              className={`min-h-[42px] rounded-full border text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                previewDevice === 'desktop'
                  ? 'border-ptb-gold bg-ptb-gold-soft text-ptb-gold-text'
                  : 'border-ptb-border bg-ptb-card text-ptb-text-secondary hover:text-ptb-text'
              }`}
            >
              <Monitor className="w-4 h-4" />
              <span>Computador</span>
            </button>
          </div>

          {contrastReport.isIllegible && contrastReport.message && (
            <div className="max-w-lg mx-auto rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
              <span>{contrastReport.message}</span>
            </div>
          )}

          {/* Framed Interactive Preview */}
          <div className="flex justify-center">
            <div
              className={`w-full rounded-2xl border border-ptb-border overflow-hidden shadow-lg transition-all ${
                previewDevice === 'mobile' ? 'max-w-[375px]' : 'max-w-4xl'
              }`}
            >
              <div className="max-h-[540px] overflow-y-auto">
                <AlbumPublicRenderer
                  album={previewPublicAlbum}
                  studio={draft.studio}
                  previewDevice={previewDevice}
                />
              </div>
            </div>
          </div>

          <div className="max-w-lg mx-auto space-y-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveOrPublish('published')}
              className="w-full min-h-[48px] rounded-2xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-sm cursor-pointer disabled:opacity-50 transition-colors"
            >
              {saving ? 'Publicando...' : 'Publicar'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveOrPublish('draft')}
              className="w-full min-h-[48px] rounded-2xl border border-ptb-border bg-ptb-card hover:bg-ptb-surface text-ptb-text font-semibold text-sm cursor-pointer disabled:opacity-50 transition-colors"
            >
              {saving ? 'Salvando...' : 'Salvar rascunho'}
            </button>
          </div>
        </div>
      )}

      {/* SCREEN 7: PUBLICADO */}
      {screen === 'published' && activePublishedRecord && (
        <div className="max-w-lg mx-auto space-y-4">
          <div className="rounded-2xl border border-ptb-border bg-ptb-card p-5 space-y-1">
            <p className={`text-xs font-bold ${statusDotClass(activePublishedRecord.status)}`}>
              ● {activePublishedRecord.status === 'published' ? 'Público' : formatAlbumStatusLabelPt(activePublishedRecord.status)}
            </p>
            <h2 className="text-lg font-extrabold text-ptb-text">{activePublishedRecord.title}</h2>
            <p className="text-xs text-ptb-text-secondary">Por {activePublishedRecord.ownerName}</p>
          </div>

          <div className="rounded-2xl border border-ptb-border bg-ptb-card p-4 space-y-1">
            <p className="text-[11px] font-semibold text-ptb-text-secondary">Link</p>
            <p className="text-sm font-mono font-semibold text-ptb-text truncate">
              ...{buildStudioAlbumPublicPath(activePublishedRecord.slug)}
            </p>
          </div>

          {(activePublishedRecord.status === 'admin_disabled' ||
            activePublishedRecord.status === 'admin_canceled') &&
            !isSuperAdmin && (
              <div className="rounded-2xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-300">
                Este álbum foi{' '}
                {activePublishedRecord.status === 'admin_disabled' ? 'desligado' : 'cancelado'}{' '}
                pelo Super Administrador. Somente o Super Administrador pode religá-lo.
              </div>
            )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => handleCopyAlbumLink(activePublishedRecord.slug)}
              className="w-full min-h-[48px] rounded-2xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Copy className="w-4 h-4" />
              <span>Copiar link</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenPublicPage(activePublishedRecord.slug)}
              className="w-full min-h-[48px] rounded-2xl border border-ptb-border bg-ptb-card hover:bg-ptb-surface text-ptb-text font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Ver página</span>
            </button>

            <button
              type="button"
              disabled={
                !isSuperAdmin &&
                (activePublishedRecord.status === 'admin_disabled' ||
                  activePublishedRecord.status === 'admin_canceled')
              }
              onClick={() => {
                setDraft(recordToDraftForm(activePublishedRecord));
                setScreen('fonts');
              }}
              className="w-full min-h-[48px] rounded-2xl border border-ptb-border bg-ptb-card hover:bg-ptb-surface text-ptb-text font-semibold text-sm cursor-pointer disabled:opacity-45 transition-colors"
            >
              Editar
            </button>

            <button
              type="button"
              disabled={
                saving ||
                (!isSuperAdmin &&
                  (activePublishedRecord.status === 'admin_disabled' ||
                    activePublishedRecord.status === 'admin_canceled'))
              }
              onClick={() => handleTogglePauseLink(activePublishedRecord)}
              className={`w-full min-h-[48px] rounded-2xl border border-ptb-border bg-ptb-card hover:bg-ptb-surface font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 transition-colors ${
                activePublishedRecord.status === 'published'
                  ? 'text-rose-500'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {activePublishedRecord.status === 'published' ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Pausar link</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Reativar link</span>
                </>
              )}
            </button>

            {activePublishedRecord.status === 'draft' && (
              <button
                type="button"
                onClick={() => handleDeleteDraft(activePublishedRecord)}
                className="w-full min-h-[42px] rounded-xl text-xs font-semibold text-ptb-text-secondary hover:text-rose-500 cursor-pointer"
              >
                Excluir rascunho
              </button>
            )}
          </div>
        </div>
      )}

      {/* SCREEN 9: ADMIN: USUÁRIOS */}
      {screen === 'admin_users' && isSuperAdmin && (
        <div className="max-w-lg mx-auto space-y-4">
          <div className="space-y-1 px-1">
            <h2 className="text-xs font-bold text-ptb-text-secondary uppercase tracking-wider">
              Pode criar álbuns
            </h2>
          </div>

          <div className="space-y-2.5">
            {usersAuthList.map((member) => {
              const allowed = member.role === 'super_admin' || member.canCreateAlbums !== false;
              const isBusy = togglingUid === member.uid;
              return (
                <div
                  key={member.uid}
                  className="rounded-2xl border border-ptb-border bg-ptb-card px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-ptb-text truncate">{member.name}</p>
                    <p className="text-xs text-ptb-text-secondary mt-0.5">
                      {allowed ? 'Autorizado' : 'Bloqueado'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={allowed}
                    disabled={isBusy || member.role === 'super_admin'}
                    onClick={() => handleToggleUserAlbumPermission(member)}
                    className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer disabled:opacity-60 flex items-center ${
                      allowed ? 'bg-ptb-gold justify-end' : 'bg-ptb-surface border border-ptb-border justify-start'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full shadow transition-transform ${
                        allowed ? 'bg-black' : 'bg-ptb-text-secondary'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>

          <p className="text-xs text-ptb-text-secondary px-1">Todos começam autorizados.</p>
        </div>
      )}

      {/* SCREEN 10: ADMIN: ÁLBUNS */}
      {screen === 'admin_albums' && isSuperAdmin && (
        <div className="max-w-lg mx-auto space-y-4">
          {albums.length === 0 ? (
            <div className="rounded-2xl border border-ptb-border bg-ptb-card p-6 text-center text-xs text-ptb-text-secondary">
              Nenhum álbum criado no Estúdio ainda.
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {albums.map((alb) => {
                  const isSelected = activeAdminRecord?.id === alb.id;
                  return (
                    <button
                      key={alb.id}
                      type="button"
                      onClick={() => setSelectedAdminAlbumId(alb.id)}
                      className={`w-full text-left rounded-2xl border p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-ptb-gold bg-ptb-card'
                          : 'border-ptb-border bg-ptb-card/70 hover:border-ptb-border-strong'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-ptb-text truncate">{alb.title}</p>
                        <p className="text-xs text-ptb-text-secondary mt-0.5 truncate">
                          Por {alb.ownerName} · {formatAlbumStatusLabelPt(alb.status)}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-ptb-text-secondary shrink-0" />
                    </button>
                  );
                })}
              </div>

              {activeAdminRecord && (
                <div className="space-y-2.5 pt-2">
                  <button
                    type="button"
                    disabled={adminUpdatingId === activeAdminRecord.id}
                    onClick={() => handleAdminAlbumAction(activeAdminRecord, 'admin_disabled')}
                    className="w-full min-h-[48px] rounded-2xl border border-ptb-gold bg-ptb-card hover:bg-ptb-gold-soft text-ptb-gold-text font-bold text-sm cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    Desligar álbum
                  </button>

                  <button
                    type="button"
                    disabled={adminUpdatingId === activeAdminRecord.id}
                    onClick={() => handleAdminAlbumAction(activeAdminRecord, 'published')}
                    className="w-full min-h-[48px] rounded-2xl border border-ptb-border bg-ptb-card hover:bg-ptb-surface text-ptb-text font-bold text-sm cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    Religar álbum
                  </button>

                  <button
                    type="button"
                    disabled={adminUpdatingId === activeAdminRecord.id}
                    onClick={() => handleAdminAlbumAction(activeAdminRecord, 'admin_canceled')}
                    className="w-full min-h-[48px] rounded-2xl border border-ptb-border bg-ptb-card hover:bg-rose-500/10 text-rose-500 font-bold text-sm cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    Cancelar álbum
                  </button>

                  <p className="text-xs text-ptb-text-secondary pt-1 px-1">
                    Nenhuma opção apaga os dados.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
