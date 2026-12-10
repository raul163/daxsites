import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookmarkPlus,
  Check,
  Columns2,
  Copy,
  FolderPlus,
  GitBranch,
  History,
  Layers,
  Lock,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  DetailLevel,
  ProjectItem,
  ProjectVersionItem,
  PromptCollectionItem,
  ToolId,
} from '../../types/api';
import { ALL_TOOLS, PROMPT_MASTER_CATEGORIES, hasProTierAccess } from '../../domain/plans';
import { assembleGuidedPrompt } from '../../domain/aiPrompts';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { DiffViewer } from './DiffViewer';
import { DashboardTab } from './types';
import {
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxProcessingState,
  DaxSpinner,
} from '../motion/MotionPrimitives';

type WorkspaceSubTab = 'builder' | 'collections' | 'playground' | 'versions';

interface ProWorkspaceViewProps {
  projects: ProjectItem[];
  onRefreshProjects: () => Promise<void>;
  onLaunchPrompt: (prompt: string, tab: DashboardTab) => void;
  onUpgrade: () => void;
  onNotify: (msg: { type: 'success' | 'error'; text: string }) => void;
}

const COLLECTION_COLORS = [
  { id: '#2563EB', label: 'Azul Elétrico' },
  { id: '#06B6D4', label: 'Ciano' },
  { id: '#10B981', label: 'Esmeralda' },
  { id: '#F59E0B', label: 'Âmbar' },
  { id: '#8B5CF6', label: 'Índigo' },
];

