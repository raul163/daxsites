import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileSearch,
  FolderCheck,
  Globe,
  Instagram,
  Layers,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Wand2,
  X,
} from 'lucide-react';
import { AppRoute } from './Navbar';
import { PricingSection } from './PricingSection';
import { MarkdownRenderer } from './MarkdownRenderer';
import { BillingCycle, DetailLevel, SiteConfig, TargetAiPlatform, ToolId } from '../types/api';
import {
  OFFICIAL_INSTAGRAM_HANDLE,
  OFFICIAL_INSTAGRAM_URL,
  OFFICIAL_SITE_URL,
  PROMPT_MASTER_CATEGORIES,
  RESPONSE_MODES,
} from '../domain/plans';
import {
  TARGET_AI_PLATFORMS,
  extractPromptVariables,
  interpolatePromptVariables,
} from '../domain/aiPrompts';
import { LegalDocumentId, scanSensitivePromptContent } from '../domain/compliance';
import { downloadMarkdownFile } from '../utils/exportMarkdown';
import { trackFunnelEvent } from '../utils/funnel';
import {
  AnimatedNumber,
  DAX_EASE,
  DAX_SPRING_SNAPPY,
  DaxMagneticButton,
  DaxMaskedWordReveal,
  DaxModalShell,
  DaxProcessingState,
  DaxReveal,
  DaxSpinner,
  DaxSpotlightCard,
  DaxStaggerGrid,
  DaxStaggerItem,
  useFinePointer,
} from './motion/MotionPrimitives';

interface LandingPageProps {
  onNavigate: (route: AppRoute, hash?: string) => void;
  onSelectPlan: (planSlug: string, cycle: BillingCycle) => void;
  onOpenLegalDoc?: (doc: LegalDocumentId) => void;
  onOpenCookiePrefs?: () => void;
}

const DEMO_PRESETS: { label: string; tool: ToolId; text: string }[] = [
  {
    label: 'Site para academia',
    tool: 'prompt_enhancer',
    text: 'Crie um site para uma academia.',
  },
  {
    label: 'Automação WhatsApp clínica',
    tool: 'prompt_master',
    text: 'Quero um fluxo automatizado de agendamento e confirmação via WhatsApp para clínica odontológica.',
  },
  {
    label: 'Auditar prompt B2B',
    tool: 'prompt_analyzer',
    text: 'Escreva um plano de lançamento para meu SaaS B2B com ideias de marketing.',
  },
];

const SHOWCASE_TOOLS: {
  id: ToolId;
  code: string;
  name: string;
  badge: string;
  summary: string;
  sampleInput: string;
  sampleOutput: string[];
}[] = [
  {
    id: 'prompt_enhancer',
    code: '01',
    name: 'Melhorador de Prompts',
    badge: 'Engenharia de Entrada',
    summary:
      'Converte solicitações vagas em especificações completas com 9 blocos técnicos: Contexto, Objetivo, Público-alvo, Requisitos, Funcionalidades, Design, Tecnologias, Critérios de qualidade e Resultado esperado.',
    sampleInput: '“Crie um site para uma academia.”',
    sampleOutput: [
      'Contexto e posicionamento da marca fitness',
      'Público-alvo, metas de conversão e jornada do visitante',
      'Requisitos funcionais, design responsivo, stack e critérios WCAG AA',
    ],
  },
  {
    id: 'response_enhancer',
    code: '02',
    name: 'Melhorador de Respostas',
    badge: 'Refinamento com Fidelidade',
    summary:
      'Recebe qualquer resposta já gerada por IA e aplica diretrizes exatas (mais detalhes, clareza, precisão técnica, tom profissional, organização ou simplificação) sem inventar fatos ou métricas.',
    sampleInput: 'Resposta rasa ou desorganizada gerada em outro chat de IA.',
    sampleOutput: [
      'Preserva integralmente o sentido original do texto',
      'Aplica hierarquia clara com tópicos e títulos escaneáveis',
      'Ajusta profundidade conforme Conciso, Equilibrado ou Exaustivo',
    ],
  },
  {
    id: 'prompt_master',
    code: '03',
    name: 'Prompt Master',
    badge: '10 Especialidades Técnicas',
    summary:
      'Gera blueprints reutilizáveis com papel especialista, instruções passo a passo, placeholders editáveis ([VARIÁVEL]), regras negativas e critérios de validação para 10 áreas profissionais.',
    sampleInput: 'Área: Desenvolvimento de sites · Objetivo: Portal de agendamento médico.',
    sampleOutput: [
      'Prompt mestre moldado à terminologia real do domínio escolhido',
      'Variáveis detectadas automaticamente para preenchimento rápido',
      'Critérios objetivos de aceitação e checklist final',
    ],
  },
  {
    id: 'prompt_analyzer',
    code: '04',
    name: 'Analisador de Prompts',
    badge: 'Auditoria 0–100',
    summary:
      'Avalia qualquer prompt em critérios reais de engenharia: pontos fortes, pontos fracos, informações ausentes, problemas de clareza, sugestões acionáveis e gera uma versão reescrita pronta para uso.',
    sampleInput: '“Faça um marketing bom para vender mais.”',
    sampleOutput: [
      'Nota fundamentada de 0 a 100 sem inflação artificial',
      'Diagnóstico de lacunas de público, canal, oferta e restrições',
      'Versão aprimorada aplicável em 1 clique no editor',
    ],
  },
];

const FAQS = [
  {
    q: 'O daxSites utiliza inteligência artificial real no processamento?',
    a: 'Sim. Todas as ferramentas do módulo DAX AI Engine operam conectadas pelo servidor ao modelo de IA configurado na plataforma, sem respostas pré-gravadas ou simulações estáticas.',
  },
  {
    q: 'Como funciona a liberação de recursos após o pagamento via Pix ou Stripe?',
    a: 'Ao selecionar um plano pago no painel, você escolhe Pix (QR Code Banco Central e Copia e Cola) ou Stripe (Cartão recorrente). A mudança de plano e o novo limite mensal são ativados automaticamente após a confirmação via webhook autenticado.',
  },
  {
    q: 'Posso cancelar minha assinatura quando quiser?',
    a: 'Sim. Dentro do painel do cliente, na seção Meu Plano, há um botão dedicado para cancelamento imediato da recorrência sem burocracia ou taxas ocultas.',
  },
  {
    q: 'Meus prompts e projetos ficam visíveis para outros usuários?',
    a: 'Não. Cada conta possui isolamento estrito no banco de dados PostgreSQL, garantindo que histórico, projetos salvos, chamados e pagamentos sejam acessados exclusivamente pelo titular autenticado.',
  },
  {
    q: 'Qual a diferença entre os planos Starter, Pro e Studio?',
    a: 'O Starter oferece acesso gratuito com Melhorador de Prompts e Melhorador de Respostas (25 execuções/mês). O Pro libera também o Prompt Master (10 especialidades), Analisador de Prompts (nota 0–100) e PRO Workspace com 250 execuções/mês. O Studio entrega 1.500 execuções/mês, 365 dias de histórico e acesso exclusivo ao Creator Sites para gerar e publicar sites completos com IA.',
  },
];

