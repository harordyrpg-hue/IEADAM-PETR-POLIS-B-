import React, { useEffect } from 'react';
import {
  HardDrive,
  Upload,
  Trash2,
  FolderOpen,
  Image as ImageIcon,
  Film,
  Palette,
  Music,
  FileText,
  ShieldCheck,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { formatBytes } from '../../utils/formatters.js';

export const StorageView: React.FC = () => {
  const {
    storageStats,
    refreshStats,
    ensureMediaLoaded,
    setActiveTab,
    openUpload,
    notify,
  } = useApp();

  useEffect(() => {
    ensureMediaLoaded();
    refreshStats();
  }, [ensureMediaLoaded, refreshStats]);

  const usedBytes = storageStats?.totalBytesUsed || 0;
  const quotaBytes = storageStats?.totalQuota || 2 * 1024 * 1024 * 1024 * 1024;
  const availableBytes = storageStats?.availableBytes || Math.max(0, quotaBytes - usedBytes);
  const usedPercent = storageStats?.usedPercentage || 0;

  const categories = [
    {
      id: 'photos' as const,
      name: 'Fotos',
      icon: ImageIcon,
      count: storageStats?.breakdown.photos.count || 0,
      bytes: storageStats?.breakdown.photos.bytes || 0,
      color: 'text-ptb-gold-text bg-ptb-gold-soft border-ptb-gold-border',
    },
    {
      id: 'videos' as const,
      name: 'Vídeos',
      icon: Film,
      count: storageStats?.breakdown.videos.count || 0,
      bytes: storageStats?.breakdown.videos.bytes || 0,
      color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
    },
    {
      id: 'arts' as const,
      name: 'Artes Gráficas',
      icon: Palette,
      count: storageStats?.breakdown.arts.count || 0,
      bytes: storageStats?.breakdown.arts.bytes || 0,
      color: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
    },
    {
      id: 'audios' as const,
      name: 'Áudios & Louvores',
      icon: Music,
      count: storageStats?.breakdown.audios.count || 0,
      bytes: storageStats?.breakdown.audios.bytes || 0,
      color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    },
    {
      id: 'documents' as const,
      name: 'Documentos',
      icon: FileText,
      count: storageStats?.breakdown.documents.count || 0,
      bytes: storageStats?.breakdown.documents.bytes || 0,
      color: 'text-red-400 bg-red-500/10 border-red-500/20',
    },
    {
      id: 'trash' as const,
      name: 'Lixeira',
      icon: Trash2,
      count: storageStats?.breakdown.trash.count || 0,
      bytes: storageStats?.breakdown.trash.bytes || 0,
      color: 'text-ptb-text-secondary bg-ptb-surface border-ptb-border-strong',
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-ptb-gold-soft border border-ptb-gold-border text-ptb-gold-text flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-ptb-text">Armazenamento</h1>
            <p className="text-xs text-ptb-text-secondary mt-0.5">
              Capacidade de armazenamento em nuvem e uso por categoria.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={async () => {
              await ensureMediaLoaded(true);
              await refreshStats(true);
              notify('Estatísticas atualizadas com sucesso', 'info');
            }}
            className="flex items-center gap-1.5 px-3 min-h-[38px] bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft border border-ptb-border-strong rounded-xl text-xs font-semibold transition-all cursor-pointer"
            title="Atualizar estatísticas"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Atualizar</span>
          </button>

          <button
            onClick={() => openUpload()}
            className="flex items-center gap-1.5 px-4 min-h-[38px] bg-ptb-gold hover:bg-ptb-gold-hover text-ptb-on-gold font-bold rounded-xl text-xs transition-all cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Enviar arquivos</span>
          </button>
        </div>
      </div>

      {/* Armazenamento Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Main Quota Gauge */}
        <div className="lg:col-span-2 p-5 sm:p-6 bg-ptb-card border border-ptb-border rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-ptb-text">
                Capacidade de Armazenamento
              </h2>
              <p className="text-xs text-ptb-text-secondary mt-0.5">
                Espaço em nuvem para fotos de alta resolução, vídeos e artes da igreja.
              </p>
            </div>
            <span className="text-lg font-bold font-mono tabular-nums text-ptb-gold-text">
              {usedPercent.toFixed(1)}%
            </span>
          </div>

          <div className="w-full h-2.5 bg-ptb-surface rounded-full overflow-hidden">
            <div
              className="h-full bg-ptb-gold rounded-full transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(usedPercent, 1))}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-px bg-ptb-surface border border-ptb-border rounded-xl overflow-hidden text-center">
            <div className="p-3 bg-ptb-bg/70">
              <span className="text-[11px] text-ptb-text-secondary block">Usado</span>
              <span className="text-sm font-bold font-mono tabular-nums text-ptb-text mt-0.5 block">
                {formatBytes(usedBytes)}
              </span>
            </div>
            <div className="p-3 bg-ptb-bg/70">
              <span className="text-[11px] text-ptb-text-secondary block">Disponível</span>
              <span className="text-sm font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5 block">
                {formatBytes(availableBytes)}
              </span>
            </div>
            <div className="p-3 bg-ptb-bg/70">
              <span className="text-[11px] text-ptb-text-secondary block">Capacidade</span>
              <span className="text-sm font-bold font-mono tabular-nums text-ptb-text mt-0.5 block">
                {formatBytes(quotaBytes)}
              </span>
            </div>
          </div>
        </div>

        {/* Sync & Integrity Status */}
        <div className="p-5 bg-ptb-card border border-ptb-border rounded-2xl flex flex-col justify-between space-y-4">
          <div>
            <h3 className="text-sm font-bold text-ptb-text flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Qualidade e Sincronização</span>
            </h3>
            <p className="text-xs text-ptb-text-secondary mt-1">
              Arquivos salvos na resolução original enviada.
            </p>
          </div>

          <div className="rounded-xl border border-ptb-border bg-ptb-bg/50 divide-y divide-ptb-border text-xs">
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-ptb-text-secondary">Arquivos</span>
              <span className="font-bold text-ptb-text-soft font-mono tabular-nums">
                {storageStats?.counts.totalFiles || 0}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-ptb-text-secondary">Pastas</span>
              <span className="font-bold text-ptb-text-soft font-mono tabular-nums">
                {storageStats?.counts.totalFolders || 0}
              </span>
            </div>
            <div className="flex items-center justify-between px-3 py-2.5">
              <span className="text-ptb-text-secondary">Sincronização</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">Tempo Real</span>
            </div>
          </div>

          <button
            onClick={() => setActiveTab('files')}
            className="w-full flex items-center justify-center gap-1.5 min-h-[38px] px-3 bg-ptb-surface hover:bg-ptb-surface-hover text-ptb-text-soft rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5 text-ptb-gold-text" />
            <span>Acessar Central de Arquivos</span>
          </button>
        </div>
      </div>

      {/* Categorias de Mídia */}
      <div className="space-y-3">
        <h2 className="text-xs font-semibold text-ptb-text-secondary">Por categoria</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {categories.map((cat) => {
            const Icon = cat.icon;
            return (
              <div
                key={cat.id}
                onClick={() => setActiveTab(cat.id === 'trash' ? 'trash' : cat.id)}
                className="p-3.5 bg-ptb-card border border-ptb-border hover:border-ptb-border-strong rounded-xl cursor-pointer transition-colors group"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className={`p-2 rounded-lg border ${cat.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <ExternalLink className="w-3 h-3 text-ptb-text-muted group-hover:text-ptb-gold-text transition-colors" />
                </div>
                <div>
                  <span className="text-xs font-semibold text-ptb-text-soft group-hover:text-ptb-gold-text block truncate">
                    {cat.name}
                  </span>
                  <div className="text-[11px] text-ptb-text-secondary font-mono tabular-nums mt-0.5">
                    <span>{cat.count} arq.</span>
                    <span className="mx-1">·</span>
                    <span>{formatBytes(cat.bytes)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
