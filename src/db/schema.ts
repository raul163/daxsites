import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash'),
  role: text('role').notNull().default('user'),
  emailVerified: boolean('email_verified').notNull().default(false),
  verificationToken: text('verification_token'),
  verificationExpiresAt: timestamp('verification_expires_at'),
  resetToken: text('reset_token'),
  resetTokenExpiresAt: timestamp('reset_token_expires_at'),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  mfaEnabled: boolean('mfa_enabled').notNull().default(false),
  mfaSecretEnc: text('mfa_secret_enc'),
  privacyConsentAt: timestamp('privacy_consent_at'),
  analyticsConsent: boolean('analytics_consent').notNull().default(false),
  deletedAt: timestamp('deleted_at'),
  anonymizedAt: timestamp('anonymized_at'),
  planSlug: text('plan_slug').notNull().default('starter'),
  billingCycle: text('billing_cycle').notNull().default('monthly'),
  subscriptionStatus: text('subscription_status').notNull().default('active'),
  monthlyUsageCount: integer('monthly_usage_count').notNull().default(0),
  usageResetAt: timestamp('usage_reset_at').defaultNow(),
  renewalDate: timestamp('renewal_date'),
  avatarUrl: text('avatar_url'),
  referralCode: text('referral_code'),
  referredByUserId: integer('referred_by_user_id'),
  proOnboardingSeenAt: timestamp('pro_onboarding_seen_at'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  userAgent: text('user_agent'),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at').defaultNow(),
  lastSeenAt: timestamp('last_seen_at').defaultNow(),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
});

