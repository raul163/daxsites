import React, { useMemo, useState } from 'react';
import { BookmarkPlus, Check, Copy, Download, Lock, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { LibraryItem } from '../../types/api';
import {
  extractPromptVariables,
  interpolatePromptVariables,
  suggestProjectTags,
} from '../../domain/aiPrompts';
import { motion } from 'motion/react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { downloadMarkdownFile } from '../../utils/exportMarkdown';
import {
  DAX_EASE,
  DaxModalShell,
  DaxSkeletonCard,
} from '../motion/MotionPrimitives';
import { DashboardTab } from './types';

interface LibraryViewProps {
  items: LibraryItem[];
  loading: boolean;
  onOpenInAi: (prompt: string, tab: DashboardTab) => void;
  onUpgrade: () => void;
  onNotify?: (msg: { type: 'success' | 'error'; text: string }) => void;
  onSavedToProjects?: () => void;
}

export function LibraryView({
  items,
  loading,
  onOpenInAi,
  onUpgrade,
  onNotify,
  onSavedToProjects,
}: LibraryViewProps) {
  const { authFetch } = useAuth();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [inspectItem, setInspectItem] = useState<LibraryItem | null>(null);
  const [inspectVars, setInspectVars] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);

  const categories = useMemo(
    () => ['all', ...Array.from(new Set(items.map((i) => i.category)))],
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase();
    return items.filter((item) => {
      const matchesCat = categoryFilter === 'all' || item.category === categoryFilter;
      const matchesTier = tierFilter === 'all' || item.minPlan === tierFilter;
      const matchesQ =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchesCat && matchesTier && matchesQ;
    });
  }, [items, categoryFilter, tierFilter, search]);

  const handleSaveTemplate = async (item: LibraryItem, contentOverride?: string) => {
    if (savingId) return;
    setSavingId(item.id);
    try {
      const content = contentOverride || item.promptTemplate;
      const tags = suggestProjectTags(`${item.title} ${item.category} ${content}`).join(', ');
      const res = await authFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: item.title,
          category: item.category,
          tool: 'library',
          promptContent: content,
          notes: item.description,
          tags: tags || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar modelo.');
      onNotify?.({
        type: 'success',
        text: `Modelo "${item.title}" salvo em Meus Projetos.`,
      });
      onSavedToProjects?.();
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar modelo em projetos.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const detectedVars = useMemo(
    () => (inspectItem ? extractPromptVariables(inspectItem.promptTemplate) : []),
    [inspectItem]
  );

  const interpolatedTemplate = useMemo(() => {
    if (!inspectItem) return '';
    return interpolatePromptVariables(inspectItem.promptTemplate, inspectVars);
  }, [inspectItem, inspectVars]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Biblioteca de Prompts</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Templates profissionais liberados progressivamente conforme seu plano.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <select
            aria-label="Filtrar biblioteca por plano"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
          >
            <option value="all">Todos os planos</option>
            <option value="starter">Starter</option>
            <option value="pro">PRO</option>
            <option value="studio">Studio</option>
          </select>
          <select
            aria-label="Filtrar biblioteca por categoria"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
          >
            <option value="all">Todas as categorias</option>
            {categories
              .filter((c) => c !== 'all')
              .map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
          </select>
        </div>
      </div>

      <input
        type="search"
        placeholder="Buscar template por nome, especialidade ou descrição..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#2563EB]"
      />

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <DaxSkeletonCard key={i} className="h-44" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredItems.map((lib, idx) => (
            <motion.article
              key={lib.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.25,
                delay: Math.min(idx * 0.035, 0.25),
                ease: DAX_EASE,
              }}
              className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#06B6D4]">{lib.category}</span>
                  {lib.unlocked ? (
                    <span className="text-[11px] font-mono text-emerald-400">Liberado</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-400 uppercase">
                      <Lock className="h-3 w-3" /> Plano {lib.minPlan}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-base font-bold text-white mt-1">{lib.title}</h3>
                <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{lib.description}</p>
                <div className="mt-3 rounded-lg border border-zinc-800/80 bg-[#0D0F14] p-3 text-xs text-zinc-300 font-mono line-clamp-4 whitespace-pre-wrap">
                  {lib.promptTemplate}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                {lib.unlocked ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onOpenInAi(lib.promptTemplate, 'prompt_enhancer')}
                      className="dax-btn flex-1 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                    >
                      Usar no DAX AI
                    </button>
                    <button
                      type="button"
                      disabled={savingId === lib.id}
                      onClick={() => handleSaveTemplate(lib)}
                      className="dax-btn inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2 text-xs text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer disabled:opacity-50"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      {savingId === lib.id ? 'Salvando...' : 'Salvar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(`lib-${lib.id}`, lib.promptTemplate)}
                      className="dax-btn inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2 text-xs text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                    >
                      {copiedId === `lib-${lib.id}` ? (
                        <Check className="h-3.5 w-3.5 text-[#06B6D4]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === `lib-${lib.id}` ? 'Copiado' : 'Copiar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInspectVars({});
                        setInspectItem(lib);
                      }}
                      className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-2 text-xs text-zinc-300 hover:bg-[#242934] hover:text-white cursor-pointer"
                    >
                      Ver completo
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onUpgrade}
                    className="dax-btn w-full rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-[#242934] hover:border-[#2563EB] cursor-pointer"
                  >
                    Fazer upgrade para desbloquear
                  </button>
                )}
              </div>
            </motion.article>
          ))}
        </div>
      )}

      {/* Modal: Inspect Library */}
      <DaxModalShell
        open={Boolean(inspectItem)}
        onClose={() => setInspectItem(null)}
        ariaLabel="Detalhes do modelo"
        maxWidthClass="max-w-2xl"
      >
        {inspectItem && (
          <div className="p-6 space-y-4 max-h-[90vh] overflow-y-auto dax-scroll">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-3">
              <div>
                <p className="text-xs text-[#06B6D4]">{inspectItem.category}</p>
                <h3 className="font-display text-lg font-bold text-white">{inspectItem.title}</h3>
              </div>
              <button
                type="button"
                aria-label="Fechar modelo"
                onClick={() => setInspectItem(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-300">{inspectItem.description}</p>

            {detectedVars.length > 0 && (
              <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#06B6D4]">
                  Personalizar variáveis do template ({detectedVars.length})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {detectedVars.map((v) => (
                    <div key={v}>
                      <label className="block font-mono text-[11px] text-zinc-300 mb-1">
                        {v}
                      </label>
                      <input
                        type="text"
                        value={inspectVars[v] || ''}
                        onChange={(e) =>
                          setInspectVars((prev) => ({ ...prev, [v]: e.target.value }))
                        }
                        placeholder={`Preencher ${v}`}
                        className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4">
              <MarkdownRenderer content={interpolatedTemplate} />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => downloadMarkdownFile(inspectItem.title, interpolatedTemplate)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs text-white hover:bg-[#242934] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar .md
              </button>
              <button
                type="button"
                disabled={savingId === inspectItem.id}
                onClick={() => handleSaveTemplate(inspectItem, interpolatedTemplate)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs text-white hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer disabled:opacity-50"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                {savingId === inspectItem.id ? 'Salvando...' : 'Salvar em Projetos'}
              </button>
              <button
                type="button"
                onClick={() => copyText('modal-lib', interpolatedTemplate)}
                className="rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs text-white hover:bg-[#242934] cursor-pointer"
              >
                {copiedId === 'modal-lib' ? 'Copiado' : 'Copiar modelo'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = interpolatedTemplate;
                  setInspectItem(null);
                  onOpenInAi(target, 'prompt_enhancer');
                }}
                className="dax-btn rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Abrir no DAX AI Engine
              </button>
            </div>
          </div>
        )}
      </DaxModalShell>
    </div>
  );
}