export function ProWorkspaceView({
  projects,
  onRefreshProjects,
  onLaunchPrompt,
  onUpgrade,
  onNotify,
}: ProWorkspaceViewProps) {
  const { authFetch, plan, user, refreshMe } = useAuth();
  const isPro = hasProTierAccess(user?.planSlug);
  const subTabId = useId();
  const [subTab, setSubTab] = useState<WorkspaceSubTab>('builder');

  // 1. Guided Prompt Builder State
  const [rolePersona, setRolePersona] = useState('');
  const [objective, setObjective] = useState('');
  const [contextText, setContextText] = useState('');
  const [audience, setAudience] = useState('');
  const [outputFormat, setOutputFormat] = useState('');
  const [tone, setTone] = useState('');
  const [constraints, setConstraints] = useState('');
  const [examples, setExamples] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [diffVersionId, setDiffVersionId] = useState<number | null>(null);

  const assembledPrompt = useMemo(() => {
    if (!objective.trim()) return '';
    return assembleGuidedPrompt({
      rolePersona,
      objective,
      context: contextText,
      audience,
      outputFormat,
      tone,
      constraints,
      examples,
    });
  }, [rolePersona, objective, contextText, audience, outputFormat, tone, constraints, examples]);

  // 2. Collections State
  const [collections, setCollections] = useState<PromptCollectionItem[]>([]);
  const [colLoading, setColLoading] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColDesc, setNewColDesc] = useState('');
  const [newColColor, setNewColColor] = useState('#2563EB');
  const [colSubmitting, setColSubmitting] = useState(false);

  // 3. Playground State (A vs B)
  const [pgTool, setPgTool] = useState<ToolId>('prompt_enhancer');
  const [pgCategory, setPgCategory] = useState<string>('Programação');
  const [pgInput, setPgInput] = useState('');
  const [detailA, setDetailA] = useState<DetailLevel>('balanced');
  const [detailB, setDetailB] = useState<DetailLevel>('exhaustive');
  const [toneA, setToneA] = useState('Direto e executivo');
  const [toneB, setToneB] = useState('Técnico com exemplos práticos');
  const [pgLoading, setPgLoading] = useState(false);
  const [pgResult, setPgResult] = useState<{
    variantA: { outputText: string; modelUsed: string; latencyMs: number };
    variantB: { outputText: string; modelUsed: string; latencyMs: number };
  } | null>(null);

  // 4. Version Control State
  const [selectedProjectId, setSelectedProjectId] = useState<number | ''>('');
  const [versions, setVersions] = useState<ProjectVersionItem[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<number | null>(null);

  const loadCollections = useCallback(async () => {
    setColLoading(true);
    try {
      const res = await authFetch('/api/collections');
      if (res.ok) {
        const data = await res.json();
        setCollections(data.collections || []);
      }
    } finally {
      setColLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const loadVersions = useCallback(
    async (projectId: number) => {
      if (!isPro) return;
      setVersionsLoading(true);
      try {
        const res = await authFetch(`/api/projects/${projectId}/versions`);
        if (res.ok) {
          const data = await res.json();
          setVersions(data.versions || []);
        } else {
          setVersions([]);
        }
      } finally {
        setVersionsLoading(false);
      }
    },
    [authFetch, isPro]
  );

  useEffect(() => {
    if (subTab === 'versions' && selectedProjectId) {
      loadVersions(Number(selectedProjectId));
    }
  }, [subTab, selectedProjectId, loadVersions]);

  const copyText = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      // Ignore clipboard failure in headless/restricted contexts
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPro) {
      onUpgrade();
      return;
    }
    if (colSubmitting || newColName.trim().length < 2) return;
    setColSubmitting(true);
    try {
      const res = await authFetch('/api/collections', {
        method: 'POST',
        body: JSON.stringify({
          name: newColName.trim(),
          description: newColDesc.trim() || undefined,
          color: newColColor,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível criar a coleção.');
      setNewColName('');
      setNewColDesc('');
      onNotify({ type: 'success', text: `Coleção "${data.collection?.name}" criada.` });
      await Promise.all([loadCollections(), refreshMe()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao criar coleção.',
      });
    } finally {
      setColSubmitting(false);
    }
  };

  const handleDeleteCollection = async (id: number) => {
    if (!isPro) return;
    try {
      const res = await authFetch(`/api/collections/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Falha ao excluir coleção.');
      onNotify({ type: 'success', text: 'Coleção removida. Os projetos vinculados foram preservados.' });
      await Promise.all([loadCollections(), onRefreshProjects(), refreshMe()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao excluir coleção.',
      });
    }
  };

  const handleRunPlayground = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPro) {
      onUpgrade();
      return;
    }
    if (pgLoading || pgInput.trim().length < 5) return;
    setPgLoading(true);
    setPgResult(null);
    try {
      const res = await authFetch('/api/ai/playground', {
        method: 'POST',
        body: JSON.stringify({
          tool: pgTool,
          inputText: pgInput,
          detailLevelA: detailA,
          detailLevelB: detailB,
          category: pgTool === 'prompt_master' ? pgCategory : undefined,
          contextA: toneA.trim() ? { tone: toneA.trim() } : undefined,
          contextB: toneB.trim() ? { tone: toneB.trim() } : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao executar AI Playground.');
      setPgResult({ variantA: data.variantA, variantB: data.variantB });
      await refreshMe();
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao comparar variantes.',
      });
    } finally {
      setPgLoading(false);
    }
  };

  const handleSaveVariantToProjects = async (label: string, content: string) => {
    try {
      const res = await authFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: `[Playground ${label}] ${pgInput.trim().slice(0, 45)}`,
          category: pgTool === 'prompt_master' ? pgCategory : 'Playground PRO',
          tool: pgTool,
          promptContent: content,
          notes: `Comparação gerada no AI Playground (${label}).`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar variante.');
      onNotify({ type: 'success', text: `Variante ${label} salva em Meus Projetos.` });
      await Promise.all([onRefreshProjects(), refreshMe()]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar variante.',
      });
    }
  };

  const handleCreateSnapshot = async () => {
    if (!selectedProjectId || !isPro) return;
    try {
      const res = await authFetch(`/api/projects/${selectedProjectId}/versions`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar snapshot.');
      onNotify({
        type: 'success',
        text: `Snapshot v${data.version?.versionNumber} registrado para o projeto.`,
      });
      await loadVersions(Number(selectedProjectId));
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao registrar versão.',
      });
    }
  };

  const handleRestoreVersion = async (versionId: number, versionNumber: number) => {
    if (!selectedProjectId || !isPro) return;
    setRestoringVersionId(versionId);
    try {
      const res = await authFetch(
        `/api/projects/${selectedProjectId}/versions/${versionId}/restore`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao restaurar versão.');
      onNotify({
        type: 'success',
        text: `Conteúdo restaurado para a versão v${versionNumber}.`,
      });
      await Promise.all([onRefreshProjects(), loadVersions(Number(selectedProjectId))]);
    } catch (err) {
      onNotify({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao restaurar versão.',
      });
    } finally {
      setRestoringVersionId(null);
    }
  };

  const selectedProject = projects.find((p) => p.id === Number(selectedProjectId)) || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-800">
        <div>
          <p className="text-xs font-medium text-[#06B6D4]">Workspace Avançado</p>
          <h2 className="font-display text-2xl font-bold text-white mt-0.5">DAXSites PRO Workspace</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Prompt Builder guiado, Coleções organizadas, AI Playground comparativo e Controle de Versões.
          </p>
        </div>
        <span className="text-xs font-mono text-zinc-300 tabular-nums self-start sm:self-center">
          Plano atual: <strong className="text-white uppercase">{plan?.name || 'Starter'}</strong>
        </span>
      </div>

      {!isPro && (
        <div className="rounded-xl border border-[#2563EB]/50 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Lock className="h-5 w-5 text-[#06B6D4] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Recursos PRO disponíveis em prévia
              </h3>
              <p className="text-sm text-zinc-300 mt-1">
                Você pode montar prompts no Builder Guiado agora mesmo e enviá-los ao Melhorador Starter.
                Coleções persistentes, AI Playground A/B e Controle de Versões são liberados no PRO (250 execuções/mês).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onUpgrade}
            className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Conhecer plano PRO
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'builder', label: 'Prompt Builder Guiado', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
            { id: 'collections', label: `Coleções (${collections.length})`, icon: <Layers className="h-3.5 w-3.5" /> },
            { id: 'playground', label: 'AI Playground (A vs B)', icon: <Columns2 className="h-3.5 w-3.5" /> },
            { id: 'versions', label: 'Controle de Versões', icon: <GitBranch className="h-3.5 w-3.5" /> },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`relative inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'border-[#2563EB] text-white'
                  : 'border-zinc-800 bg-[#161921] text-zinc-300 hover:border-zinc-700 hover:bg-[#1B1F28] hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={`pro-ws-tab-${subTabId}`}
                  transition={DAX_SPRING_SNAPPY}
                  className="absolute inset-0 rounded-lg bg-[#2563EB]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2">
                {tab.icon}
                <span>{tab.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Sub-tab 1: Guided Prompt Builder */}
      {subTab === 'builder' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-6 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Montagem Estruturada por Blocos
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Preencha os blocos essenciais sem precisar lembrar da sintaxe ideal. O resultado atualiza ao vivo ao lado.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="gb-role" className="block text-xs text-zinc-300 mb-1">
                  Papel / Especialista
                </label>
                <input
                  id="gb-role"
                  type="text"
                  value={rolePersona}
                  onChange={(e) => setRolePersona(e.target.value)}
                  placeholder="Ex: Copywriter sênior SaaS B2B"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                />
              </div>
              <div>
                <label htmlFor="gb-audience" className="block text-xs text-zinc-300 mb-1">
                  Público-alvo
                </label>
                <input
                  id="gb-audience"
                  type="text"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  placeholder="Ex: Fundadores e gestores de marketing"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="gb-objective" className="block text-xs text-zinc-300 mb-1">
                Objetivo principal *
              </label>
              <textarea
                id="gb-objective"
                rows={3}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Ex: Criar uma sequência de 4 e-mails de onboarding para usuários que acabaram de testar nossa plataforma."
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] p-3 text-xs text-white placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label htmlFor="gb-context" className="block text-xs text-zinc-300 mb-1">
                Contexto e cenário do negócio
              </label>
              <textarea
                id="gb-context"
                rows={2}
                value={contextText}
                onChange={(e) => setContextText(e.target.value)}
                placeholder="Ex: Ticket médio R$ 190/mês, produto focado em automação de atendimento via WhatsApp."
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] p-3 text-xs text-white placeholder:text-zinc-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="gb-format" className="block text-xs text-zinc-300 mb-1">
                  Formato de saída
                </label>
                <input
                  id="gb-format"
                  type="text"
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value)}
                  placeholder="Ex: Assunto + corpo + CTA por e-mail"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                />
              </div>
              <div>
                <label htmlFor="gb-tone" className="block text-xs text-zinc-300 mb-1">
                  Tom de voz
                </label>
                <input
                  id="gb-tone"
                  type="text"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  placeholder="Ex: Consultivo, direto e sem exageros"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="gb-constraints" className="block text-xs text-zinc-300 mb-1">
                Regras e restrições
              </label>
              <input
                id="gb-constraints"
                type="text"
                value={constraints}
                onChange={(e) => setConstraints(e.target.value)}
                placeholder="Ex: Máximo 180 palavras por e-mail; evitar jargões técnicos"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
              />
            </div>

            <div>
              <label htmlFor="gb-examples" className="block text-xs text-zinc-300 mb-1">
                Referências ou exemplos (opcional)
              </label>
              <input
                id="gb-examples"
                type="text"
                value={examples}
                onChange={(e) => setExamples(e.target.value)}
                placeholder="Ex: Inclua exemplo de assunto que destaque ganho de tempo operacional"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white placeholder:text-zinc-500"
              />
            </div>
          </div>

          <div className="xl:col-span-6 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-zinc-800">
              <div>
                <h3 className="font-display text-base font-bold text-white">Pré-visualização do Prompt</h3>
                <p className="text-[11px] text-zinc-400">
                  Estruturado automaticamente para qualquer ferramenta do DAX AI Engine.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!assembledPrompt}
                  onClick={() => copyText('builder-copy', assembledPrompt)}
                  className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 disabled:opacity-40 cursor-pointer"
                >
                  {copiedKey === 'builder-copy' ? (
                    <Check className="h-3.5 w-3.5 text-[#06B6D4]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'builder-copy' ? 'Copiado' : 'Copiar'}
                </button>
                <button
                  type="button"
                  disabled={!assembledPrompt}
                  onClick={() =>
                    onLaunchPrompt(assembledPrompt, isPro ? 'prompt_master' : 'prompt_enhancer')
                  }
                  className="dax-btn inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Executar no DAX AI
                </button>
              </div>
            </div>

            {assembledPrompt ? (
              <div className="min-h-[340px] rounded-lg border border-zinc-800 bg-[#0D0F14] p-5">
                <MarkdownRenderer content={assembledPrompt} />
              </div>
            ) : (
              <div className="min-h-[340px] rounded-lg border border-dashed border-zinc-700 bg-[#0D0F14] p-8 flex flex-col items-center justify-center text-center">
                <p className="text-sm font-medium text-zinc-300">
                  Preencha o campo “Objetivo principal” para gerar seu prompt estruturado.
                </p>
                <p className="text-xs text-zinc-500 mt-1 max-w-md">
                  Quanto mais contexto e restrições você adicionar, maior será a nota de prontidão e a qualidade da resposta da IA.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 2: Collections */}
      {subTab === 'collections' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateCollection}
            className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <FolderPlus className="h-4 w-4 text-[#06B6D4]" />
              <h3 className="font-display text-base font-bold text-white">Nova coleção</h3>
            </div>
            <div>
              <label htmlFor="col-name" className="block text-xs text-zinc-300 mb-1">
                Nome da coleção
              </label>
              <input
                id="col-name"
                type="text"
                required
                disabled={!isPro}
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Ex: Campanhas Q2 · SaaS"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white disabled:opacity-50"
              />
            </div>
            <div>
              <label htmlFor="col-desc" className="block text-xs text-zinc-300 mb-1">
                Descrição (opcional)
              </label>
              <input
                id="col-desc"
                type="text"
                disabled={!isPro}
                value={newColDesc}
                onChange={(e) => setNewColDesc(e.target.value)}
                placeholder="Prompts de anúncios, e-mails e páginas de captura"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white disabled:opacity-50"
              />
            </div>
            <div>
              <span className="block text-xs text-zinc-300 mb-1.5">Cor identificadora</span>
              <div className="flex flex-wrap gap-2">
                {COLLECTION_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={!isPro}
                    onClick={() => setNewColColor(c.id)}
                    aria-label={c.label}
                    className={`h-7 w-7 rounded-md border transition-transform cursor-pointer disabled:opacity-40 ${
                      newColColor === c.id ? 'border-white scale-110' : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: c.id }}
                  />
                ))}
              </div>
            </div>
            <button
              type="submit"
              disabled={!isPro || colSubmitting || newColName.trim().length < 2}
              className="dax-btn inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
            >
              {colSubmitting ? <DaxSpinner className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {isPro ? 'Criar coleção' : 'Disponível no PRO'}
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Minhas coleções</h3>
              <span className="text-xs font-mono text-zinc-400 tabular-nums">
                {collections.length} cadastradas
              </span>
            </div>

            {colLoading ? (
              <p className="text-xs text-zinc-400 py-6">Carregando coleções...</p>
            ) : collections.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-700 bg-[#0D0F14] p-8 text-center">
                <p className="text-sm text-zinc-300">Nenhuma coleção criada ainda.</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Agrupe seus projetos por cliente, campanha ou área técnica para acessar mais rápido.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {collections.map((col) => {
                  const linkedProjects = projects.filter((p) => p.collectionId === col.id);
                  return (
                    <div
                      key={col.id}
                      className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 rounded-sm shrink-0"
                              style={{ backgroundColor: col.color || '#2563EB' }}
                            />
                            <h4 className="font-display text-sm font-bold text-white truncate">
                              {col.name}
                            </h4>
                          </div>
                          <button
                            type="button"
                            aria-label={`Excluir coleção ${col.name}`}
                            onClick={() => handleDeleteCollection(col.id)}
                            className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {col.description && (
                          <p className="text-xs text-zinc-400 mt-1.5 line-clamp-2">{col.description}</p>
                        )}
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-400 font-mono tabular-nums">
                        <span>{linkedProjects.length} projetos vinculados</span>
                        <span>{new Date(col.updatedAt).toLocaleDateString('pt-BR')}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 3: AI Playground (A vs B) */}
      {subTab === 'playground' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRunPlayground}
            className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Comparação Lado a Lado (Variante A vs Variante B)
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Execute duas configurações distintas em paralelo sobre a mesma entrada e compare resultados.
                </p>
              </div>
              <span className="text-[11px] font-mono text-[#06B6D4]">
                Consome 2 execuções da sua cota mensal
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="pg-tool" className="block text-xs text-zinc-300 mb-1">
                  Ferramenta base
                </label>
                <select
                  id="pg-tool"
                  value={pgTool}
                  onChange={(e) => setPgTool(e.target.value as ToolId)}
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-sm text-white"
                >
                  {ALL_TOOLS.filter((t) => t.id !== 'prompt_analyzer').map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              {pgTool === 'prompt_master' && (
                <div>
                  <label htmlFor="pg-cat" className="block text-xs text-zinc-300 mb-1">
                    Especialidade
                  </label>
                  <select
                    id="pg-cat"
                    value={pgCategory}
                    onChange={(e) => setPgCategory(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-sm text-white"
                  >
                    {PROMPT_MASTER_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="pg-input" className="block text-xs text-zinc-300 mb-1">
                Instrução ou texto de entrada compartilhado
              </label>
              <textarea
                id="pg-input"
                rows={4}
                required
                value={pgInput}
                onChange={(e) => setPgInput(e.target.value)}
                placeholder="Ex: Crie um prompt para estruturar o atendimento pós-venda de um e-commerce de eletrônicos."
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] p-3.5 text-sm text-white placeholder:text-zinc-500"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#06B6D4]">Configuração Variante A</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Detalhamento</label>
                    <select
                      value={detailA}
                      onChange={(e) => setDetailA(e.target.value as DetailLevel)}
                      className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="concise">Conciso</option>
                      <option value="balanced">Equilibrado</option>
                      <option value="exhaustive">Exaustivo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Tom</label>
                    <input
                      type="text"
                      value={toneA}
                      onChange={(e) => setToneA(e.target.value)}
                      className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#06B6D4]">Configuração Variante B</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Detalhamento</label>
                    <select
                      value={detailB}
                      onChange={(e) => setDetailB(e.target.value as DetailLevel)}
                      className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="concise">Conciso</option>
                      <option value="balanced">Equilibrado</option>
                      <option value="exhaustive">Exaustivo</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Tom</label>
                    <input
                      type="text"
                      value={toneB}
                      onChange={(e) => setToneB(e.target.value)}
                      className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!isPro || pgLoading || pgInput.trim().length < 5}
              className="dax-btn inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
            >
              {pgLoading ? <DaxSpinner className="h-3.5 w-3.5" /> : <Columns2 className="h-3.5 w-3.5" />}
              {!isPro
                ? 'Disponível nos planos PRO e Studio'
                : pgLoading
                  ? 'Comparando variantes...'
                  : 'Comparar A vs B agora'}
            </button>
          </form>

          {pgLoading && (
            <DaxProcessingState
              label="Executando Variante A e Variante B em paralelo..."
              sublabel="Ambas as respostas ficarão disponíveis lado a lado e salvas no seu histórico."
            />
          )}

          {pgResult && !pgLoading && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: DAX_EASE }}
              className="grid grid-cols-1 lg:grid-cols-2 gap-5"
            >
              {(
                [
                  { key: 'A', data: pgResult.variantA },
                  { key: 'B', data: pgResult.variantB },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-zinc-800">
                    <div>
                      <p className="text-xs font-semibold text-[#06B6D4]">Variante {item.key}</p>
                      <p className="text-[11px] font-mono text-zinc-400 tabular-nums">
                        {item.data.modelUsed} · {(item.data.latencyMs / 1000).toFixed(1)}s
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(`pg-${item.key}`, item.data.outputText)}
                        className="dax-btn rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                      >
                        {copiedKey === `pg-${item.key}` ? 'Copiado' : 'Copiar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveVariantToProjects(item.key, item.data.outputText)}
                        className="dax-btn inline-flex items-center gap-1 rounded bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        Salvar
                      </button>
                    </div>
                  </div>
                  <div className="max-h-[420px] overflow-y-auto dax-scroll rounded-lg border border-zinc-800 bg-[#0D0F14] p-4">
                    <MarkdownRenderer content={item.data.outputText} />
                  </div>
                </div>
              ))}
            </motion.div>
          )}
        </div>
      )}

      {/* Sub-tab 4: Version Control */}
      {subTab === 'versions' && (
        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Histórico de Versões por Projeto
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Snapshots automáticos a cada salvamento/edição para comparar e restaurar com 1 clique.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Selecionar projeto para inspecionar versões"
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(Number(e.target.value) || '')}
                className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white max-w-[260px]"
              >
                {projects.length === 0 ? (
                  <option value="">Nenhum projeto salvo</option>
                ) : (
                  projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))
                )}
              </select>
              {isPro && selectedProject && (
                <button
                  type="button"
                  onClick={handleCreateSnapshot}
                  className="dax-btn inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
                >
                  <History className="h-3.5 w-3.5" />
                  Salvar snapshot agora
                </button>
              )}
            </div>
          </div>

          {!isPro ? (
            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-6 text-center space-y-3">
              <p className="text-sm text-zinc-300">
                O Controle de Versões com restauração instantânea faz parte do pacote PRO e Studio.
              </p>
              <button
                type="button"
                onClick={onUpgrade}
                className="dax-btn rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Liberar com o plano PRO
              </button>
            </div>
          ) : !selectedProject ? (
            <p className="text-xs text-zinc-400 py-6 text-center">
              Salve um projeto primeiro para acompanhar suas versões ao longo do tempo.
            </p>
          ) : versionsLoading ? (
            <p className="text-xs text-zinc-400 py-6 text-center">Carregando histórico de versões...</p>
          ) : versions.length === 0 ? (
            <p className="text-xs text-zinc-400 py-6 text-center">
              Nenhuma versão registrada ainda para este projeto. Clique em “Salvar snapshot agora”.
            </p>
          ) : (
            <div className="space-y-3">
              {versions.map((ver) => {
                const showDiff = diffVersionId === ver.id;
                return (
                  <div
                    key={ver.id}
                    className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 text-xs">
                        <span className="font-mono font-bold text-[#06B6D4]">v{ver.versionNumber}</span>
                        <span className="font-semibold text-white">{ver.title}</span>
                        <span className="font-mono text-[11px] text-zinc-500">
                          · {new Date(ver.createdAt).toLocaleString('pt-BR')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDiffVersionId(showDiff ? null : ver.id)}
                          className="dax-btn rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer"
                        >
                          {showDiff ? 'Ocultar diff' : 'Comparar com atual'}
                        </button>
                        <button
                          type="button"
                          disabled={restoringVersionId === ver.id}
                          onClick={() => handleRestoreVersion(ver.id, ver.versionNumber)}
                          className="dax-btn inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-[#1B1F28] px-3 py-1 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] hover:text-white cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="h-3 w-3" />
                          {restoringVersionId === ver.id ? 'Restaurando...' : 'Restaurar esta versão'}
                        </button>
                      </div>
                    </div>
                    {showDiff ? (
                      <DiffViewer
                        beforeText={ver.promptContent}
                        afterText={selectedProject.promptContent}
                        beforeLabel={`Snapshot v${ver.versionNumber}`}
                        afterLabel="Versão atual"
                        maxHeightClass="max-h-64"
                      />
                    ) : (
                      <p className="text-xs text-zinc-300 whitespace-pre-wrap line-clamp-4 leading-relaxed">
                        {ver.promptContent}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