export const plans = pgTable('plans', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  tagline: text('tagline').notNull(),
  monthlyPriceCents: integer('monthly_price_cents').notNull(),
  annualMonthlyPriceCents: integer('annual_monthly_price_cents').notNull(),
  monthlyLimit: integer('monthly_limit').notNull(),
  historyRetentionDays: integer('history_retention_days').notNull(),
  allowedToolsJson: text('allowed_tools_json').notNull(),
  featuresJson: text('features_json').notNull(),
  isRecommended: boolean('is_recommended').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const subscriptions = pgTable('subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  planSlug: text('plan_slug').notNull(),
  billingCycle: text('billing_cycle').notNull(),
  provider: text('provider').notNull(),
  externalSubscriptionId: text('external_subscription_id'),
  status: text('status').notNull(),
  currentPeriodStart: timestamp('current_period_start').defaultNow(),
  currentPeriodEnd: timestamp('current_period_end'),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  subscriptionId: integer('subscription_id').references(() => subscriptions.id),
  provider: text('provider').notNull(),
  externalPaymentId: text('external_payment_id').unique(),
  planSlug: text('plan_slug').notNull(),
  billingCycle: text('billing_cycle').notNull(),
  amountCents: integer('amount_cents').notNull(),
  couponCode: text('coupon_code'),
  discountCents: integer('discount_cents').notNull().default(0),
  currency: text('currency').notNull().default('BRL'),
  status: text('status').notNull(),
  checkoutUrl: text('checkout_url'),
  webhookVerified: boolean('webhook_verified').notNull().default(false),
  rawEventType: text('raw_event_type'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const aiGenerations = pgTable('ai_generations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  tool: text('tool').notNull(),
  category: text('category'),
  detailLevel: text('detail_level').notNull().default('balanced'),
  title: text('title').notNull(),
  inputText: text('input_text').notNull(),
  outputText: text('output_text').notNull(),
  analysisJson: text('analysis_json'),
  score: integer('score'),
  modelUsed: text('model_used').notNull(),
  isFavorite: boolean('is_favorite').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const promptCollections = pgTable('prompt_collections', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  name: text('name').notNull(),
  description: text('description'),
  color: text('color').notNull().default('cyan'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  collectionId: integer('collection_id').references(() => promptCollections.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull(),
  category: text('category').notNull(),
  tool: text('tool').notNull(),
  promptContent: text('prompt_content').notNull(),
  notes: text('notes'),
  tags: text('tags'),
  isPinned: boolean('is_pinned').notNull().default(false),
  isFavorite: boolean('is_favorite').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const promptVersions = pgTable('prompt_versions', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  title: text('title').notNull(),
  promptContent: text('prompt_content').notNull(),
  notes: text('notes'),
  score: integer('score'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const promptLibrary = pgTable('prompt_library', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  minPlan: text('min_plan').notNull().default('starter'),
  description: text('description').notNull(),
  promptTemplate: text('prompt_template').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  campaignName: text('campaign_name').notNull(),
  discountType: text('discount_type').notNull().default('percent'),
  discountValue: integer('discount_value').notNull(),
  applicablePlans: text('applicable_plans').notNull().default('all'),
  maxUses: integer('max_uses'),
  usedCount: integer('used_count').notNull().default(0),
  expiresAt: timestamp('expires_at'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow(),
});

export const couponRedemptions = pgTable('coupon_redemptions', {
  id: serial('id').primaryKey(),
  couponId: integer('coupon_id')
    .references(() => coupons.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  paymentId: integer('payment_id').references(() => payments.id),
  discountCents: integer('discount_cents').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const referrals = pgTable('referrals', {
  id: serial('id').primaryKey(),
  referrerUserId: integer('referrer_user_id')
    .references(() => users.id)
    .notNull(),
  referredUserId: integer('referred_user_id')
    .references(() => users.id)
    .notNull()
    .unique(),
  referralCode: text('referral_code').notNull(),
  status: text('status').notNull().default('signed_up'),
  createdAt: timestamp('created_at').defaultNow(),
  convertedAt: timestamp('converted_at'),
});

export const funnelEvents = pgTable('funnel_events', {
  id: serial('id').primaryKey(),
  eventType: text('event_type').notNull(),
  sessionId: text('session_id'),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  planSlug: text('plan_slug'),
  source: text('source'),
  metadataJson: text('metadata_json'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const systemErrors = pgTable('system_errors', {
  id: serial('id').primaryKey(),
  source: text('source').notNull(),
  message: text('message').notNull(),
  statusCode: integer('status_code'),
  userId: integer('user_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  name: text('name').notNull(),
  email: text('email').notNull(),
  category: text('category').notNull().default('duvida'),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('open'),
  adminReply: text('admin_reply'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const userNotifications = pgTable('user_notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  type: text('type').notNull().default('info'),
  title: text('title').notNull(),
  message: text('message').notNull(),
  actionTab: text('action_tab'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow(),
});

export const securityAuditLogs = pgTable('security_audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  resourceType: text('resource_type').notNull(),
  resourceId: text('resource_id'),
  severity: text('severity').notNull().default('info'),
  status: text('status').notNull().default('success'),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  detailsJson: text('details_json'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const lgpdPrivacyRequests = pgTable('lgpd_privacy_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  requestType: text('request_type').notNull(),
  status: text('status').notNull().default('completed'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
  completedAt: timestamp('completed_at'),
});

export const securityIncidents = pgTable('security_incidents', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  severity: text('severity').notNull().default('medium'),
  status: text('status').notNull().default('open'),
  affectedDataCategories: text('affected_data_categories').notNull(),
  estimatedAffectedUsers: integer('estimated_affected_users').notNull().default(0),
  detectedAt: timestamp('detected_at').defaultNow().notNull(),
  anpdDeadlineAt: timestamp('anpd_deadline_at').notNull(),
  anpdNotifiedAt: timestamp('anpd_notified_at'),
  holdersNotifiedAt: timestamp('holders_notified_at'),
  summary: text('summary').notNull(),
  remediationNotes: text('remediation_notes'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const backupRecords = pgTable('backup_records', {
  id: serial('id').primaryKey(),
  backupType: text('backup_type').notNull().default('encrypted_json_snapshot'),
  checksumSha256: text('checksum_sha256').notNull(),
  encrypted: boolean('encrypted').notNull().default(true),
  recordCountsJson: text('record_counts_json').notNull(),
  restoreVerifiedAt: timestamp('restore_verified_at'),
  status: text('status').notNull().default('created'),
  notes: text('notes'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const processedWebhookEvents = pgTable('processed_webhook_events', {
  id: serial('id').primaryKey(),
  provider: text('provider').notNull(),
  eventKey: text('event_key').notNull().unique(),
  externalPaymentId: text('external_payment_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const creatorSites = pgTable('creator_sites', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  templateType: text('template_type').notNull().default('saas_landing'),
  lastPrompt: text('last_prompt').notNull(),
  entryFile: text('entry_file').notNull().default('index.html'),
  filesJson: text('files_json').notNull(),
  published: boolean('published').notNull().default(false),
  publishedAt: timestamp('published_at'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const creatorSiteVersions = pgTable('creator_site_versions', {
  id: serial('id').primaryKey(),
  siteId: integer('site_id')
    .references(() => creatorSites.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  versionNumber: integer('version_number').notNull(),
  label: text('label').notNull(),
  promptUsed: text('prompt_used').notNull(),
  filesJson: text('files_json').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const toolFeedback = pgTable('tool_feedback', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  generationId: integer('generation_id').references(() => aiGenerations.id, {
    onDelete: 'set null',
  }),
  tool: text('tool').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment'),
  createdAt: timestamp('created_at').defaultNow(),
});

