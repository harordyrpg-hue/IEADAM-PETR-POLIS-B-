import React, { useState, useEffect, useCallback } from 'react';
import {
  History,
  Upload,
  Download,
  Trash2,
  RotateCcw,
  FolderPlus,
  Share2,
  CalendarPlus,
  Shield,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.js';
import { Activity } from '../../types.js';
import { formatDateTime } from '../../utils/formatters.js';
import { api } from '../../services/api.js';

export const HistoryView: React.FC = () => {
  const { notify } = useApp();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [filterAction, setFilterAction] = useState<string>('all');
  const [search, setSearch] = useState('');

  const loadHistory = useCallback(
    async (forceRefresh = false) => {
      try {
        setLoading(true);
        const page = await api.getActivitiesPage({ pageSize: 50, forceRefresh });
        setActivities(page.items);
        setHasMore(page.hasMore);
        setNextCursor(page.nextCursor);
      } catch {
        notify('Erro ao carregar histórico', 'error');
      } finally {
        setLoading(false);
      }
    },
    [notify]
  );

  const loadMoreHistory = async () => {
    if (loadingMore || !nextCursor) return;
    try {
      setLoadingMore(true);
      const page = await api.getActivitiesPage({ pageSize: 50, cursor: nextCursor });
      setActivities((prev) => {
        const seen = new Set(prev.map((a) => a.id));
        const merged = [...prev];
        for (const item of page.items) {
          if (!seen.has(item.id)) {
            merged.push(item);
            seen.add(item.id);
          }
        }
        return merged;
      });
      setHasMore(page.hasMore);
      setNextCursor(page.nextCursor);
    } catch {
      notify('Erro ao carregar mais registros', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    loadHistory(false);
  }, [loadHistory]);

  const getActionIcon = (action: string) => {
    switch (action) {
      case 'upload':
        return <Upload className="w-3.5 h-3.5 text-ptb-gold-text" />;
      case 'download':
        return <Download className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />;
      case 'delete':
        return <Trash2 className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />;
      case 'restore':
        return <RotateCcw className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />;
      case 'create_folder':
        return <FolderPlus className="w-3.5 h-3.5 text-ptb-gold-text" />;
      case 'share':
        return <Share2 className="w-3.5 h-3.5 text-purple-700 dark:text-purple-400" />;
      case 'create_event':
        return <CalendarPlus className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />;
      case 'role_change':
        return <Shield className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />;
      default:
        return <History className="w-3.5 h-3.5 text-ptb-text-secondary" />;
    }
  };

  const filtered = activities.filter((act) => {
    if (filterAction !== 'all' && act.action !== filterAction) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        act.userName.toLowerCase().includes(q) ||
        act.targetName.toLowerCase().includes(q) ||
        act.actionLabel.toLowerCase().includes(q) ||
        act.details.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-ptb-border">
        <div>
          <h1 className="text-xl font-bold text-ptb-text">
            Histórico e Auditoria
          </h1>
          <p className="text-xs text-ptb-text-secondary mt-0.5">
            Registro de envios, exclusões, movimentações e compartilhamentos ({filtered.length}).
          </p>
        </div>

        {/* Filter, Search & Refresh */}
        <div className="flex flex-col xs:flex-row items-stretch xs:items-center gap-2 w-full sm:w-auto">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nome ou arquivo..."
            className="bg-ptb-card border border-ptb-border rounded-xl px-3 min-h-[38px] text-xs text-ptb-text-soft focus:outline-none focus:border-ptb-gold flex-1 sm:w-56"
          />

          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="bg-ptb-card border border-ptb-border rounded-xl px-3 min-h-[38px] text-xs text-ptb-text-soft focus:outline-none focus:border-ptb-gold cursor-pointer"
          >
            <option value="all">Todas as ações</option>
            <option value="upload">Uploads</option>
            <option value="delete">Exclusões</option>
            <option value="share">Compartilhamentos</option>
            <option value="move">Movimentações</option>
          </select>

          <button
            type="button"
            onClick={() => loadHistory(true)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-ptb-surface hover:bg-ptb-surface-hover border border-ptb-border-strong text-ptb-text-soft text-xs font-medium cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-ptb-text-muted text-xs">Carregando histórico...</div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-ptb-card border border-ptb-border text-ptb-text-secondary text-xs">
          Nenhum registro encontrado para os filtros selecionados.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-ptb-border bg-ptb-card overflow-hidden">
            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-ptb-border">
              {filtered.map((act) => (
                <div key={act.id} className="p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="p-1.5 rounded-lg bg-ptb-surface shrink-0">
                        {getActionIcon(act.action)}
                      </div>
                      <span className="text-xs font-semibold text-ptb-text truncate">
                        {act.actionLabel}
                      </span>
                    </div>
                    <span className="text-[11px] text-ptb-text-secondary font-mono tabular-nums shrink-0">
                      {formatDateTime(act.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-ptb-text-mid font-medium truncate">
                    {act.targetName}
                  </p>
                  <p className="text-[11px] text-ptb-text-secondary truncate">
                    {act.userName}{act.details ? ` · ${act.details}` : ''}
                  </p>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-ptb-border text-[11px] font-medium text-ptb-text-secondary bg-ptb-bg/50">
                    <th className="px-4 py-3">Data e Horário</th>
                    <th className="px-4 py-3">Membro</th>
                    <th className="px-4 py-3">Ação</th>
                    <th className="px-4 py-3">Alvo</th>
                    <th className="px-4 py-3">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ptb-border/70">
                  {filtered.map((act) => (
                    <tr key={act.id} className="hover:bg-ptb-surface/40 transition-colors">
                      <td className="px-4 py-3 text-ptb-text-secondary font-mono tabular-nums whitespace-nowrap">
                        {formatDateTime(act.createdAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-ptb-text-soft whitespace-nowrap">
                        {act.userName}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="p-1 rounded bg-ptb-surface shrink-0">
                            {getActionIcon(act.action)}
                          </div>
                          <span className="text-ptb-text-soft">{act.actionLabel}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-ptb-text-mid truncate max-w-xs">
                        {act.targetName}
                      </td>
                      <td className="px-4 py-3 text-ptb-text-secondary text-[11px] truncate max-w-xs">
                        {act.details || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {hasMore && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={loadMoreHistory}
                disabled={loadingMore}
                className="px-5 min-h-[38px] rounded-xl bg-ptb-card hover:bg-ptb-surface border border-ptb-border-strong text-ptb-text-soft text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {loadingMore ? 'Carregando...' : 'Carregar mais'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
