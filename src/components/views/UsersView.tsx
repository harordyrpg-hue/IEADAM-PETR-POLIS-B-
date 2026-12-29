import React, { useState, useEffect } from 'react';
import {
  UserPlus,
  ShieldAlert,
  Edit2,
  Trash2,
  Lock,
  Unlock,
  Check,
  X,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { User, UserRole } from '../../types.js';
import { getRoleBadgeStyle } from '../../utils/formatters.js';
import { api } from '../../services/api.js';

export const UsersView: React.FC = () => {
  const { user, notify, requestConfirm } = useApp();
  const [usersList, setUsersList] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('media_member');
  const [creatingUser, setCreatingUser] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('media_member');

  const isSuperAdmin = user?.role === 'super_admin';

  const loadUsers = async (forceRefresh = false) => {
    try {
      setLoading(true);
      const data = await api.getUsers(forceRefresh);
      setUsersList(data);
    } catch {
      notify('Erro ao carregar equipe', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim()) return;
    if (newUserPassword.trim() && newUserPassword.trim().length < 6) {
      notify('A senha inicial deve ter no mínimo 6 caracteres.', 'error');
      return;
    }

    try {
      setCreatingUser(true);
      const result = await api.createTeamUser({
        name: newUserName.trim(),
        email: newUserEmail.trim().toLowerCase(),
        role: newUserRole,
        password: newUserPassword.trim() || undefined,
      });

      if (result.createdInAuth) {
        notify(
          `Membro cadastrado no Firebase! ${result.user.name} já pode entrar com e-mail e a senha definida.`,
          'success'
        );
      } else if (result.resetEmailSent) {
        notify(
          `Membro cadastrado! Um link para definir a senha foi enviado pelo Firebase para ${result.user.email}.`,
          'success'
        );
      } else {
        notify(
          `Perfil salvo no Firestore! O membro pode entrar com a conta Firebase existente ou usar "Esqueci minha senha".`,
          'success'
        );
      }

      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
      setNewUserRole('media_member');
      setIsAddUserOpen(false);
      loadUsers(true);
    } catch (err: any) {
      notify(err.message || 'Erro ao adicionar membro', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleSendPasswordReset = async (userItem: User) => {
    const confirmed = await requestConfirm({
      title: 'Enviar link de senha (Firebase)',
      message: `Enviar um e-mail do Firebase para ${userItem.name} (${userItem.email}) criar ou redefinir a senha?`,
      confirmLabel: 'Enviar link',
      danger: false,
    });
    if (!confirmed) return;
    try {
      await api.sendPasswordReset(userItem.email);
      notify(`Link de redefinição enviado para ${userItem.email}.`, 'success');
    } catch (err: any) {
      notify(err?.message || 'Erro ao enviar link de redefinição.', 'error');
    }
  };

  const handleUpdateRole = async (userId: string, role: UserRole) => {
    try {
      await api.updateUserRole(userId, role);
      notify('Permissão do usuário atualizada com sucesso!', 'success');
      setEditingUserId(null);
      loadUsers(true);
    } catch {
      notify('Erro ao atualizar permissão', 'error');
    }
  };

  const handleToggleBlock = async (userItem: User) => {
    const newStatus = userItem.status === 'active' ? 'blocked' : 'active';
    try {
      await api.setUserStatus(userItem.uid, newStatus);
      notify(`Usuário ${newStatus === 'active' ? 'desbloqueado' : 'bloqueado'} com sucesso`, 'info');
      loadUsers(true);
    } catch {
      notify('Erro ao alterar status', 'error');
    }
  };

  const handleToggleChurchPermission = async (userItem: User) => {
    const newValue = !userItem.canManageChurchPage;
    try {
      await api.updateUserChurchPermission(userItem.uid, newValue);
      notify(
        `Permissão da página da igreja ${newValue ? 'concedida a' : 'removida de'} ${userItem.name}`,
        'success'
      );
      loadUsers(true);
    } catch {
      notify('Erro ao atualizar permissão da página da igreja', 'error');
    }
  };

  const handleToggleAlbumPermission = async (userItem: User) => {
    const currentlyAllowed = userItem.canCreateAlbums !== false;
    const newValue = !currentlyAllowed;
    try {
      await api.updateUserAlbumPermission(userItem.uid, newValue);
      notify(
        `Criação no Estúdio de Álbuns ${newValue ? 'autorizada para' : 'bloqueada para'} ${userItem.name}`,
        'success'
      );
      loadUsers(true);
    } catch (err: any) {
      notify(err?.message || 'Erro ao atualizar permissão do Estúdio de Álbuns', 'error');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    const confirmed = await requestConfirm({
      title: 'Remover membro da equipe',
      message: 'Remover este usuário da equipe? O acesso ao sistema será revogado imediatamente.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.deleteTeamUser(userId);
      notify('Usuário removido da equipe', 'info');
      loadUsers(true);
    } catch (err: any) {
      notify(err?.message || 'Erro ao remover usuário', 'error');
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="p-12 text-center text-xs text-ptb-text-secondary bg-ptb-card border border-ptb-border rounded-2xl max-w-lg mx-auto mt-8">
        <ShieldAlert className="w-8 h-8 text-ptb-gold-text/80 mx-auto mb-3" />
        <h2 className="text-sm font-bold text-ptb-text-soft">Acesso Restrito</h2>
        <p className="mt-1 text-ptb-text-secondary leading-relaxed">
          O cadastro e gerenciamento de membros é exclusivo para o Super Administrador.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Equipe e Permissões
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Contas, níveis de acesso e autorizações gerenciadas pelo Firebase ({usersList.length} membros).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadUsers(true)}
            disabled={loading}
            className="flex items-center justify-center gap-1.5 px-3 min-h-[40px] bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border-strong text-ptb-text-soft rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>

          <button
            onClick={() => setIsAddUserOpen(true)}
            className="flex items-center justify-center gap-2 px-4 min-h-[40px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-xl text-xs transition-all shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Adicionar membro</span>
          </button>
        </div>
      </div>

      {/* Hairline Permissions Legend */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-ptb-surface border border-ptb-border rounded-2xl overflow-hidden">
        <div className="p-4 bg-ptb-card">
          <div className="text-ptb-gold-text font-semibold text-xs mb-1">
            Super Administrador
          </div>
          <p className="text-[11px] text-ptb-text-secondary">
            Controle total sobre usuários, permissões e configurações.
          </p>
        </div>

        <div className="p-4 bg-ptb-card">
          <div className="text-blue-700 dark:text-blue-400 font-semibold text-xs mb-1">
            Administrador de Mídia
          </div>
          <p className="text-[11px] text-ptb-text-secondary">
            Criação de eventos, pastas e organização de arquivos.
          </p>
        </div>

        <div className="p-4 bg-ptb-card">
          <div className="text-cyan-700 dark:text-cyan-400 font-semibold text-xs mb-1">
            Secretaria
          </div>
          <p className="text-[11px] text-ptb-text-secondary">
            Acesso exclusivo a Secretaria, Eventos &amp; Inscrições e Agenda &amp; Escalas.
          </p>
        </div>

        <div className="p-4 bg-ptb-card">
          <div className="text-ptb-text-soft font-semibold text-xs mb-1">
            Membro da Mídia
          </div>
          <p className="text-[11px] text-ptb-text-secondary">
            Visualização, envio de arquivos originais e compartilhamento.
          </p>
        </div>
      </div>

      {/* Users List */}
      {loading ? (
        <div className="p-8 text-center text-xs text-ptb-text-secondary">Carregando membros...</div>
      ) : (
        <div className="rounded-2xl border border-ptb-border bg-ptb-card overflow-hidden">
          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-ptb-border">
            {usersList.map((u) => {
              const roleBadge = getRoleBadgeStyle(u.role);
              const isEditingThis = editingUserId === u.uid;
              const initials = (u.name || 'M').split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();

              return (
                <div key={u.uid} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {u.avatar ? (
                        <img
                          src={u.avatar}
                          alt={u.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover ring-1 ring-ptb-border-strong shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-ptb-gold-soft text-ptb-gold-text font-bold text-xs flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-ptb-text text-sm truncate">{u.name}</p>
                        <p className="text-[11px] text-ptb-text-secondary font-mono truncate">{u.email}</p>
                      </div>
                    </div>

                    <span className={`text-[11px] font-medium shrink-0 ${u.status === 'active' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                      {u.status === 'active' ? 'Ativo' : 'Bloqueado'}
                    </span>
                  </div>

                  {isEditingThis ? (
                    <div className="flex items-center gap-2">
                      <select
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value as UserRole)}
                        className="flex-1 bg-ptb-surface border border-ptb-border-strong rounded-xl px-2.5 min-h-[36px] text-xs text-ptb-text-soft"
                      >
                        <option value="super_admin">Super Administrador</option>
                        <option value="media_admin">Administrador de Mídia</option>
                        <option value="secretaria">Secretaria</option>
                        <option value="media_member">Membro da Mídia</option>
                      </select>
                      <button
                        onClick={() => handleUpdateRole(u.uid, editRole)}
                        className="p-2 bg-ptb-gold text-ptb-on-gold rounded-xl cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setEditingUserId(null)}
                        className="p-2 bg-ptb-surface text-ptb-text-mid rounded-xl cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-medium ${roleBadge.textClass}`}>
                          {u.roleLabel}
                        </span>
                        {u.role === 'secretaria' ? (
                          <span className="px-2 py-1 rounded-lg text-[11px] font-medium border bg-cyan-500/10 border-cyan-500/30 text-cyan-700 dark:text-cyan-300">
                            Acesso: 3 abas
                          </span>
                        ) : (
                          u.role !== 'super_admin' && (
                            <>
                              <button
                                onClick={() => handleToggleChurchPermission(u)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                                  u.canManageChurchPage
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-ptb-surface border-ptb-border-strong text-ptb-text-secondary'
                                }`}
                              >
                                {u.canManageChurchPage ? 'Site: Sim' : 'Site: Não'}
                              </button>
                              <button
                                onClick={() => handleToggleAlbumPermission(u)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-medium border cursor-pointer ${
                                  u.canCreateAlbums !== false
                                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                                }`}
                              >
                                {u.canCreateAlbums !== false ? 'Estúdio: Sim' : 'Estúdio: Bloq.'}
                              </button>
                            </>
                          )
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => handleSendPasswordReset(u)}
                          className="p-2 text-ptb-text-secondary hover:text-ptb-gold-text hover:bg-ptb-surface rounded-xl cursor-pointer"
                          title="Enviar link de senha (Firebase)"
                        >
                          <Mail className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingUserId(u.uid);
                            setEditRole(u.role);
                          }}
                          className="p-2 text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface rounded-xl cursor-pointer"
                          title="Alterar permissões"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleToggleBlock(u)}
                          className="p-2 text-ptb-text-secondary hover:text-ptb-gold-text hover:bg-ptb-surface rounded-xl cursor-pointer"
                          title={u.status === 'active' ? 'Bloquear' : 'Desbloquear'}
                        >
                          {u.status === 'active' ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => handleDeleteUser(u.uid)}
                          className="p-2 text-ptb-text-secondary hover:text-red-800 dark:hover:text-red-400 hover:bg-ptb-surface rounded-xl cursor-pointer"
                          title="Remover"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs text-ptb-text-soft">
              <thead className="bg-ptb-bg/50 text-[11px] font-medium text-ptb-text-secondary border-b border-ptb-border">
                <tr>
                  <th className="px-4 py-3">Membro</th>
                  <th className="px-4 py-3">E-mail</th>
                  <th className="px-4 py-3">Acesso</th>
                  <th className="px-4 py-3">Site da Igreja</th>
                  <th className="px-4 py-3">Estúdio de Álbuns</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ptb-border/70">
                {usersList.map((u) => {
                  const roleBadge = getRoleBadgeStyle(u.role);
                  const isEditingThis = editingUserId === u.uid;
                  const initials = (u.name || 'M').split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase();

                  return (
                    <tr key={u.uid} className="hover:bg-ptb-surface/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {u.avatar ? (
                            <img
                              src={u.avatar}
                              alt={u.name}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover ring-1 ring-ptb-border-strong"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-ptb-gold-soft text-ptb-gold-text font-bold text-[10px] flex items-center justify-center">
                              {initials}
                            </div>
                          )}
                          <span className="font-semibold text-ptb-text-soft">{u.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ptb-text-secondary font-mono text-[11px]">
                        {u.email}
                      </td>
                      <td className="px-4 py-3">
                        {isEditingThis ? (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={editRole}
                              onChange={(e) => setEditRole(e.target.value as UserRole)}
                              className="bg-ptb-surface border border-ptb-border-strong rounded-lg p-1.5 text-xs text-ptb-text-soft"
                            >
                              <option value="super_admin">Super Administrador</option>
                              <option value="media_admin">Administrador de Mídia</option>
                              <option value="secretaria">Secretaria</option>
                              <option value="media_member">Membro da Mídia</option>
                            </select>
                            <button
                              onClick={() => handleUpdateRole(u.uid, editRole)}
                              className="p-1.5 bg-ptb-gold text-ptb-on-gold rounded-lg hover:bg-ptb-gold-hover cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingUserId(null)}
                              className="p-1.5 bg-ptb-surface text-ptb-text-mid rounded-lg hover:bg-ptb-surface-hover cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className={`font-medium ${roleBadge.textClass}`}>
                            {u.roleLabel}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {u.role === 'super_admin' ? (
                          <span className="text-[11px] text-ptb-gold-text font-medium">
                            Super Admin
                          </span>
                        ) : u.role === 'secretaria' ? (
                          <span className="text-[11px] text-cyan-700 dark:text-cyan-300 font-medium">
                            Sem acesso (Secretaria)
                          </span>
                        ) : (
                          <button
                            onClick={() => handleToggleChurchPermission(u)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                              u.canManageChurchPage
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                                : 'bg-ptb-surface/80 border-ptb-border-strong text-ptb-text-secondary hover:text-ptb-text-soft'
                            }`}
                          >
                            <span>{u.canManageChurchPage ? 'Autorizado' : 'Não autorizado'}</span>
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {u.role === 'super_admin' ? (
                          <span className="text-[11px] text-ptb-gold-text font-medium">
                            Sempre ativo
                          </span>
                        ) : u.role === 'secretaria' ? (
                          <span className="text-[11px] text-cyan-700 dark:text-cyan-300 font-medium">
                            Secretaria
                          </span>
                        ) : (
                          <button
                            onClick={() => handleToggleAlbumPermission(u)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                              u.canCreateAlbums !== false
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                                : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300 hover:bg-red-500/20'
                            }`}
                          >
                            <span>{u.canCreateAlbums !== false ? 'Autorizado' : 'Bloqueado'}</span>
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-[11px] font-medium ${u.status === 'active' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
                          {u.status === 'active' ? 'Ativo' : 'Bloqueado'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleSendPasswordReset(u)}
                            className="p-1.5 text-ptb-text-secondary hover:text-ptb-gold-text hover:bg-ptb-surface rounded-lg cursor-pointer"
                            title="Enviar link de senha (Firebase)"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              setEditingUserId(u.uid);
                              setEditRole(u.role);
                            }}
                            className="p-1.5 text-ptb-text-secondary hover:text-ptb-text hover:bg-ptb-surface rounded-lg cursor-pointer"
                            title="Alterar permissões"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => handleToggleBlock(u)}
                            className="p-1.5 text-ptb-text-secondary hover:text-ptb-gold-text hover:bg-ptb-surface rounded-lg cursor-pointer"
                            title={u.status === 'active' ? 'Bloquear usuário' : 'Desbloquear usuário'}
                          >
                            {u.status === 'active' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                          </button>

                          <button
                            onClick={() => handleDeleteUser(u.uid)}
                            className="p-1.5 text-ptb-text-secondary hover:text-red-800 dark:hover:text-red-400 hover:bg-ptb-surface rounded-lg cursor-pointer"
                            title="Remover usuário"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add User Modal (Firebase Authentication + Firestore) */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs select-none">
          <div className="w-full max-w-md bg-ptb-card border border-ptb-border rounded-2xl p-6 shadow-2xl text-ptb-text text-xs">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-ptb-gold-text" />
              Novo Membro da Equipe de Mídia
            </h3>

            <form onSubmit={handleCreateUser} className="space-y-3">
              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">Nome Completo: *</label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Ex: Gabriel Santos"
                  className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
                />
              </div>

              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">E-mail de Acesso: *</label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="Ex: gabriel.midia@gmail.com"
                  className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
                />
              </div>

              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">
                  Senha Inicial no Firebase (opcional, mín. 6 caracteres):
                </label>
                <input
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Deixe em branco para enviar link por e-mail"
                  className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
                />
              </div>

              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">Papel / Nível de Acesso:</label>
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  className="w-full bg-ptb-surface border border-ptb-border-strong rounded-lg p-2.5 text-ptb-text-soft focus:outline-none focus:border-ptb-gold"
                >
                  <option value="media_member">Membro da Mídia (Upload e visualização)</option>
                  <option value="secretaria">Secretaria (Secretaria, Eventos e Agenda)</option>
                  <option value="media_admin">Administrador de Mídia (Organização e eventos)</option>
                  <option value="super_admin">Super Administrador (Controle irrestrito)</option>
                </select>
              </div>

              <p className="text-[11px] text-ptb-text-secondary bg-ptb-bg/60 border border-ptb-border rounded-lg p-2.5 leading-relaxed">
                O cadastro cria a conta diretamente no Firebase Authentication (sem encerrar sua sessão) e salva o cargo no Firestore.
              </p>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-ptb-border">
                <button
                  type="button"
                  onClick={() => setIsAddUserOpen(false)}
                  className="px-3 py-2 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-mid rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-semibold rounded-lg shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {creatingUser ? 'Criando...' : 'Criar Membro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
