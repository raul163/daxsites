import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { plans, promptLibrary, systemSettings } from './schema.ts';
import {
  DEFAULT_PLANS,
  OFFICIAL_INSTAGRAM_URL,
  OFFICIAL_PIX_KEY,
  PRO_POSITIONING_COPY,
} from '../domain/plans.ts';

let seedPromise: Promise<void> | null = null;

const DEFAULT_LIBRARY_ITEMS = [
  {
    title: 'Arquitetura Full-Stack SaaS Multi-Tenant',
    category: 'Programação',
    minPlan: 'starter',
    description: 'Gera especificação técnica completa de API REST, schema PostgreSQL e controle de acesso por tenant.',
    promptTemplate:
      'Atue como Arquiteto de Software Sênior. Projete a arquitetura backend e schema PostgreSQL para um SaaS multi-tenant de [DESCREVA O PRODUTO], incluindo isolamento por organização, autenticação segura, limites de taxa e endpoints REST documentados.',
  },
  {
    title: 'Landing Page de Alta Conversão B2B',
    category: 'Desenvolvimento de sites',
    minPlan: 'starter',
    description: 'Estrutura completa de copy, seções, responsividade e critérios de acessibilidade para sites institucionais.',
    promptTemplate:
      'Desenvolva a estrutura completa de uma Landing Page responsiva para [EMPRESA / NICHO]. Defina proposta de valor no Hero, seções de prova técnica, tabela comparativa de planos, FAQ e formulário de captura validado com foco em conversão.',
  },
  {
    title: 'Design de Loop Central e Progressão 2D',
    category: 'Criação de jogos',
    minPlan: 'pro',
    description: 'Documenta mecânicas centrais, curva de dificuldade, controles e estados de partida para jogos web.',
    promptTemplate:
      'Atue como Game Designer. Crie o Game Design Document enxuto para um jogo [GÊNERO] chamado [NOME], detalhando loop central de 30 segundos, controles, feedback visual, progressão de dificuldade e condições de vitória e derrota.',
  },
  {
    title: 'Funil de Aquisição e Lançamento Digital',
    category: 'Marketing',
    minPlan: 'starter',
    description: 'Plano completo de posicionamento, segmentação de público, criativos e sequência de e-mails.',
    promptTemplate:
      'Construa uma estratégia de lançamento de 14 dias para [PRODUTO / SERVIÇO] voltado para [PÚBLICO-ALVO]. Inclua ângulos de mensagem, 3 variações de anúncio, página de captura e sequência de 5 e-mails educativos.',
  },
  {
    title: 'Plano Financeiro e Precificação SaaS',
    category: 'Negócios',
    minPlan: 'pro',
    description: 'Define modelo de receita recorrente, unit economics, metas de retenção e estrutura de planos.',
    promptTemplate:
      'Como Consultor de Estratégia SaaS, elabore a modelagem de precificação em 3 níveis (Starter, Pro, Studio) para [PRODUTO], considerando CAC estimado de [VALOR], margem alvo de [PERCENTUAL]% e gatilhos de upgrade.',
  },
  {
    title: 'Roteiro de Estudo Ativo com Revisão Espaçada',
    category: 'Estudos',
    minPlan: 'starter',
    description: 'Transforma qualquer assunto complexo em plano de estudos prático com exercícios e autoavaliação.',
    promptTemplate:
      'Crie um plano de estudos de [NÚMERO] semanas para dominar [TEMA], estruturado em blocos teóricos curtos, exercícios práticos progressivos, projetos aplicados e perguntas de verificação ao final de cada módulo.',
  },
  {
    title: 'Fluxo de Automação com Webhooks e Filas',
    category: 'Automação',
    minPlan: 'pro',
    description: 'Especifica integrações assíncronas idempotentes entre CRM, pagamentos e notificações.',
    promptTemplate:
      'Projete uma automação resiliente conectando [ORIGEM] a [DESTINO]. Detalhe payload esperado, validação de assinatura de webhook, tratamento de retentativas com backoff, idempotência e alertas de falha.',
  },
  {
    title: 'Pipeline RAG com Avaliação de Alucinações',
    category: 'Inteligência artificial',
    minPlan: 'studio',
    description: 'Define chunking, recuperação semântica, prompt de sistema restrito e métricas de fidelidade.',
    promptTemplate:
      'Especifique um pipeline de IA baseado em recuperação (RAG) sobre documentos de [DOMÍNIO]. Inclua estratégia de segmentação, metadados de citação obrigatória, instruções anti-alucinação e bateria de testes de avaliação.',
  },
  {
    title: 'Sistema de Design Dark Premium e Tokens',
    category: 'Design',
    minPlan: 'pro',
    description: 'Define paleta, escala tipográfica, espaçamento, estados de interação e contraste WCAG AA.',
    promptTemplate:
      'Elabore a especificação de um Design System Dark Premium para [PRODUTO], definindo tokens de superfície, hierarquia tipográfica, regras de contraste WCAG AA, estados de foco/carregamento/erro e componentes base.',
  },
  {
    title: 'Especificação de App Mobile Offline-First',
    category: 'Criação de aplicativos',
    minPlan: 'studio',
    description: 'Detalha fluxos mobile, sincronização local, controle de sessão e telemetria essencial.',
    promptTemplate:
      'Atue como Tech Lead Mobile. Especifique um aplicativo para [CASO DE USO] com suporte offline-first, fila de sincronização, resolução de conflitos, autenticação biométrica e diretrizes de UX para telas pequenas.',
  },
];

