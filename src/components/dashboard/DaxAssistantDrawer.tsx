import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Lock, Sparkles, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DaxAssistantResult, ToolId } from '../../types/api';
import { getDetailLevelLabel, getToolLabel } from '../../domain/plans';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { DaxModalShell, DaxProcessingState, DaxSpinner } from '../motion/MotionPrimitives';
import { DashboardTab } from './types';

interface DaxAssistantDrawerProps {
  open: boolean;
  activeTab: DashboardTab;
  onClose: () => void;
  onApplyResult: (readyPrompt: string, recommendedTool: ToolId) => void;
  onUpgrade: () => void;
}

const ASSISTANT_EXAMPLES = [
  'Quero criar um funil de e-mails de boas-vindas para clientes de uma consultoria contábil.',
  'Preciso estruturar uma API REST segura em Node.js com autenticação e testes.',
  'Quero auditar um prompt de vendas B2B que está trazendo respostas genéricas.',
];

export function DaxAssistantDrawer({
  open,
  activeTab,
  onClose,
  onApplyResult,
  onUpgrade,
}: DaxAssistantDrawerProps) {
  const { authFetch, plan, refreshMe } = useAuth();
  const [goal, setGoal] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DaxAssistantResult | null>(null);
  const [meta, setMeta] = useState<{ modelUsed?: string; latencyMs?: number } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || goal.trim().length < 4) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({
          goal: goal.trim(),
          activeTool: activeTab,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao consultar o DAX Assistant.');
      }
      setResult(data.assistant);
      setMeta({ modelUsed: data.modelUsed, latencyMs: data.latencyMs });
      await refreshMe();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar o DAX Assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.readyPrompt) return;
    try {
      await navigator.clipboard.writeText(result.readyPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const isRecommendedToolUnlocked = result
    ? (plan?.allowedTools.includes(result.recommendedTool) ?? true)
    : true;

  return (
    <DaxModalShell
      open={open}
      onClose={onClose}
      ariaLabelledBy="dax-assistant-title"
      maxWidthClass="max-w-2xl"
    >
      <div className="p-6 space-y-5 max-h-[90vh] overflow-y-auto dax-scroll">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#06B6D4]">
              <Sparkles className="h-3.5 w-3.5" />
              Copiloto contextual · DAX AI Engine
            </p>
            <h2 id="dax-assistant-title" className="font-display text-xl font-bold text-white mt-0.5">
              DAX Assistant
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Descreva o que você precisa alcançar. O Assistant diagnostica o cenário, indica a melhor ferramenta e prepara o prompt pronto para executar.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fechar DAX Assistant"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="dax-assistant-goal" className="text-xs font-medium text-zinc-200">
              O que você quer construir, melhorar ou analisar?
            </label>
            <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
              {goal.length}/2500
            </span>
          </div>
          <textarea
            id="dax-assistant-goal"
            rows={4}
            maxLength={2500}
            required
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Ex.: Preciso de um prompt completo para criar uma página de captura para clínica odontológica focada em implantes."
            className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] p-3.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
          />

          <div className="flex flex-wrap gap-2">
            {ASSISTANT_EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setGoal(example)}
                className="rounded-md border border-zinc-800 bg-[#0D0F14] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-[#06B6D4] hover:text-white text-left cursor-pointer transition-colors"
              >
                {example.slice(0, 58)}...
              </button>
            ))}
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-zinc-400">
              Consome 1 execução do ciclo mensal · Salvo no seu histórico
            </span>
            <button
              type="submit"
              disabled={loading || goal.trim().length < 4}
              className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer shrink-0"
            >
              {loading && <DaxSpinner className="h-3.5 w-3.5" />}
              {loading ? 'Analisando objetivo...' : 'Consultar DAX Assistant'}
            </button>
          </div>
        </form>

        {loading && (
          <DaxProcessingState
            label="Diagnosticando objetivo e preparando recomendação..."
            sublabel="Selecionando ferramenta, profundidade ideal e estruturando o prompt."
          />
        )}

        {result && !loading && (
          <div className="space-y-4 border-t border-zinc-800 pt-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                <p className="text-zinc-400">Ferramenta indicada</p>
                <p className="font-semibold text-[#06B6D4] mt-0.5">
                  {getToolLabel(result.recommendedTool)}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                <p className="text-zinc-400">Profundidade</p>
                <p className="font-semibold text-white mt-0.5">
                  {getDetailLevelLabel(result.suggestedDetailLevel)}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3">
                <p className="text-zinc-400">Especialidade / Modelo</p>
                <p className="font-semibold text-zinc-200 mt-0.5 truncate">
                  {result.recommendedCategory || meta?.modelUsed || 'Geral'}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-1.5">
              <p className="text-xs font-semibold text-white">Diagnóstico do Assistant</p>
              <p className="text-xs text-zinc-300 leading-relaxed">{result.diagnosis}</p>
            </div>

            <div className="rounded-lg border border-[#2563EB]/40 bg-[#0D0F14] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#06B6D4]">Prompt pronto sugerido</p>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3 text-[#06B6D4]" /> : <Copy className="h-3 w-3" />}
                  {copied ? 'Copiado' : 'Copiar'}
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto dax-scroll text-xs">
                <MarkdownRenderer content={result.readyPrompt} />
              </div>
            </div>

            {result.quickTips.length > 0 && (
              <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-2">
                <p className="text-xs font-semibold text-white">Dicas práticas rápidas</p>
                <ul className="space-y-1 text-xs text-zinc-300 leading-relaxed">
                  {result.quickTips.map((tip) => (
                    <li key={tip}>• {tip}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {isRecommendedToolUnlocked ? (
                <button
                  type="button"
                  onClick={() => {
                    onApplyResult(result.readyPrompt, result.recommendedTool);
                    onClose();
                  }}
                  className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                >
                  Aplicar e abrir em {getToolLabel(result.recommendedTool)}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onUpgrade();
                  }}
                  className="dax-btn inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-4 py-2.5 text-xs font-semibold text-amber-200 cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {getToolLabel(result.recommendedTool)} é PRO — Fazer upgrade ou abrir no Melhorador
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </DaxModalShell>
  );
}
