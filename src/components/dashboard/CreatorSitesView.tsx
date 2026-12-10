import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  Globe,
  History,
  Lock,
  Monitor,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  CREATOR_SITE_FEATURES,
  CREATOR_SITE_STYLES,
  CREATOR_SITE_TEMPLATES,
  buildSandboxedSitePreviewHtml,
  detectFileLanguage,
  sanitizeSitePath,
} from '../../domain/creatorSites';
import { canUseCreatorSites } from '../../domain/plans';
import {
  CreatorSiteFileItem,
  CreatorSiteItem,
  CreatorSiteVersionItem,
} from '../../types/api';
import {
  DaxModalShell,
  DaxProcessingState,
  DaxSpinner,
  DaxSpotlightCard,
} from '../motion/MotionPrimitives';

interface CreatorSitesViewProps {
  onUpgradeClick: () => void;
  onNotify?: (msg: { type: 'success' | 'error'; text: string } | null) => void;
}

const QUICK_EDIT_SUGGESTIONS = [
  'Adicione uma seção de FAQ interativa em JavaScript antes do rodapé',
  'Inclua seção de depoimentos com 3 clientes e métricas reais',
  'Crie um formulário de captura com validação visual de campos',
  'Melhore o menu mobile responsivo e o contraste dos botões principais',
];

