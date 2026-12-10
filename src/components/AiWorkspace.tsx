import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  FileCode2,
  GitCompareArrows,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Star,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MarkdownRenderer } from './MarkdownRenderer';
import { DiffViewer } from './dashboard/DiffViewer';
import {
  AnalyzerData,
  DetailLevel,
  PromptCollectionItem,
  TargetAiPlatform,
  ToolId,
} from '../types/api';
import {
  ALL_TOOLS,
  PROMPT_MASTER_CATEGORIES,
  RESPONSE_MODES,
  hasProTierAccess,
} from '../domain/plans';
import {
  TARGET_AI_PLATFORMS,
  computePromptScoreBreakdown,
  evaluateInputReadiness,
  extractPromptVariables,
  interpolatePromptVariables,
  suggestProjectTags,
} from '../domain/aiPrompts';
import { scanSensitivePromptContent } from '../domain/compliance';
import { downloadMarkdownFile } from '../utils/exportMarkdown';
import {
  AnimatedNumber,
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxCircularGauge,
  DaxMagneticButton,
  DaxProcessingState,
  DaxSpinner,
  DaxStaggerGrid,
  DaxStaggerItem,
} from './motion/MotionPrimitives';

interface AiWorkspaceProps {
  activeTool: ToolId;
  initialPrompt?: string;
  onUpgradeClick: () => void;
  onSavedProject: () => void;
  onSwitchToTool?: (tool: ToolId, prefillText: string) => void;
  onOpenAssistant?: () => void;
}