export function LandingPage({
  onNavigate,
  onSelectPlan,
  onOpenLegalDoc,
  onOpenCookiePrefs,
}: LandingPageProps) {
  const openLegal = (doc: LegalDocumentId) => {
    if (onOpenLegalDoc) {
      onOpenLegalDoc(doc);
    } else {
      window.dispatchEvent(new CustomEvent('daxsites:open-legal', { detail: { doc } }));
    }
  };
  const openCookies = () => {
    if (onOpenCookiePrefs) {
      onOpenCookiePrefs();
    } else {
      window.dispatchEvent(new CustomEvent('daxsites:open-cookies'));
    }
  };

  const [activeShowcase, setActiveShowcase] = useState<ToolId>('prompt_enhancer');
  const [demoInput, setDemoInput] = useState('Crie um site para uma academia.');
  const [demoTool, setDemoTool] = useState<ToolId>('prompt_enhancer');
  const [demoDetail, setDemoDetail] = useState<DetailLevel>('balanced');
  const [demoCategory, setDemoCategory] = useState<string>('Programação');
  const [demoPlatform, setDemoPlatform] = useState<TargetAiPlatform>('universal');
  const [demoTone, setDemoTone] = useState<string>('');
  const [demoAudience, setDemoAudience] = useState<string>('');
  const [demoOutput, setDemoOutput] = useState<string>('');
  const [demoVarValues, setDemoVarValues] = useState<Record<string, string>>({});
  const [demoModelUsed, setDemoModelUsed] = useState<string | null>(null);
  const [demoViewMode, setDemoViewMode] = useState<'formatted' | 'raw'>('formatted');
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [demoCopied, setDemoCopied] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [engineImgError, setEngineImgError] = useState(false);
  const [siteConfig, setSiteConfig] = useState<SiteConfig | null>(null);

  const prefersReduced = useReducedMotion();
  const finePointer = useFinePointer();
  const heroSectionRef = useRef<HTMLElement>(null);
  const demoId = useId();

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start'],
  });
  const enableHeroParallax = finePointer && !prefersReduced;
  const heroBgParallaxY = useTransform(heroScrollProgress, [0, 1], [0, 42]);
  const heroCardParallaxY = useTransform(heroScrollProgress, [0, 1], [0, -18]);

  // Public Support form state
  const [supportName, setSupportName] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [supportCategory, setSupportCategory] = useState('duvida');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [supportFeedback, setSupportFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    trackFunnelEvent({ eventType: 'landing_view', source: 'home' });
    let active = true;
    fetch('/api/site-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setSiteConfig(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!supportModalOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSupportModalOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [supportModalOpen]);

  const handleDemoToolChange = (nextTool: ToolId) => {
    setDemoTool(nextTool);
    if (nextTool === 'response_enhancer') {
      setDemoCategory('more_clarity');
    } else if (nextTool === 'prompt_master') {
      setDemoCategory('Programação');
    }
  };

  const executeDemo = async () => {
    if (!demoInput.trim() || demoLoading) return;
    setDemoError(null);
    setDemoLoading(true);
    try {
      const res = await fetch('/api/ai/demo', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          inputText: demoInput,
          tool: demoTool,
          detailLevel: demoDetail,
          category:
            demoTool === 'prompt_master' || demoTool === 'response_enhancer'
              ? demoCategory
              : undefined,
          context:
            demoTone || demoAudience || demoPlatform !== 'universal'
              ? {
                  tone: demoTone || undefined,
                  audience: demoAudience || undefined,
                  targetPlatform: demoPlatform !== 'universal' ? demoPlatform : undefined,
                }
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Não foi possível processar a demonstração agora.');
      }
      setDemoOutput(data.outputText || '');
      setDemoVarValues({});
      setDemoModelUsed(data.modelUsed || null);
    } catch (err) {
      setDemoError(err instanceof Error ? err.message : 'Erro ao conectar com o DAX AI Engine.');
    } finally {
      setDemoLoading(false);
    }
  };

  const runLiveDemo = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeDemo();
  };

  const demoSensitivity = useMemo(() => scanSensitivePromptContent(demoInput), [demoInput]);
  const detectedVariables = useMemo(() => extractPromptVariables(demoOutput), [demoOutput]);
  const resolvedDemoOutput = useMemo(
    () => interpolatePromptVariables(demoOutput, demoVarValues),
    [demoOutput, demoVarValues]
  );

  const copyDemoResult = async () => {
    if (!resolvedDemoOutput) return;
    try {
      await navigator.clipboard.writeText(resolvedDemoOutput);
      setDemoCopied(true);
      setTimeout(() => setDemoCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handlePublicSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supportSending) return;
    setSupportFeedback(null);
    setSupportSending(true);
    try {
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          name: supportName,
          email: supportEmail,
          category: supportCategory,
          subject: supportSubject,
          message: supportMessage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Não foi possível enviar sua mensagem.');
      setSupportFeedback({
        type: 'success',
        text: data.message || 'Mensagem enviada! Nossa equipe responderá por e-mail.',
      });
      setSupportName('');
      setSupportEmail('');
      setSupportSubject('');
      setSupportMessage('');
    } catch (err) {
      setSupportFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao enviar solicitação.',
      });
    } finally {
      setSupportSending(false);
    }
  };

  const currentShowcase =
    SHOWCASE_TOOLS.find((t) => t.id === activeShowcase) ?? SHOWCASE_TOOLS[0];
  const wordCount = resolvedDemoOutput.trim()
    ? resolvedDemoOutput.trim().split(/\s+/).length
    : 0;

  return (
    <main>
      {/* 1. Hero Section Ultra Animada */}
      <section
        ref={heroSectionRef}
        id="inicio"
        className="relative pt-14 pb-20 md:pt-20 md:pb-24 overflow-hidden"
      >
        <div aria-hidden="true" className="dax-aurora-mesh absolute -top-24 inset-x-0 h-[560px] z-0" />

        <div className="relative z-10 mx-auto max-w-[1200px] px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.34, ease: DAX_EASE }}
              className="text-sm font-medium text-[#06B6D4] mb-4"
            >
              daxSites · Transforme suas ideias em resultados extraordinários.
            </motion.p>

            <DaxMaskedWordReveal
              text="Suas ideias merecem respostas melhores."
              highlightWords={['respostas', 'melhores']}
              delay={0.05}
              wordDelay={0.055}
              className="font-display text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight text-white leading-[1.08]"
            />

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.28, ease: DAX_EASE }}
              className="mt-5 text-base sm:text-lg text-zinc-300 leading-relaxed max-w-xl"
            >
              Transforme pedidos simples em prompts inteligentes, melhore suas respostas de IA,
              audite instruções com nota técnica e organize projetos profissionais com o DAX AI Engine.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: 0.38, ease: DAX_EASE }}
              className="mt-8 flex flex-wrap items-center gap-4"
            >
              <DaxMagneticButton
                type="button"
                onClick={() => onNavigate('register')}
                className="dax-btn dax-btn-primary group inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap cursor-pointer"
              >
                Experimentar gratuitamente
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </DaxMagneticButton>
              <button
                type="button"
                onClick={() => onNavigate('pricing')}
                className="dax-btn inline-flex items-center rounded-lg border border-zinc-700/85 bg-[#1B1F28] px-6 py-3.5 text-sm font-semibold text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 hover:text-white whitespace-nowrap cursor-pointer"
              >
                Conhecer os planos
              </button>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.48, ease: DAX_EASE }}
              className="mt-10 pt-6 border-t border-zinc-800/85 grid grid-cols-3 gap-6 max-w-lg"
            >
              <div>
                <p className="font-mono text-2xl font-bold text-white tabular-nums">
                  <AnimatedNumber value={4} durationMs={650} />
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">Motores DAX AI</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-white tabular-nums">
                  <AnimatedNumber value={10} durationMs={720} />
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">Áreas no Prompt Master</p>
              </div>
              <div>
                <p className="font-mono text-2xl font-bold text-white tabular-nums">0–100</p>
                <p className="text-xs text-zinc-400 mt-0.5">Nota técnica de clareza</p>
              </div>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.16, ease: DAX_EASE }}
            className="lg:col-span-6 flex"
          >
            <DaxSpotlightCard
              tilt
              maxTiltDeg={1.6}
              className="w-full rounded-xl border border-zinc-800 bg-[#161921] min-h-[360px]"
            >
              {!heroImgError ? (
                <motion.img
                  src="/src/assets/images/hero_dax_workspace_1796393017940.jpg"
                  alt="Estrutura geométrica representando o motor de precisão DAX AI Engine"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgError(true)}
                  style={enableHeroParallax ? { y: heroBgParallaxY } : undefined}
                  className="absolute inset-0 h-[112%] w-full object-cover will-change-transform"
                />
              ) : (
                <div className="absolute inset-0 h-full w-full bg-gradient-to-br from-[#161921] via-[#1B1F28] to-[#090B0F] flex items-center justify-center p-8">
                  <Layers className="h-16 w-16 text-[#2563EB]" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#090B0F] via-[#090B0F]/75 to-[#090B0F]/20" />

              <motion.div
                style={enableHeroParallax ? { y: heroCardParallaxY } : undefined}
                className="relative z-10 mt-auto p-6 space-y-4"
              >
                <div className="dax-ambient-float rounded-lg border border-zinc-700/80 bg-[#0D0F14]/92 p-4 backdrop-blur-sm space-y-2.5 shadow-[0_18px_44px_-16px_rgba(0,0,0,0.72)]">
                  <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                    <span>ENTRADA SIMPLES</span>
                    <span className="text-[#06B6D4]">DAX AI ENGINE</span>
                  </div>
                  <p className="font-mono text-xs text-zinc-300">
                    “Crie um site para uma academia.”
                  </p>
                  <div className="h-px bg-gradient-to-r from-[#2563EB]/60 via-[#06B6D4]/60 to-transparent" />
                  <p className="text-xs text-zinc-200 leading-relaxed">
                    <strong className="text-white">Resultado estruturado:</strong> 9 seções técnicas
                    com público-alvo, requisitos de agendamento, UX responsiva, stack e critérios WCAG AA.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-zinc-300">
                    Pronto para testar em tempo real sem criar conta:
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById('demonstracao')?.scrollIntoView({ behavior: 'smooth' })
                    }
                    className="dax-btn font-semibold text-[#06B6D4] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Abrir demonstração ↓
                  </button>
                </div>
              </motion.div>
            </DaxSpotlightCard>
          </motion.div>
        </div>
      </section>

      {/* 2. Apresentação da Plataforma + Showcase Interativo das 4 Ferramentas */}
      <section id="funcionalidades" className="py-20 border-t border-zinc-800/80">
        <div className="mx-auto max-w-[1200px] px-6 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <DaxReveal blur className="lg:col-span-5 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#06B6D4] mb-2">
                  DAX AI Engine
                </p>
                <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
                  Quatro ferramentas projetadas para eliminar prompts vagos
                </h2>
                <p className="mt-4 text-base text-zinc-300 leading-relaxed">
                  A maioria das respostas medianas de IA acontece por instruções incompletas. O
                  daxSites organiza contexto, restrições, público e critérios antes de você executar.
                </p>
              </div>
              <DaxSpotlightCard className="mt-8 rounded-xl border border-zinc-800 bg-[#161921] aspect-[4/3]">
                {!engineImgError ? (
                  <img
                    src="/src/assets/images/feature_ai_engine_1796393018920.jpg"
                    alt="Camadas técnicas do DAX AI Engine"
                    referrerPolicy="no-referrer"
                    onError={() => setEngineImgError(true)}
                    className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                  />
                ) : (
                  <div className="h-full w-full bg-[#161921] flex items-center justify-center">
                    <SlidersHorizontal className="h-12 w-12 text-[#06B6D4]" />
                  </div>
                )}
              </DaxSpotlightCard>
            </DaxReveal>

            <DaxReveal delay={0.08} className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-zinc-800 bg-[#161921] p-6">
              <div className="flex flex-wrap gap-2 pb-5 border-b border-zinc-800">
                {SHOWCASE_TOOLS.map((tool) => {
                  const isActive = activeShowcase === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => setActiveShowcase(tool.id)}
                      className={`relative rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'text-white'
                          : 'border border-zinc-700/80 bg-[#0D0F14] text-zinc-300 hover:border-zinc-500 hover:text-white'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="landing-showcase-tab"
                          transition={DAX_SPRING_SNAPPY}
                          className="absolute inset-0 rounded-lg bg-[#2563EB]"
                        />
                      )}
                      <span className="relative z-10">
                        {tool.code}. {tool.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeShowcase}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.22, ease: DAX_EASE }}
                  className="py-6 space-y-5 flex-1"
                >
                  <div>
                    <p className="font-mono text-xs text-[#06B6D4]">{currentShowcase.badge}</p>
                    <h3 className="font-display text-2xl font-bold text-white mt-1">
                      {currentShowcase.name}
                    </h3>
                    <p className="mt-2.5 text-sm text-zinc-300 leading-relaxed">
                      {currentShowcase.summary}
                    </p>
                  </div>

                  <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-2">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                      Exemplo de entrada
                    </p>
                    <p className="text-sm text-zinc-200 font-mono">{currentShowcase.sampleInput}</p>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-white mb-2.5">O que o motor entrega:</p>
                    <ul className="space-y-2 text-sm text-zinc-300">
                      {currentShowcase.sampleOutput.map((item, idx) => (
                        <motion.li
                          key={item}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ duration: 0.22, delay: idx * 0.05, ease: DAX_EASE }}
                          className="flex items-start gap-2.5"
                        >
                          <Check className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </motion.li>
                      ))}
                    </ul>
                  </div>
                </motion.div>
              </AnimatePresence>

              <div className="pt-4 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    handleDemoToolChange(currentShowcase.id);
                    document.getElementById('demonstracao')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="text-xs font-semibold text-[#06B6D4] hover:underline cursor-pointer"
                >
                  Testar {currentShowcase.name} na demonstração abaixo →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#242934] hover:border-[#2563EB] cursor-pointer whitespace-nowrap"
                >
                  Usar no painel completo
                </button>
              </div>
            </DaxReveal>
          </div>

          <DaxStaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <DaxStaggerItem variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={2} className="group h-full rounded-xl border border-zinc-800 bg-[#161921] p-5">
                <div>
                  <Wand2 className="h-5 w-5 text-[#06B6D4] mb-3 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-white">Melhorador de Prompts</h3>
                  <p className="mt-2 text-xs text-zinc-300 leading-relaxed">
                    9 seções estruturadas para converter pedidos curtos em especificações técnicas claras.
                  </p>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>
            <DaxStaggerItem variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={2} className="group h-full rounded-xl border border-zinc-800 bg-[#161921] p-5">
                <div>
                  <Sliders className="h-5 w-5 text-[#06B6D4] mb-3 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-white">Melhorador de Respostas</h3>
                  <p className="mt-2 text-xs text-zinc-300 leading-relaxed">
                    7 modos de refino com preservação fiel dos dados originais sem invenção de números.
                  </p>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>
            <DaxStaggerItem variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={2} className="group h-full rounded-xl border border-zinc-800 bg-[#161921] p-5">
                <div>
                  <BarChart3 className="h-5 w-5 text-[#06B6D4] mb-3 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-white">Prompt Master</h3>
                  <p className="mt-2 text-xs text-zinc-300 leading-relaxed">
                    10 especialidades ({PROMPT_MASTER_CATEGORIES.slice(0, 3).join(', ')}, etc.) com
                    variáveis preenchíveis.
                  </p>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>
            <DaxStaggerItem variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={2} className="group h-full rounded-xl border border-zinc-800 bg-[#161921] p-5">
                <div>
                  <FileSearch className="h-5 w-5 text-[#06B6D4] mb-3 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-white">Analisador de Prompts</h3>
                  <p className="mt-2 text-xs text-zinc-300 leading-relaxed">
                    Diagnóstico de lacunas, clareza e nota 0–100 com versão reescrita pronta para uso.
                  </p>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>
          </DaxStaggerGrid>
        </div>
      </section>

      {/* 3. Demonstração Interativa Real */}
      <section id="demonstracao" className="py-20 border-t border-zinc-800/80 bg-[#111318]">
        <div className="mx-auto max-w-[1200px] px-6">
          <DaxReveal blur className="max-w-2xl mb-10">
            <p className="text-xs font-medium tracking-wide text-[#06B6D4] mb-2">
              Demonstração Interativa
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
              Teste o DAX AI Engine agora
            </h2>
            <p className="mt-3 text-base text-zinc-300">
              Escolha a ferramenta, defina público ou tom opcionais e acompanhe o processamento
              real em Markdown estruturado com exportação instantânea.
            </p>
          </DaxReveal>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <form
              onSubmit={runLiveDemo}
              className="lg:col-span-5 rounded-xl border border-zinc-800 bg-[#161921] p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="demo-tool" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Ferramenta
                  </label>
                  <select
                    id="demo-tool"
                    value={demoTool}
                    onChange={(e) => handleDemoToolChange(e.target.value as ToolId)}
                    className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="prompt_enhancer">Melhorador de Prompts</option>
                    <option value="prompt_master">Prompt Master</option>
                    <option value="prompt_analyzer">Analisador de Prompts (Nota 0–100)</option>
                    <option value="response_enhancer">Melhorador de Respostas</option>
                  </select>
                </div>

                {demoTool === 'prompt_master' && (
                  <div>
                    <label htmlFor="demo-category" className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Especialidade do Prompt Master
                    </label>
                    <select
                      id="demo-category"
                      value={demoCategory}
                      onChange={(e) => setDemoCategory(e.target.value)}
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

                {demoTool === 'response_enhancer' && (
                  <div>
                    <label htmlFor="demo-mode" className="block text-xs font-medium text-zinc-300 mb-1.5">
                      Objetivo de melhoria
                    </label>
                    <select
                      id="demo-mode"
                      value={demoCategory}
                      onChange={(e) => setDemoCategory(e.target.value)}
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="demo-audience" className="block text-xs font-medium text-zinc-300 mb-1">
                      Público-alvo (opcional)
                    </label>
                    <input
                      id="demo-audience"
                      type="text"
                      value={demoAudience}
                      onChange={(e) => setDemoAudience(e.target.value)}
                      placeholder="Ex: Empresas B2B"
                      className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="demo-tone" className="block text-xs font-medium text-zinc-300 mb-1">
                      Tom de voz (opcional)
                    </label>
                    <input
                      id="demo-tone"
                      type="text"
                      value={demoTone}
                      onChange={(e) => setDemoTone(e.target.value)}
                      placeholder="Ex: Técnico direto"
                      className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="demo-platform" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    IA / Plataforma de destino
                  </label>
                  <select
                    id="demo-platform"
                    value={demoPlatform}
                    onChange={(e) => setDemoPlatform(e.target.value as TargetAiPlatform)}
                    className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2 text-xs text-white focus:border-[#2563EB] focus:outline-none"
                  >
                    {TARGET_AI_PLATFORMS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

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
                      const active = demoDetail === lvl.id;
                      return (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => setDemoDetail(lvl.id)}
                          className={`relative rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            active ? 'text-white' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId={`demo-detail-${demoId}`}
                              transition={DAX_SPRING_SNAPPY}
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
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="demo-input" className="text-xs font-medium text-zinc-300">
                      Seu pedido ou prompt
                    </label>
                    <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                      {demoInput.length}/1600
                    </span>
                  </div>
                  <textarea
                    id="demo-input"
                    rows={5}
                    maxLength={1600}
                    value={demoInput}
                    onChange={(e) => setDemoInput(e.target.value)}
                    placeholder="Ex: Crie um site para uma academia."
                    className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                  />
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {DEMO_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          handleDemoToolChange(preset.tool);
                          setDemoInput(preset.text);
                        }}
                        className="rounded-md border border-zinc-700/80 bg-[#0D0F14] px-2.5 py-1 text-xs text-zinc-300 hover:border-[#06B6D4] hover:text-white cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {demoSensitivity.hasSensitiveData && (
                  <div className="rounded-lg border border-amber-500/45 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-100 space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold">
                          Possível dado pessoal ou credencial detectada ({demoSensitivity.findings.map((f) => f.label).join(', ')})
                        </p>
                        <p className="text-[11px] text-amber-200/85 mt-0.5">
                          Recomendamos mascarar antes de processar via IA na demonstração pública.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDemoInput(demoSensitivity.maskedText)}
                      className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/25 cursor-pointer"
                    >
                      Mascarar dados sensíveis
                    </button>
                  </div>
                )}

                {demoError && (
                  <div className="rounded-lg border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200 flex items-center justify-between gap-3">
                    <span>{demoError}</span>
                    <button
                      type="button"
                      onClick={() => executeDemo()}
                      className="inline-flex items-center gap-1 font-semibold text-white underline shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" /> Tentar novamente
                    </button>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={demoLoading || demoInput.trim().length < 5}
                  className="dax-btn dax-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
                >
                  {demoLoading && <DaxSpinner className="h-4 w-4" />}
                  {demoLoading ? 'Processando no DAX AI Engine...' : 'Processar com DAX AI'}
                </button>
                <p className="text-[11px] text-zinc-400 text-center">
                  Evite incluir CPFs, senhas ou chaves reais · Processamento seguro via DAX AI Engine.
                </p>
              </div>
            </form>

            <div className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-800">
                <div>
                  <span className="text-sm font-semibold text-white">Resultado do DAX AI Engine</span>
                  {resolvedDemoOutput && (
                    <p className="text-[11px] font-mono text-zinc-400 mt-0.5 tabular-nums">
                      {resolvedDemoOutput.length} caracteres · {wordCount} palavras
                      {demoModelUsed ? ` · ${demoModelUsed}` : ''}
                    </p>
                  )}
                </div>

                {resolvedDemoOutput && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-zinc-800 bg-[#0D0F14] p-0.5 text-xs">
                      {(['formatted', 'raw'] as const).map((modeOpt) => {
                        const active = demoViewMode === modeOpt;
                        return (
                          <button
                            key={modeOpt}
                            type="button"
                            onClick={() => setDemoViewMode(modeOpt)}
                            className={`relative inline-flex items-center gap-1 rounded px-2.5 py-1 cursor-pointer transition-colors ${
                              active ? 'text-white' : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {active && (
                              <motion.span
                                layoutId={`demo-view-${demoId}`}
                                transition={DAX_SPRING_SNAPPY}
                                className="absolute inset-0 rounded bg-[#2563EB]"
                              />
                            )}
                            <span className="relative z-10 inline-flex items-center gap-1">
                              {modeOpt === 'formatted' ? (
                                <>
                                  <Eye className="h-3 w-3" /> Formatado
                                </>
                              ) : (
                                <>
                                  <FileCode2 className="h-3 w-3" /> Texto
                                </>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      disabled={demoLoading}
                      onClick={() => executeDemo()}
                      title="Gerar outra variação"
                      className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] cursor-pointer disabled:opacity-40"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${demoLoading ? 'animate-spin' : ''}`} /> Regenerar
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadMarkdownFile('daxsites-demo', resolvedDemoOutput)}
                      className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#242934] hover:border-zinc-500 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> .md
                    </button>
                    <button
                      type="button"
                      onClick={copyDemoResult}
                      className="dax-btn inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#1B1F28] px-3 py-1.5 text-xs font-medium text-[#06B6D4] hover:bg-[#242934] hover:border-zinc-500 hover:text-white cursor-pointer"
                    >
                      {demoCopied ? (
                        <motion.span
                          key="demo-copied"
                          initial={{ scale: 0.85, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={DAX_SPRING_SNAPPY}
                          className="inline-flex items-center gap-1.5"
                        >
                          <Check className="h-3.5 w-3.5" /> Copiado
                        </motion.span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5">
                          <Copy className="h-3.5 w-3.5" /> Copiar
                        </span>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {detectedVariables.length > 0 && (
                <div className="mt-4 rounded-lg border border-[#06B6D4]/30 bg-[#0D0F14] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-semibold text-[#06B6D4]">
                    Variáveis detectadas ({detectedVariables.length}) — preencha para personalizar ao vivo:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {detectedVariables.slice(0, 6).map((variable) => (
                      <input
                        key={variable}
                        type="text"
                        value={demoVarValues[variable] || ''}
                        onChange={(e) =>
                          setDemoVarValues((prev) => ({ ...prev, [variable]: e.target.value }))
                        }
                        placeholder={variable}
                        aria-label={`Preencher variável ${variable}`}
                        className="rounded border border-zinc-700 bg-[#161921] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500"
                      />
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4 flex-1 min-h-[280px] max-h-[420px] overflow-y-auto dax-scroll pr-1">
                <AnimatePresence mode="wait">
                  {demoLoading ? (
                    <DaxProcessingState
                      key="demo-loading"
                      label="Processando demonstração no DAX AI Engine..."
                      sublabel="Analisando entrada e montando estrutura em Markdown."
                    />
                  ) : resolvedDemoOutput ? (
                    <motion.div
                      key={`demo-result-${demoViewMode}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.24, ease: DAX_EASE }}
                    >
                      {demoViewMode === 'formatted' ? (
                        <MarkdownRenderer content={resolvedDemoOutput} />
                      ) : (
                        <pre className="whitespace-pre-wrap font-mono text-xs text-zinc-200 leading-relaxed">
                          {resolvedDemoOutput}
                        </pre>
                      )}
                    </motion.div>
                  ) : (
                    <div
                      key="demo-empty"
                      className="h-full flex flex-col justify-center text-sm text-zinc-400"
                    >
                      <p>
                        Clique em <strong className="text-zinc-200">Processar com DAX AI</strong> para
                        gerar uma estrutura completa a partir do seu pedido em tempo real.
                      </p>
                    </div>
                  )}
                </AnimatePresence>
              </div>

              {resolvedDemoOutput && (
                <div className="mt-4 pt-3 border-t border-zinc-800 flex items-center justify-between gap-3 text-xs">
                  <span className="text-zinc-400">
                    Quer editar, refinar com 1 clique e salvar em projetos?
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="font-semibold text-[#06B6D4] hover:underline cursor-pointer shrink-0"
                  >
                    Criar conta gratuita →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Como Funciona */}
      <section id="como-funciona" className="py-20 border-t border-zinc-800/80">
        <div className="mx-auto max-w-[1200px] px-6">
          <DaxReveal blur className="max-w-2xl mb-12">
            <p className="text-xs font-medium tracking-wide text-[#06B6D4] mb-2">
              Fluxo de Trabalho
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
              Como funciona na prática
            </h2>
          </DaxReveal>

          <DaxStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <DaxStaggerItem variant="slideLeft" className="pt-5 border-t border-zinc-700 hover:border-[#06B6D4]/80 transition-colors">
              <p className="font-mono text-xs text-[#06B6D4]">Passo 01</p>
              <h3 className="mt-2 font-display text-lg font-bold text-white">
                Descreva seu pedido ou cole sua resposta
              </h3>
              <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                Comece com uma frase simples, uma ideia de produto ou uma resposta que precisa ficar
                mais clara e profissional.
              </p>
            </DaxStaggerItem>
            <DaxStaggerItem variant="slideLeft" className="pt-5 border-t border-zinc-700 hover:border-[#06B6D4]/80 transition-colors">
              <p className="font-mono text-xs text-[#06B6D4]">Passo 02</p>
              <h3 className="mt-2 font-display text-lg font-bold text-white">
                Escolha a ferramenta, contexto e profundidade
              </h3>
              <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                Selecione o motor ideal no DAX AI, defina público e tom opcionais e ajuste entre
                Conciso, Equilibrado ou Exaustivo.
              </p>
            </DaxStaggerItem>
            <DaxStaggerItem variant="slideLeft" className="pt-5 border-t border-zinc-700 hover:border-[#06B6D4]/80 transition-colors">
              <p className="font-mono text-xs text-[#06B6D4]">Passo 03</p>
              <h3 className="mt-2 font-display text-lg font-bold text-white">
                Preencha variáveis, refine e salve em projetos
              </h3>
              <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                Substitua placeholders ao vivo, aplique refinamentos em 1 clique, exporte em
                Markdown (.md) ou organize no histórico com tags.
              </p>
            </DaxStaggerItem>
          </DaxStaggerGrid>
        </div>
      </section>

      {/* 5. Benefícios Práticos Reais */}
      <section className="py-16 border-t border-zinc-800/80 bg-[#111318]">
        <div className="mx-auto max-w-[1200px] px-6">
          <DaxReveal blur className="max-w-2xl mb-10">
            <p className="text-xs font-medium tracking-wide text-[#06B6D4] mb-2">
              Produtividade Aplicada
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Por que estruturar prompts no daxSites
            </h2>
          </DaxReveal>
          <DaxStaggerGrid className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <DaxStaggerItem variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={2} className="group h-full rounded-xl border border-zinc-800 bg-[#161921] p-6">
                <div>
                  <FolderCheck className="h-5 w-5 text-[#06B6D4] mb-3 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-white">Menos retrabalho manual</h3>
                  <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                    Em vez de enviar 5 correções seguidas para a IA, entregue requisitos, público e
                    critérios de qualidade logo no primeiro envio.
                  </p>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>
            <DaxStaggerItem variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={2} className="group h-full rounded-xl border border-zinc-800 bg-[#161921] p-6">
                <div>
                  <FileSearch className="h-5 w-5 text-[#06B6D4] mb-3 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-white">Diagnóstico antes de rodar</h3>
                  <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                    O Analisador identifica informações ausentes e ambiguidades com nota 0–100 e gera
                    uma versão corrigida antes de gastar tempo com saídas fracas.
                  </p>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>
            <DaxStaggerItem variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={2} className="group h-full rounded-xl border border-zinc-800 bg-[#161921] p-6">
                <div>
                  <Layers className="h-5 w-5 text-[#06B6D4] mb-3 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
                  <h3 className="font-display text-base font-bold text-white">Acervo organizado na nuvem</h3>
                  <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                    Salve versões editadas por projeto e tags, favorite prompts recorrentes, filtre o
                    histórico e reutilize templates validados da Biblioteca.
                  </p>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>
          </DaxStaggerGrid>
        </div>
      </section>

      {/* 6. Comparação de Resultados */}
      <section className="py-20 border-t border-zinc-800/80">
        <div className="mx-auto max-w-[1200px] px-6">
          <DaxReveal blur className="max-w-2xl mb-10">
            <p className="text-xs font-medium tracking-wide text-[#06B6D4] mb-2">
              Comparação de Resultados
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
              O impacto de estruturar a instrução antes de gerar
            </h2>
          </DaxReveal>

          <DaxStaggerGrid className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            <DaxStaggerItem variant="slideLeft">
              <DaxSpotlightCard className="h-full rounded-xl border border-zinc-800 bg-[#161921] p-7">
                <div>
                  <p className="text-xs font-semibold text-zinc-400">Pedido comum sem estrutura</p>
                  <p className="mt-4 font-mono text-sm text-zinc-300 bg-[#0D0F14] rounded-lg p-4 border border-zinc-800">
                    “Crie um site para uma academia.”
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-zinc-400">
                    <li>Sem definição de público-alvo ou posicionamento</li>
                    <li>Sem lista de funcionalidades (planos, agendamento, matrículas)</li>
                    <li>Sem critérios de responsividade, acessibilidade ou conversão</li>
                    <li>Gera layouts genéricos que exigem dezenas de correções manuais</li>
                  </ul>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>

            <DaxStaggerItem variant="scale">
              <DaxSpotlightCard tilt maxTiltDeg={1.8} className="h-full rounded-xl border border-[#2563EB]/60 bg-gradient-to-b from-[#0E1C38] to-[#13161E] p-7">
                <div>
                  <p className="text-xs font-semibold text-[#06B6D4]">
                    Especificação gerada pelo DAX AI Engine
                  </p>
                  <div className="mt-4 font-mono text-xs text-zinc-200 bg-[#0D0F14] rounded-lg p-4 border border-zinc-700/75 space-y-1.5 leading-relaxed">
                    <p>
                      <strong className="text-white">Contexto:</strong> Academia urbana focada em treino
                      funcional e musculação guiada.
                    </p>
                    <p>
                      <strong className="text-white">Objetivo:</strong> Converter visitantes locais em
                      aulas experimentais agendadas.
                    </p>
                    <p>
                      <strong className="text-white">Funcionalidades:</strong> Grade de horários,
                      simulador de planos, formulário validado e mapa da unidade.
                    </p>
                    <p>
                      <strong className="text-white">Critérios de Qualidade:</strong> WCAG AA, mobile
                      first, carregamento rápido e CTAs objetivos.
                    </p>
                  </div>
                  <ul className="mt-5 space-y-2.5 text-sm text-zinc-200">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-[#06B6D4] shrink-0" />
                      <span>9 seções estruturadas prontas para execução imediata</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-[#06B6D4] shrink-0" />
                      <span>Editável, exportável em .md e reutilizável em projetos</span>
                    </li>
                  </ul>
                </div>
              </DaxSpotlightCard>
            </DaxStaggerItem>
          </DaxStaggerGrid>
        </div>
      </section>

      {/* 6.5 Creator Sites — Exclusivo do Plano Studio */}
      <section id="creator-sites" className="py-20 border-t border-zinc-800/80 bg-[#111318]">
        <div className="mx-auto max-w-[1200px] px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <DaxReveal blur className="lg:col-span-5 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#06B6D4]">
              Exclusivo do Plano Studio · Creator Sites
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
              Crie sites completos e responsivos direto por IA
            </h2>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
              No <strong className="text-white">Creator Sites</strong>, você descreve o negócio,
              a estrutura ou o estilo visual em linguagem natural e recebe um projeto web multi-página
              com <code className="font-mono text-xs text-[#06B6D4]">index.html</code>,{' '}
              <code className="font-mono text-xs text-[#06B6D4]">styles.css</code> e{' '}
              <code className="font-mono text-xs text-[#06B6D4]">app.js</code> prontos para prévia e exportação.
            </p>

            <ul className="space-y-2.5 text-sm text-zinc-200">
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                <span>Preview interativo Desktop, Tablet e Mobile com sandbox isolado</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                <span>Edição iterativa via comandos de IA + editor multi-arquivo + histórico</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                <span>Publicação instantânea em link próprio ou download completo em .zip</span>
              </li>
            </ul>

            <div className="pt-2 flex flex-wrap gap-3">
              <DaxMagneticButton
                type="button"
                onClick={() => onNavigate('studio')}
                className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                Conhecer Creator Sites no Studio
                <ArrowRight className="h-4 w-4" />
              </DaxMagneticButton>
              <button
                type="button"
                onClick={() => onSelectPlan('studio', 'monthly')}
                className="dax-btn rounded-lg border border-zinc-700/85 bg-[#1B1F28] px-5 py-3 text-sm font-semibold text-zinc-200 hover:bg-[#242934] hover:border-[#06B6D4] hover:text-white cursor-pointer"
              >
                Assinar Studio
              </button>
            </div>
          </DaxReveal>

          <DaxReveal delay={0.08} className="lg:col-span-7">
            <DaxSpotlightCard
              tilt
              maxTiltDeg={1.5}
              className="rounded-xl border border-zinc-800 bg-[#161921] overflow-hidden"
            >
              <div className="border-b border-zinc-800 px-4 py-3 flex items-center justify-between gap-3 bg-[#0D0F14]">
                <div className="flex items-center gap-2 text-xs font-mono text-zinc-300">
                  <Globe className="h-4 w-4 text-[#06B6D4]" />
                  <span>Creator Sites Studio · preview-sandbox</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
                  <span>Desktop</span>
                  <span>·</span>
                  <span className="text-[#06B6D4]">Export .zip</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 min-h-[290px]">
                <div className="sm:col-span-4 border-b sm:border-b-0 sm:border-r border-zinc-800 p-4 space-y-2 bg-[#111318]">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Arquivos do Projeto
                  </p>
                  {['index.html', 'recursos.html', 'contato.html', 'styles.css', 'app.js'].map(
                    (fileName, idx) => (
                      <div
                        key={fileName}
                        className={`flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-mono ${
                          idx === 0
                            ? 'bg-[#2563EB]/20 border border-[#2563EB]/40 text-white'
                            : 'text-zinc-400'
                        }`}
                      >
                        <Code2 className="h-3.5 w-3.5 text-[#06B6D4]" />
                        <span>{fileName}</span>
                      </div>
                    )
                  )}
                </div>

                <div className="sm:col-span-8 p-5 flex flex-col justify-between bg-[#161921] space-y-4">
                  <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                      <span>COMMAND PROMPT</span>
                      <span className="text-emerald-400">HTML5 + CSS3 + JS</span>
                    </div>
                    <p className="text-xs text-zinc-200 leading-relaxed">
                      “Adicione uma seção de planos recorrentes com alternância mensal/anual e
                      página de contato validada.”
                    </p>
                  </div>

                  <div className="rounded-lg border border-zinc-700/80 bg-gradient-to-br from-[#1C2029] to-[#111318] p-4 space-y-2">
                    <p className="text-xs font-semibold text-white">
                      Site gerado em segundos com histórico de versões
                    </p>
                    <p className="text-xs text-zinc-300 leading-relaxed">
                      Cada alteração salva um snapshot restaurável em 1 clique e compila um arquivo
                      <strong className="text-white"> .zip</strong> pronto para hospedar na Vercel,
                      Netlify ou seu servidor.
                    </p>
                  </div>
                </div>
              </div>
            </DaxSpotlightCard>
          </DaxReveal>
        </div>
      </section>

      {/* 7. Planos e Assinaturas */}
      <PricingSection
        onSelectPlan={onSelectPlan}
        onOpenProPage={() => onNavigate('pro')}
        onOpenPlanPage={(slug) => onNavigate(slug)}
      />

      {/* 8. Transparência de Engenharia */}
      <section className="py-16 border-t border-zinc-800/80">
        <DaxReveal className="mx-auto max-w-[1200px] px-6">
          <DaxSpotlightCard className="rounded-xl border border-zinc-800 bg-[#161921] p-8 md:p-10">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#06B6D4] mb-2">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Compromisso de transparência</span>
                </div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Segurança de dados, cobrança auditável e métricas reais
                </h2>
                <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                  O daxSites não publica depoimentos fabricados ou contadores fictícios. Todos os
                  limites do seu painel são calculados diretamente sobre os registros do PostgreSQL e
                  assinaturas confirmadas via webhook Pix ou Stripe.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-5 py-3 text-sm font-semibold text-white hover:bg-[#242934] hover:border-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Criar conta gratuita
              </button>
            </div>
          </DaxSpotlightCard>
        </DaxReveal>
      </section>

      {/* 9. FAQ */}
      <section id="faq" className="py-20 border-t border-zinc-800/80 bg-[#111318]">
        <div className="mx-auto max-w-[900px] px-6">
          <DaxReveal blur className="mb-10">
            <p className="text-xs font-medium tracking-wide text-[#06B6D4] mb-2">
              Perguntas Frequentes
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Dúvidas sobre o daxSites
            </h2>
          </DaxReveal>

          <div className="divide-y divide-zinc-800 border-y border-zinc-800">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left text-base font-semibold text-white hover:text-[#06B6D4] transition-colors cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#06B6D4]' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease: DAX_EASE }}
                        className="overflow-hidden"
                      >
                        <p className="pb-5 text-sm text-zinc-300 leading-relaxed">{item.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 10. Suporte & Atendimento Oficial */}
      <section id="suporte" className="py-20 border-t border-zinc-800/80">
        <div className="mx-auto max-w-[1200px] px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <DaxReveal blur className="lg:col-span-5 space-y-5">
            <p className="text-xs font-medium tracking-wide text-[#06B6D4]">
              Atendimento e Suporte
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              Fale com a equipe daxSites
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Dúvidas sobre planos, faturamento via Pix, contratação anual ou recursos do DAX AI
              Engine? Abra um chamado direto por aqui — sua solicitação fica registrada no nosso
              sistema de atendimento.
            </p>

            <div className="space-y-3 pt-2">
              {siteConfig?.supportEmail && (
                <div className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-4 flex items-center gap-3">
                  <Mail className="h-4 w-4 text-[#06B6D4] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-400">E-mail de suporte</p>
                    <p className="text-sm font-medium text-white truncate">
                      {siteConfig.supportEmail}
                    </p>
                  </div>
                </div>
              )}

              {siteConfig?.instagramUrl && (
                <a
                  href={siteConfig.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-4 flex items-center justify-between gap-3 hover:border-[#06B6D4] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Instagram className="h-4 w-4 text-[#06B6D4] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-400">Instagram Oficial</p>
                      <p className="text-sm font-medium text-white truncate">
                        {siteConfig.instagramUrl}
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="h-4 w-4 text-zinc-400 shrink-0" />
                </a>
              )}

              <div className="dax-card rounded-xl border border-zinc-800 bg-[#161921] p-4 flex items-center gap-3">
                <MessageSquare className="h-4 w-4 text-[#06B6D4] shrink-0" />
                <div>
                  <p className="text-xs text-zinc-400">Painel do Assinante</p>
                  <p className="text-xs text-zinc-200 mt-0.5">
                    Usuários logados acompanham respostas em tempo real pela aba{' '}
                    <strong className="text-white">Suporte</strong>.
                  </p>
                </div>
              </div>
            </div>
          </DaxReveal>

          <form
            onSubmit={handlePublicSupportSubmit}
            className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 sm:p-7 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-white">
              Enviar mensagem para o suporte
            </h3>

            {supportFeedback && (
              <div
                className={`rounded-lg border px-4 py-3 text-xs ${
                  supportFeedback.type === 'success'
                    ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                    : 'border-red-500/40 bg-red-950/30 text-red-200'
                }`}
              >
                {supportFeedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="support-name" className="block text-xs text-zinc-300 mb-1.5">
                  Seu nome
                </label>
                <input
                  id="support-name"
                  type="text"
                  required
                  value={supportName}
                  onChange={(e) => setSupportName(e.target.value)}
                  placeholder="Nome completo"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="support-email" className="block text-xs text-zinc-300 mb-1.5">
                  Seu e-mail
                </label>
                <input
                  id="support-email"
                  type="email"
                  required
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="voce@empresa.com.br"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="support-category" className="block text-xs text-zinc-300 mb-1.5">
                  Assunto / Área
                </label>
                <select
                  id="support-category"
                  value={supportCategory}
                  onChange={(e) => setSupportCategory(e.target.value)}
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3 py-2.5 text-sm text-white focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="duvida">Dúvida geral</option>
                  <option value="pagamento">Pix / Assinatura</option>
                  <option value="tecnico">Suporte técnico</option>
                  <option value="comercial">Plano empresarial</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="support-subject" className="block text-xs text-zinc-300 mb-1.5">
                  Título da solicitação
                </label>
                <input
                  id="support-subject"
                  type="text"
                  required
                  value={supportSubject}
                  onChange={(e) => setSupportSubject(e.target.value)}
                  placeholder="Ex: Dúvida sobre plano Pro anual via Pix"
                  className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="support-message" className="block text-xs text-zinc-300 mb-1.5">
                Mensagem
              </label>
              <textarea
                id="support-message"
                rows={4}
                required
                minLength={8}
                value={supportMessage}
                onChange={(e) => setSupportMessage(e.target.value)}
                placeholder="Descreva sua dúvida ou solicitação com detalhes..."
                className="w-full rounded-lg border border-zinc-700 bg-[#0D0F14] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={supportSending}
              className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 cursor-pointer"
            >
              {supportSending ? <DaxSpinner className="h-4 w-4" /> : <Send className="h-4 w-4" />}
              {supportSending ? 'Enviando...' : 'Enviar para atendimento'}
            </button>
          </form>
        </div>
      </section>

      {/* 11. Chamada final */}
      <section className="py-20 border-t border-zinc-800/80 bg-[#111318]">
        <DaxReveal blur className="mx-auto max-w-[1200px] px-6 text-center">
          <h2 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white max-w-2xl mx-auto">
            Comece hoje a transformar ideias simples em prompts de nível profissional
          </h2>
          <p className="mt-4 text-base text-zinc-300 max-w-xl mx-auto">
            Crie sua conta gratuita no plano Starter em segundos ou escolha um plano Pro para
            desbloquear o conjunto completo do DAX AI Engine.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <DaxMagneticButton
              type="button"
              onClick={() => onNavigate('register')}
              className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              Começar agora gratuitamente
            </DaxMagneticButton>
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-6 py-3.5 text-sm font-semibold text-zinc-200 hover:bg-[#242934] hover:text-white hover:border-zinc-500 cursor-pointer"
            >
              Já tenho conta
            </button>
          </div>
        </DaxReveal>
      </section>

      {/* 12. Rodapé institucional multi-coluna */}
      <footer className="border-t border-zinc-800 bg-[#07080B] py-14">
        <div className="mx-auto max-w-[1200px] px-6 space-y-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-2">
              <p className="font-display text-lg font-bold text-white">daxSites</p>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Transforme suas ideias em resultados extraordinários com o DAX AI Engine.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-3">
                Plataforma
              </p>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('landing', 'funcionalidades')}
                    className="hover:text-white cursor-pointer"
                  >
                    Funcionalidades
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('landing', 'demonstracao')}
                    className="hover:text-white cursor-pointer"
                  >
                    Demonstração ao vivo
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('starter')}
                    className="hover:text-white cursor-pointer"
                  >
                    Plano Starter
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('pro')}
                    className="text-[#06B6D4] hover:text-white cursor-pointer"
                  >
                    DAXSites PRO
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('studio')}
                    className="hover:text-white cursor-pointer"
                  >
                    Plano Studio
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('academy')}
                    className="hover:text-white cursor-pointer"
                  >
                    PRO Academy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('pricing')}
                    className="hover:text-white cursor-pointer"
                  >
                    Planos e Assinaturas
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-3">
                Atendimento & Pagamentos
              </p>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('landing', 'suporte')}
                    className="hover:text-white cursor-pointer"
                  >
                    Abrir chamado de suporte
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigate('landing', 'faq')}
                    className="hover:text-white cursor-pointer"
                  >
                    Perguntas frequentes
                  </button>
                </li>
                <li>
                  <a
                    href={siteConfig?.instagramUrl || OFFICIAL_INSTAGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#06B6D4] hover:underline"
                  >
                    <Instagram className="h-3.5 w-3.5" />
                    Instagram {OFFICIAL_INSTAGRAM_HANDLE}
                  </a>
                </li>
                <li>
                  <a
                    href={OFFICIAL_SITE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white"
                  >
                    <Globe className="h-3.5 w-3.5 text-[#06B6D4]" />
                    daxsites.ai.studio
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-3">
                Institucional & LGPD
              </p>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('privacidade')}
                    className="hover:text-white cursor-pointer"
                  >
                    Política de Privacidade (LGPD)
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('termos')}
                    className="hover:text-white cursor-pointer"
                  >
                    Termos de Uso
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('cookies')}
                    className="hover:text-white cursor-pointer"
                  >
                    Política de Cookies
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('pagamentos')}
                    className="hover:text-white cursor-pointer"
                  >
                    Pagamentos, Cancelamento e CDC
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('uso_aceitavel')}
                    className="hover:text-white cursor-pointer"
                  >
                    Política de Uso Aceitável
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openLegal('fornecedor')}
                    className="hover:text-white cursor-pointer"
                  >
                    Identificação do Fornecedor
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={openCookies}
                    className="text-[#06B6D4] hover:underline cursor-pointer"
                  >
                    Preferências de Cookies
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setSupportModalOpen(true)}
                    className="hover:text-white cursor-pointer"
                  >
                    Central de Atendimento
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-zinc-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-500">
            <p>
              © {new Date().getFullYear()} daxSites · {OFFICIAL_SITE_URL}
            </p>
            <p>Pagamentos via Pix (Banco Central) e Stripe · Isolamento PostgreSQL por conta</p>
          </div>
        </div>
      </footer>

      {/* Modal informativo de Suporte e Atendimento */}
      <DaxModalShell
        open={supportModalOpen}
        onClose={() => setSupportModalOpen(false)}
        ariaLabelledBy="legal-modal-title"
        maxWidthClass="max-w-lg"
      >
        <div className="p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
            <h3 id="legal-modal-title" className="font-display text-lg font-bold text-white">
              Suporte e Atendimento
            </h3>
            <button
              type="button"
              aria-label="Fechar janela"
              onClick={() => setSupportModalOpen(false)}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 text-sm text-zinc-300 leading-relaxed">
            <p>
              Para dúvidas sobre planos, faturamento Pix ou configuração corporativa, utilize o
              formulário na seção <strong>Atendimento e Suporte</strong> ou acesse a aba{' '}
              <strong>Suporte</strong> dentro do seu painel daxSites.
            </p>
            {siteConfig?.supportEmail && (
              <p>
                E-mail direto: <strong className="text-white">{siteConfig.supportEmail}</strong>
              </p>
            )}
            {siteConfig?.instagramUrl && (
              <p>
                Instagram oficial:{' '}
                <a
                  href={siteConfig.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#06B6D4] underline"
                >
                  {siteConfig.instagramUrl}
                </a>
              </p>
            )}
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setSupportModalOpen(false);
                document.getElementById('suporte')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="dax-btn rounded-lg border border-zinc-700 bg-[#1B1F28] px-4 py-2 text-xs font-semibold text-white hover:bg-[#242934] hover:border-[#2563EB] cursor-pointer"
            >
              Ir para formulário
            </button>
            <button
              type="button"
              onClick={() => setSupportModalOpen(false)}
              className="dax-btn dax-btn-primary rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </DaxModalShell>
    </main>
  );
}
