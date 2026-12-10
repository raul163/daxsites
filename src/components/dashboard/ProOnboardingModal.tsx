import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Columns2,
  GitBranch,
  Layers,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DaxModalShell, DaxSpinner } from '../motion/MotionPrimitives';
import { DashboardTab } from './types';

interface ProOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateTab: (tab: DashboardTab) => void;
}

const PRO_UNLOCKED_ITEMS = [
  {
    title: '250 execuções mensais',
    desc: 'Capacidade ampliada (10× o Starter) para criar, testar e iterar diariamente.',
    tab: 'overview' as DashboardTab,
  },
  {
    title: 'Prompt Master (10 especialidades)',
    desc: 'Templates avançados para programação, marketing, automação, negócios e design.',
    tab: 'prompt_master' as DashboardTab,
  },
  {
    title: 'Analisador de Prompts (0–100)',
    desc: 'Diagnóstico em 4 dimensões (Clareza, Contexto, Especificidade, Prontidão) e reescrita.',
    tab: 'prompt_analyzer' as DashboardTab,
  },
  {
    title: 'Prompt Builder Guiado + AI Playground A/B',
    desc: 'Monte prompts por blocos ou compare duas variações lado a lado.',
    tab: 'pro_workspace' as DashboardTab,
  },
  {
    title: 'Coleções e Controle de Versões',
    desc: 'Organize projetos em coleções e restaure qualquer snapshot anterior com 1 clique.',
    tab: 'projects' as DashboardTab,
  },
  {
    title: 'DAXSites PRO Academy',
    desc: 'Guias práticos para extrair máximo desempenho de todas as ferramentas.',
    tab: 'academy' as DashboardTab,
  },
];

export function ProOnboardingModal({ open, onClose, onNavigateTab }: ProOnboardingModalProps) {
  const { authFetch, refreshMe } = useAuth();
  const [closing, setClosing] = useState(false);

  const acknowledgeAndClose = async (targetTab?: DashboardTab) => {
    if (closing) return;
    setClosing(true);
    try {
      await authFetch('/api/pro/onboarding-seen', { method: 'POST' });
      await refreshMe();
    } catch {
      // Non-blocking acknowledgement
    } finally {
      setClosing(false);
      onClose();
      if (targetTab) {
        onNavigateTab(targetTab);
      }
    }
  };

  return (
    <DaxModalShell
      open={open}
      onClose={() => acknowledgeAndClose()}
      ariaLabel="Boas-vindas ao DAXSites PRO"
      maxWidthClass="max-w-2xl"
    >
      <div className="p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto dax-scroll">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-4">
          <div className="flex items-start gap-3">
            <div className="rounded-lg border border-[#06B6D4]/40 bg-gradient-to-br from-[#0E1E3A] to-[#13161E] p-2.5 shrink-0">
              <Sparkles className="h-5 w-5 text-[#06B6D4]" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#06B6D4]">Assinatura PRO Ativada</p>
              <h2 className="font-display text-xl font-bold text-white mt-0.5">
                Bem-vindo ao DAXSites PRO
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                Seus novos recursos e sua cota de 250 execuções mensais já estão liberados.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar boas-vindas PRO"
            onClick={() => acknowledgeAndClose()}
            className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PRO_UNLOCKED_ITEMS.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => acknowledgeAndClose(item.tab)}
              className="dax-card text-left rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 hover:border-[#2563EB] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">{item.title}</p>
                <ArrowRight className="h-3.5 w-3.5 text-[#06B6D4] shrink-0" />
              </div>
              <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{item.desc}</p>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-800">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#06B6D4]" /> Builder
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Columns2 className="h-3.5 w-3.5 text-[#06B6D4]" /> Playground
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Layers className="h-3.5 w-3.5 text-[#06B6D4]" /> Coleções
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <GitBranch className="h-3.5 w-3.5 text-[#06B6D4]" /> Versões
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Award className="h-3.5 w-3.5 text-[#06B6D4]" /> Conquistas
            </span>
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              disabled={closing}
              onClick={() => acknowledgeAndClose('academy')}
              className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Abrir PRO Academy
            </button>
            <button
              type="button"
              disabled={closing}
              onClick={() => acknowledgeAndClose('pro_workspace')}
              className="dax-btn inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              {closing && <DaxSpinner className="h-3.5 w-3.5" />}
              Explorar PRO Workspace
            </button>
          </div>
        </div>
      </div>
    </DaxModalShell>
  );
}