export function AiWorkspace({
  activeTool,
  initialPrompt = '',
  onUpgradeClick,
  onSavedProject,
  onSwitchToTool,
  onOpenAssistant,
}: AiWorkspaceProps) {
  const { authFetch, plan, user, enabledTools, refreshMe } = useAuth();
  const detailGroupId = useId();
  const editorGroupId = useId();
  const isPro = hasProTierAccess(user?.planSlug);
  const [inputText, setInputText] = useState(initialPrompt);
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('balanced');
  const [category, setCategory] = useState<string>(
    activeTool === 'response_enhancer' ? 'more_clarity' : 'Programação'
  );
  const [title, setTitle] = useState('');
  const [collections, setCollections] = useState<PromptCollectionItem[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | ''>('');

  // Optional structured context drawer
  const [showContextDrawer, setShowContextDrawer] = useState(false);
  const [targetPlatform, setTargetPlatform] = useState<TargetAiPlatform>('universal');
  const [audience, setAudience] = useState('');
  const [tone, setTone] = useState('');
  const [outputFormat, setOutputFormat] = useState('');

  // Output & interactive refinements
  const [outputText, setOutputText] = useState('');
  const [originalOutput, setOriginalOutput] = useState('');
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const [customRefineText, setCustomRefineText] = useState('');
  const [editorMode, setEditorMode] = useState<'preview' | 'edit' | 'diff'>('preview');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [analysis, setAnalysis] = useState<AnalyzerData | null>(null);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedImproved, setCopiedImproved] = useState(false);
  const [lastGenerationId, setLastGenerationId] = useState<number | null>(null);
  const [feedbackRating, setFeedbackRating] = useState<number>(0);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  useEffect(() => {
    if (!isPro) return;
    authFetch('/api/collections')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.collections) setCollections(data.collections);
      })
      .catch(() => {});
  }, [authFetch, isPro]);

  useEffect(() => {
    if (initialPrompt) {
      setInputText(initialPrompt);
    }
  }, [initialPrompt]);

  useEffect(() => {
    setCategory(activeTool === 'response_enhancer' ? 'more_clarity' : 'Programação');
    setError(null);
    setSuccessMsg(null);
    setOutputText('');
    setOriginalOutput('');
    setVarValues({});
    setHasUnsavedChanges(false);
    setAnalysis(null);
    setModelUsed(null);
    setLatencyMs(null);
    setLastGenerationId(null);
    setFeedbackRating(0);
    setFeedbackComment('');
    setFeedbackSubmitted(false);
  }, [activeTool]);

  const toolMeta = ALL_TOOLS.find((t) => t.id === activeTool)!;
  const isToolIncluded = plan ? plan.allowedTools.includes(activeTool) : true;
  const isToolEnabled = enabledTools[activeTool] !== false;

  const readiness = useMemo(() => evaluateInputReadiness(inputText), [inputText]);
  const inputSensitivity = useMemo(() => scanSensitivePromptContent(inputText), [inputText]);
  const detectedVariables = useMemo(() => extractPromptVariables(outputText), [outputText]);
  const resolvedOutput = useMemo(
    () => interpolatePromptVariables(outputText, varValues),
    [outputText, varValues]
  );

  const executeTool = useCallback(
    async (opts?: { overrideInput?: string; refinementInstruction?: string }) => {
      const targetInput = opts?.overrideInput ?? inputText;
      if (loading || !isToolIncluded || !isToolEnabled || targetInput.trim().length < 3) return;
      setError(null);
      setSuccessMsg(null);
      setLoading(true);
      try {
        const hasContext =
          audience.trim() ||
          tone.trim() ||
          outputFormat.trim() ||
          targetPlatform !== 'universal' ||
          opts?.refinementInstruction;

        const res = await authFetch('/api/ai/process', {
          method: 'POST',
          body: JSON.stringify({
            tool: activeTool,
            inputText: targetInput,
            detailLevel,
            category:
              activeTool === 'response_enhancer' || activeTool === 'prompt_master'
                ? category
                : undefined,
            title: title.trim() || undefined,
            context: hasContext
              ? {
                  audience: audience.trim() || undefined,
                  tone: tone.trim() || undefined,
                  outputFormat: outputFormat.trim() || undefined,
                  targetPlatform: targetPlatform !== 'universal' ? targetPlatform : undefined,
                  refinementInstruction: opts?.refinementInstruction,
                }
              : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Erro ao processar solicitação.');
        }
        const nextText = data.outputText || '';
        setOutputText(nextText);
        setOriginalOutput(nextText);
        setVarValues({});
        setHasUnsavedChanges(true);
        setEditorMode('preview');
        setAnalysis(data.analysis || null);
        setModelUsed(data.modelUsed || null);
        setLatencyMs(typeof data.latencyMs === 'number' ? data.latencyMs : null);
        setLastGenerationId(
          typeof data.generation?.id === 'number' ? data.generation.id : null
        );
        setFeedbackRating(0);
        setFeedbackComment('');
        setFeedbackSubmitted(false);
        if (!title.trim()) {
          setTitle(targetInput.trim().slice(0, 60));
        }
        if (opts?.refinementInstruction) {
          setCustomRefineText('');
          setSuccessMsg('Refinamento aplicado ao resultado.');
        }
        await refreshMe();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao executar ferramenta.');
      } finally {
        setLoading(false);
      }
    },
    [
      activeTool,
      audience,
      authFetch,
      category,
      detailLevel,
      inputText,
      isToolEnabled,
      isToolIncluded,
      loading,
      outputFormat,
      refreshMe,
      targetPlatform,
      title,
      tone,
    ]
  );

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeTool();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      executeTool();
    }
  };

  const handleCopy = async () => {
    if (!resolvedOutput) return;
    try {
      await navigator.clipboard.writeText(resolvedOutput);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyImproved = async () => {
    if (!analysis?.improvedPreview) return;
    try {
      await navigator.clipboard.writeText(analysis.improvedPreview);
      setCopiedImproved(true);
      setTimeout(() => setCopiedImproved(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleApplyImproved = () => {
    if (!analysis?.improvedPreview) return;
    setOutputText(analysis.improvedPreview);
    setHasUnsavedChanges(true);
    setEditorMode('edit');
    setSuccessMsg('Versão aprimorada carregada no editor para ajustes ou salvamento.');
  };

  const handleSaveProject = async () => {
    if (!resolvedOutput.trim() || saving) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const suggestedTags = suggestProjectTags(
        `${title} ${activeTool === 'prompt_master' ? category : toolMeta.name} ${resolvedOutput}`
      ).join(', ');
      const res = await authFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim() || `${toolMeta.name} — ${new Date().toLocaleDateString('pt-BR')}`,
          category: activeTool === 'prompt_master' ? category : toolMeta.name,
          tool: activeTool,
          promptContent: resolvedOutput,
          notes: `Entrada original: ${inputText.slice(0, 240)}`,
          tags: suggestedTags || undefined,
          ...(isPro && selectedCollectionId ? { collectionId: Number(selectedCollectionId) } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao salvar projeto.');
      setHasUnsavedChanges(false);
      setSuccessMsg('Prompt salvo em Meus Projetos.');
      onSavedProject();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar em projetos.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (feedbackRating < 1 || feedbackRating > 5 || feedbackSubmitting || feedbackSubmitted) return;
    setFeedbackSubmitting(true);
    try {
      const res = await authFetch('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          tool: activeTool,
          rating: feedbackRating,
          comment: feedbackComment.trim() || undefined,
          generationId: lastGenerationId,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Erro ao enviar avaliação.');
      }
      setFeedbackSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar avaliação.');
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const wordCount = resolvedOutput.trim() ? resolvedOutput.trim().split(/\s+/).length : 0;
  const isEditedFromOriginal = Boolean(originalOutput && outputText !== originalOutput);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-zinc-800">
        <div>
          <p className="text-xs font-medium text-[#06B6D4]">DAX AI Engine</p>
          <h2 className="font-display text-2xl font-bold text-white mt-0.5">{toolMeta.name}</h2>
          <p className="text-sm text-zinc-300 mt-1">{toolMeta.shortDesc}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 self-start sm:self-center">
          {onOpenAssistant && (
            <button
              type="button"
              onClick={onOpenAssistant}
              className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#06B6D4] hover:bg-[#242934] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#06B6D4]" />
              DAX Assistant
            </button>
          )}
          <span className="text-[11px] font-mono text-zinc-400">
            Atalho: Ctrl + Enter para executar
          </span>
        </div>
      </div>

      {!isToolEnabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-5 text-sm text-amber-200">
          Esta ferramenta foi temporariamente desativada pela administração da plataforma.
        </div>
      )}

      {!isToolIncluded && (
        <div className="rounded-xl border border-[#2563EB]/45 bg-gradient-to-r from-[#0E1E3A] to-[#13161E] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Lock className="h-5 w-5 text-[#06B6D4] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Recurso exclusivo dos planos Pro e Studio
              </h3>
              <p className="text-sm text-zinc-300 mt-1">
                Seu plano atual ({plan?.name || 'Starter'}) não inclui {toolMeta.name}. Faça
                upgrade para liberar o acesso completo e 250 execuções mensais.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onUpgradeClick}
            className="rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ver planos PRO
          </button>
        </div>
      )}

      {!isPro &&
        plan &&
        user &&
        plan.monthlyLimit > 0 &&
        user.monthlyUsageCount / plan.monthlyLimit >= 0.75 && (
          <div className="rounded-xl border border-[#06B6D4]/40 bg-gradient-to-r from-[#0E1E3A] to-[#13161E] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-zinc-200">
              Você já utilizou{' '}
              <strong className="font-mono text-[#06B6D4] tabular-nums">
                {user.monthlyUsageCount}/{plan.monthlyLimit}
              </strong>{' '}
              execuções no Starter. No PRO você sobe para 250 execuções mensais e desbloqueia todas as ferramentas.
            </p>
            <button
              type="button"
              onClick={onUpgradeClick}
              className="text-xs font-semibold text-[#06B6D4] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Comparar PRO →
            </button>
          </div>
        )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleRun}
          className="xl:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-5"
        >
          <div>
            <label htmlFor="ai-title" className="block text-xs font-medium text-zinc-300 mb-1.5">
              Título de referência (opcional)
            </label>
            <input
              id="ai-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Landing Page Academia UrbanFit"
              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          {activeTool === 'response_enhancer' && (
            <div>
              <label htmlFor="response-mode" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Tipo de melhoria na resposta
              </label>
              <select
                id="response-mode"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
              >
                {RESPONSE_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {activeTool === 'prompt_master' && (
            <div>
              <label htmlFor="master-category" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Especialidade do Prompt Master
              </label>
              <select
                id="master-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
              >
                {PROMPT_MASTER_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-zinc-300 mb-1.5">
              Nível de detalhamento
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-800 bg-[#0D0F14] p-1">
              {([
                { id: 'concise', label: 'Conciso' },
                { id: 'balanced', label: 'Equilibrado' },
                { id: 'exhaustive', label: 'Exaustivo' },
              ] as const).map((lvl) => {
                const active = detailLevel === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setDetailLevel(lvl.id)}
                    className={`relative rounded-md py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active ? 'text-white' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`ai-detail-${detailGroupId}`}
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                        className="absolute inset-0 rounded-md bg-[#2563EB]"
                      />
                    )}
                    <span className="relative z-10">{lvl.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="ai-target-platform" className="block text-xs font-medium text-zinc-300 mb-1.5">
              IA / Plataforma de destino
            </label>
            <select
              id="ai-target-platform"
              value={targetPlatform}
              onChange={(e) => setTargetPlatform(e.target.value as TargetAiPlatform)}
              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none"
            >
              {TARGET_AI_PLATFORMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-zinc-400">
              {TARGET_AI_PLATFORMS.find((p) => p.id === targetPlatform)?.hint}
            </p>
          </div>

          {/* Contexto Avançado Opcional */}
          <div className="rounded-lg border border-zinc-800 bg-[#0D0F14]">
            <button
              type="button"
              onClick={() => setShowContextDrawer((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-medium text-zinc-200 hover:text-white cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#06B6D4]" />
                Contexto avançado (público, tom, formato)
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 ${
                  showContextDrawer ? 'rotate-180 text-[#06B6D4]' : ''
                }`}
              />
            </button>
            <AnimatePresence initial={false}>
              {showContextDrawer && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: DAX_EASE }}
                  className="overflow-hidden"
                >
                  <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-zinc-800">
                    <div>
                      <label htmlFor="ai-audience" className="block text-[11px] text-zinc-400 mb-1">
                        Público-alvo
                      </label>
                      <input
                        id="ai-audience"
                        type="text"
                        value={audience}
                        onChange={(e) => setAudience(e.target.value)}
                        placeholder="Ex: Donos de academias e gestores"
                        className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="ai-tone" className="block text-[11px] text-zinc-400 mb-1">
                          Tom desejado
                        </label>
                        <input
                          id="ai-tone"
                          type="text"
                          value={tone}
                          onChange={(e) => setTone(e.target.value)}
                          placeholder="Ex: Técnico e direto"
                          className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="ai-format" className="block text-[11px] text-zinc-400 mb-1">
                          Formato de saída
                        </label>
                        <input
                          id="ai-format"
                          type="text"
                          value={outputFormat}
                          onChange={(e) => setOutputFormat(e.target.value)}
                          placeholder="Ex: Checklist + Código"
                          className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500"
                        />
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="ai-input" className="text-xs font-medium text-zinc-300">
                {activeTool === 'response_enhancer'
                  ? 'Cole a resposta que deseja aperfeiçoar'
                  : activeTool === 'prompt_analyzer'
                    ? 'Cole o prompt para diagnóstico e nota (0–100)'
                    : 'Descreva seu pedido ou ideia'}
              </label>
              <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                {inputText.length}/12000
              </span>
            </div>
            <textarea
              id="ai-input"
              rows={7}
              required
              maxLength={12000}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              placeholder={
                activeTool === 'prompt_enhancer'
                  ? 'Ex: Crie um site para uma academia.'
                  : activeTool === 'response_enhancer'
                    ? 'Cole aqui a resposta original gerada por uma IA...'
                    : activeTool === 'prompt_analyzer'
                      ? 'Cole aqui o prompt que você quer auditar...'
                      : 'Descreva o objetivo do Prompt Master...'
              }
              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
            />
            {/* Client-side pre-flight readiness guidance */}
            <div className="mt-2.5 rounded-lg border border-zinc-800 bg-[#0D0F14] px-3 py-2 space-y-1.5">
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                <span className={readiness.hasGoal ? 'text-emerald-400' : 'text-zinc-500'}>
                  {readiness.hasGoal ? '✓' : '○'} Objetivo
                </span>
                <span className={readiness.hasContext ? 'text-emerald-400' : 'text-zinc-500'}>
                  {readiness.hasContext ? '✓' : '○'} Contexto
                </span>
                <span className={readiness.hasConstraints ? 'text-emerald-400' : 'text-zinc-500'}>
                  {readiness.hasConstraints ? '✓' : '○'} Critérios
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">{readiness.hint}</p>
            </div>

            {inputSensitivity.hasSensitiveData && (
              <div className="mt-3 rounded-lg border border-amber-500/45 bg-amber-950/25 px-3.5 py-3 text-xs text-amber-100 space-y-2">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Alerta de privacidade: {inputSensitivity.findings.map((f) => f.label).join(', ')}
                    </p>
                    <p className="text-[11px] text-amber-200/85 mt-0.5">
                      Evite enviar CPFs, cartões, tokens ou senhas reais ao provedor de IA. Você pode mascarar os trechos com 1 clique antes de executar.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInputText(inputSensitivity.maskedText)}
                  className="rounded-md border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                >
                  Mascarar dados sensíveis automaticamente
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200 flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => executeTool()}
                className="inline-flex items-center gap-1 font-semibold text-white underline shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" /> Tentar novamente
              </button>
            </div>
          )}

          <DaxMagneticButton
            type="submit"
            disabled={loading || !isToolIncluded || !isToolEnabled || inputText.trim().length < 3}
            className="dax-btn dax-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
          >
            {loading && <DaxSpinner className="h-4 w-4" />}
            {loading ? 'Processando com DAX AI...' : `Executar ${toolMeta.name}`}
          </DaxMagneticButton>
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Transparência LGPD: o conteúdo digitado é processado pelo DAX AI Engine exclusivamente para atender sua solicitação. Não insira segredos de produção ou dados pessoais reais.
          </p>
        </form>

        <div className="xl:col-span-7 space-y-5">
          <AnimatePresence>
            {activeTool === 'prompt_analyzer' && analysis && (
              <motion.div
                key={`analysis-${analysis.score}-${analysis.strengths.length}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: DAX_EASE }}
                className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-800">
                  <div className="flex items-center gap-4">
                    <DaxCircularGauge score={analysis.score} size={76} />
                    <div>
                      <p className="text-xs text-zinc-400">Nota de Qualidade do Prompt</p>
                      <div className="flex items-baseline gap-2.5 mt-0.5">
                        <p className="font-mono text-2xl font-bold text-white tabular-nums">
                          <AnimatedNumber value={analysis.score} durationMs={650} /> / 100
                        </p>
                        <span className="text-xs font-medium text-[#06B6D4]">
                          {analysis.score >= 85
                            ? 'Excelente'
                            : analysis.score >= 70
                              ? 'Bom'
                              : analysis.score >= 50
                                ? 'Intermediário'
                                : 'Precisa de reforço'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="w-40 h-2.5 rounded-full bg-zinc-800 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${analysis.score}%` }}
                      transition={{ duration: 0.65, ease: DAX_EASE }}
                      className="h-full bg-[#06B6D4]"
                    />
                  </div>
                </div>

                {/* Pro Prompt Score 4-Dimension Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {computePromptScoreBreakdown(analysis).map((dim) => (
                    <div
                      key={dim.label}
                      className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-400">{dim.label}</span>
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {dim.score}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-[#2563EB]"
                          style={{ width: `${dim.score}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <DaxStaggerGrid stagger={0.05} className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
                  <DaxStaggerItem className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5">
                    <h4 className="font-semibold text-emerald-400 mb-2">Pontos fortes</h4>
                    <ul className="space-y-1.5 text-zinc-300 text-xs leading-relaxed">
                      {analysis.strengths.map((s) => (
                        <li key={s}>• {s}</li>
                      ))}
                    </ul>
                  </DaxStaggerItem>
                  <DaxStaggerItem className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5">
                    <h4 className="font-semibold text-amber-400 mb-2">Pontos fracos</h4>
                    <ul className="space-y-1.5 text-zinc-300 text-xs leading-relaxed">
                      {analysis.weaknesses.map((w) => (
                        <li key={w}>• {w}</li>
                      ))}
                    </ul>
                  </DaxStaggerItem>
                  <DaxStaggerItem className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5">
                    <h4 className="font-semibold text-red-400 mb-2">Informações ausentes</h4>
                    <ul className="space-y-1.5 text-zinc-300 text-xs leading-relaxed">
                      {analysis.missingInfo.map((m) => (
                        <li key={m}>• {m}</li>
                      ))}
                    </ul>
                  </DaxStaggerItem>
                  <DaxStaggerItem className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5">
                    <h4 className="font-semibold text-orange-300 mb-2">Problemas de clareza</h4>
                    <ul className="space-y-1.5 text-zinc-300 text-xs leading-relaxed">
                      {analysis.clarityIssues.length > 0 ? (
                        analysis.clarityIssues.map((c) => <li key={c}>• {c}</li>)
                      ) : (
                        <li>• Sem problemas críticos de ambiguidade apontados.</li>
                      )}
                    </ul>
                  </DaxStaggerItem>
                </DaxStaggerGrid>

                <div className="pt-4 border-t border-zinc-800">
                  <h4 className="font-semibold text-[#06B6D4] text-sm mb-2">
                    Sugestões de melhoria
                  </h4>
                  <ul className="space-y-1.5 text-zinc-300 text-xs leading-relaxed">
                    {analysis.suggestions.map((sg) => (
                      <li key={sg}>• {sg}</li>
                    ))}
                  </ul>
                </div>

                {analysis.improvedPreview && (
                  <div className="rounded-lg border border-[#2563EB]/40 bg-[#0D0F14] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#06B6D4]">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Versão aprimorada sugerida</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopyImproved}
                          className="dax-btn rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-zinc-500 cursor-pointer"
                        >
                          {copiedImproved ? 'Copiada' : 'Copiar versão'}
                        </button>
                        <button
                          type="button"
                          onClick={handleApplyImproved}
                          className="dax-btn dax-btn-primary rounded bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                        >
                          Aplicar no editor abaixo
                        </button>
                        {onSwitchToTool && (
                          <button
                            type="button"
                            onClick={() =>
                              onSwitchToTool('prompt_enhancer', analysis.improvedPreview)
                            }
                            className="dax-btn rounded border border-[#06B6D4]/50 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-semibold text-[#06B6D4] hover:text-white cursor-pointer"
                          >
                            Expandir no Melhorador
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap">
                      {analysis.improvedPreview}
                    </p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-sm font-semibold text-white">
                    Editor de Resultado
                  </h3>
                  {outputText && hasUnsavedChanges && (
                    <span className="text-[11px] font-medium text-amber-300">
                      · Não salvo em Projetos
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5 font-mono tabular-nums">
                  {resolvedOutput
                    ? `${resolvedOutput.length} caracteres · ${wordCount} palavras${
                        modelUsed ? ` · ${modelUsed}` : ''
                      }${latencyMs ? ` · ${(latencyMs / 1000).toFixed(1)}s` : ''}`
                    : 'Aguardando execução'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {outputText && (
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-[#0D0F14] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setEditorMode('preview')}
                      className={`relative inline-flex items-center gap-1 rounded px-2.5 py-1 cursor-pointer transition-colors ${
                        editorMode === 'preview'
                          ? 'text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {editorMode === 'preview' && (
                        <motion.span
                          layoutId={`ai-editor-mode-${editorGroupId}`}
                          transition={DAX_SPRING_SNAPPY}
                          className="absolute inset-0 rounded bg-[#2563EB]"
                        />
                      )}
                      <Eye className="relative z-10 h-3 w-3" />
                      <span className="relative z-10">Visualizar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('edit')}
                      className={`relative inline-flex items-center gap-1 rounded px-2.5 py-1 cursor-pointer transition-colors ${
                        editorMode === 'edit'
                          ? 'text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {editorMode === 'edit' && (
                        <motion.span
                          layoutId={`ai-editor-mode-${editorGroupId}`}
                          transition={DAX_SPRING_SNAPPY}
                          className="absolute inset-0 rounded bg-[#2563EB]"
                        />
                      )}
                      <FileCode2 className="relative z-10 h-3 w-3" />
                      <span className="relative z-10">Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode('diff')}
                      className={`relative inline-flex items-center gap-1 rounded px-2.5 py-1 cursor-pointer transition-colors ${
                        editorMode === 'diff'
                          ? 'text-white'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {editorMode === 'diff' && (
                        <motion.span
                          layoutId={`ai-editor-mode-${editorGroupId}`}
                          transition={DAX_SPRING_SNAPPY}
                          className="absolute inset-0 rounded bg-[#2563EB]"
                        />
                      )}
                      <GitCompareArrows className="relative z-10 h-3 w-3" />
                      <span className="relative z-10">Diff</span>
                    </button>
                  </div>
                )}
                {resolvedOutput && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => executeTool()}
                    title="Gerar nova versão com as mesmas configurações"
                    className="dax-btn inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-[#1B1F28] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#06B6D4] hover:text-white disabled:opacity-40 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                    Regenerar
                  </button>
                )}
                {isEditedFromOriginal && (
                  <button
                    type="button"
                    onClick={() => {
                      setOutputText(originalOutput);
                      setHasUnsavedChanges(true);
                    }}
                    title="Restaurar texto gerado originalmente"
                    className="dax-btn inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-[#1B1F28] px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restaurar
                  </button>
                )}
                <button
                  type="button"
                  disabled={!resolvedOutput}
                  onClick={() =>
                    downloadMarkdownFile(title.trim() || toolMeta.name, resolvedOutput)
                  }
                  className="dax-btn inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-[#1B1F28] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 disabled:opacity-40 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  .md
                </button>
                <button
                  type="button"
                  disabled={!resolvedOutput}
                  onClick={handleCopy}
                  className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 disabled:opacity-40 cursor-pointer"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {copied ? (
                      <motion.span
                        key="copied"
                        initial={{ scale: 0.75, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.75, opacity: 0 }}
                        transition={DAX_SPRING_SNAPPY}
                        className="inline-flex items-center gap-1.5 text-[#06B6D4]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Copiado
                      </motion.span>
                    ) : (
                      <motion.span
                        key="copy"
                        initial={{ scale: 0.9, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.9, opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className="inline-flex items-center gap-1.5"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
                {isPro && collections.length > 0 && resolvedOutput && (
                  <select
                    aria-label="Selecionar coleção para salvar"
                    value={selectedCollectionId}
                    onChange={(e) => setSelectedCollectionId(Number(e.target.value) || '')}
                    className="rounded-lg border border-zinc-700 bg-[#0D0F14] px-2.5 py-1.5 text-xs text-zinc-200 max-w-[160px]"
                  >
                    <option value="">Sem coleção</option>
                    {collections.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={!resolvedOutput || saving}
                  onClick={handleSaveProject}
                  className="dax-btn dax-btn-primary inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  {saving ? <DaxSpinner className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                  {saving ? 'Salvando...' : 'Salvar em Projetos'}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {successMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: DAX_EASE }}
                  className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-200"
                >
                  {successMsg}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Interactive Variables Detector */}
            {detectedVariables.length > 0 && !loading && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: DAX_EASE }}
                className="rounded-lg border border-[#06B6D4]/30 bg-[#0D0F14] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#06B6D4]">
                    Variáveis detectadas ({detectedVariables.length}) — preencha para substituir ao vivo:
                  </p>
                  {Object.keys(varValues).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setVarValues({})}
                      className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Limpar campos
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {detectedVariables.map((variable) => (
                    <div key={variable}>
                      <label className="block text-[11px] font-mono text-zinc-400 mb-1 truncate">
                        {variable}
                      </label>
                      <input
                        type="text"
                        value={varValues[variable] || ''}
                        onChange={(e) =>
                          setVarValues((prev) => ({ ...prev, [variable]: e.target.value }))
                        }
                        placeholder={`Valor para ${variable}`}
                        className="w-full rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500"
                      />
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            <AnimatePresence mode="wait">
              {loading ? (
                <DaxProcessingState
                  key="ai-loading"
                  label={`Processando em ${toolMeta.name}...`}
                  sublabel="Conectado ao DAX AI Engine no servidor com validação estruturada."
                />
              ) : editorMode === 'diff' && resolvedOutput ? (
                <motion.div
                  key="ai-diff"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22, ease: DAX_EASE }}
                >
                  <DiffViewer
                    beforeText={isEditedFromOriginal ? originalOutput : inputText}
                    afterText={resolvedOutput}
                    beforeLabel={isEditedFromOriginal ? 'Gerado pela IA' : 'Entrada original'}
                    afterLabel={isEditedFromOriginal ? 'Sua edição atual' : 'Resultado DAX AI'}
                    maxHeightClass="max-h-[520px]"
                  />
                </motion.div>
              ) : editorMode === 'preview' && resolvedOutput ? (
                <motion.div
                  key="ai-preview"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.22, ease: DAX_EASE }}
                  className="min-h-[340px] max-h-[560px] overflow-y-auto rounded-lg border border-zinc-800 bg-[#0D0F14] p-5 dax-scroll"
                >
                  <MarkdownRenderer content={resolvedOutput} />
                </motion.div>
              ) : (
                <motion.div
                  key="ai-edit"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.18 }}
                >
                  <label htmlFor="ai-editor-output" className="sr-only">
                    Resultado editável gerado pela IA
                  </label>
                  <textarea
                    id="ai-editor-output"
                    rows={16}
                    value={outputText}
                    onChange={(e) => {
                      setOutputText(e.target.value);
                      setHasUnsavedChanges(true);
                    }}
                    placeholder="O resultado processado pelo DAX AI Engine aparecerá aqui. Você pode visualizar em Markdown, preencher variáveis ou editar livremente antes de copiar, exportar (.md) ou salvar."
                    className="w-full rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 font-sans text-sm text-zinc-100 leading-relaxed placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none dax-scroll"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            {/* Iterative Refinement Controls */}
            {resolvedOutput && !loading && isToolIncluded && isToolEnabled && (
              <div className="pt-3 border-t border-zinc-800 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-zinc-400 mr-1">
                    Refinar resultado:
                  </span>
                  {(
                    [
                      {
                        label: 'Mais conciso',
                        instruction: 'Reescreva de forma ainda mais concisa e direta ao ponto.',
                      },
                      {
                        label: 'Mais técnico',
                        instruction:
                          'Aprofunde os critérios técnicos, métricas mensuráveis e casos-limite.',
                      },
                      {
                        label: 'Adicionar exemplos',
                        instruction:
                          'Inclua exemplos práticos de entrada e saída esperada em cada seção chave.',
                      },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        executeTool({
                          overrideInput: resolvedOutput,
                          refinementInstruction: preset.instruction,
                        })
                      }
                      className="dax-btn rounded-md border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:border-[#06B6D4] hover:text-white cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                  {onSwitchToTool && activeTool !== 'prompt_master' && (
                    <button
                      type="button"
                      onClick={() => onSwitchToTool('prompt_master', resolvedOutput)}
                      className="dax-btn inline-flex items-center gap-1 rounded-md border border-[#2563EB]/60 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-medium text-[#06B6D4] hover:text-white cursor-pointer"
                    >
                      <Wand2 className="h-3 w-3" /> Converter em Prompt Master
                    </button>
                  )}
                  {onSwitchToTool && activeTool !== 'prompt_analyzer' && (
                    <button
                      type="button"
                      onClick={() => onSwitchToTool('prompt_analyzer', resolvedOutput)}
                      className="dax-btn inline-flex items-center gap-1 rounded-md border border-[#06B6D4]/50 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-medium text-[#06B6D4] hover:text-white cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" /> Auditar Nota (0–100)
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customRefineText}
                    onChange={(e) => setCustomRefineText(e.target.value)}
                    placeholder="Ou digite um ajuste específico (ex: Adapte para clínica odontológica)..."
                    className="flex-1 rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!customRefineText.trim()}
                    onClick={() =>
                      executeTool({
                        overrideInput: resolvedOutput,
                        refinementInstruction: customRefineText.trim(),
                      })
                    }
                    className="rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#2563EB] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Aplicar ajuste
                  </button>
                </div>

                <form
                  onSubmit={handleSubmitFeedback}
                  className="pt-3 border-t border-zinc-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  {feedbackSubmitted ? (
                    <p className="text-xs text-emerald-400 font-medium inline-flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5" />
                      Obrigado! Sua avaliação de {feedbackRating}/5 foi registrada para melhorar o DAX AI Engine.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-medium text-zinc-400">
                          Como ficou este resultado?
                        </span>
                        <div className="inline-flex items-center gap-1" role="group" aria-label="Avaliar resultado de 1 a 5 estrelas">
                          {[1, 2, 3, 4, 5].map((starValue) => (
                            <button
                              key={starValue}
                              type="button"
                              onClick={() => setFeedbackRating(starValue)}
                              aria-label={`${starValue} estrela${starValue > 1 ? 's' : ''}`}
                              className="p-0.5 cursor-pointer transition-transform hover:scale-110"
                            >
                              <Star
                                className={`h-4 w-4 ${
                                  starValue <= feedbackRating
                                    ? 'fill-[#06B6D4] text-[#06B6D4]'
                                    : 'text-zinc-600 hover:text-zinc-400'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      {feedbackRating > 0 && (
                        <div className="flex items-center gap-2 flex-1 sm:max-w-sm">
                          <input
                            type="text"
                            maxLength={400}
                            value={feedbackComment}
                            onChange={(e) => setFeedbackComment(e.target.value)}
                            placeholder="Comentário opcional..."
                            className="flex-1 rounded-md border border-zinc-700 bg-[#0D0F14] px-2.5 py-1 text-xs text-white placeholder:text-zinc-500"
                          />
                          <button
                            type="submit"
                            disabled={feedbackSubmitting}
                            className="rounded-md bg-[#2563EB] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            {feedbackSubmitting ? 'Enviando...' : 'Enviar'}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
