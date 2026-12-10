import React, { useEffect, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, PlayCircle, Sparkles } from 'lucide-react';
import { ToolId } from '../types/api';
import { trackFunnelEvent } from '../utils/funnel';
import { DaxReveal, DaxSpotlightCard } from './motion/MotionPrimitives';

export interface AcademyLesson {
  id: string;
  title: string;
  tier: 'starter' | 'pro';
  readTime: string;
  summary: string;
  checklist: string[];
  examplePrompt: string;
  recommendedTool: ToolId;
}

const ACADEMY_LESSONS: AcademyLesson[] = [
  {
    id: 'prompt-engineering-basics',
    title: 'Como escrever prompts profissionais',
    tier: 'starter',
    readTime: '3 min',
    summary:
      'Substitua pedidos genéricos por estrutura clara de 4 pilares: Papel, Objetivo, Público-alvo e Restrições de saída.',
    checklist: [
      'Defina explicitamente quem a IA deve simular (ex: Arquiteto, Copywriter).',
      'Informe o público final e o formato de entrega (Markdown, checklist, JSON).',
      'Inclua limites do que NÃO deve ser inventado ou incluído.',
    ],
    examplePrompt:
      'Atue como Especialista de Produto B2B. Crie a estrutura de onboarding para um SaaS financeiro voltado a PMEs, em formato de 5 etapas práticas, sem termos técnicos complexos.',
    recommendedTool: 'prompt_enhancer',
  },
  {
    id: 'context-and-constraints',
    title: 'Como estruturar contexto e restrições',
    tier: 'starter',
    readTime: '3 min',
    summary:
      'Contexto reduz alucinações. Restrições guiam o formato e evitam textos longos demais ou vagos.',
    checklist: [
      'Separe fatos do cenário atual das metas desejadas.',
      'Use o campo Contexto Avançado no workspace para fixar tom e público.',
      'Especifique critérios de aceitação verificáveis.',
    ],
    examplePrompt:
      'Cenário: clínica odontológica com atendimento local. Objetivo: aumentar agendamentos via WhatsApp. Restrição: mensagens curtas de até 3 linhas, tom acolhedor e sem promessas médicas.',
    recommendedTool: 'prompt_enhancer',
  },
  {
    id: 'improve-weak-responses',
    title: 'Como melhorar respostas fracas da IA',
    tier: 'starter',
    readTime: '2 min',
    summary:
      'Quando uma IA entrega um texto raso, use o Melhorador de Respostas para reorganizar e aprofundar sem inventar números.',
    checklist: [
      'Cole a resposta original preservando dados reais.',
      'Selecione o modo adequado: Mais Clareza, Precisão Técnica ou Organização.',
      'Compare Conciso vs Equilibrado conforme o canal final.',
    ],
    examplePrompt:
      'Nossa plataforma ajuda equipes a economizar tempo organizando tarefas em quadros e automações simples.',
    recommendedTool: 'response_enhancer',
  },
  {
    id: 'prompt-master-areas',
    title: 'Como aproveitar o Prompt Master nas 10 áreas',
    tier: 'pro',
    readTime: '4 min',
    summary:
      'Use o Prompt Master para gerar blueprints especializados com placeholders reutilizáveis ([VARIÁVEL]) em segundos.',
    checklist: [
      'Escolha a área técnica correta antes de enviar (Programação, Sites, Marketing, etc.).',
      'Preencha os campos de variáveis detectadas logo após a geração.',
      'Salve como projeto para reutilizar com sua equipe.',
    ],
    examplePrompt:
      'Crie uma especificação completa de sistema de agendamento online para [EMPRESA / NICHO] com controle de horários e confirmação automática.',
    recommendedTool: 'prompt_master',
  },
  {
    id: 'analyzer-pro-score',
    title: 'Como interpretar a nota 0–100 e o Pro Prompt Score',
    tier: 'pro',
    readTime: '3 min',
    summary:
      'Antes de rodar um prompt crítico em produção, audite Clareza, Contexto, Especificidade e Prontidão.',
    checklist: [
      'Notas abaixo de 70 indicam informações ausentes ou verbos vagos.',
      'Aplique a versão reescrita sugerida com 1 clique no workspace.',
      'Reavalie após ajustes para confirmar evolução no score.',
    ],
    examplePrompt:
      'Faça um planejamento completo de marketing para lançar meu novo serviço digital este mês.',
    recommendedTool: 'prompt_analyzer',
  },
  {
    id: 'guided-builder-collections',
    title: 'Organização profissional com Builder Guiado e Coleções',
    tier: 'pro',
    readTime: '3 min',
    summary:
      'No PRO Workspace, monte prompts guiados por blocos e agrupe projetos por cliente, produto ou campanha em Coleções.',
    checklist: [
      'Crie uma coleção dedicada por cliente ou frente de trabalho.',
      'Use o Builder Guiado para garantir que nenhum campo crítico falte.',
      'Vincule cada projeto salvo à coleção correspondente.',
    ],
    examplePrompt:
      'Construa um roteiro de página de vendas B2B com foco em conversão e clareza técnica.',
    recommendedTool: 'prompt_enhancer',
  },
  {
    id: 'version-control-playground',
    title: 'Controle de Versões e testes A/B no AI Playground',
    tier: 'pro',
    readTime: '4 min',
    summary:
      'Teste duas abordagens lado a lado no Playground (ex: Conciso vs Exaustivo) e restaure versões anteriores de qualquer projeto.',
    checklist: [
      'Compare variantes A e B com públicos ou detalhamentos diferentes.',
      'Salve o vencedor em Projetos para registrar o snapshot da versão.',
      'Use Restaurar versão se precisar voltar a uma iteração anterior.',
    ],
    examplePrompt:
      'Escreva uma proposta comercial objetiva para vender consultoria de automação com IA para escritórios de contabilidade.',
    recommendedTool: 'prompt_enhancer',
  },
  {
    id: 'prompts-for-dev-design',
    title: 'Prompts práticos para programação, sites e design',
    tier: 'pro',
    readTime: '4 min',
    summary:
      'Estruture requisitos funcionais, tokens de design, estados de erro e critérios de acessibilidade em um único blueprint.',
    checklist: [
      'Inclua stack alvo, entidades de dados e validações de formulário.',
      'Peça estados de carregamento, vazio e erro explícitos.',
      'Solicite contraste WCAG AA e layout responsivo mobile-first.',
    ],
    examplePrompt:
      'Projete a tela de checkout Pix com QR Code, código Copia e Cola, contador de validade e polling de status sem bloqueios.',
    recommendedTool: 'prompt_master',
  },
  {
    id: 'prompts-for-marketing-business',
    title: 'Prompts para negócios, marketing e automações',
    tier: 'pro',
    readTime: '3 min',
    summary:
      'Transforme ideias comerciais em sequências de campanha, fluxos operacionais e planos claros sem clichês.',
    checklist: [
      'Informe proposta de valor real, objeções e oferta.',
      'Defina o próximo passo esperado do leitor (CTA).',
      'Peça variações para e-mail, página e atendimento.',
    ],
    examplePrompt:
      'Elabore uma sequência de 3 mensagens consultivas para reativar clientes que testaram a versão gratuita e ainda não migraram para o plano PRO.',
    recommendedTool: 'prompt_master',
  },
];

