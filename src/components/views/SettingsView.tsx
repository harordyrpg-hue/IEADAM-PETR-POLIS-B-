import React, { useState, useEffect } from 'react';
import {
  Settings,
  Cloud,
  HardDrive,
  Shield,
  Key,
  CheckCircle2,
  AlertCircle,
  Save,
  Database,
  Lock,
  Download,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { SystemSettings } from '../../types.js';
import { formatBytes } from '../../utils/formatters.js';
import { api } from '../../services/api.js';

export const SettingsView: React.FC = () => {
  const { notify, user, setActiveTab } = useApp();
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [churchName, setChurchName] = useState('PT-B Mídia');
  const [churchSubtitle, setChurchSubtitle] = useState('Central de Arquivos e Mídias');
  const [totalQuotaGb, setTotalQuotaGb] = useState('1024');

  const isSuperAdmin = user?.role === 'super_admin';

  useEffect(() => {
    const loadSettings = async () => {
      try {
        setLoading(true);
        const data = await api.getSettings();
        setSettings(data);
        setChurchName(data.churchName || 'PT-B Mídia');
        setChurchSubtitle(data.churchSubtitle || 'Central de Arquivos e Mídias');
        const gb = Math.round((data.totalQuotaBytes || 1024 * 1024 * 1024 * 1024) / (1024 * 1024 * 1024));
        setTotalQuotaGb(String(gb));
      } catch {
        notify('Erro ao carregar configurações', 'error');
      } finally {
        setLoading(false);
      }
    };
    loadSettings();
  }, [notify]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      notify('Apenas o Super Administrador pode alterar configurações.', 'error');
      return;
    }

    try {
      setIsSaving(true);
      const quotaBytes = Number(totalQuotaGb) * 1024 * 1024 * 1024;
      await api.updateSettings({
        churchName: churchName.trim(),
        churchSubtitle: churchSubtitle.trim(),
        totalQuotaBytes: quotaBytes,
        storageEngine: 'Firebase Cloud Storage + Firestore',
      });
      notify('Configurações atualizadas com sucesso!', 'success');
    } catch {
      notify('Erro ao salvar configurações', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Configurações
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Parâmetros da central e infraestrutura Firebase Cloud.
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('admin')}
            className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold text-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar backup</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form settings */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSave} className="p-5 sm:p-6 rounded-2xl bg-ptb-card border border-ptb-border space-y-5 text-xs">
            <h2 className="text-sm font-semibold text-ptb-text-soft flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-ptb-gold-text" />
              Identidade e Cota
            </h2>

            <div className="space-y-4">
              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">Nome da Plataforma</label>
                <input
                  type="text"
                  value={churchName}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setChurchName(e.target.value)}
                  className="w-full bg-ptb-surface border border-ptb-border-strong rounded-xl px-3 min-h-[40px] text-ptb-text-soft focus:outline-none focus:border-ptb-gold disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">Subtítulo</label>
                <input
                  type="text"
                  value={churchSubtitle}
                  disabled={!isSuperAdmin}
                  onChange={(e) => setChurchSubtitle(e.target.value)}
                  className="w-full bg-ptb-surface border border-ptb-border-strong rounded-xl px-3 min-h-[40px] text-ptb-text-soft focus:outline-none focus:border-ptb-gold disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-ptb-text-mid font-medium mb-1">Cota Total (GB)</label>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    min="10"
                    max="100000"
                    value={totalQuotaGb}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setTotalQuotaGb(e.target.value)}
                    className="w-36 bg-ptb-surface border border-ptb-border-strong rounded-xl px-3 min-h-[40px] text-ptb-text-soft font-mono tabular-nums focus:outline-none focus:border-ptb-gold disabled:opacity-60"
                  />
                  <span className="text-ptb-text-secondary text-xs font-mono tabular-nums">
                    = {formatBytes(Number(totalQuotaGb) * 1024 * 1024 * 1024)}
                  </span>
                </div>
              </div>
            </div>

            {isSuperAdmin && (
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="flex items-center gap-2 px-5 min-h-[40px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-xl transition-all disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'Salvando...' : 'Salvar alterações'}</span>
                </button>
              </div>
            )}
          </form>

          {/* Infrastructure Health Status */}
          <div className="rounded-2xl bg-ptb-card border border-ptb-border overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-ptb-border flex items-center gap-2">
              <Cloud className="w-4 h-4 text-ptb-gold-text" />
              <h2 className="text-sm font-semibold text-ptb-text-soft">Infraestrutura Firebase Conectada</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-ptb-surface">
              <div className="p-4 bg-ptb-card">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Firebase Auth</span>
                </div>
                <p className="text-[11px] text-ptb-text-secondary">
                  Google e E-mail/Senha ativos com controle RBAC.
                </p>
              </div>

              <div className="p-4 bg-ptb-card">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold mb-1">
                  <Database className="w-4 h-4" />
                  <span>Cloud Firestore</span>
                </div>
                <p className="text-[11px] text-ptb-text-secondary">
                  Sincronização em tempo real entre todos os membros.
                </p>
              </div>

              <div className="p-4 bg-ptb-card">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold mb-1">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Firebase Storage</span>
                </div>
                <p className="text-[11px] text-ptb-text-secondary">
                  Mídias originais preservadas sem compressão.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar Info */}
        <div className="space-y-5">
          <div className="p-5 rounded-2xl bg-ptb-card border border-ptb-border text-xs space-y-4">
            <h3 className="font-semibold text-ptb-text-soft flex items-center gap-2">
              <Shield className="w-4 h-4 text-ptb-gold-text" />
              Projeto Firebase
            </h3>

            <div className="space-y-3 font-mono text-[11px]">
              <div>
                <span className="text-ptb-text-muted block">Project ID</span>
                <span className="text-ptb-text-mid font-medium select-all break-all">
                  {settings?.projectId || 'massive-voyager-tgtt6'}
                </span>
              </div>

              <div>
                <span className="text-ptb-text-muted block">Storage Bucket</span>
                <span className="text-ptb-text-mid font-medium select-all break-all">
                  {settings?.storageBucket || 'massive-voyager-tgtt6.firebasestorage.app'}
                </span>
              </div>

              <div>
                <span className="text-ptb-text-muted block">Database ID</span>
                <span className="text-ptb-text-mid font-medium select-all break-all">
                  {settings?.firestoreDatabaseId || 'ai-studio-ptbmdia-695ad5ee-916f-48c6-81f8-22f4d1a5dd48'}
                </span>
              </div>

              <div>
                <span className="text-ptb-text-muted block">Super Administradores</span>
                <span className="text-ptb-gold-text font-medium select-all block">
                  pedro.martinss225@gmail.com
                </span>
                <span className="text-ptb-gold-text font-medium select-all block mt-0.5">
                  emillycampos308@gmail.com
                </span>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-ptb-gold-soft border border-ptb-gold-border text-xs space-y-2">
            <div className="flex items-center gap-2 text-ptb-gold-text font-semibold">
              <Lock className="w-4 h-4" />
              <span>Qualidade Original</span>
            </div>
            <p className="text-ptb-text-mid text-[11px] leading-relaxed">
              Todos os arquivos enviados preservam os bytes originais sem compressão arbitrária.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