async function runSeed(): Promise<void> {
  for (const plan of DEFAULT_PLANS) {
    await db
      .insert(plans)
      .values({
        slug: plan.slug,
        name: plan.name,
        tagline: plan.tagline,
        monthlyPriceCents: plan.monthlyPriceCents,
        annualMonthlyPriceCents: plan.annualMonthlyPriceCents,
        monthlyLimit: plan.monthlyLimit,
        historyRetentionDays: plan.historyRetentionDays,
        allowedToolsJson: JSON.stringify(plan.allowedTools),
        featuresJson: JSON.stringify(plan.features),
        isRecommended: plan.isRecommended,
        isActive: plan.isActive,
      })
      .onConflictDoNothing({ target: plans.slug });
  }

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(promptLibrary);

  if (count === 0) {
    await db.insert(promptLibrary).values(DEFAULT_LIBRARY_ITEMS);
  }

  const defaultSettings: { key: string; value: string }[] = [
    { key: 'ai_provider', value: 'gemini' },
    { key: 'ai_model', value: 'gemini-4-hydrogen' },
    {
      key: 'enabled_tools',
      value: JSON.stringify({
        prompt_enhancer: true,
        response_enhancer: true,
        prompt_master: true,
        prompt_analyzer: true,
      }),
    },
    { key: 'pix_key', value: OFFICIAL_PIX_KEY },
    { key: 'pix_merchant_name', value: 'DAXSITES' },
    { key: 'pix_merchant_city', value: 'SAO PAULO' },
    { key: 'instagram_url', value: OFFICIAL_INSTAGRAM_URL },
    { key: 'support_email', value: '' },
    { key: 'pro_hero_headline', value: 'Mais possibilidades. Mais produtividade. Mais DAXSites.' },
    { key: 'pro_banner_text', value: PRO_POSITIONING_COPY },
    { key: 'referral_enabled', value: 'true' },
    {
      key: 'referral_reward_description',
      value: 'Indique colegas e ganhe prioridade no suporte e acompanhamento de conversões no seu painel.',
    },
  ];

  for (const setting of defaultSettings) {
    await db
      .insert(systemSettings)
      .values(setting)
      .onConflictDoNothing({ target: systemSettings.key });
  }

  // Backfill if earlier seed initialized empty string for pix_key or instagram_url
  const existingPix = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, 'pix_key'))
    .limit(1);
  if (existingPix[0] && !existingPix[0].value.trim()) {
    await db
      .update(systemSettings)
      .set({ value: OFFICIAL_PIX_KEY, updatedAt: new Date() })
      .where(eq(systemSettings.key, 'pix_key'));
  }

  const existingInsta = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, 'instagram_url'))
    .limit(1);
  if (
    existingInsta[0] &&
    (!existingInsta[0].value.trim() || existingInsta[0].value.includes('_raulzz.x'))
  ) {
    await db
      .update(systemSettings)
      .set({ value: OFFICIAL_INSTAGRAM_URL, updatedAt: new Date() })
      .where(eq(systemSettings.key, 'instagram_url'));
  }

  // Ensure Studio plan row includes Creator Sites feature highlight
  const studioDefault = DEFAULT_PLANS.find((p) => p.slug === 'studio');
  if (studioDefault) {
    const existingStudio = await db
      .select()
      .from(plans)
      .where(eq(plans.slug, 'studio'))
      .limit(1);
    if (existingStudio[0] && !existingStudio[0].featuresJson.includes('Creator Sites')) {
      await db
        .update(plans)
        .set({
          featuresJson: JSON.stringify(studioDefault.features),
          updatedAt: new Date(),
        })
        .where(eq(plans.slug, 'studio'));
    }
  }
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw new Error('Falha ao inicializar dados padrão do banco.', { cause: err });
    });
  }
  await seedPromise;
}
