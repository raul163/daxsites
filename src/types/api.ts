export type ToolId =
  | 'prompt_enhancer'
  | 'response_enhancer'
  | 'prompt_master'
  | 'prompt_analyzer';

export type DetailLevel = 'concise' | 'balanced' | 'exhaustive';
export type BillingCycle = 'monthly' | 'annual';
export type TargetAiPlatform = 'universal' | 'chatgpt' | 'claude' | 'gemini' | 'coding_agent';

export interface AiPromptContext {
  audience?: string;
  tone?: string;
  outputFormat?: string;
  targetPlatform?: TargetAiPlatform;
  refinementInstruction?: string;
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin' | string;
  emailVerified: boolean;
  planSlug: string;
  billingCycle: BillingCycle;
  subscriptionStatus: string;
  monthlyUsageCount: number;
  renewalDate: string | null;
  avatarUrl?: string | null;
  referralCode?: string | null;
  proOnboardingSeenAt?: string | null;
  mfaEnabled?: boolean;
  analyticsConsent?: boolean;
  privacyConsentAt?: string | null;
  deletedAt?: string | null;
  createdAt?: string | null;
}

export interface PlanItem {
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

export interface AnalyzerData {
  score: number;
  strengths: string[];
  weaknesses: string[];
  missingInfo: string[];
  clarityIssues: string[];
  suggestions: string[];
  improvedPreview: string;
}

export interface GenerationItem {
  id: number;
  tool: ToolId;
  category: string | null;
  detailLevel: DetailLevel;
  title: string;
  inputText: string;
  outputText: string;
  analysisJson: string | null;
  score: number | null;
  modelUsed: string;
  isFavorite: boolean;
  createdAt: string;
}

export interface PromptCollectionItem {
  id: number;
  userId: number;
  name: string;
  description: string | null;
  color: string;
  projectCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectVersionItem {
  id: number;
  projectId: number;
  userId: number;
  versionNumber: number;
  title: string;
  promptContent: string;
  notes: string | null;
  score: number | null;
  createdAt: string;
}

export interface ProjectItem {
  id: number;
  collectionId?: number | null;
  title: string;
  category: string;
  tool: string;
  promptContent: string;
  notes: string | null;
  tags: string | null;
  isPinned: boolean;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DailyUsagePoint {
  dateKey: string;
  label: string;
  count: number;
}

export interface LibraryItem {
  id: number;
  title: string;
  category: string;
  minPlan: string;
  description: string;
  promptTemplate: string;
  unlocked: boolean;
}

export interface PaymentItem {
  id: number;
  userId: number;
  userEmail?: string | null;
  provider: 'pix' | 'stripe';
  externalPaymentId: string | null;
  planSlug: string;
  billingCycle: BillingCycle;
  amountCents: number;
  couponCode?: string | null;
  discountCents?: number;
  currency: string;
  status: string;
  checkoutUrl: string | null;
  webhookVerified: boolean;
  rawEventType: string | null;
  createdAt: string;
}

export interface CouponItem {
  id: number;
  code: string;
  campaignName: string;
  discountType: 'percent' | 'fixed_cents';
  discountValue: number;
  applicablePlans: string;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface ReferralSummaryData {
  referralCode: string;
  referralEnabled: boolean;
  rewardDescription: string;
  totalReferred: number;
  convertedCount: number;
  items: {
    id: number;
    referredName: string;
    planSlug: string;
    status: 'signed_up' | 'converted' | string;
    createdAt: string;
    convertedAt: string | null;
  }[];
}

export interface AchievementBadge {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  tier: 'starter' | 'pro';
}

export interface GatewayStatus {
  pixConfigured: boolean;
  pixWebhookConfigured: boolean;
  stripeConfigured: boolean;
  stripeWebhookConfigured: boolean;
  sandboxAllowed?: boolean;
}

export interface SiteConfig {
  instagramUrl: string;
  supportEmail: string;
  pixMerchantName: string;
  pixKeyConfigured?: boolean;
  pixConfigured: boolean;
  stripeConfigured: boolean;
  proHeroHeadline?: string;
  proBannerText?: string;
  referralEnabled?: boolean;
  referralRewardDescription?: string;
}

export interface SupportTicketItem {
  id: number;
  userId: number | null;
  userEmail?: string | null;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | string;
  adminReply: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: number;
  userId: number;
  type: 'info' | 'billing' | 'usage' | 'support' | 'system' | string;
  title: string;
  message: string;
  actionTab: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AdminGrowthAnalytics {
  tierCounts: {
    starter: number;
    pro: number;
    studio: number;
    canceled: number;
  };
  paidConversionPercent: number;
  funnelCounts: {
    landingViews: number;
    proPageViews: number;
    demoRuns: number;
    calculatorUses: number;
    checkoutStarted: number;
    paymentsApproved: number;
    upgradesCompleted: number;
    referralsConverted: number;
  };
  toolUsageBreakdown: {
    tool: string;
    count: number;
  }[];
  totalReferrals: number;
  convertedReferrals: number;
  totalCouponsRedeemed: number;
  totalDiscountCents: number;
}

export interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    activePaidUsers: number;
    totalGenerations: number;
    approvedRevenueCents: number;
    totalErrors: number;
    openTickets: number;
    totalCreatorSites?: number;
    publishedCreatorSites?: number;
  };
  users: UserProfile[];
  payments: PaymentItem[];
  tickets: SupportTicketItem[];
  errors: {
    id: number;
    source: string;
    message: string;
    statusCode: number | null;
    userId: number | null;
    userEmail?: string | null;
    createdAt: string;
  }[];
  plans: PlanItem[];
  coupons?: CouponItem[];
  analytics?: AdminGrowthAnalytics;
  feedbackOverview?: {
    totalCount: number;
    avgRating: number;
    recentItems: ToolFeedbackItem[];
  };
  settings: {
    ai_provider: string;
    ai_model: string;
    enabled_tools: Record<string, boolean>;
    pix_key: string;
    pix_merchant_name: string;
    pix_merchant_city: string;
    instagram_url: string;
    support_email: string;
    pro_hero_headline: string;
    pro_banner_text: string;
    referral_enabled: boolean;
    referral_reward_description: string;
    pix_env_configured: boolean;
    instagram_env_configured: boolean;
  };
  gateways: GatewayStatus;
}

export interface UserSessionItem {
  id: number;
  userAgent: string | null;
  ipAddress: string | null;
  lastSeenAt: string;
  lastActiveAt?: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface LgpdPrivacyRequestItem {
  id: number;
  requestType: string;
  status: string;
  notes: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface LgpdPrivacyOverviewData {
  analyticsConsent: boolean;
  privacyConsentAt: string | null;
  dataInventory: {
    category: string;
    examples: string;
    purpose: string;
    legalBasis: string;
    retention: string;
    sharing: string;
  }[];
  sessions: UserSessionItem[];
  requests: LgpdPrivacyRequestItem[];
}

export interface SecurityAuditLogItem {
  id: number;
  actorUserId: number | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  severity: 'info' | 'warning' | 'critical' | string;
  status: string;
  ipAddress: string | null;
  detailsJson: string | null;
  createdAt: string;
}

export interface SecurityIncidentItem {
  id: number;
  title: string;
  severity: string;
  status: string;
  affectedDataCategories: string;
  estimatedAffectedUsers: number;
  summary: string;
  remediationNotes: string | null;
  detectedAt: string;
  anpdDeadlineAt: string;
  anpdNotifiedAt: string | null;
  holdersNotifiedAt: string | null;
}

export interface BackupRecordItem {
  id: number;
  backupType: string;
  checksumSha256: string;
  recordCountsJson: string;
  encrypted: boolean;
  status: string;
  notes: string | null;
  restoreVerifiedAt: string | null;
  createdAt: string;
}

export interface SecurityCheckItem {
  id: string;
  label: string;
  status: 'ok' | 'warning' | 'pending';
  detail: string;
}

export interface SecurityAlertItem {
  id: string;
  severity: 'info' | 'warning' | 'high' | 'critical';
  title: string;
  description: string;
}

export interface AdminSecurityOverviewData {
  summary: {
    activeSessions: number;
    deniedEvents24h: number;
    failedLogins24h: number;
    webhookBlocks24h: number;
    lockedAccounts: number;
    unverifiedEmails: number;
    totalAdmins: number;
    mfaProtectedAdmins: number;
    openIncidents: number;
    totalBackups: number;
    lastVerifiedBackupAt: string | null;
    securityScore: number;
    postureStatus: 'healthy' | 'attention' | 'critical';
  };
  alerts: SecurityAlertItem[];
  securityChecks: SecurityCheckItem[];
  dependencies: {
    nodeVersion: string;
    advisoriesSummary: string;
    items: {
      packageName: string;
      severity: 'high' | 'moderate' | 'low';
      scope: string;
      status: string;
    }[];
  };
  auditLogs: SecurityAuditLogItem[];
  incidents: SecurityIncidentItem[];
  backups: BackupRecordItem[];
}

export interface UserAnalyticsSummary {
  totalGenerations: number;
  favoritesCount: number;
  analyzedCount: number;
  averageScore: number | null;
  bestScore: number | null;
  latestScore: number | null;
  avg7dPerDay: number;
  projectedMonthlyUsage: number;
  toolDistribution: { tool: ToolId; count: number; percent: number }[];
  topProjectCategories: { category: string; count: number }[];
}

export interface DaxAssistantResult {
  diagnosis: string;
  recommendedTool: ToolId;
  recommendedCategory?: string;
  suggestedDetailLevel: DetailLevel;
  readyPrompt: string;
  quickTips: string[];
}

export interface CreatorSiteFileItem {
  path: string;
  content: string;
  language: 'html' | 'css' | 'javascript' | 'json' | 'text';
}

export interface CreatorSiteItem {
  id: number;
  userId: number;
  slug: string;
  title: string;
  description: string;
  templateType: string;
  lastPrompt: string;
  entryFile: string;
  files: CreatorSiteFileItem[];
  published: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorSiteVersionItem {
  id: number;
  siteId: number;
  versionNumber: number;
  label: string;
  promptUsed: string;
  createdAt: string;
}

export interface ToolFeedbackItem {
  id: number;
  userId: number;
  userEmail?: string | null;
  generationId: number | null;
  tool: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}


