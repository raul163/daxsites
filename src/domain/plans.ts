export type ToolId =
  | 'prompt_enhancer'
  | 'response_enhancer'
  | 'prompt_master'
  | 'prompt_analyzer';

export type DetailLevel = 'concise' | 'balanced' | 'exhaustive';
export type BillingCycle = 'monthly' | 'annual';
export type PlanSlug = 'starter' | 'pro' | 'studio';

export interface PlanConfig {
  slug: string;
  name: string;
  tagline: string;
  monthlyPriceCents: number;
  annualMonthlyPriceCents: number;
  monthlyLimit: number;
  historyRetentionDays: number;
  allowedTools: ToolId[];
  features: string[];
  isRecommended: boolean;
  isActive: boolean;
}

export const ALL_TOOLS: { id: ToolId; name: string; shortDesc: string }[] = [
  {
    id: 'prompt_enhancer',
    name: 'Melhorador de Prompts',
    shortDesc: 'Transforma pedidos simples em prompts estruturados com contexto, requisitos e critérios.',
  },
  {
    id: 'response_enhancer',
    name: 'Melhorador de Respostas',
    shortDesc: 'Reescreve respostas de IA com mais clareza, profundidade, precisão e tom profissional.',
  },
  {
    id: 'prompt_master',
    name: 'Prompt Master',
    shortDesc: 'Gera prompts completos especializados para 10 áreas técnicas e de negócios.',
  },
  {
    id: 'prompt_analyzer',
    name: 'Analisador de Prompts',
    shortDesc: 'Avalia pontos fortes, lacunas, clareza e atribui nota de 0 a 100 com plano de melhoria.',
  },
];

export const PROMPT_MASTER_CATEGORIES = [
  'Programação',
  'Desenvolvimento de sites',
  'Criação de jogos',
  'Marketing',
  'Negócios',
  'Estudos',
  'Automação',
  'Inteligência artificial',
  'Design',
  'Criação de aplicativos',
] as const;

export const RESPONSE_MODES = [
  { id: 'more_details', label: 'Mais detalhes' },
  { id: 'more_clarity', label: 'Mais clareza' },
  { id: 'more_precision', label: 'Mais precisão' },
  { id: 'professional_tone', label: 'Linguagem profissional' },
  { id: 'better_organization', label: 'Melhor organização' },
  { id: 'simplified', label: 'Explicação simplificada' },
  { id: 'deeper', label: 'Maior profundidade' },
] as const;

export const DEFAULT_PLANS: PlanConfig[] = [
  {
    slug: 'starter',
    name: 'Starter',
    tagline: 'Para quem está começando a estruturar prompts profissionais.',
    monthlyPriceCents: 0,
    annualMonthlyPriceCents: 0,
    monthlyLimit: 25,
    historyRetentionDays: 14,
    allowedTools: ['prompt_enhancer', 'response_enhancer'],
    features: [
      'Acesso ao Melhorador de Prompts',
      'Acesso ao Melhorador de Respostas',
      'Até 25 execuções por mês',
      'Histórico dos últimos 14 dias',
      'Biblioteca essencial de prompts',
      'Modelo padrão DAX AI (Gemini Flash)',
    ],
    isRecommended: false,
    isActive: true,
  },
  {
    slug: 'pro',
    name: 'Pro',
    tagline: 'Para criadores, devs e equipes que precisam de escala e análise.',
    monthlyPriceCents: 4900,
    annualMonthlyPriceCents: 3900,
    monthlyLimit: 250,
    historyRetentionDays: 90,
    allowedTools: [
      'prompt_enhancer',
      'response_enhancer',
      'prompt_master',
      'prompt_analyzer',
    ],
    features: [
      'Todas as 4 ferramentas do DAX AI Engine',
      'Prompt Master com 10 especialidades',
      'Analisador de Prompts com nota 0–100',
      'Até 250 execuções por mês',
      'Histórico ampliado de 90 dias',
      'Biblioteca Pro de prompts avançados',
    ],
    isRecommended: true,
    isActive: true,
  },
  {
    slug: 'studio',
    name: 'Studio',
    tagline: 'Para operações profissionais com alto volume e personalização.',
    monthlyPriceCents: 12900,
    annualMonthlyPriceCents: 9900,
    monthlyLimit: 1500,
    historyRetentionDays: 365,
    allowedTools: [
      'prompt_enhancer',
      'response_enhancer',
      'prompt_master',
      'prompt_analyzer',
    ],
    features: [
      'Todos os recursos do plano Pro',
      'Creator Sites exclusivo (Gerador de sites por IA + Export ZIP)',
      'Até 1.500 execuções por mês',
      'Detalhamento exaustivo e projetos ilimitados',
      'Histórico completo por 365 dias',
      'Biblioteca completa Studio de templates',
      'Maior capacidade de processamento mensal',
    ],
    isRecommended: false,
    isActive: true,
  },
];