interface ProAcademyViewProps {
  embeddedInDashboard?: boolean;
  onTryPrompt?: (tool: ToolId, prompt: string) => void;
  onExplorePro?: () => void;
}

export function ProAcademyView({
  embeddedInDashboard = false,
  onTryPrompt,
  onExplorePro,
}: ProAcademyViewProps) {
  const [selectedId, setSelectedId] = useState(ACADEMY_LESSONS[0].id);
  const [tierFilter, setTierFilter] = useState<'all' | 'starter' | 'pro'>('all');

  useEffect(() => {
    if (!embeddedInDashboard) {
      trackFunnelEvent({ eventType: 'academy_view', source: 'public_academy' });
    }
  }, [embeddedInDashboard]);

  const filtered = ACADEMY_LESSONS.filter((l) =>
    tierFilter === 'all' ? true : l.tier === tierFilter
  );
  const activeLesson =
    filtered.find((l) => l.id === selectedId) ?? filtered[0] ?? ACADEMY_LESSONS[0];

  return (
    <div className={embeddedInDashboard ? 'space-y-6' : 'py-16 mx-auto max-w-[1200px] px-6 space-y-10'}>
      <DaxReveal blur className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#06B6D4] mb-2">
            <BookOpen className="h-3.5 w-3.5" /> DAXSites PRO Academy
          </p>
          <h1 className="font-display text-3xl font-bold text-white">
            Guias práticos para dominar prompts e respostas com IA
          </h1>
          <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
            Aprenda técnicas reais de engenharia de prompts e aplique cada exemplo diretamente no DAX AI Engine.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-zinc-800 bg-[#111318] p-1 text-xs self-start">
          {([
            { id: 'all', label: 'Todos (9)' },
            { id: 'starter', label: 'Base Starter (3)' },
            { id: 'pro', label: 'Avançado PRO (6)' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTierFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 font-medium cursor-pointer transition-colors ${
                tierFilter === tab.id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </DaxReveal>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-2.5">
          {filtered.map((lesson, idx) => {
            const active = lesson.id === activeLesson.id;
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => setSelectedId(lesson.id)}
                className={`w-full text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#06B6D4] bg-gradient-to-b from-[#0E1E3A] to-[#13161E]'
                    : 'border-zinc-800 bg-[#161921] hover:border-zinc-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className={lesson.tier === 'pro' ? 'text-[#06B6D4]' : 'text-zinc-400'}>
                    {String(idx + 1).padStart(2, '0')} · {lesson.tier === 'pro' ? 'NÍVEL PRO' : 'STARTER'}
                  </span>
                  <span className="text-zinc-500">{lesson.readTime}</span>
                </div>
                <p className="mt-1 text-sm font-semibold text-white">{lesson.title}</p>
              </button>
            );
          })}
        </div>

        <DaxSpotlightCard
          className="lg:col-span-7 rounded-xl border border-zinc-800 bg-[#161921] p-6 sm:p-7"
          innerClassName="space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-4">
            <div>
              <p className="text-xs font-mono text-[#06B6D4]">
                {activeLesson.tier === 'pro' ? 'RECURSO PRO' : 'FUNDAMENTO STARTER'} ·{' '}
                {activeLesson.readTime}
              </p>
              <h2 className="font-display text-2xl font-bold text-white mt-1">
                {activeLesson.title}
              </h2>
            </div>
          </div>

          <p className="text-sm text-zinc-200 leading-relaxed">{activeLesson.summary}</p>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Checklist prático de aplicação
            </p>
            <ul className="space-y-2">
              {activeLesson.checklist.map((step) => (
                <li key={step} className="flex items-start gap-2.5 text-sm text-zinc-200">
                  <CheckCircle2 className="h-4 w-4 text-[#06B6D4] shrink-0 mt-0.5" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-[#0D0F14] p-4 space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#06B6D4]">
              Prompt modelo pronto para testar
            </p>
            <p className="font-mono text-xs text-zinc-200 leading-relaxed">
              {activeLesson.examplePrompt}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {onTryPrompt ? (
              <button
                type="button"
                onClick={() => onTryPrompt(activeLesson.recommendedTool, activeLesson.examplePrompt)}
                className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                <PlayCircle className="h-4 w-4" /> Testar no DAX AI agora
              </button>
            ) : (
              <button
                type="button"
                onClick={onExplorePro}
                className="dax-btn dax-btn-primary inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Sparkles className="h-4 w-4" /> Testar no painel daxSites
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

            {activeLesson.tier === 'pro' && onExplorePro && (
              <button
                type="button"
                onClick={onExplorePro}
                className="text-xs font-semibold text-[#06B6D4] hover:underline cursor-pointer"
              >
                Conhecer o plano PRO →
              </button>
            )}
          </div>
        </DaxSpotlightCard>
      </div>
    </div>
  );
}
