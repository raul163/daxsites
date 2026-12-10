import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CreditCard,
  FileSearch,
  FolderKanban,
  Gift,
  Globe,
  GraduationCap,
  History,
  LayoutDashboard,
  LifeBuoy,
  Search,
  Settings,
  Sliders,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { GenerationItem, ProjectItem } from '../../types/api';
import { DashboardTab } from './types';
import { DAX_EASE, DaxModalShell } from '../motion/MotionPrimitives';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  recentProjects: ProjectItem[];
  recentActivity: GenerationItem[];
  isAdmin: boolean;
  onSelectTab: (tab: DashboardTab) => void;
  onPrefillAndOpen: (prompt: string, tab: DashboardTab) => void;
}

export function CommandPalette({
  open,
  onClose,
  recentProjects,
  recentActivity,
  isAdmin,
  onSelectTab,
  onPrefillAndOpen,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  const staticCommands = useMemo(() => {
    const base: { id: DashboardTab; label: string; group: string; icon: React.ReactNode }[] = [
      { id: 'overview', label: 'Visão geral do painel', group: 'Navegação', icon: <LayoutDashboard className="h-4 w-4" /> },
      { id: 'prompt_enhancer', label: 'Melhorador de Prompts (9 seções)', group: 'DAX AI Engine', icon: <Wand2 className="h-4 w-4" /> },
      { id: 'response_enhancer', label: 'Melhorador de Respostas', group: 'DAX AI Engine', icon: <Sliders className="h-4 w-4" /> },
      { id: 'prompt_master', label: 'Prompt Master (10 especialidades)', group: 'DAX AI Engine', icon: <BarChart3 className="h-4 w-4" /> },
      { id: 'prompt_analyzer', label: 'Analisador de Prompts (Nota 0–100)', group: 'DAX AI Engine', icon: <FileSearch className="h-4 w-4" /> },
      { id: 'creator_sites', label: 'Creator Sites (Gerador de sites por IA)', group: 'Criação Studio', icon: <Globe className="h-4 w-4" /> },
      { id: 'pro_workspace', label: 'PRO Workspace (Builder, Coleções & Playground)', group: 'PRO Tools', icon: <Sparkles className="h-4 w-4" /> },
      { id: 'projects', label: 'Meus Projetos', group: 'Organização', icon: <FolderKanban className="h-4 w-4" /> },
      { id: 'history', label: 'Histórico de execuções', group: 'Organização', icon: <History className="h-4 w-4" /> },
      { id: 'library', label: 'Biblioteca de Prompts', group: 'Organização', icon: <BookOpen className="h-4 w-4" /> },
      { id: 'academy', label: 'DAXSites PRO Academy', group: 'Aprendizado', icon: <GraduationCap className="h-4 w-4" /> },
      { id: 'plan', label: 'Meu Plano e Faturamento Pix/Stripe', group: 'Conta', icon: <CreditCard className="h-4 w-4" /> },
      { id: 'referrals', label: 'Indique e acompanhe indicações', group: 'Crescimento', icon: <Gift className="h-4 w-4" /> },
      { id: 'support', label: 'Suporte e Chamados', group: 'Conta', icon: <LifeBuoy className="h-4 w-4" /> },
      { id: 'settings', label: 'Configurações da Conta', group: 'Conta', icon: <Settings className="h-4 w-4" /> },
    ];
    if (isAdmin) {
      base.push({
        id: 'admin',
        label: 'Painel Administrativo',
        group: 'Administração',
        icon: <Settings className="h-4 w-4" />,
      });
    }
    return base;
  }, [isAdmin]);

  const q = query.trim().toLowerCase();
  const filteredNav = staticCommands.filter(
    (c) => !q || c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q)
  );
  const filteredProjects = recentProjects
    .filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    )
    .slice(0, 4);
  const filteredHistory = recentActivity
    .filter((a) => !q || a.title.toLowerCase().includes(q))
    .slice(0, 4);

  return (
    <DaxModalShell
      open={open}
      onClose={onClose}
      ariaLabel="Busca rápida de produtividade"
      maxWidthClass="max-w-xl"
      alignTop
    >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-800">
          <Search className="h-4 w-4 text-zinc-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir para ferramenta, projeto recente ou configuração..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida"
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto dax-scroll p-2 space-y-3">
          {filteredNav.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Ferramentas e Áreas
              </p>
              <div className="space-y-0.5">
                {filteredNav.map((item, idx) => (
                  <motion.button
                    key={item.id}
                    type="button"
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.16,
                      delay: Math.min(idx * 0.02, 0.18),
                      ease: DAX_EASE,
                    }}
                    onClick={() => {
                      onSelectTab(item.id);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs text-zinc-200 hover:bg-[#2563EB] hover:text-white transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      {item.icon}
                      <span>{item.label}</span>
                    </span>
                    <span className="text-[11px] opacity-70">{item.group}</span>
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {filteredProjects.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Projetos recentes
              </p>
              <div className="space-y-0.5">
                {filteredProjects.map((proj) => (
                  <button
                    key={proj.id}
                    type="button"
                    onClick={() => {
                      onPrefillAndOpen(proj.promptContent, 'prompt_enhancer');
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs text-zinc-200 hover:bg-[#1B1F28] cursor-pointer"
                  >
                    <span className="truncate font-medium">{proj.title}</span>
                    <span className="text-[11px] text-[#06B6D4] shrink-0">Carregar</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredHistory.length > 0 && (
            <div>
              <p className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                Histórico recente
              </p>
              <div className="space-y-0.5">
                {filteredHistory.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => {
                      onPrefillAndOpen(act.inputText, act.tool as DashboardTab);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs text-zinc-200 hover:bg-[#1B1F28] cursor-pointer"
                  >
                    <span className="truncate font-medium">{act.title}</span>
                    <span className="text-[11px] text-zinc-400 shrink-0">Reabrir</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {filteredNav.length === 0 &&
            filteredProjects.length === 0 &&
            filteredHistory.length === 0 && (
              <p className="py-6 text-center text-xs text-zinc-400">
                Nenhum resultado encontrado para “{query}”.
              </p>
            )}
        </div>
    </DaxModalShell>
  );
}