const PLAN_RANK: Record<string, number> = {
  starter: 1,
  pro: 2,
  studio: 3,
};

export function calculateCheckoutAmountCents(
  plan: Pick<PlanConfig, 'monthlyPriceCents' | 'annualMonthlyPriceCents'>,
  billingCycle: BillingCycle
): number {
  if (billingCycle === 'annual') {
    return plan.annualMonthlyPriceCents * 12;
  }
  return plan.monthlyPriceCents;
}

export function calculateAnnualSavingsPercent(
  plan: Pick<PlanConfig, 'monthlyPriceCents' | 'annualMonthlyPriceCents'>
): number {
  if (plan.monthlyPriceCents <= 0) return 0;
  const diff = plan.monthlyPriceCents - plan.annualMonthlyPriceCents;
  if (diff <= 0) return 0;
  return Math.round((diff / plan.monthlyPriceCents) * 100);
}

export function canUseTool(
  allowedTools: string[],
  tool: ToolId,
  enabledTools?: Record<string, boolean>
): { allowed: boolean; reason?: string } {
  if (enabledTools && enabledTools[tool] === false) {
    return {
      allowed: false,
      reason: 'Esta ferramenta está temporariamente desativada pela administração.',
    };
  }
  if (!allowedTools.includes(tool)) {
    return {
      allowed: false,
      reason: 'Seu plano atual não inclui esta ferramenta. Faça upgrade para o plano Pro ou Studio.',
    };
  }
  return { allowed: true };
}

export function canAccessLibraryItem(userPlanSlug: string, minPlanSlug: string): boolean {
  const userRank = PLAN_RANK[userPlanSlug] ?? 1;
  const requiredRank = PLAN_RANK[minPlanSlug] ?? 1;
  return userRank >= requiredRank;
}

export function hasRemainingUsage(monthlyUsageCount: number, monthlyLimit: number): boolean {
  return monthlyUsageCount < monthlyLimit;
}

