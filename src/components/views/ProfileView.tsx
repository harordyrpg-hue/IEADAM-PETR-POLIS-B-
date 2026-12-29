import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Edit2,
  Globe,
  Lock,
  LogOut,
  Mail,
  Pin,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { api } from '../../services/api.js';
import { getDefaultTabForUser, isSecretariaRole } from '../../utils/accessControl.js';
import { formatShortNoteDate, isNoteVisibleOnPersonalScreens, sortNotesPinnedFirst } from '../../utils/noteVisibility.js';
import { HubHeader } from '../ui/HubMenuRow.js';

export const ProfileView: React.FC = () => {
  const {
    user,
    updateUserProfile,
    setActiveTab,
    logout,
    theme,
    toggleTheme,
    canAccessFinances,
    notify,
    teamNotes,
    ensureTasksAndNotesLoaded,
    myDrive,
    myAlbumsCount,
    openDriveSection,
  } = useApp();

  useEffect(() => {
    ensureTasksAndNotesLoaded();
  }, [ensureTasksAndNotesLoaded]);

  const [subView, setSubView] = useState<'main' | 'data'>('main');
  const [permissionsExpanded, setPermissionsExpanded] = useState(false);
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);

  const visibleNotes = useMemo(
    () => sortNotesPinnedFirst(teamNotes.filter((n) => isNoteVisibleOnPersonalScreens(n, user))),
    [teamNotes, user]
  );

  // Name editing
  const [isEditingName, setIsEditingName] = useState(false);
  const [editedName, setEditedName] = useState(user?.name || '');
  const [isSavingName, setIsSavingName] = useState(false);

  // Avatar upload
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);

  // Password management (kept inside Minha conta > Meus dados)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);

  const initials = (user?.name || 'PT')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join('');

  const allowedPermissions = useMemo(() => {
    if (!user) return [];
    const list: string[] = [];
    if (isSecretariaRole(user.role)) {
      list.push('Secretaria e chamada');
      list.push('Tesouraria (caixa e lançamentos)');
      list.push('Eventos e inscrições');
      list.push('Agenda e escalas');
    } else {
      list.push('Agenda, escalas e cultos');
      list.push('Drive da Mídia e arquivos antigos');
      list.push('Eventos, álbuns, cabine de fotos e loja');
      list.push('Pesquisas e projetos');
      if (canAccessFinances) {
        list.push('Tesouraria (caixa e lançamentos)');
      }
      if (user.role === 'super_admin' || user.canManageChurchPage) {
        list.push('Gestão da página pública da igreja');
      }
      if (user.role === 'super_admin') {
        list.push('Administração completa (equipe, armazenamento, histórico e configurações)');
      }
    }
    return list;
  }, [user, canAccessFinances]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    if (!file.type.startsWith('image/')) {
      notify('Por favor, selecione um arquivo de imagem válido (JPG, PNG, WebP).', 'error');
      return;
    }
    try {
      setIsUploadingAvatar(true);
      notify('Enviando nova foto de perfil...', 'info');
      const avatarUrl = await api.uploadAvatar(file);
      await updateUserProfile({ avatar: avatarUrl });
      setAvatarImgError(false);
      notify('Foto de perfil atualizada com sucesso!', 'success');
    } catch {
      notify('Erro ao atualizar foto de perfil.', 'error');
    } finally {
      setIsUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveName = async () => {
    if (!user || !editedName.trim() || editedName.trim() === user.name) {
      setIsEditingName(false);
      return;
    }
    try {
      setIsSavingName(true);
      await updateUserProfile({ name: editedName.trim() });
      notify('Nome atualizado com sucesso!', 'success');
      setIsEditingName(false);
    } catch {
      notify('Erro ao atualizar nome.', 'error');
    } finally {
      setIsSavingName(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      notify('Informe sua senha atual.', 'error');
      return;
    }
    if (newPassword.length < 6) {
      notify('A nova senha deve ter no mínimo 6 caracteres.', 'error');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      notify('A confirmação da nova senha não confere.', 'error');
      return;
    }
    try {
      setIsUpdatingPassword(true);
      await api.updateOwnPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      notify('Senha atualizada com sucesso!', 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao atualizar senha.', 'error');
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleSendMyResetLink = async () => {
    if (!user?.email) return;
    try {
      setIsSendingReset(true);
      await api.sendPasswordReset(user.email);
      notify(`Link de redefinição enviado para ${user.email}.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao enviar link por e-mail.', 'error');
    } finally {
      setIsSendingReset(false);
    }
  };

  if (!user) {
    return (
      <div className="p-8 text-center text-ptb-text-secondary text-xs">
        Carregando dados do perfil...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200 max-w-2xl mx-auto">
      <HubHeader
        title={subView === 'main' ? 'Meu perfil' : 'Meus dados'}
        backLabel={subView === 'main' ? 'Voltar para o início' : 'Voltar para Meu perfil'}
        onBack={() => {
          if (subView === 'data') {
            setSubView('main');
          } else {
            setActiveTab(getDefaultTabForUser(user));
          }
        }}
      />

      {/* Hidden avatar input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoSelect}
      />

      {subView === 'main' ? (
        <div className="space-y-6">
          {/* Top Centered Profile Card */}
          <section className="ptb-card p-6 sm:p-7 flex flex-col items-center text-center space-y-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingAvatar}
              title="Trocar foto do perfil"
              className="relative group w-20 h-20 rounded-full p-[2px] border-2 border-[#f5b50a] bg-ptb-bg flex items-center justify-center overflow-hidden cursor-pointer disabled:opacity-60"
            >
              {user.avatar && !avatarImgError ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  onError={() => setAvatarImgError(true)}
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                <span className="text-xl font-extrabold text-ptb-text">{initials}</span>
              )}
              <span className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-5 h-5 text-[#f5b50a]" />
              </span>
            </button>

            <div className="space-y-0.5">
              <h2 className="text-xl font-bold text-ptb-text leading-tight">
                {user.name}
              </h2>
              <p className="text-sm font-semibold text-ptb-gold-text">
                {user.roleLabel}
              </p>
              <p className="text-xs text-ptb-text-secondary">
                Membro ativo · conta verificada
              </p>
            </div>
          </section>

          {myDrive && (
            <section className="space-y-2.5">
              <h3 className="text-sm font-bold text-ptb-text px-0.5">
                Meu espaço
              </h3>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => openDriveSection('home', myDrive.id)}
                  className="w-full ptb-card px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-ptb-text leading-snug">
                      Meu drive
                    </div>
                    <div className="text-xs text-ptb-text-secondary mt-0.5">
                      Arquivos particulares
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => openDriveSection('albums', myDrive.id)}
                  className="w-full ptb-card px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-ptb-text leading-snug">
                      Meus álbuns
                    </div>
                    <div className="text-xs text-ptb-text-secondary mt-0.5">
                      {myAlbumsCount > 0
                        ? `Criados por mim (${myAlbumsCount})`
                        : 'Criados por mim'}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
                </button>
              </div>
            </section>
          )}

          {/* Notas e avisos (gerais e privados marcados para você) */}
          {visibleNotes.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-sm font-bold text-ptb-text">Notas e avisos</h3>
                <span className="text-[11px] font-semibold text-ptb-text-secondary tabular-nums">
                  {visibleNotes.length}
                </span>
              </div>

              <div className="space-y-2.5">
                {visibleNotes.slice(0, 5).map((note) => {
                  const isExpanded = expandedNoteId === note.id;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => setExpandedNoteId(isExpanded ? null : note.id)}
                      className="w-full ptb-card border-l-[3px] border-l-[#f5b50a] px-4 py-3.5 text-left space-y-1.5 hover:bg-ptb-surface transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {note.isPinned && (
                            <Pin className="w-3 h-3 text-[#f5b50a] shrink-0 fill-current" />
                          )}
                          <span className="text-sm font-bold text-ptb-text truncate">
                            {note.title}
                          </span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                            note.isPrivate
                              ? 'bg-ptb-surface text-ptb-text-secondary'
                              : 'bg-ptb-gold-soft text-ptb-gold-text'
                          }`}
                        >
                          {note.isPrivate ? (
                            <>
                              <Lock className="w-2.5 h-2.5" />
                              <span>Privada</span>
                            </>
                          ) : (
                            <>
                              <Globe className="w-2.5 h-2.5" />
                              <span>Geral</span>
                            </>
                          )}
                        </span>
                      </div>

                      <p
                        className={`text-xs text-ptb-text-secondary leading-relaxed whitespace-pre-wrap ${
                          isExpanded ? '' : 'line-clamp-2'
                        }`}
                      >
                        {note.content}
                      </p>

                      {isExpanded && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-ptb-border text-[10px] text-ptb-text-muted">
                          <span>Por {note.authorName}</span>
                          <span>{formatShortNoteDate(note.updatedAt || note.createdAt)}</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Group: Minha conta */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-ptb-text px-0.5">
              Minha conta
            </h3>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setEditedName(user.name);
                  setIsEditingName(false);
                  setSubView('data');
                }}
                className="w-full ptb-card px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-ptb-text leading-snug">
                    Meus dados
                  </div>
                  <div className="text-xs text-ptb-text-secondary mt-0.5">
                    Nome, foto, contato e senha
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
              </button>

              <div className="ptb-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setPermissionsExpanded((prev) => !prev)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-ptb-text leading-snug">
                      O que posso acessar
                    </div>
                    <div className="text-xs text-ptb-text-secondary mt-0.5">
                      Permissões do meu cargo
                    </div>
                  </div>
                  {permissionsExpanded ? (
                    <ChevronDown className="w-4 h-4 text-ptb-gold-text shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
                  )}
                </button>

                {permissionsExpanded && (
                  <div className="px-5 pb-4 pt-2 border-t border-ptb-border space-y-2">
                    {allowedPermissions.map((perm) => (
                      <div
                        key={perm}
                        className="flex items-start gap-2.5 text-xs text-ptb-text-mid"
                      >
                        <ShieldCheck className="w-4 h-4 text-ptb-gold-text shrink-0 mt-0.5" />
                        <span className="leading-relaxed">{perm}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Group: Preferências */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-ptb-text px-0.5">
              Preferências
            </h3>

            <button
              type="button"
              onClick={toggleTheme}
              className="w-full ptb-card px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-ptb-surface hover:border-ptb-gold-border transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-[15px] font-bold text-ptb-text leading-snug">
                  Aparência
                </div>
                <div className="text-xs text-ptb-text-secondary mt-0.5">
                  {theme === 'dark' ? 'Escuro' : 'Claro'}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-ptb-gold-text shrink-0" />
            </button>
          </section>

          {/* Bottom Logout Button */}
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full min-h-[50px] rounded-[18px] border border-rose-500/45 bg-rose-500/5 hover:bg-rose-500/12 text-rose-500 dark:text-rose-400 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair da conta</span>
          </button>
        </div>
      ) : (
        /* Sub-screen: Meus dados (foto, nome, e-mail e segurança/senha preservada) */
        <div className="space-y-5">
          <section className="ptb-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingAvatar}
                className="relative group w-20 h-20 rounded-full p-[2px] border-2 border-[#f5b50a] bg-ptb-bg flex items-center justify-center overflow-hidden shrink-0 cursor-pointer disabled:opacity-60"
              >
                {user.avatar && !avatarImgError ? (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    onError={() => setAvatarImgError(true)}
                    referrerPolicy="no-referrer"
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <span className="text-xl font-extrabold text-ptb-text">{initials}</span>
                )}
                <span className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera className="w-5 h-5 text-[#f5b50a]" />
                </span>
              </button>

              <div className="text-center sm:text-left space-y-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingAvatar}
                  className="text-xs font-bold text-ptb-gold-text hover:underline cursor-pointer disabled:opacity-50"
                >
                  {isUploadingAvatar ? 'Enviando nova foto...' : 'Trocar foto de perfil'}
                </button>
                <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-ptb-text-secondary">
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-ptb-border space-y-2">
              <label className="text-xs font-semibold text-ptb-text-secondary block">
                Nome completo
              </label>

              {isEditingName ? (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={editedName}
                    onChange={(e) => setEditedName(e.target.value)}
                    placeholder="Seu nome completo"
                    className="w-full px-3.5 py-2.5 text-sm bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text focus:outline-none focus:border-[#f5b50a]"
                    autoFocus
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveName}
                      disabled={isSavingName}
                      className="px-4 py-2 ptb-btn-gold font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isSavingName ? 'Salvando...' : 'Salvar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditedName(user.name);
                        setIsEditingName(false);
                      }}
                      className="px-4 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid text-xs font-medium rounded-xl cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-ptb-bg border border-ptb-border">
                  <span className="text-sm font-semibold text-ptb-text truncate">
                    {user.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingName(true)}
                    className="flex items-center gap-1 text-xs font-semibold text-ptb-gold-text hover:underline cursor-pointer shrink-0"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Segurança e Senha (mantida em Minha conta) */}
          <section className="ptb-card p-5 sm:p-6 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-ptb-border">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-ptb-gold-text" />
                <h3 className="text-sm font-bold text-ptb-text">
                  Segurança e senha
                </h3>
              </div>
              <button
                type="button"
                onClick={handleSendMyResetLink}
                disabled={isSendingReset}
                className="text-xs font-medium text-ptb-gold-text hover:underline cursor-pointer disabled:opacity-50"
              >
                {isSendingReset ? 'Enviando...' : 'Receber link por e-mail'}
              </button>
            </div>

            <form onSubmit={handleUpdatePassword} className="space-y-3 text-xs">
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Senha atual"
                className="w-full px-3.5 py-2.5 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Nova senha (mín. 6)"
                  className="w-full px-3.5 py-2.5 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
                />
                <input
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirmar nova senha"
                  className="w-full px-3.5 py-2.5 bg-ptb-bg border border-ptb-border-strong rounded-xl text-ptb-text placeholder:text-ptb-text-muted focus:outline-none focus:border-[#f5b50a]"
                />
              </div>
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="w-full min-h-[44px] ptb-btn-gold font-bold rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isUpdatingPassword ? 'Salvando...' : 'Atualizar senha'}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};