export function CreatorSitesView({ onUpgradeClick, onNotify }: CreatorSitesViewProps) {
  const { user, authFetch, refreshMe } = useAuth();
  const hasStudioAccess = canUseCreatorSites(user?.planSlug);

  const [sites, setSites] = useState<CreatorSiteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSiteId, setSelectedSiteId] = useState<number | null>(null);
  const [showCreateWizard, setShowCreateWizard] = useState(false);

  // Generation wizard form state
  const [templateType, setTemplateType] = useState(CREATOR_SITE_TEMPLATES[0].id);
  const [brandName, setBrandName] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#2563EB');
  const [targetAudience, setTargetAudience] = useState('');
  const [visualStyle, setVisualStyle] = useState<string>(CREATOR_SITE_STYLES[0].id);
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([
    'hero_cta',
    'feature_grid',
    'validated_contact_form',
  ]);
  const [promptInput, setPromptInput] = useState(CREATOR_SITE_TEMPLATES[0].defaultPrompt);
  const [generating, setGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState(0);

  // Active workspace editing & preview state
  const [viewMode, setViewMode] = useState<'preview' | 'code' | 'split'>('split');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [activeFilePath, setActiveFilePath] = useState('index.html');
  const [activePagePath, setActivePagePath] = useState('index.html');
  const [draftFiles, setDraftFiles] = useState<CreatorSiteFileItem[]>([]);
  const [hasUnsavedCode, setHasUnsavedCode] = useState(false);

  const [aiEditInstruction, setAiEditInstruction] = useState('');
  const [editingWithAi, setEditingWithAi] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Versions & new file modal state
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versions, setVersions] = useState<CreatorSiteVersionItem[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<number | null>(null);
  const [newFilePrompt, setNewFilePrompt] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const selectedSite = useMemo(
    () => sites.find((s) => s.id === selectedSiteId) ?? null,
    [sites, selectedSiteId]
  );

  const loadSites = useCallback(async () => {
    if (!hasStudioAccess) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await authFetch('/api/creator-sites');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Falha ao carregar projetos do Creator Sites.');
      const loaded: CreatorSiteItem[] = data.sites || [];
      setSites(loaded);
      setSelectedSiteId((prev) => {
        if (prev && loaded.some((s) => s.id === prev)) return prev;
        return loaded[0]?.id ?? null;
      });
      if (loaded.length === 0) {
        setShowCreateWizard(true);
      }
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao carregar Creator Sites.',
      });
    } finally {
      setLoading(false);
    }
  }, [authFetch, hasStudioAccess, onNotify]);

  useEffect(() => {
    loadSites();
  }, [loadSites]);

  // Sync draftFiles when selectedSite switches
  useEffect(() => {
    if (!selectedSite) {
      setDraftFiles([]);
      setHasUnsavedCode(false);
      return;
    }
    setDraftFiles(selectedSite.files || []);
    setHasUnsavedCode(false);
    const firstHtml = selectedSite.files.find((f) => f.path.endsWith('.html'))?.path || 'index.html';
    setActivePagePath(firstHtml);
    setActiveFilePath(selectedSite.files[0]?.path || 'index.html');
  }, [selectedSite]);

  // Listen for multi-page link clicks inside the sandboxed preview iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'dax-site-nav' && typeof event.data.page === 'string') {
        const nextPage = event.data.page;
        if (draftFiles.some((f) => f.path === nextPage)) {
          setActivePagePath(nextPage);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [draftFiles]);

  const htmlPages = useMemo(
    () => draftFiles.filter((f) => f.path.endsWith('.html')),
    [draftFiles]
  );

  const activeFile = useMemo(
    () => draftFiles.find((f) => f.path === activeFilePath) ?? draftFiles[0] ?? null,
    [draftFiles, activeFilePath]
  );

  const compiledPreviewHtml = useMemo(
    () => buildSandboxedSitePreviewHtml(draftFiles, activePagePath),
    [draftFiles, activePagePath]
  );

  useEffect(() => {
    if (!generating) {
      setGenerationStage(0);
      return;
    }
    setGenerationStage(0);
    const t1 = setTimeout(() => setGenerationStage(1), 1200);
    const t2 = setTimeout(() => setGenerationStage(2), 3400);
    const t3 = setTimeout(() => setGenerationStage(3), 6500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [generating]);

  const toggleFeature = (featureId: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(featureId) ? prev.filter((id) => id !== featureId) : [...prev, featureId]
    );
  };

  const handleGenerateSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (generating || promptInput.trim().length < 12) return;
    setGenerating(true);
    onNotify?.(null);
    try {
      const res = await authFetch('/api/creator-sites/generate', {
        method: 'POST',
        body: JSON.stringify({
          prompt: promptInput.trim(),
          templateType,
          brandName: brandName.trim() || undefined,
          primaryColor: primaryColor.trim() || undefined,
          targetAudience: targetAudience.trim() || undefined,
          visualStyle,
          selectedFeatures,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao gerar site com IA.');
      const created: CreatorSiteItem = data.site;
      setSites((prev) => [created, ...prev]);
      setSelectedSiteId(created.id);
      setShowCreateWizard(false);
      onNotify?.({
        type: 'success',
        text: `Site "${created.title}" gerado (${created.files.length} arquivos) no Creator Sites!`,
      });
      refreshMe();
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao gerar site.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleAiEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSite || editingWithAi || aiEditInstruction.trim().length < 6) return;
    setEditingWithAi(true);
    onNotify?.(null);
    try {
      const res = await authFetch(`/api/creator-sites/${selectedSite.id}/edit`, {
        method: 'POST',
        body: JSON.stringify({ instruction: aiEditInstruction.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao aplicar edição com IA.');
      const updated: CreatorSiteItem = data.site;
      setSites((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setDraftFiles(updated.files);
      setHasUnsavedCode(false);
      setAiEditInstruction('');
      onNotify?.({
        type: 'success',
        text: data.summary || 'Alteração aplicada e nova versão salva no histórico.',
      });
      refreshMe();
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao editar site com IA.',
      });
    } finally {
      setEditingWithAi(false);
    }
  };

  const handleSaveManualFiles = async () => {
    if (!selectedSite || savingManual) return;
    setSavingManual(true);
    onNotify?.(null);
    try {
      const res = await authFetch(`/api/creator-sites/${selectedSite.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          files: draftFiles,
          saveVersion: true,
          versionLabel: `Edição manual (${activeFile?.path || 'arquivos'})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao salvar código.');
      const updated: CreatorSiteItem = data.site;
      setSites((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setHasUnsavedCode(false);
      onNotify?.({ type: 'success', text: 'Alterações salvas e versionadas com sucesso.' });
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao salvar código.',
      });
    } finally {
      setSavingManual(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!selectedSite || publishing) return;
    setPublishing(true);
    try {
      const res = await authFetch(`/api/creator-sites/${selectedSite.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ published: !selectedSite.published }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao atualizar publicação.');
      const updated: CreatorSiteItem = data.site;
      setSites((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      onNotify?.({
        type: 'success',
        text: updated.published
          ? `Preview público ativo em /s/${updated.slug}`
          : 'Site recolhido para rascunho privado.',
      });
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao alterar publicação.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleExportZip = async () => {
    if (!selectedSite) return;
    try {
      const res = await authFetch(`/api/creator-sites/${selectedSite.id}/export.zip`);
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Erro ao baixar arquivo ZIP.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedSite.slug || 'daxsites-projeto'}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify?.({ type: 'success', text: 'Projeto exportado em .zip com sucesso.' });
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao exportar ZIP.',
      });
    }
  };

  const handleOpenVersions = async () => {
    if (!selectedSite) return;
    setVersionsOpen(true);
    setLoadingVersions(true);
    try {
      const res = await authFetch(`/api/creator-sites/${selectedSite.id}/versions`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao carregar histórico.');
      setVersions(data.versions || []);
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao carregar versões.',
      });
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleRestoreVersion = async (versionId: number) => {
    if (!selectedSite || restoringVersionId) return;
    setRestoringVersionId(versionId);
    try {
      const res = await authFetch(
        `/api/creator-sites/${selectedSite.id}/versions/${versionId}/restore`,
        { method: 'POST' }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao restaurar versão.');
      const updated: CreatorSiteItem = data.site;
      setSites((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setDraftFiles(updated.files);
      setHasUnsavedCode(false);
      setVersionsOpen(false);
      onNotify?.({ type: 'success', text: 'Versão restaurada no projeto.' });
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao restaurar versão.',
      });
    } finally {
      setRestoringVersionId(null);
    }
  };

  const handleDeleteSite = async (siteId: number) => {
    try {
      const res = await authFetch(`/api/creator-sites/${siteId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir projeto.');
      setSites((prev) => {
        const next = prev.filter((s) => s.id !== siteId);
        if (selectedSiteId === siteId) {
          setSelectedSiteId(next[0]?.id ?? null);
          if (next.length === 0) setShowCreateWizard(true);
        }
        return next;
      });
      setConfirmDeleteId(null);
      onNotify?.({ type: 'success', text: 'Projeto removido do Creator Sites.' });
    } catch (err) {
      onNotify?.({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro ao excluir site.',
      });
    }
  };

  const handleAddNewFile = () => {
    const clean = sanitizeSitePath(newFileName);
    if (!clean) {
      onNotify?.({
        type: 'error',
        text: 'Informe um nome válido com extensão .html, .css, .js ou .json (ex: faq.html).',
      });
      return;
    }
    if (draftFiles.some((f) => f.path === clean)) {
      setActiveFilePath(clean);
      setNewFilePrompt(false);
      setNewFileName('');
      return;
    }
    const lang = detectFileLanguage(clean);
    const starterContent =
      lang === 'html'
        ? `<!doctype html>\n<html lang="pt-BR">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${selectedSite?.title || 'Nova Página'}</title>\n  <link rel="stylesheet" href="styles.css" />\n</head>\n<body>\n  <main class="container" style="padding: 64px 24px;">\n    <h1>Nova página</h1>\n    <p><a href="index.html">Voltar ao início</a></p>\n  </main>\n  <script src="app.js" defer></script>\n</body>\n</html>`
        : lang === 'css'
          ? `/* Estilos adicionais */\n`
          : `// Script adicional\n`;
    setDraftFiles((prev) => [...prev, { path: clean, content: starterContent, language: lang }]);
    setActiveFilePath(clean);
    if (lang === 'html') setActivePagePath(clean);
    setHasUnsavedCode(true);
    setNewFilePrompt(false);
    setNewFileName('');
  };

  // Studio-Exclusive Upsell Screen for Starter / Pro users
  if (!hasStudioAccess) {
    return (
      <div className="space-y-6">
        <DaxSpotlightCard className="rounded-2xl border border-[#2563EB]/50 bg-gradient-to-br from-[#0E1E3A] via-[#13161E] to-[#111318] p-7 sm:p-10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#06B6D4]">
                <Lock className="h-3.5 w-3.5" />
                <span>Recurso Exclusivo do Plano Studio</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Creator Sites — Gere sites completos multi-página com IA
              </h1>
              <p className="text-sm text-zinc-300 leading-relaxed">
                Descreva o site desejado em português e receba arquivos HTML, CSS e JavaScript
                completos com preview ao vivo responsivo, edição iterativa por comando de IA,
                histórico de versões, publicação em link e download em <code className="text-[#06B6D4]">.zip</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={onUpgradeClick}
              className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-4 w-4" />
              Desbloquear no Plano Studio
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-2">
              <Globe className="h-5 w-5 text-[#06B6D4]" />
              <h2 className="font-display text-sm font-bold text-white">Geração Multi-Página</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Cria <code>index.html</code>, páginas internas, <code>styles.css</code> e{' '}
                <code>app.js</code> conectados com navegação interativa.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-2">
              <Wand2 className="h-5 w-5 text-[#06B6D4]" />
              <h2 className="font-display text-sm font-bold text-white">Edição Iterativa por IA</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Peça ajustes em linguagem natural ou edite o código diretamente no explorador com
                snapshots automáticos.
              </p>
            </div>
            <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-2">
              <Download className="h-5 w-5 text-[#06B6D4]" />
              <h2 className="font-display text-sm font-bold text-white">Preview Sandbox & Export ZIP</h2>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Teste em Desktop/Tablet/Mobile, publique preview em <code>/s/seu-site</code> ou
                baixe todo o projeto em <code>.zip</code>.
              </p>
            </div>
          </div>
        </DaxSpotlightCard>
      </div>
    );
  }

  const publicPreviewUrl = selectedSite
    ? `${window.location.origin}/s/${selectedSite.slug}`
    : '';

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#06B6D4]">
            Exclusivo Plano Studio
          </p>
          <h1 className="font-display text-2xl font-bold text-white mt-0.5">
            Creator Sites Studio
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Crie, edite por comandos de IA, visualize em tempo real, publique links e exporte .zip.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sites.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCreateWizard((v) => !v)}
              className="dax-btn dax-btn-primary inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer whitespace-nowrap"
            >
              {!showCreateWizard && <Plus className="h-3.5 w-3.5" />}
              {showCreateWizard ? 'Voltar ao editor' : 'Novo site com IA'}
            </button>
          )}
          <button
            type="button"
            onClick={loadSites}
            aria-label="Atualizar lista de sites"
            className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] p-2 text-zinc-300 hover:border-zinc-500 hover:text-white cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Existing Projects Strip */}
      {sites.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 dax-scroll">
          {sites.map((site) => {
            const active = site.id === selectedSiteId && !showCreateWizard;
            return (
              <button
                key={site.id}
                type="button"
                onClick={() => {
                  setSelectedSiteId(site.id);
                  setShowCreateWizard(false);
                }}
                className={`shrink-0 rounded-lg border px-3.5 py-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#06B6D4] bg-[#0E1E3A] text-white'
                    : 'border-zinc-800 bg-[#161921] text-zinc-300 hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Globe
                    className={`h-3.5 w-3.5 ${site.published ? 'text-emerald-400' : 'text-zinc-400'}`}
                  />
                  <span className="text-xs font-semibold truncate max-w-[180px]">{site.title}</span>
                </div>
                <p className="text-[10px] font-mono text-zinc-400 mt-0.5">
                  {site.files.length} arquivos · {site.published ? 'Publicado' : 'Rascunho'}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* New Site Wizard */}
      {showCreateWizard && (
        <form
          onSubmit={handleGenerateSite}
          className="rounded-xl border border-zinc-800 bg-[#161921] p-6 space-y-5"
        >
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Criar novo site completo com IA
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Escolha um ponto de partida, personalize marca/cor e descreva páginas, seções e funcionalidades.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {CREATOR_SITE_TEMPLATES.map((tpl) => {
              const selected = templateType === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setTemplateType(tpl.id);
                    setPromptInput(tpl.defaultPrompt);
                  }}
                  className={`rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#06B6D4] bg-[#0E1E3A]'
                      : 'border-zinc-800 bg-[#0D0F14] hover:border-zinc-600'
                  }`}
                >
                  <p className="text-xs font-semibold text-white">{tpl.label}</p>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{tpl.description}</p>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cs-brand" className="block text-xs text-zinc-300 mb-1.5">
                Nome da marca ou projeto (opcional)
              </label>
              <input
                id="cs-brand"
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Ex: PulseFin Tecnologia"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cs-color" className="block text-xs text-zinc-300 mb-1.5">
                Cor principal do projeto (opcional)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="cs-color"
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="flex-1 rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 font-mono text-sm text-white focus:border-[#2563EB] focus:outline-none"
                />
                {['#2563EB', '#06B6D4', '#10B981', '#F59E0B'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Cor ${hex}`}
                    onClick={() => setPrimaryColor(hex)}
                    className={`h-8 w-8 rounded-lg border cursor-pointer ${
                      primaryColor === hex ? 'border-white ring-2 ring-white/40' : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cs-audience" className="block text-xs text-zinc-300 mb-1.5">
                Público-alvo do site (opcional)
              </label>
              <input
                id="cs-audience"
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="Ex: Clínicas, escritórios B2B ou consumidores finais"
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cs-style" className="block text-xs text-zinc-300 mb-1.5">
                Estilo visual principal
              </label>
              <select
                id="cs-style"
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-sm text-white focus:border-[#2563EB] focus:outline-none"
              >
                {CREATOR_SITE_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>
                    {style.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-zinc-400 mt-1">
                {CREATOR_SITE_STYLES.find((s) => s.id === visualStyle)?.hint}
              </p>
            </div>
          </div>

          <div>
            <span className="block text-xs text-zinc-300 mb-2">
              Funcionalidades incluídas na estrutura
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {CREATOR_SITE_FEATURES.map((feat) => {
                const checked = selectedFeatures.includes(feat.id);
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => toggleFeature(feat.id)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      checked
                        ? 'border-[#06B6D4] bg-[#0E1E3A] text-white'
                        : 'border-zinc-800 bg-[#0D0F14] text-zinc-400 hover:border-zinc-600'
                    }`}
                  >
                    <span
                      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-[#06B6D4] bg-[#06B6D4] text-[#090B0F]'
                          : 'border-zinc-600 bg-transparent'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <span className="truncate">{feat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="cs-prompt" className="block text-xs text-zinc-300 mb-1.5">
              Descreva o site completo que deseja criar
            </label>
            <textarea
              id="cs-prompt"
              rows={4}
              required
              minLength={12}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder="Descreva nicho, páginas desejadas, estilo visual, seções de prova, formulários e chamadas para ação..."
              className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-zinc-400">
              Consome 1 execução mensal do plano Studio · Gera HTML5, CSS3 e JS responsivos.
            </span>
            <button
              type="submit"
              disabled={generating || promptInput.trim().length < 12}
              className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
            >
              {generating ? <DaxSpinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
              {generating ? 'Gerando arquivos do site...' : 'Gerar site com IA'}
            </button>
          </div>
        </form>
      )}

      {generating && (
        <div className="rounded-xl border border-zinc-800 bg-[#161921] p-5 space-y-4">
          <DaxProcessingState
            label="Construindo arquitetura web no Creator Sites..."
            sublabel="Aguarde enquanto o DAX AI gera estrutura, conteúdo em português e código responsivo."
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            {[
              '1. Estrutura',
              '2. Conteúdo',
              '3. Código HTML/CSS/JS',
              '4. Preview ao vivo',
            ].map((stepLabel, idx) => {
              const active = idx === generationStage;
              const done = idx < generationStage;
              return (
                <div
                  key={stepLabel}
                  className={`rounded-lg border px-3 py-2 font-medium transition-colors ${
                    done
                      ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                      : active
                        ? 'border-[#06B6D4] bg-[#0E1E3A] text-white'
                        : 'border-zinc-800 bg-[#0D0F14] text-zinc-500'
                  }`}
                >
                  {stepLabel}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Site Workspace */}
      {!loading && !showCreateWizard && selectedSite && (
        <div className="space-y-4">
          {/* Site Action Toolbar */}
          <div className="rounded-xl border border-zinc-800 bg-[#161921] p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-white truncate">
                  {selectedSite.title}
                </h2>
                <span
                  className={`font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border ${
                    selectedSite.published
                      ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                      : 'border-zinc-700 bg-[#0D0F14] text-zinc-400'
                  }`}
                >
                  {selectedSite.published ? 'Publicado' : 'Rascunho'}
                </span>
              </div>
              <p className="text-xs text-zinc-400 truncate mt-0.5">{selectedSite.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedSite.published && (
                <>
                  <a
                    href={publicPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/25 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-950/40"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir link
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(publicPreviewUrl);
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 1800);
                      } catch {
                        // Ignore clipboard fail
                      }
                    }}
                    className="dax-btn inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-[#1B1F28] px-2.5 py-1.5 text-xs text-zinc-200 hover:border-zinc-500 cursor-pointer"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5 text-[#06B6D4]" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUrl ? 'Copiado' : 'Copiar link'}
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={publishing}
                onClick={handleTogglePublish}
                className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#06B6D4] cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5 text-[#06B6D4]" />
                {selectedSite.published ? 'Despublicar' : 'Publicar preview'}
              </button>

              <button
                type="button"
                onClick={handleOpenVersions}
                className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 cursor-pointer"
              >
                <History className="h-3.5 w-3.5" />
                Versões
              </button>

              <button
                type="button"
                onClick={handleExportZip}
                className="dax-btn inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Exportar .zip
              </button>

              {confirmDeleteId === selectedSite.id ? (
                <button
                  type="button"
                  onClick={() => handleDeleteSite(selectedSite.id)}
                  className="rounded-lg border border-red-500/50 bg-red-950/40 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-950/60 cursor-pointer"
                >
                  Confirmar exclusão
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Excluir site"
                  onClick={() => setConfirmDeleteId(selectedSite.id)}
                  className="rounded-lg border border-zinc-800 p-1.5 text-zinc-400 hover:border-red-500/40 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Iterative AI Command Bar */}
          <form
            onSubmit={handleAiEdit}
            className="rounded-xl border border-zinc-800 bg-[#161921] p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={aiEditInstruction}
                onChange={(e) => setAiEditInstruction(e.target.value)}
                placeholder="Peça uma alteração com IA (ex: adicione seção de depoimentos, mude o CTA para ciano e crie página de preços)..."
                className="flex-1 rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#06B6D4] focus:outline-none"
              />
              <button
                type="submit"
                disabled={editingWithAi || aiEditInstruction.trim().length < 6}
                className="dax-btn dax-btn-primary inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {editingWithAi ? <DaxSpinner className="h-3.5 w-3.5" /> : <Wand2 className="h-3.5 w-3.5" />}
                {editingWithAi ? 'Aplicando edição...' : 'Editar com IA'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-400 mr-1">Sugestões rápidas:</span>
              {QUICK_EDIT_SUGGESTIONS.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => setAiEditInstruction(sug)}
                  className="rounded border border-zinc-700 bg-[#1B1F28] px-2 py-1 text-[11px] text-zinc-300 hover:border-[#06B6D4] hover:text-white cursor-pointer"
                >
                  {sug.slice(0, 46)}...
                </button>
              ))}
            </div>
          </form>

          {/* View Mode & Viewport Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg border border-zinc-800 bg-[#161921] p-1 text-xs">
              {(
                [
                  { id: 'split', label: 'Dividido', icon: Columns2 },
                  { id: 'preview', label: 'Preview', icon: Eye },
                  { id: 'code', label: 'Código', icon: Code2 },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = viewMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium cursor-pointer ${
                      active ? 'bg-[#2563EB] text-white' : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>

            {viewMode !== 'code' && (
              <div className="flex flex-wrap items-center gap-2">
                {htmlPages.length > 1 && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#161921] p-1 text-xs">
                    {htmlPages.map((pg) => (
                      <button
                        key={pg.path}
                        type="button"
                        onClick={() => setActivePagePath(pg.path)}
                        className={`rounded px-2.5 py-1 font-mono text-[11px] cursor-pointer ${
                          activePagePath === pg.path
                            ? 'bg-[#06B6D4] text-[#090B0F] font-semibold'
                            : 'text-zinc-300 hover:text-white'
                        }`}
                      >
                        {pg.path}
                      </button>
                    ))}
                  </div>
                )}

                <div className="inline-flex rounded-lg border border-zinc-800 bg-[#161921] p-1">
                  {(
                    [
                      { id: 'desktop', icon: Monitor, label: 'Desktop' },
                      { id: 'tablet', icon: Tablet, label: 'Tablet' },
                      { id: 'mobile', icon: Smartphone, label: 'Mobile' },
                    ] as const
                  ).map((vp) => {
                    const Icon = vp.icon;
                    return (
                      <button
                        key={vp.id}
                        type="button"
                        aria-label={`Visualização ${vp.label}`}
                        onClick={() => setViewport(vp.id)}
                        className={`rounded p-1.5 cursor-pointer ${
                          viewport === vp.id
                            ? 'bg-[#2563EB] text-white'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Main Code + Preview Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {viewMode !== 'preview' && (
              <div
                className={`${
                  viewMode === 'split' ? 'lg:col-span-5' : 'lg:col-span-12'
                } rounded-xl border border-zinc-800 bg-[#161921] flex flex-col overflow-hidden min-h-[540px]`}
              >
                <div className="border-b border-zinc-800 px-3 py-2.5 flex items-center justify-between gap-2 bg-[#111318]">
                  <div className="flex items-center gap-1.5 overflow-x-auto dax-scroll">
                    {draftFiles.map((f) => (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => {
                          setActiveFilePath(f.path);
                          if (f.path.endsWith('.html')) setActivePagePath(f.path);
                        }}
                        className={`shrink-0 rounded px-2.5 py-1 font-mono text-[11px] cursor-pointer ${
                          activeFile?.path === f.path
                            ? 'bg-[#2563EB] text-white'
                            : 'text-zinc-300 hover:bg-[#1B1F28]'
                        }`}
                      >
                        {f.path}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setNewFilePrompt((v) => !v)}
                      title="Adicionar novo arquivo"
                      className="rounded border border-zinc-700 p-1 text-zinc-300 hover:text-white cursor-pointer"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={!hasUnsavedCode || savingManual}
                      onClick={handleSaveManualFiles}
                      className="inline-flex items-center gap-1 rounded bg-[#2563EB] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-40 cursor-pointer"
                    >
                      <Save className="h-3 w-3" />
                      {savingManual ? 'Salvando...' : 'Salvar'}
                    </button>
                  </div>
                </div>

                {newFilePrompt && (
                  <div className="border-b border-zinc-800 bg-[#111318] px-3 py-2 flex items-center gap-2">
                    <input
                      type="text"
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      placeholder="Ex: servicos.html ou custom.css"
                      className="flex-1 rounded border border-zinc-700 bg-[#0D0F14] px-2.5 py-1 text-xs font-mono text-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddNewFile}
                      className="rounded bg-[#06B6D4] px-2.5 py-1 text-xs font-semibold text-[#090B0F] cursor-pointer"
                    >
                      Criar arquivo
                    </button>
                  </div>
                )}

                {activeFile && (
                  <textarea
                    aria-label={`Editor de código de ${activeFile.path}`}
                    value={activeFile.content}
                    onChange={(e) => {
                      const nextContent = e.target.value;
                      setDraftFiles((prev) =>
                        prev.map((item) =>
                          item.path === activeFile.path ? { ...item, content: nextContent } : item
                        )
                      );
                      setHasUnsavedCode(true);
                    }}
                    spellCheck={false}
                    className="flex-1 w-full bg-[#0D0F14] p-4 font-mono text-xs text-zinc-100 leading-relaxed focus:outline-none resize-none dax-scroll min-h-[480px]"
                  />
                )}
              </div>
            )}

            {viewMode !== 'code' && (
              <div
                className={`${
                  viewMode === 'split' ? 'lg:col-span-7' : 'lg:col-span-12'
                } rounded-xl border border-zinc-800 bg-[#161921] p-3 flex flex-col items-center justify-start min-h-[540px]`}
              >
                <div
                  className={`h-[520px] rounded-lg border border-zinc-700 overflow-hidden bg-white transition-all duration-300 ${
                    viewport === 'desktop'
                      ? 'w-full'
                      : viewport === 'tablet'
                        ? 'w-full max-w-[768px]'
                        : 'w-full max-w-[390px]'
                  }`}
                >
                  <iframe
                    title={`Preview sandboxed de ${selectedSite.title}`}
                    sandbox="allow-scripts"
                    srcDoc={compiledPreviewHtml}
                    className="w-full h-full border-0 bg-white"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Version History Modal */}
      <DaxModalShell
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        ariaLabel="Histórico de versões do site"
        maxWidthClass="max-w-lg"
      >
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h3 className="font-display text-base font-bold text-white">
              Histórico de Versões — {selectedSite?.title}
            </h3>
            <button
              type="button"
              onClick={() => setVersionsOpen(false)}
              className="text-xs text-zinc-400 hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>

          {loadingVersions ? (
            <div className="py-8 flex justify-center">
              <DaxSpinner className="h-5 w-5 text-[#06B6D4]" />
            </div>
          ) : versions.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4">Nenhuma versão registrada ainda.</p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto dax-scroll">
              {versions.map((ver) => (
                <div
                  key={ver.id}
                  className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white">
                      v{ver.versionNumber} · {ver.label}
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5 truncate">{ver.promptUsed}</p>
                    <p className="text-[10px] font-mono text-zinc-500 mt-1">
                      {new Date(ver.createdAt).toLocaleString('pt-BR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={restoringVersionId === ver.id}
                    onClick={() => handleRestoreVersion(ver.id)}
                    className="shrink-0 inline-flex items-center gap-1 rounded border border-zinc-700 bg-[#1B1F28] px-2.5 py-1 text-[11px] font-medium text-[#06B6D4] hover:border-[#06B6D4] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {restoringVersionId === ver.id ? 'Restaurando...' : 'Restaurar'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DaxModalShell>
    </div>
  );
}
