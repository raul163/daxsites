import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Check, Copy, Download, Eye, Star, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { GenerationItem, PlanItem, PromptCollectionItem } from '../../types/api';
import { ALL_TOOLS, getDetailLevelLabel, getToolLabel, hasProTierAccess } from '../../domain/plans';
import { AnimatePresence, motion } from 'motion/react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { downloadMarkdownFile } from '../../utils/exportMarkdown';
import {
  DAX_EASE,
  DaxModalShell,
  DaxSkeletonCard,
} from '../motion/MotionPrimitives';
import { DashboardTab } from './types';

interface HistoryViewProps {
  items: GenerationItem[];
  plan: PlanItem | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenInAi: (prompt: string, tab: DashboardTab) => void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

export function HistoryView({
  items,
  plan,
  loading,
  onRefresh,
  onOpenInAi,
  onNotify,
}: HistoryViewProps) {
  const { authFetch, refreshMe, user } = useAuth();
  const isPro = hasProTierAccess(user?.planSlug);
  const [search, setSearch] = useState('');
  const [toolFilter, setToolFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [minScoreFilter, setMinScoreFilter] = useState<'all' | '70' | '85'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [collections, setCollections] = useState<PromptCollectionItem[]>([]);
  const [targetCollectionId, setTargetCollectionId] = useState<number | ''>('');
  const [inspectItem, setInspectItem] = useState<GenerationItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isPro) return;
    authFetch('/api/collections')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.collections) setCollections(data.collections);
      })
      .catch(() => {});
  }, [authFetch, isPro]);

  const filteredItems = useMemo(() => {
    const now = Date.now();
    const q = search.toLowerCase();
    return items.filter((h) => {
      const matchesTool = toolFilter === 'all' || h.tool === toolFilter;
      const matchesFav = !favoritesOnly || h.isFavorite;
      const matchesScore =
        minScoreFilter === 'all' ||
        (h.score !== null && h.score >= Number(minScoreFilter));
      const matchesSearch =
        !q ||
        h.title.toLowerCase().includes(q) ||
        h.outputText.toLowerCase().includes(q) ||
        h.inputText.toLowerCase().includes(q);

      let matchesDate = true;
      if (dateFilter !== 'all') {
        const created = new Date(h.createdAt).getTime();
        if (dateFilter === 'today') {
          const startOfDay = new Date();
          startOfDay.setHours(0, 0, 0, 0);
          matchesDate = created >= startOfDay.getTime();
        } else if (dateFilter === '7d') {
          matchesDate = now - created <= 7 * 24 * 60 * 60 * 1000;
        } else if (dateFilter === '30d') {
          matchesDate = now - created <= 30 * 24 * 60 * 60 * 1000;
        }
      }
      return matchesTool && matchesFav && matchesScore && matchesSearch && matchesDate;
    });
  }, [items, toolFilter, favoritesOnly, minScoreFilter, search, dateFilter]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleToggleFavorite = async (item: GenerationItem) => {
    await authFetch(`/api/history/${item.id}/favorite`, {
      method: 'PATCH',
      body: JSON.stringify({ isFavorite: !item.isFavorite }),
    });
    await Promise.all([onRefresh(), refreshMe()]);
  };

  const handleSaveAsProject = async (item: GenerationItem) => {
    try {
      const res = await authFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: item.title,
          category: item.category || getToolLabel(item.tool),
          tool: item.tool,
          promptContent: item.outputText,
          notes: `Importado do histórico (${new Date(item.createdAt).toLocaleDateString('pt-BR')}).`,
          ...(isPro && targetCollectionId ? { collectionId: Number(targetCollectionId) } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar no projeto.');
      onNotify({ type: 'success', text: 'Registro do histórico salvo em Meus Projetos.' });
      await refreshMe();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar em projetos.',
      });
    }
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/history/${id}`, { method: 'DELETE' });
    setConfirmDeleteId(null);
    onNotify({ type: 'success', text: 'Registro removido do histórico.' });
    await Promise.all([onRefresh(), refreshMe()]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Histórico de execuções</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Retenção do seu plano atual:{' '}
            <strong className="text-white">{plan?.historyRetentionDays || 14} dias</strong> ·{' '}
            <span className="font-mono tabular-nums">{filteredItems.length}</span> registros
            exibidos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
              favoritesOnly
                ? 'border-amber-400/50 bg-amber-950/30 text-amber-300'
                : 'border-zinc-700 bg-[#1B1F28] text-zinc-300 hover:bg-[#242934] hover:border-zinc-600'
            }`}
          >
            <Star className="h-3.5 w-3.5" />
            Favoritos
          </button>
          <select
            aria-label="Filtrar por período"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as 'all' | 'today' | '7d' | '30d')}
            className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
          >
            <option value="all">Todo o período</option>
            <option value="today">Hoje</option>
            <option value="7d">Últimos 7 dias</option>
            <option value="30d">Últimos 30 dias</option>
          </select>
          <select
            aria-label="Filtrar por nota"
            value={minScoreFilter}
            onChange={(e) => setMinScoreFilter(e.target.value as 'all' | '70' | '85')}
            className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
          >
            <option value="all">Todas as notas</option>
            <option value="70">Nota ≥ 70</option>
            <option value="85">Nota ≥ 85</option>
          </select>
          <select
            aria-label="Filtrar por ferramenta"
            value={toolFilter}
            onChange={(e) => setToolFilter(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
          >
            <option value="all">Todas as ferramentas</option>
            {ALL_TOOLS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {isPro && collections.length > 0 && (
            <select
              aria-label="Coleção destino ao salvar"
              value={targetCollectionId}
              onChange={(e) => setTargetCollectionId(Number(e.target.value) || '')}
              className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-[#06B6D4]"
            >
              <option value="">Salvar sem coleção</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  Destino: {c.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <input
        type="search"
        placeholder="Pesquisar no histórico por título, instrução ou resposta..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#2563EB]"
      />

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <DaxSkeletonCard key={i} className="h-28" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-10 text-center text-sm text-zinc-400">
          Nenhum registro encontrado para os filtros atuais.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item, idx) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.24,
                delay: Math.min(idx * 0.03, 0.24),
                ease: DAX_EASE,
              }}
              className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-[#06B6D4]">
                    {getToolLabel(item.tool)}
                    {item.category ? ` · ${item.category}` : ''} ·{' '}
                    {getDetailLevelLabel(item.detailLevel)}
                    {item.score !== null ? ` · Nota ${item.score}/100` : ''}
                  </p>
                  <h3 className="font-display text-base font-bold text-white mt-0.5">
                    {item.title}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Inspecionar execução"
                    onClick={() => setInspectItem(item)}
                    className="dax-btn inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Abrir
                  </button>
                  <button
                    type="button"
                    aria-label="Exportar Markdown"
                    onClick={() => downloadMarkdownFile(item.title, item.outputText)}
                    className="dax-btn inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .md
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(`hist-${item.id}`, item.outputText)}
                    className="dax-btn inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                  >
                    {copiedId === `hist-${item.id}` ? (
                      <Check className="h-3.5 w-3.5 text-[#06B6D4]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === `hist-${item.id}` ? 'Copiado' : 'Copiar'}
                  </button>
                  <button
                    type="button"
                    aria-label="Salvar como projeto"
                    onClick={() => handleSaveAsProject(item)}
                    className="dax-btn inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Salvar projeto
                  </button>
                  <button
                    type="button"
                    aria-label={item.isFavorite ? 'Desfavoritar execução' : 'Favoritar execução'}
                    onClick={() => handleToggleFavorite(item)}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      item.isFavorite
                        ? 'text-amber-400'
                        : 'text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    <Star className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Remover do histórico"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {confirmDeleteId === item.id && (
                  <motion.div
                    key={`hist-del-${item.id}`}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18, ease: DAX_EASE }}
                    className="overflow-hidden rounded-lg border border-red-500/40 bg-red-950/30 p-3 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs text-red-200">Remover este item do histórico?</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-xs text-zinc-300 hover:text-white cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="dax-btn rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                      >
                        Confirmar
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <p className="text-xs text-zinc-300 line-clamp-4 whitespace-pre-wrap leading-relaxed">
                {item.outputText}
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-zinc-800/70">
                <span className="text-[11px] font-mono text-zinc-500">
                  {new Date(item.createdAt).toLocaleString('pt-BR')} · Modelo: {item.modelUsed}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenInAi(item.inputText, item.tool as DashboardTab)}
                  className="text-xs font-medium text-[#06B6D4] hover:underline cursor-pointer"
                >
                  Reabrir no DAX AI →
                </button>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      {/* Modal: Inspect History */}
      <DaxModalShell
        open={Boolean(inspectItem)}
        onClose={() => setInspectItem(null)}
        ariaLabel="Detalhes da execução"
        maxWidthClass="max-w-2xl"
      >
        {inspectItem && (
          <div className="p-6 space-y-4 max-h-[90vh] overflow-y-auto dax-scroll">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-3">
              <div>
                <p className="text-xs text-[#06B6D4]">
                  {getToolLabel(inspectItem.tool)} ·{' '}
                  {getDetailLevelLabel(inspectItem.detailLevel)} · {inspectItem.modelUsed}
                </p>
                <h3 className="font-display text-lg font-bold text-white">{inspectItem.title}</h3>
              </div>
              <button
                type="button"
                aria-label="Fechar histórico"
                onClick={() => setInspectItem(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
              <p className="text-[11px] font-mono text-zinc-400 mb-1">Entrada original:</p>
              <p className="text-xs text-zinc-300 whitespace-pre-wrap">
                {inspectItem.inputText}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4">
              <MarkdownRenderer content={inspectItem.outputText} />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => downloadMarkdownFile(inspectItem.title, inspectItem.outputText)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs text-white hover:bg-[#242934] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar .md
              </button>
              <button
                type="button"
                onClick={() => copyText('modal-hist', inspectItem.outputText)}
                className="rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs text-white hover:bg-[#242934] cursor-pointer"
              >
                {copiedId === 'modal-hist' ? 'Copiado' : 'Copiar resultado'}
              </button>
              <button
                type="button"
                onClick={() => handleSaveAsProject(inspectItem)}
                className="dax-btn rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Salvar em Projetos
              </button>
            </div>
          </div>
        )}
      </DaxModalShell>
    </div>
  );
}