export function computeNextRenewalDate(fromDate: Date, billingCycle: BillingCycle): Date {
  const next = new Date(fromDate.getTime());
  if (billingCycle === 'annual') {
    next.setFullYear(next.getFullYear() + 1);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next;
}

export function formatCurrencyBrl(cents: number): string {
  const value = cents / 100;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export function getToolLabel(tool: string): string {
  const found = ALL_TOOLS.find((t) => t.id === tool);
  if (found) return found.name;
  if (tool === 'manual') return 'Manual';
  return tool;
}

export function getDetailLevelLabel(level: string): string {
  if (level === 'concise') return 'Conciso';
  if (level === 'exhaustive') return 'Exaustivo';
  return 'Equilibrado';
}

export function getSubscriptionStatusLabel(status: string): string {
  if (status === 'active') return 'Ativa';
  if (status === 'pending') return 'Aguardando pagamento';
  if (status === 'canceled') return 'Cancelada';
  if (status === 'past_due') return 'Em atraso';
  return status;
}

export const OFFICIAL_PIX_KEY = 'db12d5fa-ffb3-4efc-8a51-13a742b96398';
export const OFFICIAL_SITE_URL = 'https://daxsites.ai.studio/';
export const OFFICIAL_INSTAGRAM_URL = 'https://www.instagram.com/dax_sites/';
export const OFFICIAL_INSTAGRAM_HANDLE = '@dax_sites';
export const PRO_POSITIONING_COPY =
  'Leve sua produtividade com inteligência artificial para outro nível. Tenha mais capacidade para criar, aprimorar, analisar e organizar seus projetos com o DAXSites PRO.';

export function hasProTierAccess(planSlug?: string | null): boolean {
  return planSlug === 'pro' || planSlug === 'studio';
}

export function canUseCreatorSites(planSlug?: string | null): boolean {
  return planSlug === 'studio';
}

export interface UsageRecommendation {
  recommendedSlug: string;
  recommendedName: string;
  monthlyExecutions: number;
  planLimit: number;
  utilizationPercent: number;
  fitsComfortable: boolean;
  monthlyPriceCents: number;
  annualMonthlyPriceCents: number;
  costPerExecutionCents: number;
  starterMultiple: number;
  reason: string;
}

export function recommendPlanByUsage(
  estimatedMonthlyExecutions: number,
  availablePlans: PlanConfig[] = DEFAULT_PLANS,
  needsAdvancedTools = true
): UsageRecommendation {
  const safeUsage = Math.max(1, Math.min(5000, Math.round(estimatedMonthlyExecutions)));
  const activePlans = availablePlans
    .filter((p) => p.isActive)
    .sort((a, b) => a.monthlyLimit - b.monthlyLimit);
  const starterPlan = activePlans.find((p) => p.slug === 'starter') ?? DEFAULT_PLANS[0];
  const proPlan = activePlans.find((p) => p.slug === 'pro') ?? DEFAULT_PLANS[1];
  const studioPlan = activePlans.find((p) => p.slug === 'studio') ?? DEFAULT_PLANS[2];

  let chosen: PlanConfig;
  if (!needsAdvancedTools && safeUsage <= starterPlan.monthlyLimit) {
    chosen = starterPlan;
  } else if (safeUsage <= proPlan.monthlyLimit) {
    chosen = proPlan;
  } else {
    chosen = studioPlan;
  }

  const utilizationPercent = Math.min(
    999,
    Math.round((safeUsage / Math.max(1, chosen.monthlyLimit)) * 100)
  );
  const fitsComfortable = safeUsage <= chosen.monthlyLimit;
  const costPerExecutionCents =
    chosen.monthlyPriceCents > 0
      ? Math.round(chosen.monthlyPriceCents / Math.max(1, chosen.monthlyLimit))
      : 0;
  const starterMultiple = Number(
    (chosen.monthlyLimit / Math.max(1, starterPlan.monthlyLimit)).toFixed(1)
  );

  let reason = '';
  if (chosen.slug === 'starter') {
    reason = `Com ${safeUsage} execuções mensais e foco nas ferramentas essenciais, o Starter (${chosen.monthlyLimit}/mês) já atende seu ritmo atual.`;
  } else if (chosen.slug === 'pro') {
    reason =
      safeUsage <= starterPlan.monthlyLimit
        ? `Embora ${safeUsage} execuções caibam no limite numérico inicial, o PRO desbloqueia Prompt Master, Analisador 0–100, Versões, Coleções e Playground comparativo com folga de ${chosen.monthlyLimit}/mês.`
        : `Com ${safeUsage} execuções por mês, o Starter (${starterPlan.monthlyLimit}) esgotaria rapidamente. O PRO entrega ${chosen.monthlyLimit} execuções (${starterMultiple}× o Starter) com margem confortável de uso.`;
  } else {
    reason = `Seu volume de ${safeUsage} execuções/mês ultrapassa as ${proPlan.monthlyLimit} do PRO. O Studio comporta até ${chosen.monthlyLimit} execuções mensais com retenção de ${chosen.historyRetentionDays} dias.`;
  }

  return {
    recommendedSlug: chosen.slug,
    recommendedName: chosen.name,
    monthlyExecutions: safeUsage,
    planLimit: chosen.monthlyLimit,
    utilizationPercent,
    fitsComfortable,
    monthlyPriceCents: chosen.monthlyPriceCents,
    annualMonthlyPriceCents: chosen.annualMonthlyPriceCents,
    costPerExecutionCents,
    starterMultiple,
    reason,
  };
}

export interface CouponInput {
  code: string;
  discountType: 'percent' | 'fixed_cents' | string;
  discountValue: number;
  applicablePlans: string;
  maxUses: number | null;
  usedCount: number;
  expiresAt: Date | string | null;
  isActive: boolean;
}

export interface CouponDiscountResult {
  valid: boolean;
  reason?: string;
  originalAmountCents: number;
  discountCents: number;
  finalAmountCents: number;
}

export function calculateCouponDiscount(
  baseAmountCents: number,
  planSlug: string,
  coupon: CouponInput | null,
  now: Date = new Date()
): CouponDiscountResult {
  if (baseAmountCents <= 0) {
    return {
      valid: false,
      reason: 'Cupons aplicam-se apenas a planos pagos.',
      originalAmountCents: baseAmountCents,
      discountCents: 0,
      finalAmountCents: baseAmountCents,
    };
  }
  if (!coupon || !coupon.isActive) {
    return {
      valid: false,
      reason: 'Cupom não encontrado ou inativo.',
      originalAmountCents: baseAmountCents,
      discountCents: 0,
      finalAmountCents: baseAmountCents,
    };
  }
  if (coupon.expiresAt) {
    const exp = new Date(coupon.expiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < now.getTime()) {
      return {
        valid: false,
        reason: 'Este cupom já expirou.',
        originalAmountCents: baseAmountCents,
        discountCents: 0,
        finalAmountCents: baseAmountCents,
      };
    }
  }
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
    return {
      valid: false,
      reason: 'Este cupom atingiu o limite máximo de utilizações.',
      originalAmountCents: baseAmountCents,
      discountCents: 0,
      finalAmountCents: baseAmountCents,
    };
  }
  const allowedPlans = coupon.applicablePlans
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (!allowedPlans.includes('all') && !allowedPlans.includes(planSlug.toLowerCase())) {
    return {
      valid: false,
      reason: `Cupom válido apenas para: ${allowedPlans.join(', ').toUpperCase()}.`,
      originalAmountCents: baseAmountCents,
      discountCents: 0,
      finalAmountCents: baseAmountCents,
    };
  }

  let rawDiscount = 0;
  if (coupon.discountType === 'percent') {
    const pct = Math.max(1, Math.min(95, coupon.discountValue));
    rawDiscount = Math.round((baseAmountCents * pct) / 100);
  } else {
    rawDiscount = Math.max(0, Math.round(coupon.discountValue));
  }

  // Ensure a valid positive Pix/Stripe charge floor of at least R$ 1,00 (100 cents)
  const maxAllowedDiscount = Math.max(0, baseAmountCents - 100);
  const discountCents = Math.min(rawDiscount, maxAllowedDiscount);
  const finalAmountCents = baseAmountCents - discountCents;

  return {
    valid: discountCents > 0,
    reason: discountCents > 0 ? undefined : 'Desconto mínimo não aplicável a este valor.',
    originalAmountCents: baseAmountCents,
    discountCents,
    finalAmountCents,
  };
}

export function getPaymentProviderLabel(provider: string): string {
  if (provider === 'pix') return 'Pix';
  if (provider === 'stripe') return 'Stripe';
  return provider;
}

export function getPaymentStatusLabel(status: string): string {
  if (status === 'approved') return 'Aprovado';
  if (status === 'pending') return 'Pendente';
  if (status === 'rejected') return 'Recusado';
  return status;
}

