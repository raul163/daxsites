import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  CopyPlus,
  Download,
  Edit3,
  Eye,
  GitBranch,
  History,
  Pin,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ProjectItem, ProjectVersionItem, PromptCollectionItem } from '../../types/api';
import { getToolLabel, hasProTierAccess } from '../../domain/plans';
import {
  extractPromptVariables,
  interpolatePromptVariables,
  suggestProjectTags,
} from '../../domain/aiPrompts';
import { AnimatePresence, motion } from 'motion/react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { downloadMarkdownFile } from '../../utils/exportMarkdown';
import {
  DAX_EASE,
  DaxModalShell,
  DaxSkeletonCard,
} from '../motion/MotionPrimitives';
import { DashboardTab } from './types';

interface ProjectsManagerProps {
  projects: ProjectItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenInAi: (prompt: string, tab: DashboardTab) => void;
  onUpgrade?: () => void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

function parseTags(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function ProjectsManager({
  projects,
  loading,
  onRefresh,
  onOpenInAi,
  onUpgrade,
  onNotify,
}: ProjectsManagerProps) {
  const { authFetch, refreshMe, user } = useAuth();
  const isPro = hasProTierAccess(user?.planSlug);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'pinned' | 'recent' | 'oldest' | 'title'>('pinned');

  const [collections, setCollections] = useState<PromptCollectionItem[]>([]);
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [newProjTitle, setNewProjTitle] = useState('');
  const [newProjCategory, setNewProjCategory] = useState('Geral');
  const [newProjCollectionId, setNewProjCollectionId] = useState<number | ''>('');
  const [newProjTags, setNewProjTags] = useState('');
  const [newProjContent, setNewProjContent] = useState('');
  const [newProjNotes, setNewProjNotes] = useState('');

  const [editingProject, setEditingProject] = useState<ProjectItem | null>(null);
  const [inspectProject, setInspectProject] = useState<ProjectItem | null>(null);
  const [inspectVars, setInspectVars] = useState<Record<string, string>>({});
  const [versionsProject, setVersionsProject] = useState<ProjectItem | null>(null);
  const [versionsList, setVersionsList] = useState<ProjectVersionItem[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadCollections = useCallback(async () => {
    try {
      const res = await authFetch('/api/collections');
      if (res.ok) {
        const data = await res.json();
        setCollections(data.collections || []);
      }
    } catch {
      // Ignore collection fetch hiccup
    }
  }, [authFetch]);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  const collectionMap = useMemo(() => {
    const m = new Map<number, PromptCollectionItem>();
    collections.forEach((c) => m.set(c.id, c));
    return m;
  }, [collections]);

  const categories = useMemo(
    () => ['all', ...Array.from(new Set(projects.map((p) => p.category)))],
    [projects]
  );

  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    projects.forEach((p) => parseTags(p.tags).forEach((t) => tagSet.add(t)));
    return ['all', ...Array.from(tagSet).sort((a, b) => a.localeCompare(b))];
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.toLowerCase();
    const list = projects.filter((p) => {
      const matchCategory = categoryFilter === 'all' || p.category === categoryFilter;
      const matchCollection =
        collectionFilter === 'all' ||
        (collectionFilter === 'none'
          ? !p.collectionId
          : String(p.collectionId || '') === collectionFilter);
      const projTags = parseTags(p.tags);
      const matchTag = tagFilter === 'all' || projTags.includes(tagFilter);
      const matchSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.promptContent.toLowerCase().includes(q) ||
        (p.notes || '').toLowerCase().includes(q) ||
        (p.tags || '').toLowerCase().includes(q);
      return matchCategory && matchCollection && matchTag && matchSearch;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'title') return a.title.localeCompare(b.title);
      if (sortOrder === 'oldest') {
        return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      }
      if (sortOrder === 'recent') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [projects, searchQuery, categoryFilter, collectionFilter, tagFilter, sortOrder]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: newProjTitle,
          category: newProjCategory,
          tool: 'manual',
          promptContent: newProjContent,
          notes: newProjNotes || undefined,
          tags: newProjTags || undefined,
          ...(isPro && newProjCollectionId ? { collectionId: Number(newProjCollectionId) } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao criar projeto.');
      setNewProjTitle('');
      setNewProjCategory('Geral');
      setNewProjCollectionId('');
      setNewProjTags('');
      setNewProjContent('');
      setNewProjNotes('');
      setNewProjOpen(false);
      onNotify({ type: 'success', text: 'Projeto salvo com sucesso.' });
      await Promise.all([onRefresh(), refreshMe()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar projeto.',
      });
    }
  };

  const handleSaveEditedProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;
    try {
      const res = await authFetch(`/api/projects/${editingProject.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editingProject.title,
          category: editingProject.category,
          promptContent: editingProject.promptContent,
          notes: editingProject.notes || '',
          tags: editingProject.tags || '',
          collectionId: isPro ? editingProject.collectionId ?? null : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar projeto.');
      setEditingProject(null);
      onNotify({ type: 'success', text: 'Alterações do projeto salvas (versão registrada).' });
      await Promise.all([onRefresh(), refreshMe()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao salvar edição.',
      });
    }
  };

  const handleOpenVersions = async (proj: ProjectItem) => {
    if (!isPro) {
      if (onUpgrade) onUpgrade();
      return;
    }
    setVersionsProject(proj);
    setVersionsLoading(true);
    try {
      const res = await authFetch(`/api/projects/${proj.id}/versions`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar versões.');
      setVersionsList(data.versions || []);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao abrir versões.',
      });
      setVersionsProject(null);
    } finally {
      setVersionsLoading(false);
    }
  };

  const handleCreateManualSnapshot = async () => {
    if (!versionsProject || !isPro) return;
    try {
      const res = await authFetch(`/api/projects/${versionsProject.id}/versions`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar snapshot.');
      onNotify({
        type: 'success',
        text: `Snapshot v${data.version?.versionNumber} criado.`,
      });
      await handleOpenVersions(versionsProject);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar snapshot.',
      });
    }
  };

  const handleRestoreVersion = async (ver: ProjectVersionItem) => {
    if (!versionsProject || !isPro) return;
    try {
      const res = await authFetch(
        `/api/projects/${versionsProject.id}/versions/${ver.id}/restore`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao restaurar versão.');
      onNotify({ type: 'success', text: `Projeto restaurado para a versão v${ver.versionNumber}.` });
      await Promise.all([onRefresh(), refreshMe()]);
      await handleOpenVersions(versionsProject);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao restaurar versão.',
      });
    }
  };

  const handleDuplicate = async (proj: ProjectItem) => {
    setBusyId(proj.id);
    try {
      const res = await authFetch(`/api/projects/${proj.id}/duplicate`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao duplicar projeto.');
      onNotify({ type: 'success', text: `Cópia "${data.project?.title}" criada.` });
      await Promise.all([onRefresh(), refreshMe()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao duplicar projeto.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePin = async (proj: ProjectItem) => {
    await authFetch(`/api/projects/${proj.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPinned: !proj.isPinned }),
    });
    await onRefresh();
  };

  const handleToggleFavorite = async (proj: ProjectItem) => {
    await authFetch(`/api/projects/${proj.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isFavorite: !proj.isFavorite }),
    });
    await onRefresh();
  };

  const handleDelete = async (id: number) => {
    await authFetch(`/api/projects/${id}`, { method: 'DELETE' });
    setConfirmDeleteId(null);
    onNotify({ type: 'success', text: 'Projeto excluído.' });
    await Promise.all([onRefresh(), refreshMe()]);
  };

  const detectedVars = useMemo(
    () => (inspectProject ? extractPromptVariables(inspectProject.promptContent) : []),
    [inspectProject]
  );

  const interpolatedInspectContent = useMemo(() => {
    if (!inspectProject) return '';
    return interpolatePromptVariables(inspectProject.promptContent, inspectVars);
  }, [inspectProject, inspectVars]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Meus Projetos</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Organize, duplique, edite, preencha variáveis e exporte seus prompts em Markdown.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewProjOpen((v) => !v)}
          className="dax-btn inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer self-start whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          Novo projeto
        </button>
      </div>

      {/* Compact Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="rounded-lg border border-zinc-800 bg-[#161921] px-4 py-3">
          <p className="text-zinc-400">Total salvo</p>
          <p className="font-mono text-lg font-bold text-white mt-0.5">{projects.length}</p>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-[#161921] px-4 py-3">
          <p className="text-zinc-400">Fixados</p>
          <p className="font-mono text-lg font-bold text-[#06B6D4] mt-0.5">
            {projects.filter((p) => p.isPinned).length}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-[#161921] px-4 py-3">
          <p className="text-zinc-400">Favoritos</p>
          <p className="font-mono text-lg font-bold text-amber-400 mt-0.5">
            {projects.filter((p) => p.isFavorite).length}
          </p>
        </div>
        <div className="rounded-lg border border-zinc-800 bg-[#161921] px-4 py-3">
          <p className="text-zinc-400">Com variáveis</p>
          <p className="font-mono text-lg font-bold text-zinc-200 mt-0.5">
            {projects.filter((p) => extractPromptVariables(p.promptContent).length > 0).length}
          </p>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {newProjOpen && (
          <motion.form
            key="new-project-form"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: DAX_EASE }}
            onSubmit={handleCreateProject}
            className="overflow-hidden rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
          >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Título do projeto</label>
              <input
                type="text"
                required
                value={newProjTitle}
                onChange={(e) => setNewProjTitle(e.target.value)}
                placeholder="Ex.: Funil de e-mail para SaaS B2B"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Categoria</label>
              <input
                type="text"
                value={newProjCategory}
                onChange={(e) => setNewProjCategory(e.target.value)}
                placeholder="Ex.: Marketing, Programação..."
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs text-zinc-300">
                  Tags (separadas por vírgula)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setNewProjTags(
                      suggestProjectTags(
                        `${newProjTitle} ${newProjCategory} ${newProjContent}`,
                        newProjTags
                      ).join(', ')
                    )
                  }
                  className="text-[11px] font-medium text-[#06B6D4] hover:underline cursor-pointer"
                >
                  Sugerir tags
                </button>
              </div>
              <input
                type="text"
                value={newProjTags}
                onChange={(e) => setNewProjTags(e.target.value)}
                placeholder="Ex.: vendas, b2b, onboarding"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-zinc-300 mb-1">Conteúdo do prompt</label>
            <textarea
              rows={5}
              required
              value={newProjContent}
              onChange={(e) => setNewProjContent(e.target.value)}
              placeholder="Cole ou escreva o prompt estruturado. Use [VARIAVEL] ou {{variavel}} para campos reutilizáveis."
              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] p-3.5 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Notas (opcional)</label>
              <input
                type="text"
                value={newProjNotes}
                onChange={(e) => setNewProjNotes(e.target.value)}
                placeholder="Observações sobre modelo ideal ou variações"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
              />
            </div>
            {isPro && collections.length > 0 && (
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Coleção (PRO)</label>
                <select
                  value={newProjCollectionId}
                  onChange={(e) => setNewProjCollectionId(Number(e.target.value) || '')}
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
                >
                  <option value="">Sem coleção</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setNewProjOpen(false)}
              className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2 text-xs text-zinc-300 hover:bg-[#242934] hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              Salvar projeto
            </button>
          </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Search, Category, Tag & Sort Filters */}
      <div className="flex flex-col lg:flex-row gap-3">
        <input
          type="search"
          placeholder="Buscar projetos por título, tag, conteúdo ou nota..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="flex-1 rounded-lg border border-zinc-700 bg-[#0D0F14] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#2563EB]"
        />
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Filtrar por categoria"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
          >
            <option value="all">Todas categorias</option>
            {categories
              .filter((c) => c !== 'all')
              .map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
          </select>

          {allTags.length > 1 && (
            <select
              aria-label="Filtrar por tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
            >
              <option value="all">Todas as tags</option>
              {allTags
                .filter((t) => t !== 'all')
                .map((tag) => (
                  <option key={tag} value={tag}>
                    #{tag}
                  </option>
                ))}
            </select>
          )}

          {collections.length > 0 && (
            <select
              aria-label="Filtrar por coleção"
              value={collectionFilter}
              onChange={(e) => setCollectionFilter(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
            >
              <option value="all">Todas coleções</option>
              <option value="none">Sem coleção</option>
              {collections.map((col) => (
                <option key={col.id} value={String(col.id)}>
                  {col.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Ordenar projetos"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'pinned' | 'recent' | 'oldest' | 'title')}
            className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white"
          >
            <option value="pinned">Fixados primeiro</option>
            <option value="recent">Mais recentes</option>
            <option value="oldest">Mais antigos</option>
            <option value="title">Ordem alfabética</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[0, 1].map((i) => (
            <DaxSkeletonCard key={i} className="h-44" />
          ))}
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-10 text-center">
          <p className="text-sm text-zinc-300">
            Nenhum projeto encontrado para os filtros aplicados.
          </p>
          <button
            type="button"
            onClick={() => onOpenInAi('', 'prompt_enhancer')}
            className="dax-btn mt-4 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Criar prompt com DAX AI
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredProjects.map((proj, idx) => {
            const projTags = parseTags(proj.tags);
            const varsCount = extractPromptVariables(proj.promptContent).length;
            return (
              <motion.article
                key={proj.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.25,
                  delay: Math.min(idx * 0.035, 0.24),
                  ease: DAX_EASE,
                }}
                className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#06B6D4]">
                        {proj.category} · {getToolLabel(proj.tool)}
                        {proj.collectionId && collectionMap.get(proj.collectionId)
                          ? ` · ${collectionMap.get(proj.collectionId)!.name}`
                          : ''}
                        {varsCount > 0 ? ` · ${varsCount} variáveis` : ''}
                      </p>
                      <h3 className="font-display text-base font-bold text-white mt-0.5 truncate">
                        {proj.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={proj.isPinned ? 'Desafixar projeto' : 'Fixar projeto'}
                        onClick={() => handleTogglePin(proj)}
                        className={`p-1.5 rounded-md cursor-pointer ${
                          proj.isPinned ? 'text-[#06B6D4]' : 'text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        <Pin className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={proj.isFavorite ? 'Desfavoritar projeto' : 'Favoritar projeto'}
                        onClick={() => handleToggleFavorite(proj)}
                        className={`p-1.5 rounded-md cursor-pointer ${
                          proj.isFavorite
                            ? 'text-amber-400'
                            : 'text-zinc-500 hover:text-zinc-300'
                        }`}
                      >
                        <Star className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Editar projeto"
                        onClick={() => setEditingProject({ ...proj })}
                        className="p-1.5 rounded-md text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Duplicar projeto"
                        disabled={busyId === proj.id}
                        onClick={() => handleDuplicate(proj)}
                        className="p-1.5 rounded-md text-zinc-400 hover:text-[#06B6D4] cursor-pointer disabled:opacity-50"
                      >
                        <CopyPlus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Excluir projeto"
                        onClick={() => setConfirmDeleteId(proj.id)}
                        className="p-1.5 rounded-md text-zinc-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {projTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {projTags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setTagFilter(tag)}
                          className="rounded border border-zinc-800 bg-[#0D0F14] px-2 py-0.5 font-mono text-[11px] text-zinc-300 hover:border-[#06B6D4] cursor-pointer"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}

                  <AnimatePresence initial={false}>
                    {confirmDeleteId === proj.id && (
                      <motion.div
                        key={`confirm-del-${proj.id}`}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: DAX_EASE }}
                        className="overflow-hidden mt-3 rounded-lg border border-red-500/40 bg-red-950/30 p-3 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs text-red-200">Confirmar exclusão?</span>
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
                            onClick={() => handleDelete(proj.id)}
                            className="dax-btn rounded bg-red-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                          >
                            Excluir
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <p className="mt-3 text-xs text-zinc-300 line-clamp-4 whitespace-pre-wrap leading-relaxed">
                    {proj.promptContent}
                  </p>
                  {proj.notes && (
                    <p className="mt-2 text-xs text-zinc-400">
                      <strong className="text-zinc-300">Nota:</strong> {proj.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-800/80">
                  <span className="text-[11px] font-mono text-zinc-500">
                    {new Date(proj.updatedAt).toLocaleDateString('pt-BR')}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setInspectVars({});
                        setInspectProject(proj);
                      }}
                      className="dax-btn inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Abrir
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadMarkdownFile(proj.title, proj.promptContent)}
                      className="dax-btn inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      .md
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(`proj-${proj.id}`, proj.promptContent)}
                      className="dax-btn inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                    >
                      {copiedId === `proj-${proj.id}` ? (
                        <Check className="h-3.5 w-3.5 text-[#06B6D4]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === `proj-${proj.id}` ? 'Copiado' : 'Copiar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenVersions(proj)}
                      className="dax-btn inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer"
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      {isPro ? 'Versões' : 'Versões (PRO)'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onOpenInAi(
                          proj.promptContent,
                          isPro ? 'prompt_analyzer' : 'plan'
                        )
                      }
                      className="dax-btn rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer"
                    >
                      Auditar 0–100
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInAi(proj.promptContent, 'prompt_enhancer')}
                      className="dax-btn rounded-md bg-[#2563EB] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1D4ED8] cursor-pointer"
                    >
                      Usar na IA
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Modal: Edit Project */}
      <DaxModalShell
        open={Boolean(editingProject)}
        onClose={() => setEditingProject(null)}
        ariaLabel="Editar projeto"
        maxWidthClass="max-w-2xl"
      >
        {editingProject && (
          <form
            onSubmit={handleSaveEditedProject}
            className="p-6 space-y-4 max-h-[90vh] overflow-y-auto dax-scroll"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="font-display text-lg font-bold text-white">Editar projeto</h3>
              <button
                type="button"
                aria-label="Fechar editor"
                onClick={() => setEditingProject(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Título</label>
                <input
                  type="text"
                  required
                  value={editingProject.title}
                  onChange={(e) =>
                    setEditingProject({ ...editingProject, title: e.target.value })
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Categoria</label>
                <input
                  type="text"
                  value={editingProject.category}
                  onChange={(e) =>
                    setEditingProject({ ...editingProject, category: e.target.value })
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs text-zinc-300">Tags (vírgula)</label>
                  <button
                    type="button"
                    onClick={() =>
                      setEditingProject({
                        ...editingProject,
                        tags: suggestProjectTags(
                          `${editingProject.title} ${editingProject.category} ${editingProject.promptContent}`,
                          editingProject.tags
                        ).join(', '),
                      })
                    }
                    className="text-[11px] font-medium text-[#06B6D4] hover:underline cursor-pointer"
                  >
                    Sugerir
                  </button>
                </div>
                <input
                  type="text"
                  value={editingProject.tags || ''}
                  onChange={(e) =>
                    setEditingProject({ ...editingProject, tags: e.target.value })
                  }
                  placeholder="vendas, copy"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Conteúdo do prompt</label>
              <textarea
                rows={10}
                required
                value={editingProject.promptContent}
                onChange={(e) =>
                  setEditingProject({ ...editingProject, promptContent: e.target.value })
                }
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] p-3.5 text-sm text-white dax-scroll"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Notas</label>
                <input
                  type="text"
                  value={editingProject.notes || ''}
                  onChange={(e) =>
                    setEditingProject({ ...editingProject, notes: e.target.value })
                  }
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
                />
              </div>
              {isPro && collections.length > 0 && (
                <div>
                  <label className="block text-xs text-zinc-300 mb-1">Coleção</label>
                  <select
                    value={editingProject.collectionId ?? ''}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        collectionId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white"
                  >
                    <option value="">Sem coleção</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2 text-xs text-zinc-300 hover:bg-[#242934] hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                Salvar alterações
              </button>
            </div>
          </form>
        )}
      </DaxModalShell>

      {/* Modal: Inspect Project with Live Variable Filler */}
      <DaxModalShell
        open={Boolean(inspectProject)}
        onClose={() => setInspectProject(null)}
        ariaLabel="Detalhes do projeto"
        maxWidthClass="max-w-2xl"
      >
        {inspectProject && (
          <div className="p-6 space-y-4 max-h-[90vh] overflow-y-auto dax-scroll">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-3">
              <div>
                <p className="text-xs text-[#06B6D4]">
                  {inspectProject.category} · {getToolLabel(inspectProject.tool)}
                </p>
                <h3 className="font-display text-lg font-bold text-white">
                  {inspectProject.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Fechar projeto"
                onClick={() => setInspectProject(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {detectedVars.length > 0 && (
              <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#06B6D4]">
                  Preenchimento rápido de variáveis ({detectedVars.length})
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
                        placeholder={`Valor para ${v}`}
                        className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4">
              <MarkdownRenderer content={interpolatedInspectContent} />
            </div>

            {inspectProject.notes && (
              <p className="text-xs text-zinc-400">
                <strong className="text-zinc-200">Notas:</strong> {inspectProject.notes}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  downloadMarkdownFile(inspectProject.title, interpolatedInspectContent)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs text-white hover:bg-[#242934] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar .md
              </button>
              <button
                type="button"
                onClick={() => copyText('modal-proj', interpolatedInspectContent)}
                className="rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs text-white hover:bg-[#242934] cursor-pointer"
              >
                {copiedId === 'modal-proj' ? 'Copiado' : 'Copiar prompt'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = interpolatedInspectContent;
                  setInspectProject(null);
                  onOpenInAi(target, 'prompt_enhancer');
                }}
                className="dax-btn rounded-lg bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Abrir no DAX AI
              </button>
            </div>
          </div>
        )}
      </DaxModalShell>

      {/* Modal: PRO Project Versions */}
      <DaxModalShell
        open={Boolean(versionsProject)}
        onClose={() => setVersionsProject(null)}
        ariaLabel="Histórico de versões do projeto"
        maxWidthClass="max-w-2xl"
      >
        {versionsProject && (
          <div className="p-6 space-y-4 max-h-[90vh] overflow-y-auto dax-scroll">
            <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-3">
              <div>
                <p className="text-xs text-[#06B6D4]">Controle de Versões PRO</p>
                <h3 className="font-display text-lg font-bold text-white">
                  {versionsProject.title}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCreateManualSnapshot}
                  className="dax-btn inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <History className="h-3.5 w-3.5" />
                  Salvar snapshot
                </button>
                <button
                  type="button"
                  aria-label="Fechar versões"
                  onClick={() => setVersionsProject(null)}
                  className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {versionsLoading ? (
              <p className="text-xs text-zinc-400 py-6 text-center">Carregando versões...</p>
            ) : versionsList.length === 0 ? (
              <p className="text-xs text-zinc-400 py-6 text-center">
                Nenhuma versão registrada ainda. Edite o projeto ou clique em “Salvar snapshot”.
              </p>
            ) : (
              <div className="space-y-3">
                {versionsList.map((ver) => (
                  <div
                    key={ver.id}
                    className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#06B6D4]">
                          v{ver.versionNumber}
                        </span>
                        <span className="font-semibold text-white">{ver.title}</span>
                        <span className="font-mono text-[11px] text-zinc-500">
                          · {new Date(ver.createdAt).toLocaleString('pt-BR')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreVersion(ver)}
                        className="dax-btn inline-flex items-center gap-1 rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restaurar
                      </button>
                    </div>
                    <p className="text-xs text-zinc-300 whitespace-pre-wrap line-clamp-4">
                      {ver.promptContent}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </DaxModalShell>
    </div>
  );
}
