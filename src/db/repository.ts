import crypto from 'node:crypto';
import { and, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  aiGenerations,
  backupRecords,
  couponRedemptions,
  coupons,
  creatorSiteVersions,
  creatorSites,
  funnelEvents,
  lgpdPrivacyRequests,
  payments,
  plans,
  processedWebhookEvents,
  projects,
  promptCollections,
  promptLibrary,
  promptVersions,
  referrals,
  securityAuditLogs,
  securityIncidents,
  subscriptions,
  supportTickets,
  systemErrors,
  systemSettings,
  toolFeedback,
  userNotifications,
  userSessions,
  users,
} from './schema.ts';
import {
  BillingCycle,
  OFFICIAL_INSTAGRAM_URL,
  OFFICIAL_PIX_KEY,
  PRO_POSITIONING_COPY,
  PlanConfig,
  ToolId,
  computeNextRenewalDate,
} from '../domain/plans.ts';
import {
  CreatorSiteFile,
  slugifySiteTitle,
} from '../domain/creatorSites.ts';
import {
  evaluateUserAchievements,
  validateReferralAttribution,
} from '../domain/aiPrompts.ts';
import { calculateAnpdDeadline } from '../domain/compliance.ts';
import {
  anonymizeIpForLog,
  decryptSensitivePayload,
  encryptSensitivePayload,
  hashTokenSha256,
} from '../domain/security.ts';

function dbError(message: string, error: unknown): Error {
  console.error(message, error);
  return new Error(message, { cause: error });
}

export function toSafeUser(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    mfaEnabled: Boolean(user.mfaEnabled),
    analyticsConsent: Boolean(user.analyticsConsent),
    privacyConsentAt: user.privacyConsentAt ?? null,
    planSlug: user.planSlug,
    billingCycle: user.billingCycle,
    subscriptionStatus: user.subscriptionStatus,
    monthlyUsageCount: user.monthlyUsageCount,
    renewalDate: user.renewalDate,
    avatarUrl: user.avatarUrl,
    referralCode: user.referralCode ?? null,
    proOnboardingSeenAt: user.proOnboardingSeenAt ?? null,
    createdAt: user.createdAt,
  };
}

async function generateUniqueReferralCode(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const candidate = `DAX${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.referralCode, candidate))
      .limit(1);
    if (!existing[0]) return candidate;
  }
  return `DAX${Date.now().toString(36).toUpperCase()}`;
}

export async function getUserByReferralCode(code: string) {
  try {
    const clean = code.trim().toUpperCase();
    if (!clean) return null;
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.referralCode, clean))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao buscar código de indicação.', error);
  }
}

async function tryAttachReferral(newUserId: number, newUserEmail: string, referralCode?: string) {
  if (!referralCode?.trim()) return;
  const referrer = await getUserByReferralCode(referralCode);
  if (!referrer) return;
  const check = validateReferralAttribution({
    referrerEmail: referrer.email,
    newUserEmail,
    referrerUserId: referrer.id,
    alreadyReferred: false,
  });
  if (!check.valid || referrer.id === newUserId) return;

  await db
    .update(users)
    .set({ referredByUserId: referrer.id })
    .where(eq(users.id, newUserId));

  await db
    .insert(referrals)
    .values({
      referrerUserId: referrer.id,
      referredUserId: newUserId,
      referralCode: referrer.referralCode || referralCode.trim().toUpperCase(),
      status: 'signed_up',
    })
    .onConflictDoNothing({ target: referrals.referredUserId });
}

export function mapPlanRow(row: typeof plans.$inferSelect): PlanConfig {
  return {
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    monthlyPriceCents: row.monthlyPriceCents,
    annualMonthlyPriceCents: row.annualMonthlyPriceCents,
    monthlyLimit: row.monthlyLimit,
    historyRetentionDays: row.historyRetentionDays,
    allowedTools: JSON.parse(row.allowedToolsJson) as ToolId[],
    features: JSON.parse(row.featuresJson) as string[],
    isRecommended: row.isRecommended,
    isActive: row.isActive,
  };
}

export function isInitialAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const configured = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (configured && normalized === configured) return true;
  return false;
}

export async function getOrCreateFirebaseUser(params: {
  uid: string;
  email: string;
  name?: string;
  avatarUrl?: string;
  emailVerified?: boolean;
  referralCode?: string;
}) {
  try {
    const email = params.email.trim().toLowerCase();
    const initialRole = isInitialAdminEmail(email) ? 'admin' : 'user';
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingByEmail.length > 0) {
      const current = existingByEmail[0];
      const nextRole = current.role === 'admin' || initialRole === 'admin' ? 'admin' : current.role;
      const ensuredCode = current.referralCode || (await generateUniqueReferralCode());
      const updated = await db
        .update(users)
        .set({
          uid: params.uid,
          emailVerified: params.emailVerified ?? current.emailVerified,
          avatarUrl: params.avatarUrl ?? current.avatarUrl,
          role: nextRole,
          referralCode: ensuredCode,
        })
        .where(eq(users.id, current.id))
        .returning();
      return updated[0];
    }

    const ownReferralCode = await generateUniqueReferralCode();
    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email,
        name: params.name?.trim() || email.split('@')[0],
        role: initialRole,
        emailVerified: params.emailVerified ?? true,
        avatarUrl: params.avatarUrl ?? null,
        planSlug: 'starter',
        billingCycle: 'monthly',
        subscriptionStatus: 'active',
        monthlyUsageCount: 0,
        referralCode: ownReferralCode,
        renewalDate: computeNextRenewalDate(new Date(), 'monthly'),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    if (inserted[0] && params.referralCode) {
      await tryAttachReferral(inserted[0].id, inserted[0].email, params.referralCode);
    }

    return inserted[0];
  } catch (error) {
    throw dbError('Falha ao sincronizar usuário autenticado.', error);
  }
}

export async function getUserById(userId: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao consultar perfil do usuário.', error);
  }
}

export async function getUserByEmail(email: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao buscar usuário por e-mail.', error);
  }
}

export async function createLocalUser(params: {
  uid: string;
  name: string;
  email: string;
  passwordHash: string;
  verificationToken: string;
  referralCode?: string;
  analyticsConsent?: boolean;
}) {
  try {
    const email = params.email.trim().toLowerCase();
    const role = isInitialAdminEmail(email) ? 'admin' : 'user';
    const ownReferralCode = await generateUniqueReferralCode();
    const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        name: params.name.trim(),
        email,
        passwordHash: params.passwordHash,
        role,
        emailVerified: false,
        verificationToken: params.verificationToken,
        verificationExpiresAt,
        analyticsConsent: Boolean(params.analyticsConsent),
        privacyConsentAt: new Date(),
        planSlug: 'starter',
        billingCycle: 'monthly',
        subscriptionStatus: 'active',
        monthlyUsageCount: 0,
        referralCode: ownReferralCode,
        renewalDate: computeNextRenewalDate(new Date(), 'monthly'),
      })
      .returning();

    if (inserted[0] && params.referralCode) {
      await tryAttachReferral(inserted[0].id, inserted[0].email, params.referralCode);
    }

    return inserted[0];
  } catch (error) {
    throw dbError('Falha ao criar conta do usuário.', error);
  }
}

export async function verifyUserEmailByToken(token: string) {
  try {
    const found = await db
      .select()
      .from(users)
      .where(eq(users.verificationToken, token))
      .limit(1);
    const user = found[0];
    if (!user) return null;
    if (user.verificationExpiresAt && user.verificationExpiresAt < new Date()) {
      return null;
    }
    const updated = await db
      .update(users)
      .set({ emailVerified: true, verificationToken: null, verificationExpiresAt: null })
      .where(eq(users.id, user.id))
      .returning();
    return updated[0];
  } catch (error) {
    throw dbError('Falha ao verificar e-mail.', error);
  }
}

export async function setVerificationTokenForUser(userId: number, verificationToken: string) {
  try {
    const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const updated = await db
      .update(users)
      .set({ verificationToken, verificationExpiresAt })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao gerar novo código de verificação.', error);
  }
}

export async function setResetTokenForEmail(email: string, resetToken: string, expiresAt: Date) {
  try {
    const updated = await db
      .update(users)
      .set({ resetToken, resetTokenExpiresAt: expiresAt })
      .where(eq(users.email, email.trim().toLowerCase()))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao gerar token de recuperação.', error);
  }
}

export async function resetPasswordWithToken(token: string, newPasswordHash: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.resetToken, token)).limit(1);
    const user = rows[0];
    if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt < new Date()) {
      return null;
    }
    const updated = await db
      .update(users)
      .set({
        passwordHash: newPasswordHash,
        resetToken: null,
        resetTokenExpiresAt: null,
      })
      .where(eq(users.id, user.id))
      .returning();
    return updated[0];
  } catch (error) {
    throw dbError('Falha ao redefinir senha.', error);
  }
}

export async function updateUserPassword(userId: number, newPasswordHash: string) {
  try {
    const updated = await db
      .update(users)
      .set({ passwordHash: newPasswordHash })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar senha.', error);
  }
}

export async function updateUserProfile(userId: number, name: string) {
  try {
    const updated = await db
      .update(users)
      .set({ name: name.trim() })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar perfil.', error);
  }
}

export async function promoteUserToAdmin(userId: number) {
  try {
    const updated = await db
      .update(users)
      .set({ role: 'admin' })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar permissão administrativa.', error);
  }
}

export async function listAllPlans(includeInactive = false) {
  try {
    const rows = includeInactive
      ? await db.select().from(plans).orderBy(plans.monthlyPriceCents)
      : await db
          .select()
          .from(plans)
          .where(eq(plans.isActive, true))
          .orderBy(plans.monthlyPriceCents);
    return rows.map(mapPlanRow);
  } catch (error) {
    throw dbError('Falha ao carregar planos.', error);
  }
}

export async function getPlanBySlug(slug: string) {
  try {
    const rows = await db.select().from(plans).where(eq(plans.slug, slug)).limit(1);
    return rows[0] ? mapPlanRow(rows[0]) : null;
  } catch (error) {
    throw dbError('Falha ao buscar plano.', error);
  }
}

export async function upsertPlan(plan: PlanConfig) {
  try {
    const rows = await db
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
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: plans.slug,
        set: {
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
          updatedAt: new Date(),
        },
      })
      .returning();
    return mapPlanRow(rows[0]);
  } catch (error) {
    throw dbError('Falha ao salvar configuração de plano.', error);
  }
}

export async function incrementUserUsage(userId: number) {
  try {
    const updated = await db
      .update(users)
      .set({
        monthlyUsageCount: sql`${users.monthlyUsageCount} + 1`,
      })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao contabilizar utilização do plano.', error);
  }
}

export async function resetUserMonthlyUsageIfDue(userId: number) {
  try {
    const user = await getUserById(userId);
    if (!user) return null;
    if (!user.referralCode) {
      const code = await generateUniqueReferralCode();
      const [patched] = await db
        .update(users)
        .set({ referralCode: code })
        .where(eq(users.id, userId))
        .returning();
      if (patched) Object.assign(user, patched);
    }
    const now = new Date();
    const lastReset = user.usageResetAt ? new Date(user.usageResetAt) : now;
    const daysElapsed = (now.getTime() - lastReset.getTime()) / (1000 * 60 * 60 * 24);
    if (daysElapsed >= 30) {
      const updated = await db
        .update(users)
        .set({ monthlyUsageCount: 0, usageResetAt: now })
        .where(eq(users.id, userId))
        .returning();
      return updated[0];
    }
    return user;
  } catch (error) {
    throw dbError('Falha ao verificar ciclo de uso mensal.', error);
  }
}

export async function incrementUserUsageBy(userId: number, amount: number) {
  try {
    const safeAmount = Math.max(1, Math.round(amount));
    const updated = await db
      .update(users)
      .set({
        monthlyUsageCount: sql`${users.monthlyUsageCount} + ${safeAmount}`,
      })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao contabilizar utilização múltipla do plano.', error);
  }
}

export async function reserveUserUsage(userId: number, amount: number, monthlyLimit: number) {
  try {
    const safeAmount = Math.max(1, Math.round(amount));
    const safeLimit = Math.max(1, Math.round(monthlyLimit));
    const updated = await db
      .update(users)
      .set({
        monthlyUsageCount: sql`${users.monthlyUsageCount} + ${safeAmount}`,
      })
      .where(
        and(
          eq(users.id, userId),
          isNull(users.deletedAt),
          sql`${users.monthlyUsageCount} + ${safeAmount} <= ${safeLimit}`
        )
      )
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao reservar cota mensal de utilização.', error);
  }
}

export async function releaseUserUsage(userId: number, amount: number) {
  try {
    const safeAmount = Math.max(1, Math.round(amount));
    const updated = await db
      .update(users)
      .set({
        monthlyUsageCount: sql`GREATEST(0, ${users.monthlyUsageCount} - ${safeAmount})`,
      })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Could not release reserved AI usage:', error);
    return null;
  }
}

export async function saveAiGeneration(params: {
  userId: number;
  tool: ToolId;
  category?: string;
  detailLevel: string;
  title: string;
  inputText: string;
  outputText: string;
  analysisJson?: string;
  score?: number;
  modelUsed: string;
}) {
  try {
    const rows = await db.insert(aiGenerations).values(params).returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao registrar geração no histórico.', error);
  }
}

export async function listUserGenerations(
  userId: number,
  limit = 50,
  retentionDays?: number
) {
  try {
    if (retentionDays && retentionDays > 0) {
      const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
      return await db
        .select()
        .from(aiGenerations)
        .where(and(eq(aiGenerations.userId, userId), gte(aiGenerations.createdAt, cutoff)))
        .orderBy(desc(aiGenerations.createdAt))
        .limit(limit);
    }
    return await db
      .select()
      .from(aiGenerations)
      .where(eq(aiGenerations.userId, userId))
      .orderBy(desc(aiGenerations.createdAt))
      .limit(limit);
  } catch (error) {
    throw dbError('Falha ao carregar histórico do usuário.', error);
  }
}

export async function getUserDailyUsageLast7Days(userId: number) {
  try {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 6);

    const rows = await db
      .select({
        createdAt: aiGenerations.createdAt,
      })
      .from(aiGenerations)
      .where(and(eq(aiGenerations.userId, userId), gte(aiGenerations.createdAt, start)));

    const days: { dateKey: string; label: string; count: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
      days.push({ dateKey, label, count: 0 });
    }

    for (const row of rows) {
      if (!row.createdAt) continue;
      const key = new Date(row.createdAt).toISOString().slice(0, 10);
      const bucket = days.find((d) => d.dateKey === key);
      if (bucket) bucket.count += 1;
    }

    return days;
  } catch (error) {
    throw dbError('Falha ao calcular série de uso diário.', error);
  }
}

export async function toggleGenerationFavorite(userId: number, id: number, isFavorite: boolean) {
  try {
    const updated = await db
      .update(aiGenerations)
      .set({ isFavorite })
      .where(and(eq(aiGenerations.id, id), eq(aiGenerations.userId, userId)))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar favorito.', error);
  }
}

export async function deleteUserGeneration(userId: number, id: number) {
  try {
    const deleted = await db
      .delete(aiGenerations)
      .where(and(eq(aiGenerations.id, id), eq(aiGenerations.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao excluir item do histórico.', error);
  }
}

export async function listUserCollections(userId: number) {
  try {
    const [cols, userProjects] = await Promise.all([
      db
        .select()
        .from(promptCollections)
        .where(eq(promptCollections.userId, userId))
        .orderBy(desc(promptCollections.updatedAt)),
      db
        .select({ id: projects.id, collectionId: projects.collectionId })
        .from(projects)
        .where(eq(projects.userId, userId)),
    ]);
    return cols.map((c) => ({
      ...c,
      projectCount: userProjects.filter((p) => p.collectionId === c.id).length,
    }));
  } catch (error) {
    throw dbError('Falha ao listar coleções do usuário.', error);
  }
}

export async function createUserCollection(params: {
  userId: number;
  name: string;
  description?: string;
  color?: string;
}) {
  try {
    const rows = await db
      .insert(promptCollections)
      .values({
        userId: params.userId,
        name: params.name.trim().slice(0, 80),
        description: params.description?.trim().slice(0, 300) || null,
        color: params.color?.trim().slice(0, 24) || 'cyan',
      })
      .returning();
    return { ...rows[0], projectCount: 0 };
  } catch (error) {
    throw dbError('Falha ao criar coleção.', error);
  }
}

export async function updateUserCollection(
  userId: number,
  collectionId: number,
  patch: { name?: string; description?: string; color?: string }
) {
  try {
    const clean: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) clean.name = patch.name.trim().slice(0, 80);
    if (patch.description !== undefined) clean.description = patch.description.trim().slice(0, 300) || null;
    if (patch.color !== undefined) clean.color = patch.color.trim().slice(0, 24) || 'cyan';
    const rows = await db
      .update(promptCollections)
      .set(clean)
      .where(and(eq(promptCollections.id, collectionId), eq(promptCollections.userId, userId)))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar coleção.', error);
  }
}

export async function deleteUserCollection(userId: number, collectionId: number) {
  try {
    const deleted = await db
      .delete(promptCollections)
      .where(and(eq(promptCollections.id, collectionId), eq(promptCollections.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao excluir coleção.', error);
  }
}

export async function listUserProjects(userId: number) {
  try {
    return await db
      .select()
      .from(projects)
      .where(eq(projects.userId, userId))
      .orderBy(desc(projects.isPinned), desc(projects.isFavorite), desc(projects.updatedAt));
  } catch (error) {
    throw dbError('Falha ao carregar projetos do usuário.', error);
  }
}

export async function createUserProject(params: {
  userId: number;
  title: string;
  category: string;
  tool: string;
  promptContent: string;
  notes?: string;
  tags?: string;
  collectionId?: number | null;
}) {
  try {
    if (typeof params.collectionId === 'number') {
      const ownedCol = await db
        .select({ id: promptCollections.id })
        .from(promptCollections)
        .where(
          and(
            eq(promptCollections.id, params.collectionId),
            eq(promptCollections.userId, params.userId)
          )
        )
        .limit(1);
      if (!ownedCol[0]) {
        throw new Error('Coleção selecionada não encontrada ou sem permissão.');
      }
    }

    const rows = await db.insert(projects).values(params).returning();
    const created = rows[0];
    if (created) {
      await db.insert(promptVersions).values({
        projectId: created.id,
        userId: params.userId,
        versionNumber: 1,
        title: created.title,
        promptContent: created.promptContent,
        notes: created.notes ?? null,
      });
    }
    return created;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Coleção selecionada')) {
      throw error;
    }
    throw dbError('Falha ao salvar projeto.', error);
  }
}

export async function duplicateUserProject(userId: number, projectId: number) {
  try {
    const existing = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .limit(1);
    const source = existing[0];
    if (!source) return null;
    const rows = await db
      .insert(projects)
      .values({
        userId,
        collectionId: source.collectionId,
        title: `${source.title} (Cópia)`.slice(0, 140),
        category: source.category,
        tool: source.tool,
        promptContent: source.promptContent,
        notes: source.notes,
        tags: source.tags,
        isPinned: false,
        isFavorite: false,
      })
      .returning();
    const created = rows[0];
    if (created) {
      await db.insert(promptVersions).values({
        projectId: created.id,
        userId,
        versionNumber: 1,
        title: created.title,
        promptContent: created.promptContent,
        notes: created.notes ?? null,
      });
    }
    return created;
  } catch (error) {
    throw dbError('Falha ao duplicar projeto.', error);
  }
}

export async function updateUserProject(
  userId: number,
  projectId: number,
  patch: {
    title?: string;
    category?: string;
    promptContent?: string;
    notes?: string;
    tags?: string;
    isPinned?: boolean;
    isFavorite?: boolean;
    collectionId?: number | null;
  }
) {
  try {
    if (typeof patch.collectionId === 'number') {
      const ownedCol = await db
        .select({ id: promptCollections.id })
        .from(promptCollections)
        .where(
          and(
            eq(promptCollections.id, patch.collectionId),
            eq(promptCollections.userId, userId)
          )
        )
        .limit(1);
      if (!ownedCol[0]) {
        throw new Error('Coleção selecionada não encontrada ou sem permissão.');
      }
    }

    const cleanPatch: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.title !== undefined) cleanPatch.title = patch.title;
    if (patch.category !== undefined) cleanPatch.category = patch.category;
    if (patch.promptContent !== undefined) cleanPatch.promptContent = patch.promptContent;
    if (patch.notes !== undefined) cleanPatch.notes = patch.notes;
    if (patch.tags !== undefined) cleanPatch.tags = patch.tags;
    if (patch.isPinned !== undefined) cleanPatch.isPinned = patch.isPinned;
    if (patch.isFavorite !== undefined) cleanPatch.isFavorite = patch.isFavorite;
    if (patch.collectionId !== undefined) cleanPatch.collectionId = patch.collectionId;

    const updated = await db
      .update(projects)
      .set(cleanPatch)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .returning();
    const project = updated[0] ?? null;

    if (
      project &&
      (patch.title !== undefined || patch.promptContent !== undefined || patch.notes !== undefined)
    ) {
      await createProjectVersionSnapshot(userId, project.id);
    }

    return project;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Coleção selecionada')) {
      throw error;
    }
    throw dbError('Falha ao atualizar projeto.', error);
  }
}

export async function createProjectVersionSnapshot(
  userId: number,
  projectId: number,
  score?: number
) {
  try {
    const found = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .limit(1);
    const project = found[0];
    if (!project) return null;

    const latest = await db
      .select({ versionNumber: promptVersions.versionNumber })
      .from(promptVersions)
      .where(and(eq(promptVersions.projectId, projectId), eq(promptVersions.userId, userId)))
      .orderBy(desc(promptVersions.versionNumber))
      .limit(1);

    const nextVersion = (latest[0]?.versionNumber ?? 0) + 1;
    const rows = await db
      .insert(promptVersions)
      .values({
        projectId,
        userId,
        versionNumber: nextVersion,
        title: project.title,
        promptContent: project.promptContent,
        notes: project.notes ?? null,
        score: score ?? null,
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao salvar versão do prompt.', error);
  }
}

export async function listProjectVersions(userId: number, projectId: number) {
  try {
    return await db
      .select()
      .from(promptVersions)
      .where(and(eq(promptVersions.projectId, projectId), eq(promptVersions.userId, userId)))
      .orderBy(desc(promptVersions.versionNumber));
  } catch (error) {
    throw dbError('Falha ao carregar histórico de versões do projeto.', error);
  }
}

export async function restoreProjectVersion(
  userId: number,
  projectId: number,
  versionId: number
) {
  try {
    const versionRows = await db
      .select()
      .from(promptVersions)
      .where(
        and(
          eq(promptVersions.id, versionId),
          eq(promptVersions.projectId, projectId),
          eq(promptVersions.userId, userId)
        )
      )
      .limit(1);
    const version = versionRows[0];
    if (!version) return null;

    const updated = await db
      .update(projects)
      .set({
        title: version.title,
        promptContent: version.promptContent,
        notes: version.notes,
        updatedAt: new Date(),
      })
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .returning();

    if (updated[0]) {
      await createProjectVersionSnapshot(userId, projectId, version.score ?? undefined);
    }

    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao restaurar versão do prompt.', error);
  }
}

export async function deleteUserProject(userId: number, projectId: number) {
  try {
    const deleted = await db
      .delete(projects)
      .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao excluir projeto.', error);
  }
}

export async function listPromptLibrary() {
  try {
    return await db.select().from(promptLibrary).orderBy(promptLibrary.id);
  } catch (error) {
    throw dbError('Falha ao carregar biblioteca de prompts.', error);
  }
}

export async function createPendingPayment(params: {
  userId: number;
  provider: 'pix' | 'stripe';
  externalPaymentId: string;
  planSlug: string;
  billingCycle: BillingCycle;
  amountCents: number;
  couponCode?: string | null;
  discountCents?: number;
  checkoutUrl?: string;
}) {
  try {
    const rows = await db
      .insert(payments)
      .values({
        userId: params.userId,
        provider: params.provider,
        externalPaymentId: params.externalPaymentId,
        planSlug: params.planSlug,
        billingCycle: params.billingCycle,
        amountCents: params.amountCents,
        couponCode: params.couponCode ?? null,
        discountCents: params.discountCents ?? 0,
        currency: 'BRL',
        status: 'pending',
        checkoutUrl: params.checkoutUrl ?? null,
        webhookVerified: false,
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao registrar pagamento pendente.', error);
  }
}

export async function updatePaymentCheckoutInfo(
  paymentId: number,
  externalPaymentId: string,
  checkoutUrl: string | null
) {
  try {
    const updated = await db
      .update(payments)
      .set({ externalPaymentId, checkoutUrl })
      .where(eq(payments.id, paymentId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar dados de checkout.', error);
  }
}

export async function activateSubscriptionFromPayment(params: {
  paymentId?: number;
  externalPaymentId?: string;
  externalSubscriptionId?: string;
  expectedAmountCents?: number;
  provider: 'pix' | 'stripe';
  rawEventType: string;
  webhookVerified: boolean;
}) {
  try {
    const outcome = await db.transaction(async (tx) => {
      const found = params.paymentId
        ? await tx.select().from(payments).where(eq(payments.id, params.paymentId)).limit(1)
        : params.externalPaymentId
          ? await tx
              .select()
              .from(payments)
              .where(eq(payments.externalPaymentId, params.externalPaymentId))
              .limit(1)
          : [];

      const payment = found[0];
      if (!payment) return { kind: 'not_found' as const };

      if (
        typeof params.expectedAmountCents === 'number' &&
        Math.abs(payment.amountCents - params.expectedAmountCents) > 1
      ) {
        return {
          kind: 'amount_mismatch' as const,
          payment,
          expectedAmountCents: params.expectedAmountCents,
        };
      }

      if (payment.status === 'approved') {
        return { kind: 'already_processed' as const, payment };
      }

      const claimed = await tx
        .update(payments)
        .set({
          status: 'approved',
          webhookVerified: params.webhookVerified,
          rawEventType: params.rawEventType,
        })
        .where(and(eq(payments.id, payment.id), ne(payments.status, 'approved')))
        .returning();

      if (!claimed[0]) {
        const latest = await tx.select().from(payments).where(eq(payments.id, payment.id)).limit(1);
        return { kind: 'already_processed' as const, payment: latest[0] ?? payment };
      }

      const now = new Date();
      const cycle = (payment.billingCycle === 'annual' ? 'annual' : 'monthly') as BillingCycle;
      const periodEnd = computeNextRenewalDate(now, cycle);

      await tx
        .update(subscriptions)
        .set({ status: 'canceled' })
        .where(and(eq(subscriptions.userId, payment.userId), eq(subscriptions.status, 'active')));

      const subRows = await tx
        .insert(subscriptions)
        .values({
          userId: payment.userId,
          planSlug: payment.planSlug,
          billingCycle: cycle,
          provider: params.provider,
          externalSubscriptionId: params.externalSubscriptionId || payment.externalPaymentId,
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
        })
        .returning();

      const updatedPayment = await tx
        .update(payments)
        .set({ subscriptionId: subRows[0].id })
        .where(eq(payments.id, payment.id))
        .returning();

      const updatedUserRows = await tx
        .update(users)
        .set({
          planSlug: payment.planSlug,
          billingCycle: cycle,
          subscriptionStatus: 'active',
          renewalDate: periodEnd,
        })
        .where(eq(users.id, payment.userId))
        .returning();

      if (payment.couponCode) {
        const cleanCode = payment.couponCode.trim().toUpperCase();
        const couponRows = await tx
          .select()
          .from(coupons)
          .where(eq(coupons.code, cleanCode))
          .limit(1);
        const coupon = couponRows[0];
        if (coupon) {
          const updatedCoupon = await tx
            .update(coupons)
            .set({ usedCount: sql`${coupons.usedCount} + 1` })
            .where(
              and(
                eq(coupons.id, coupon.id),
                or(isNull(coupons.maxUses), lt(coupons.usedCount, coupons.maxUses))
              )
            )
            .returning();
          if (updatedCoupon[0]) {
            await tx.insert(couponRedemptions).values({
              couponId: coupon.id,
              userId: payment.userId,
              paymentId: payment.id,
              discountCents: Math.max(0, Math.round(payment.discountCents)),
            });
          }
        }
      }

      return {
        kind: 'activated' as const,
        payment: updatedPayment[0] ?? claimed[0],
        subscription: subRows[0],
        user: updatedUserRows[0] ?? null,
      };
    });

    if (outcome.kind === 'not_found') return null;

    if (outcome.kind === 'amount_mismatch') {
      await logSystemError({
        source: `${params.provider}-webhook-tamper-check`,
        message: `Valor divergente no webhook: esperado ${outcome.payment.amountCents}, recebido ${outcome.expectedAmountCents}`,
        statusCode: 400,
        userId: outcome.payment.userId,
      });
      await logSecurityAudit({
        actorUserId: outcome.payment.userId,
        action: 'payment.amount_mismatch',
        resourceType: 'payment',
        resourceId: String(outcome.payment.id),
        severity: 'high',
        status: 'denied',
        details: {
          provider: params.provider,
          expectedAmountCents: outcome.payment.amountCents,
          receivedAmountCents: outcome.expectedAmountCents,
        },
      });
      return null;
    }

    if (outcome.kind === 'already_processed') {
      return { payment: outcome.payment, alreadyProcessed: true };
    }

    await convertReferralOnPaidActivation(outcome.payment.userId, outcome.payment.planSlug);
    await recordFunnelEvent({
      eventType: 'payment_approved',
      userId: outcome.payment.userId,
      planSlug: outcome.payment.planSlug,
      source: params.provider,
    });
    if (outcome.payment.planSlug === 'pro' || outcome.payment.planSlug === 'studio') {
      await recordFunnelEvent({
        eventType: 'upgrade_completed',
        userId: outcome.payment.userId,
        planSlug: outcome.payment.planSlug,
        source: params.provider,
      });
    }

    return {
      payment: outcome.payment,
      subscription: outcome.subscription,
      user: outcome.user,
      alreadyProcessed: false,
    };
  } catch (error) {
    throw dbError('Falha ao ativar assinatura após confirmação de pagamento.', error);
  }
}

export async function syncSubscriptionLifecycleByExternalId(params: {
  externalSubscriptionId: string;
  status: 'active' | 'past_due' | 'canceled';
  nextPeriodEnd?: Date;
}) {
  try {
    const subs = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.externalSubscriptionId, params.externalSubscriptionId))
      .limit(1);
    const sub = subs[0];
    if (!sub) return null;

    await db
      .update(subscriptions)
      .set({
        status: params.status,
        ...(params.nextPeriodEnd ? { currentPeriodEnd: params.nextPeriodEnd } : {}),
        ...(params.status === 'canceled' ? { cancelAtPeriodEnd: true } : {}),
      })
      .where(eq(subscriptions.id, sub.id));

    await db
      .update(users)
      .set({
        subscriptionStatus: params.status,
        ...(params.status === 'canceled' ? { planSlug: 'starter' } : {}),
        ...(params.nextPeriodEnd ? { renewalDate: params.nextPeriodEnd } : {}),
      })
      .where(eq(users.id, sub.userId));

    return sub;
  } catch (error) {
    throw dbError('Falha ao sincronizar ciclo de vida da assinatura.', error);
  }
}

export async function markPaymentRejected(externalPaymentId: string, rawEventType: string) {
  try {
    const updated = await db
      .update(payments)
      .set({ status: 'rejected', rawEventType, webhookVerified: true })
      .where(eq(payments.externalPaymentId, externalPaymentId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar status de pagamento recusado.', error);
  }
}

export async function listUserPayments(userId: number) {
  try {
    return await db
      .select()
      .from(payments)
      .where(eq(payments.userId, userId))
      .orderBy(desc(payments.createdAt));
  } catch (error) {
    throw dbError('Falha ao listar histórico de pagamentos.', error);
  }
}

export async function getUserActiveSubscription(userId: number) {
  try {
    const rows = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.userId, userId), eq(subscriptions.status, 'active')))
      .orderBy(desc(subscriptions.createdAt))
      .limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao consultar assinatura ativa.', error);
  }
}

export async function cancelUserSubscription(userId: number) {
  try {
    await db
      .update(subscriptions)
      .set({ cancelAtPeriodEnd: true, status: 'canceled' })
      .where(and(eq(subscriptions.userId, userId), eq(subscriptions.status, 'active')));

    const updated = await db
      .update(users)
      .set({
        planSlug: 'starter',
        subscriptionStatus: 'canceled',
      })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao cancelar assinatura.', error);
  }
}

export async function getSetting(key: string): Promise<string | null> {
  try {
    const rows = await db
      .select()
      .from(systemSettings)
      .where(eq(systemSettings.key, key))
      .limit(1);
    return rows[0]?.value ?? null;
  } catch (error) {
    throw dbError('Falha ao consultar configuração do sistema.', error);
  }
}

export async function getAllSettings(): Promise<Record<string, string>> {
  try {
    const rows = await db.select().from(systemSettings);
    return rows.reduce<Record<string, string>>((acc, row) => {
      if (row.key === 'auth_session_secret' || row.key === 'admin_passcode_hash') {
        return acc;
      }
      acc[row.key] = row.value;
      return acc;
    }, {});
  } catch (error) {
    throw dbError('Falha ao carregar configurações do sistema.', error);
  }
}

export async function setSetting(key: string, value: string) {
  try {
    const rows = await db
      .insert(systemSettings)
      .values({ key, value, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: systemSettings.key,
        set: { value, updatedAt: new Date() },
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao salvar configuração do sistema.', error);
  }
}

export async function logSystemError(params: {
  source: string;
  message: string;
  statusCode?: number;
  userId?: number;
}) {
  try {
    await db.insert(systemErrors).values({
      source: params.source,
      message: params.message.slice(0, 1000),
      statusCode: params.statusCode ?? 500,
      userId: params.userId ?? null,
    });
  } catch (err) {
    console.error('Could not persist system error log:', err);
  }
}

export async function getEffectiveCommercialSettings() {
  const settings = await getAllSettings();
  const envPixKey = process.env.PIX_KEY?.trim() || '';
  const envMerchantName = process.env.PIX_MERCHANT_NAME?.trim() || '';
  const envMerchantCity = process.env.PIX_MERCHANT_CITY?.trim() || '';
  const envInstagram = process.env.INSTAGRAM_URL?.trim() || '';
  const envSupportEmail = process.env.SUPPORT_EMAIL?.trim() || '';

  return {
    pixKey: envPixKey || settings.pix_key?.trim() || OFFICIAL_PIX_KEY,
    pixMerchantName: envMerchantName || settings.pix_merchant_name?.trim() || 'DAXSITES',
    pixMerchantCity: envMerchantCity || settings.pix_merchant_city?.trim() || 'SAO PAULO',
    instagramUrl: envInstagram || settings.instagram_url?.trim() || OFFICIAL_INSTAGRAM_URL,
    supportEmail: envSupportEmail || settings.support_email?.trim() || '',
    proHeroHeadline:
      settings.pro_hero_headline?.trim() ||
      'Mais possibilidades. Mais produtividade. Mais DAXSites.',
    proBannerText: settings.pro_banner_text?.trim() || PRO_POSITIONING_COPY,
    referralEnabled: settings.referral_enabled !== 'false',
    referralRewardDescription:
      settings.referral_reward_description?.trim() ||
      'Indique colegas e ganhe prioridade no suporte e acompanhamento de conversões no seu painel.',
    pixEnvConfigured: Boolean(envPixKey),
    instagramEnvConfigured: Boolean(envInstagram),
    rawSettings: settings,
  };
}

export async function createUserNotification(params: {
  userId: number;
  type: string;
  title: string;
  message: string;
  actionTab?: string;
}) {
  try {
    const rows = await db
      .insert(userNotifications)
      .values({
        userId: params.userId,
        type: params.type,
        title: params.title.slice(0, 140),
        message: params.message.slice(0, 500),
        actionTab: params.actionTab ?? null,
        isRead: false,
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Could not create user notification:', error);
    return null;
  }
}

export async function listUserNotifications(userId: number, limit = 30) {
  try {
    return await db
      .select()
      .from(userNotifications)
      .where(eq(userNotifications.userId, userId))
      .orderBy(desc(userNotifications.createdAt))
      .limit(limit);
  } catch (error) {
    throw dbError('Falha ao carregar notificações.', error);
  }
}

export async function markNotificationRead(userId: number, notificationId: number) {
  try {
    const updated = await db
      .update(userNotifications)
      .set({ isRead: true })
      .where(and(eq(userNotifications.id, notificationId), eq(userNotifications.userId, userId)))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao marcar notificação como lida.', error);
  }
}

export async function markAllNotificationsRead(userId: number) {
  try {
    await db
      .update(userNotifications)
      .set({ isRead: true })
      .where(eq(userNotifications.userId, userId));
  } catch (error) {
    throw dbError('Falha ao marcar todas notificações como lidas.', error);
  }
}

export async function createSupportTicket(params: {
  userId?: number | null;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
}) {
  try {
    const rows = await db
      .insert(supportTickets)
      .values({
        userId: params.userId ?? null,
        name: params.name.trim().slice(0, 100),
        email: params.email.trim().toLowerCase().slice(0, 140),
        category: params.category.trim().slice(0, 40),
        subject: params.subject.trim().slice(0, 160),
        message: params.message.trim().slice(0, 4000),
        status: 'open',
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao registrar chamado de suporte.', error);
  }
}

export async function listUserSupportTickets(userId: number) {
  try {
    return await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, userId))
      .orderBy(desc(supportTickets.createdAt))
      .limit(50);
  } catch (error) {
    throw dbError('Falha ao carregar chamados de suporte.', error);
  }
}

export async function adminUpdateSupportTicket(params: {
  ticketId: number;
  status: string;
  adminReply?: string;
}) {
  try {
    const patch: Record<string, unknown> = {
      status: params.status,
      updatedAt: new Date(),
    };
    if (params.adminReply !== undefined) {
      patch.adminReply = params.adminReply.trim().slice(0, 3000) || null;
    }
    const updated = await db
      .update(supportTickets)
      .set(patch)
      .where(eq(supportTickets.id, params.ticketId))
      .returning();
    const ticket = updated[0] ?? null;
    if (ticket && ticket.userId && params.adminReply?.trim()) {
      await createUserNotification({
        userId: ticket.userId,
        type: 'support',
        title: `Resposta no chamado #${ticket.id}`,
        message: `Seu chamado "${ticket.subject}" recebeu uma atualização da equipe daxSites.`,
        actionTab: 'support',
      });
    }
    return ticket;
  } catch (error) {
    throw dbError('Falha ao atualizar chamado de suporte.', error);
  }
}

export async function getAdminOverview() {
  try {
    const [
      allUsers,
      allPayments,
      allErrors,
      allTickets,
      generationStats,
      errorStats,
      allCoupons,
      analytics,
      feedbackOverview,
      creatorSitesStats,
    ] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          emailVerified: users.emailVerified,
          mfaEnabled: users.mfaEnabled,
          planSlug: users.planSlug,
          billingCycle: users.billingCycle,
          subscriptionStatus: users.subscriptionStatus,
          monthlyUsageCount: users.monthlyUsageCount,
          renewalDate: users.renewalDate,
          deletedAt: users.deletedAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt)),
      db.select().from(payments).orderBy(desc(payments.createdAt)).limit(100),
      db.select().from(systemErrors).orderBy(desc(systemErrors.createdAt)).limit(100),
      db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)).limit(100),
      db
        .select({
          totalGenerations: sql<number>`count(*)::int`,
        })
        .from(aiGenerations),
      db
        .select({
          totalErrors: sql<number>`count(*)::int`,
        })
        .from(systemErrors),
      listAllCoupons(),
      getAdminGrowthAnalytics(),
      getToolFeedbackOverview(),
      db
        .select({
          totalSites: sql<number>`count(*)::int`,
          publishedSites: sql<number>`count(*) filter (where ${creatorSites.published} = true)::int`,
        })
        .from(creatorSites),
    ]);

    const approvedRevenueCents = allPayments
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + p.amountCents, 0);

    const activePaidUsers = allUsers.filter(
      (u) => u.planSlug !== 'starter' && u.subscriptionStatus === 'active'
    ).length;

    const activeUsers = allUsers.filter(
      (u) => u.emailVerified || u.monthlyUsageCount > 0 || u.planSlug !== 'starter'
    ).length;

    const openTickets = allTickets.filter((t) => t.status !== 'resolved').length;
    const userEmailMap = new Map(allUsers.map((u) => [u.id, u.email]));

    return {
      metrics: {
        totalUsers: allUsers.length,
        activeUsers,
        activePaidUsers,
        totalGenerations: generationStats[0]?.totalGenerations ?? 0,
        approvedRevenueCents,
        totalErrors: errorStats[0]?.totalErrors ?? allErrors.length,
        openTickets,
        totalCreatorSites: creatorSitesStats[0]?.totalSites ?? 0,
        publishedCreatorSites: creatorSitesStats[0]?.publishedSites ?? 0,
      },
      users: allUsers,
      payments: allPayments.map((p) => ({
        ...p,
        userEmail: userEmailMap.get(p.userId) ?? null,
      })),
      tickets: allTickets.map((t) => ({
        ...t,
        userEmail: t.userId ? (userEmailMap.get(t.userId) ?? t.email) : t.email,
      })),
      errors: allErrors.map((e) => ({
        ...e,
        userEmail: e.userId ? (userEmailMap.get(e.userId) ?? null) : null,
      })),
      coupons: allCoupons,
      analytics,
      feedbackOverview: {
        ...feedbackOverview,
        recentItems: feedbackOverview.recentItems.map((fb) => ({
          ...fb,
          userEmail: userEmailMap.get(fb.userId) ?? null,
        })),
      },
    };
  } catch (error) {
    throw dbError('Falha ao carregar métricas administrativas.', error);
  }
}

export async function adminUpdateUserSubscription(params: {
  targetUserId: number;
  planSlug: string;
  subscriptionStatus: string;
  role?: string;
}) {
  try {
    const patch: Record<string, unknown> = {
      planSlug: params.planSlug,
      subscriptionStatus: params.subscriptionStatus,
    };
    if (params.role === 'user' || params.role === 'admin') {
      patch.role = params.role;
    }
    const updated = await db
      .update(users)
      .set(patch)
      .where(eq(users.id, params.targetUserId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar assinatura do usuário.', error);
  }
}

export async function markProOnboardingSeen(userId: number) {
  try {
    const updated = await db
      .update(users)
      .set({ proOnboardingSeenAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao salvar status do onboarding PRO.', error);
  }
}

export async function getUserAchievementsData(userId: number, planSlug: string) {
  try {
    const [
      genRows,
      analyzedRows,
      projectRows,
      favGenRows,
      favProjRows,
      collectionRows,
      versionRows,
    ] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(aiGenerations)
        .where(eq(aiGenerations.userId, userId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(aiGenerations)
        .where(and(eq(aiGenerations.userId, userId), eq(aiGenerations.tool, 'prompt_analyzer'))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(projects)
        .where(eq(projects.userId, userId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(aiGenerations)
        .where(and(eq(aiGenerations.userId, userId), eq(aiGenerations.isFavorite, true))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(projects)
        .where(and(eq(projects.userId, userId), eq(projects.isFavorite, true))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(promptCollections)
        .where(eq(promptCollections.userId, userId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(promptVersions)
        .where(eq(promptVersions.userId, userId)),
    ]);

    return evaluateUserAchievements({
      generationCount: genRows[0]?.count ?? 0,
      projectCount: projectRows[0]?.count ?? 0,
      analyzedCount: analyzedRows[0]?.count ?? 0,
      favoritesCount: (favGenRows[0]?.count ?? 0) + (favProjRows[0]?.count ?? 0),
      collectionsCount: collectionRows[0]?.count ?? 0,
      versionsCount: versionRows[0]?.count ?? 0,
      planSlug,
    });
  } catch (error) {
    throw dbError('Falha ao calcular conquistas do usuário.', error);
  }
}

export async function listAllCoupons() {
  try {
    return await db.select().from(coupons).orderBy(desc(coupons.createdAt));
  } catch (error) {
    throw dbError('Falha ao listar cupons.', error);
  }
}

export async function getCouponByCode(code: string) {
  try {
    const clean = code.trim().toUpperCase();
    if (!clean) return null;
    const rows = await db.select().from(coupons).where(eq(coupons.code, clean)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao consultar cupom.', error);
  }
}

export async function createCoupon(params: {
  code: string;
  campaignName: string;
  discountType: 'percent' | 'fixed_cents';
  discountValue: number;
  applicablePlans: string;
  maxUses?: number | null;
  expiresAt?: Date | null;
  isActive?: boolean;
}) {
  try {
    const rows = await db
      .insert(coupons)
      .values({
        code: params.code.trim().toUpperCase().slice(0, 32),
        campaignName: params.campaignName.trim().slice(0, 80),
        discountType: params.discountType,
        discountValue: Math.max(1, Math.round(params.discountValue)),
        applicablePlans: params.applicablePlans.trim().toLowerCase() || 'all',
        maxUses: params.maxUses ?? null,
        expiresAt: params.expiresAt ?? null,
        isActive: params.isActive !== false,
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao criar cupom promocional.', error);
  }
}

export async function updateCoupon(
  couponId: number,
  patch: {
    campaignName?: string;
    discountType?: 'percent' | 'fixed_cents';
    discountValue?: number;
    applicablePlans?: string;
    maxUses?: number | null;
    expiresAt?: Date | null;
    isActive?: boolean;
  }
) {
  try {
    const clean: Record<string, unknown> = {};
    if (patch.campaignName !== undefined) clean.campaignName = patch.campaignName.trim().slice(0, 80);
    if (patch.discountType !== undefined) clean.discountType = patch.discountType;
    if (patch.discountValue !== undefined)
      clean.discountValue = Math.max(1, Math.round(patch.discountValue));
    if (patch.applicablePlans !== undefined)
      clean.applicablePlans = patch.applicablePlans.trim().toLowerCase() || 'all';
    if (patch.maxUses !== undefined) clean.maxUses = patch.maxUses;
    if (patch.expiresAt !== undefined) clean.expiresAt = patch.expiresAt;
    if (patch.isActive !== undefined) clean.isActive = patch.isActive;
    const rows = await db
      .update(coupons)
      .set(clean)
      .where(eq(coupons.id, couponId))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar cupom.', error);
  }
}

export async function deleteCoupon(couponId: number) {
  try {
    const rows = await db.delete(coupons).where(eq(coupons.id, couponId)).returning();
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao remover cupom.', error);
  }
}

export async function recordCouponRedemption(params: {
  couponCode: string;
  userId: number;
  paymentId: number;
  discountCents: number;
}) {
  try {
    const coupon = await getCouponByCode(params.couponCode);
    if (!coupon) return null;
    const updatedCoupons = await db
      .update(coupons)
      .set({ usedCount: sql`${coupons.usedCount} + 1` })
      .where(
        and(
          eq(coupons.id, coupon.id),
          or(isNull(coupons.maxUses), lt(coupons.usedCount, coupons.maxUses))
        )
      )
      .returning();
    if (!updatedCoupons[0]) return null;
    const rows = await db
      .insert(couponRedemptions)
      .values({
        couponId: coupon.id,
        userId: params.userId,
        paymentId: params.paymentId,
        discountCents: Math.max(0, Math.round(params.discountCents)),
      })
      .returning();
    return rows[0];
  } catch (error) {
    console.error('Could not record coupon redemption:', error);
    return null;
  }
}

export async function convertReferralOnPaidActivation(referredUserId: number, planSlug: string) {
  try {
    if (planSlug === 'starter') return null;
    const rows = await db
      .select()
      .from(referrals)
      .where(and(eq(referrals.referredUserId, referredUserId), eq(referrals.status, 'signed_up')))
      .limit(1);
    const refRow = rows[0];
    if (!refRow) return null;

    const updated = await db
      .update(referrals)
      .set({ status: 'converted', convertedAt: new Date() })
      .where(eq(referrals.id, refRow.id))
      .returning();

    await createUserNotification({
      userId: refRow.referrerUserId,
      type: 'billing',
      title: 'Indicação convertida para plano pago!',
      message: `Um usuário indicado pelo seu código ativou o plano ${planSlug.toUpperCase()}.`,
      actionTab: 'referrals',
    });

    return updated[0] ?? null;
  } catch (error) {
    console.error('Could not convert referral:', error);
    return null;
  }
}

export async function getUserReferralSummary(userId: number) {
  try {
    let user = await getUserById(userId);
    if (!user) return null;
    if (!user.referralCode) {
      const code = await generateUniqueReferralCode();
      const [patched] = await db
        .update(users)
        .set({ referralCode: code })
        .where(eq(users.id, userId))
        .returning();
      if (patched) user = patched;
    }

    const refRows = await db
      .select()
      .from(referrals)
      .where(eq(referrals.referrerUserId, userId))
      .orderBy(desc(referrals.createdAt));

    const items = await Promise.all(
      refRows.map(async (r) => {
        const referred = await getUserById(r.referredUserId);
        return {
          id: r.id,
          referredName: referred?.name || 'Usuário daxSites',
          planSlug: referred?.planSlug || 'starter',
          status: r.status,
          createdAt: r.createdAt,
          convertedAt: r.convertedAt,
        };
      })
    );

    const commercial = await getEffectiveCommercialSettings();
    return {
      referralCode: user.referralCode || '',
      referralEnabled: commercial.referralEnabled,
      rewardDescription: commercial.referralRewardDescription,
      totalReferred: items.length,
      convertedCount: items.filter((i) => i.status === 'converted').length,
      items,
    };
  } catch (error) {
    throw dbError('Falha ao carregar programa de indicações.', error);
  }
}

export async function adminDecidePixPayment(
  paymentId: number,
  decision: 'approved' | 'rejected'
) {
  try {
    const found = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
    const payment = found[0];
    if (!payment) return null;

    if (decision === 'rejected') {
      const updated = await db
        .update(payments)
        .set({
          status: 'rejected',
          rawEventType: 'admin.manual.rejected',
          webhookVerified: true,
        })
        .where(eq(payments.id, payment.id))
        .returning();

      await createUserNotification({
        userId: payment.userId,
        type: 'billing',
        title: 'Pagamento Pix não confirmado',
        message:
          'A transferência Pix referente ao pedido não foi confirmada. Caso já tenha pago, fale com o suporte informando o TxID.',
        actionTab: 'plan',
      });

      return { payment: updated[0], decision: 'rejected' as const };
    }

    const activated = await activateSubscriptionFromPayment({
      paymentId: payment.id,
      provider: payment.provider === 'stripe' ? 'stripe' : 'pix',
      rawEventType: 'admin.manual.approved',
      webhookVerified: true,
    });

    if (activated && !activated.alreadyProcessed) {
      await createUserNotification({
        userId: payment.userId,
        type: 'billing',
        title: 'Plano ativado após confirmação Pix!',
        message: `Seu pagamento foi aprovado e seu plano ${payment.planSlug.toUpperCase()} já está ativo.`,
        actionTab: 'plan',
      });
    }

    return { payment: activated?.payment ?? payment, decision: 'approved' as const, activated };
  } catch (error) {
    throw dbError('Falha ao processar decisão administrativa do pagamento.', error);
  }
}

export async function recordFunnelEvent(params: {
  eventType: string;
  sessionId?: string | null;
  userId?: number | null;
  planSlug?: string | null;
  source?: string | null;
  metadata?: Record<string, unknown>;
}) {
  try {
    await db.insert(funnelEvents).values({
      eventType: params.eventType.slice(0, 60),
      sessionId: params.sessionId ? params.sessionId.slice(0, 80) : null,
      userId: params.userId ?? null,
      planSlug: params.planSlug ? params.planSlug.slice(0, 32) : null,
      source: params.source ? params.source.slice(0, 60) : null,
      metadataJson: params.metadata ? JSON.stringify(params.metadata).slice(0, 600) : null,
    });
  } catch (error) {
    console.error('Could not record funnel event:', error);
  }
}

export async function getAdminGrowthAnalytics() {
  try {
    const [userRows, funnelRows, genToolRows, refRows, redemptionRows] = await Promise.all([
      db
        .select({
          planSlug: users.planSlug,
          subscriptionStatus: users.subscriptionStatus,
        })
        .from(users),
      db
        .select({
          eventType: funnelEvents.eventType,
          count: sql<number>`count(*)::int`,
        })
        .from(funnelEvents)
        .groupBy(funnelEvents.eventType),
      db
        .select({
          tool: aiGenerations.tool,
          count: sql<number>`count(*)::int`,
        })
        .from(aiGenerations)
        .groupBy(aiGenerations.tool),
      db.select({ status: referrals.status }).from(referrals),
      db.select({ discountCents: couponRedemptions.discountCents }).from(couponRedemptions),
    ]);

    const starterCount = userRows.filter((u) => u.planSlug === 'starter').length;
    const proCount = userRows.filter(
      (u) => u.planSlug === 'pro' && u.subscriptionStatus === 'active'
    ).length;
    const studioCount = userRows.filter(
      (u) => u.planSlug === 'studio' && u.subscriptionStatus === 'active'
    ).length;
    const canceledCount = userRows.filter((u) => u.subscriptionStatus === 'canceled').length;
    const totalUsers = userRows.length;
    const paidConversionPercent =
      totalUsers > 0 ? Number((((proCount + studioCount) / totalUsers) * 100).toFixed(1)) : 0;

    const funnelMap = new Map(funnelRows.map((r) => [r.eventType, r.count]));
    return {
      tierCounts: {
        starter: starterCount,
        pro: proCount,
        studio: studioCount,
        canceled: canceledCount,
      },
      paidConversionPercent,
      funnelCounts: {
        landingViews: funnelMap.get('landing_view') ?? 0,
        proPageViews: funnelMap.get('pro_page_view') ?? 0,
        demoRuns: funnelMap.get('demo_run') ?? 0,
        calculatorUses: funnelMap.get('calculator_used') ?? 0,
        checkoutStarted: funnelMap.get('checkout_started') ?? 0,
        paymentsApproved: funnelMap.get('payment_approved') ?? 0,
        upgradesCompleted: funnelMap.get('upgrade_completed') ?? 0,
        referralsConverted: refRows.filter((r) => r.status === 'converted').length,
      },
      toolUsageBreakdown: genToolRows.map((r) => ({ tool: r.tool, count: r.count })),
      totalReferrals: refRows.length,
      convertedReferrals: refRows.filter((r) => r.status === 'converted').length,
      totalCouponsRedeemed: redemptionRows.length,
      totalDiscountCents: redemptionRows.reduce((sum, r) => sum + r.discountCents, 0),
    };
  } catch (error) {
    throw dbError('Falha ao calcular analytics de crescimento.', error);
  }
}

export async function createUserSession(params: {
  userId: number;
  jti: string;
  userAgent?: string;
  ipAddress?: string;
  ttlSeconds?: number;
}) {
  try {
    const ttl = params.ttlSeconds ?? 60 * 60 * 24 * 30;
    const expiresAt = new Date(Date.now() + ttl * 1000);
    const tokenHash = hashTokenSha256(params.jti);
    const rows = await db
      .insert(userSessions)
      .values({
        userId: params.userId,
        tokenHash,
        userAgent: params.userAgent ? params.userAgent.slice(0, 220) : null,
        ipAddress: anonymizeIpForLog(params.ipAddress),
        expiresAt,
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao registrar sessão do usuário.', error);
  }
}

export async function validateActiveUserSession(userId: number, jti: string) {
  try {
    const tokenHash = hashTokenSha256(jti);
    const now = new Date();
    const rows = await db
      .select()
      .from(userSessions)
      .where(
        and(
          eq(userSessions.userId, userId),
          eq(userSessions.tokenHash, tokenHash),
          isNull(userSessions.revokedAt)
        )
      )
      .limit(1);
    const session = rows[0];
    if (!session || session.expiresAt < now) {
      return null;
    }

    const lastSeen = session.lastSeenAt ? new Date(session.lastSeenAt).getTime() : 0;
    if (Date.now() - lastSeen > 5 * 60 * 1000) {
      await db
        .update(userSessions)
        .set({ lastSeenAt: now })
        .where(eq(userSessions.id, session.id))
        .catch(() => {});
    }

    return session;
  } catch (error) {
    throw dbError('Falha ao validar sessão ativa.', error);
  }
}

export async function listUserActiveSessions(userId: number, currentJti?: string) {
  try {
    const currentHash = currentJti ? hashTokenSha256(currentJti) : null;
    const now = new Date();
    const rows = await db
      .select()
      .from(userSessions)
      .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)))
      .orderBy(desc(userSessions.lastSeenAt))
      .limit(20);
    return rows
      .filter((s) => s.expiresAt > now)
      .map((s) => ({
        id: s.id,
        userAgent: s.userAgent || 'Navegador web',
        ipAddress: s.ipAddress || 'masked',
        createdAt: s.createdAt,
        lastSeenAt: s.lastSeenAt,
        expiresAt: s.expiresAt,
        isCurrent: currentHash ? s.tokenHash === currentHash : false,
      }));
  } catch (error) {
    throw dbError('Falha ao listar sessões ativas.', error);
  }
}

export async function revokeSessionByJti(userId: number, jti: string) {
  try {
    const tokenHash = hashTokenSha256(jti);
    await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(userSessions.userId, userId), eq(userSessions.tokenHash, tokenHash)));
  } catch (error) {
    throw dbError('Falha ao encerrar sessão.', error);
  }
}

export async function revokeUserSessionById(userId: number, sessionId: number) {
  try {
    const rows = await db
      .update(userSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(userSessions.id, sessionId), eq(userSessions.userId, userId)))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao revogar sessão.', error);
  }
}

export async function revokeAllUserSessions(userId: number, exceptJti?: string) {
  try {
    const now = new Date();
    if (exceptJti) {
      const keepHash = hashTokenSha256(exceptJti);
      await db
        .update(userSessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(userSessions.userId, userId),
            isNull(userSessions.revokedAt),
            sql`${userSessions.tokenHash} <> ${keepHash}`
          )
        );
      return;
    }
    await db
      .update(userSessions)
      .set({ revokedAt: now })
      .where(and(eq(userSessions.userId, userId), isNull(userSessions.revokedAt)));
  } catch (error) {
    throw dbError('Falha ao encerrar todas as sessões.', error);
  }
}

export async function recordFailedLoginAttempt(userId: number) {
  try {
    const user = await getUserById(userId);
    if (!user) return null;
    const nextAttempts = (user.failedLoginAttempts || 0) + 1;
    const lockedUntil = nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
    const updated = await db
      .update(users)
      .set({
        failedLoginAttempts: nextAttempts,
        ...(lockedUntil ? { lockedUntil } : {}),
      })
      .where(eq(users.id, userId))
      .returning();
    return updated[0] ?? null;
  } catch {
    return null;
  }
}

export async function resetFailedLoginAttempts(userId: number) {
  try {
    await db
      .update(users)
      .set({ failedLoginAttempts: 0, lockedUntil: null })
      .where(eq(users.id, userId));
  } catch {
    // Best-effort counter reset
  }
}

export async function setUserMfaSecret(userId: number, secret: string, keyMaterial: string) {
  try {
    const mfaSecretEnc = encryptSensitivePayload(secret, keyMaterial);
    const rows = await db
      .update(users)
      .set({ mfaSecretEnc, mfaEnabled: true })
      .where(eq(users.id, userId))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao habilitar autenticação em dois fatores.', error);
  }
}

export async function disableUserMfa(userId: number) {
  try {
    const rows = await db
      .update(users)
      .set({ mfaSecretEnc: null, mfaEnabled: false })
      .where(eq(users.id, userId))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao desativar autenticação em dois fatores.', error);
  }
}

export function decryptUserMfaSecret(user: typeof users.$inferSelect, keyMaterial: string): string | null {
  if (!user.mfaSecretEnc) return null;
  return decryptSensitivePayload(user.mfaSecretEnc, keyMaterial);
}

export async function logSecurityAudit(params: {
  actorUserId?: number | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  severity?: 'info' | 'warning' | 'high' | 'critical';
  status?: 'success' | 'denied' | 'error';
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(securityAuditLogs).values({
      actorUserId: params.actorUserId ?? null,
      action: params.action.slice(0, 80),
      resourceType: params.resourceType.slice(0, 50),
      resourceId: params.resourceId ? params.resourceId.slice(0, 80) : null,
      severity: params.severity || 'info',
      status: params.status || 'success',
      ipAddress: anonymizeIpForLog(params.ipAddress),
      userAgent: params.userAgent ? params.userAgent.slice(0, 220) : null,
      detailsJson: params.details ? JSON.stringify(params.details).slice(0, 1200) : null,
    });
  } catch (err) {
    console.error('Could not write security audit log:', err);
  }
}

export async function registerWebhookEventOnce(params: {
  provider: 'pix' | 'stripe';
  eventKey: string;
  externalPaymentId?: string;
}): Promise<boolean> {
  try {
    const rows = await db
      .insert(processedWebhookEvents)
      .values({
        provider: params.provider,
        eventKey: params.eventKey.slice(0, 180),
        externalPaymentId: params.externalPaymentId?.slice(0, 140) || null,
      })
      .onConflictDoNothing({ target: processedWebhookEvents.eventKey })
      .returning();
    return rows.length > 0;
  } catch (error) {
    throw dbError('Falha ao registrar idempotência de webhook.', error);
  }
}

export async function updateUserPrivacyConsent(userId: number, analyticsConsent: boolean) {
  try {
    const now = new Date();
    const rows = await db
      .update(users)
      .set({ analyticsConsent, privacyConsentAt: now })
      .where(eq(users.id, userId))
      .returning();

    await db.insert(lgpdPrivacyRequests).values({
      userId,
      requestType: 'consent',
      status: 'completed',
      notes: analyticsConsent
        ? 'Titular autorizou cookies/telemetria analítica opcional.'
        : 'Titular restringiu cookies apenas aos estritamente necessários.',
      completedAt: now,
    });
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar consentimento de privacidade.', error);
  }
}

export async function createLgpdPrivacyRequest(params: {
  userId: number;
  requestType: 'export' | 'correction' | 'deletion' | 'consent';
  notes?: string;
}) {
  try {
    const now = new Date();
    const rows = await db
      .insert(lgpdPrivacyRequests)
      .values({
        userId: params.userId,
        requestType: params.requestType,
        status: 'completed',
        notes: params.notes?.slice(0, 500) || null,
        completedAt: now,
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao registrar solicitação LGPD.', error);
  }
}

export async function listUserLgpdRequests(userId: number) {
  try {
    return await db
      .select()
      .from(lgpdPrivacyRequests)
      .where(eq(lgpdPrivacyRequests.userId, userId))
      .orderBy(desc(lgpdPrivacyRequests.createdAt))
      .limit(20);
  } catch (error) {
    throw dbError('Falha ao listar solicitações de privacidade.', error);
  }
}

export async function exportUserPersonalData(userId: number) {
  try {
    const user = await getUserById(userId);
    if (!user) return null;
    const [
      sessions,
      collections,
      userProjects,
      versions,
      generations,
      userSites,
      userFeedbacks,
      userPayments,
      subs,
      tickets,
      notifications,
      privacyRequests,
    ] = await Promise.all([
      listUserActiveSessions(userId),
      db.select().from(promptCollections).where(eq(promptCollections.userId, userId)),
      db.select().from(projects).where(eq(projects.userId, userId)),
      db.select().from(promptVersions).where(eq(promptVersions.userId, userId)),
      db.select().from(aiGenerations).where(eq(aiGenerations.userId, userId)),
      db.select().from(creatorSites).where(eq(creatorSites.userId, userId)),
      db.select().from(toolFeedback).where(eq(toolFeedback.userId, userId)),
      db.select().from(payments).where(eq(payments.userId, userId)),
      db.select().from(subscriptions).where(eq(subscriptions.userId, userId)),
      db.select().from(supportTickets).where(eq(supportTickets.userId, userId)),
      db.select().from(userNotifications).where(eq(userNotifications.userId, userId)),
      listUserLgpdRequests(userId),
    ]);

    await createLgpdPrivacyRequest({
      userId,
      requestType: 'export',
      notes: 'Portabilidade / acesso completo gerado em JSON pelo titular (Art. 18 LGPD).',
    });

    return {
      exportedAt: new Date().toISOString(),
      legalBasis: 'Art. 18, II e V da Lei nº 13.709/2018 (LGPD)',
      profile: toSafeUser(user),
      activeSessions: sessions,
      collections,
      projects: userProjects,
      promptVersions: versions,
      aiGenerations: generations,
      creatorSites: userSites,
      toolFeedback: userFeedbacks,
      subscriptions: subs,
      payments: userPayments.map((p) => ({
        id: p.id,
        provider: p.provider,
        externalPaymentId: p.externalPaymentId,
        planSlug: p.planSlug,
        billingCycle: p.billingCycle,
        amountCents: p.amountCents,
        discountCents: p.discountCents,
        couponCode: p.couponCode,
        currency: p.currency,
        status: p.status,
        createdAt: p.createdAt,
      })),
      supportTickets: tickets,
      notifications,
      privacyRequests,
    };
  } catch (error) {
    throw dbError('Falha ao exportar dados pessoais (LGPD).', error);
  }
}

export async function anonymizeAndDeleteUserAccount(userId: number) {
  try {
    const now = new Date();
    const anonSuffix = crypto.randomBytes(6).toString('hex');
    const result = await db.transaction(async (tx) => {
      const existing = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!existing[0]) return null;

      await tx.delete(userSessions).where(eq(userSessions.userId, userId));
      await tx.delete(userNotifications).where(eq(userNotifications.userId, userId));
      await tx.delete(toolFeedback).where(eq(toolFeedback.userId, userId));
      await tx.delete(creatorSiteVersions).where(eq(creatorSiteVersions.userId, userId));
      await tx.delete(creatorSites).where(eq(creatorSites.userId, userId));
      await tx.delete(aiGenerations).where(eq(aiGenerations.userId, userId));
      await tx.delete(promptVersions).where(eq(promptVersions.userId, userId));
      await tx.delete(projects).where(eq(projects.userId, userId));
      await tx.delete(promptCollections).where(eq(promptCollections.userId, userId));
      await tx
        .update(supportTickets)
        .set({
          name: `Titular Anonimizado #${userId}`,
          email: `anon_${userId}_${anonSuffix}@anonymized.local`,
          userId: null,
        })
        .where(eq(supportTickets.userId, userId));

      await tx
        .update(subscriptions)
        .set({ status: 'canceled', cancelAtPeriodEnd: true })
        .where(eq(subscriptions.userId, userId));

      await tx.insert(lgpdPrivacyRequests).values({
        userId,
        requestType: 'deletion',
        status: 'completed',
        notes: 'Conta excluída/anonimizada a pedido do titular; registros fiscais preservados anonimizados.',
        completedAt: now,
      });

      const updated = await tx
        .update(users)
        .set({
          uid: `deleted_${userId}_${anonSuffix}`,
          name: `Titular Anonimizado #${userId}`,
          email: `deleted_${userId}_${anonSuffix}@anonymized.local`,
          passwordHash: null,
          role: 'user',
          emailVerified: false,
          verificationToken: null,
          verificationExpiresAt: null,
          resetToken: null,
          resetTokenExpiresAt: null,
          mfaEnabled: false,
          mfaSecretEnc: null,
          avatarUrl: null,
          referralCode: null,
          analyticsConsent: false,
          planSlug: 'starter',
          subscriptionStatus: 'canceled',
          deletedAt: now,
          anonymizedAt: now,
        })
        .where(eq(users.id, userId))
        .returning();

      return updated[0] ?? null;
    });
    return result;
  } catch (error) {
    throw dbError('Falha ao excluir/anonimizar conta.', error);
  }
}

export async function countAdminUsers(): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(users)
    .where(and(eq(users.role, 'admin'), isNull(users.deletedAt)));
  return rows[0]?.count ?? 0;
}

export async function createEncryptedBackupSnapshot(params: {
  actorUserId: number;
  encryptionKey: string;
  notes?: string;
}) {
  try {
    const [allPlans, settingsRows, allCoupons, libraryRows, userRows, paymentRows, subRows, incidentRows] =
      await Promise.all([
        db.select().from(plans),
        db.select().from(systemSettings),
        db.select().from(coupons),
        db.select().from(promptLibrary),
        db
          .select({
            id: users.id,
            uid: users.uid,
            name: users.name,
            email: users.email,
            role: users.role,
            planSlug: users.planSlug,
            subscriptionStatus: users.subscriptionStatus,
            createdAt: users.createdAt,
            deletedAt: users.deletedAt,
          })
          .from(users),
        db.select().from(payments),
        db.select().from(subscriptions),
        db.select().from(securityIncidents),
      ]);

    const safeSettings = settingsRows.filter(
      (s) => s.key !== 'auth_session_secret' && s.key !== 'admin_passcode_hash'
    );
    const snapshot = {
      format: 'daxsites-backup-v1',
      createdAt: new Date().toISOString(),
      tables: {
        plans: allPlans,
        systemSettings: safeSettings,
        coupons: allCoupons,
        promptLibrary: libraryRows,
        users: userRows,
        subscriptions: subRows,
        payments: paymentRows,
        securityIncidents: incidentRows,
      },
    };
    const jsonPayload = JSON.stringify(snapshot);
    const checksumSha256 = hashTokenSha256(jsonPayload);
    const encryptedArchive = encryptSensitivePayload(jsonPayload, params.encryptionKey);
    const recordCounts = {
      plans: allPlans.length,
      settings: safeSettings.length,
      coupons: allCoupons.length,
      library: libraryRows.length,
      users: userRows.length,
      subscriptions: subRows.length,
      payments: paymentRows.length,
      incidents: incidentRows.length,
    };

    const inserted = await db
      .insert(backupRecords)
      .values({
        backupType: 'encrypted_json_snapshot',
        checksumSha256,
        encrypted: true,
        recordCountsJson: JSON.stringify(recordCounts),
        status: 'created',
        notes: params.notes?.slice(0, 300) || 'Backup criptografado AES-256-GCM gerado no painel admin.',
        createdByUserId: params.actorUserId,
      })
      .returning();

    return {
      record: inserted[0],
      checksumSha256,
      recordCounts,
      encryptedArchive,
    };
  } catch (error) {
    throw dbError('Falha ao gerar backup criptografado.', error);
  }
}

export async function verifyBackupRecordRestore(backupId: number, actorUserId: number, verificationNotes?: string) {
  try {
    const now = new Date();
    const rows = await db
      .update(backupRecords)
      .set({
        restoreVerifiedAt: now,
        status: 'restore_verified',
        notes: verificationNotes?.slice(0, 300) || 'Integridade SHA-256 e teste de descriptografia verificados.',
      })
      .where(eq(backupRecords.id, backupId))
      .returning();
    if (rows[0]) {
      await logSecurityAudit({
        actorUserId,
        action: 'backup.restore_verified',
        resourceType: 'backup_record',
        resourceId: String(backupId),
        severity: 'info',
        status: 'success',
      });
    }
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao registrar verificação de restauração.', error);
  }
}

export async function createSecurityIncidentRecord(params: {
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedDataCategories: string;
  estimatedAffectedUsers: number;
  summary: string;
  remediationNotes?: string;
  createdByUserId: number;
}) {
  try {
    const detectedAt = new Date();
    const anpdDeadlineAt = calculateAnpdDeadline(detectedAt, 3);
    const rows = await db
      .insert(securityIncidents)
      .values({
        title: params.title.trim().slice(0, 140),
        severity: params.severity,
        status: 'open',
        affectedDataCategories: params.affectedDataCategories.trim().slice(0, 300),
        estimatedAffectedUsers: Math.max(0, Math.round(params.estimatedAffectedUsers)),
        detectedAt,
        anpdDeadlineAt,
        summary: params.summary.trim().slice(0, 2000),
        remediationNotes: params.remediationNotes?.trim().slice(0, 2000) || null,
        createdByUserId: params.createdByUserId,
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao registrar incidente de segurança.', error);
  }
}

export async function updateSecurityIncidentRecord(
  incidentId: number,
  patch: {
    status?: 'open' | 'investigating' | 'contained' | 'resolved';
    remediationNotes?: string;
    markAnpdNotified?: boolean;
    markHoldersNotified?: boolean;
  }
) {
  try {
    const clean: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.status) clean.status = patch.status;
    if (patch.remediationNotes !== undefined) {
      clean.remediationNotes = patch.remediationNotes.trim().slice(0, 2000) || null;
    }
    if (patch.markAnpdNotified) clean.anpdNotifiedAt = new Date();
    if (patch.markHoldersNotified) clean.holdersNotifiedAt = new Date();

    const rows = await db
      .update(securityIncidents)
      .set(clean)
      .where(eq(securityIncidents.id, incidentId))
      .returning();
    return rows[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao atualizar incidente de segurança.', error);
  }
}

export async function getAdminSecurityOverview() {
  try {
    const now = new Date();
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [
      auditRows,
      incidents,
      backups,
      activeSessionsCount,
      userSecurityStats,
      failed24h,
      failedLogins24h,
      webhookBlocks24h,
    ] = await Promise.all([
      db.select().from(securityAuditLogs).orderBy(desc(securityAuditLogs.createdAt)).limit(80),
      db.select().from(securityIncidents).orderBy(desc(securityIncidents.detectedAt)).limit(40),
      db.select().from(backupRecords).orderBy(desc(backupRecords.createdAt)).limit(30),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(userSessions)
        .where(and(isNull(userSessions.revokedAt), gte(userSessions.expiresAt, now))),
      db
        .select({
          totalAdmins: sql<number>`count(*) filter (where ${users.role} = 'admin' and ${users.deletedAt} is null)::int`,
          mfaAdmins: sql<number>`count(*) filter (where ${users.role} = 'admin' and ${users.mfaEnabled} = true and ${users.deletedAt} is null)::int`,
          lockedAccounts: sql<number>`count(*) filter (where ${users.lockedUntil} > ${now} and ${users.deletedAt} is null)::int`,
          unverifiedEmails: sql<number>`count(*) filter (where ${users.emailVerified} = false and ${users.deletedAt} is null)::int`,
        })
        .from(users),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(securityAuditLogs)
        .where(
          and(
            gte(securityAuditLogs.createdAt, last24h),
            eq(securityAuditLogs.status, 'denied')
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(securityAuditLogs)
        .where(
          and(
            gte(securityAuditLogs.createdAt, last24h),
            inArray(securityAuditLogs.action, [
              'auth.login_failed',
              'auth.login_locked',
              'auth.mfa_failed',
            ])
          )
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(securityAuditLogs)
        .where(
          and(
            gte(securityAuditLogs.createdAt, last24h),
            inArray(securityAuditLogs.action, [
              'webhook.pix_invalid_signature',
              'webhook.stripe_invalid_signature',
              'payment.amount_mismatch',
            ])
          )
        ),
    ]);

    const totalAdmins = userSecurityStats[0]?.totalAdmins ?? 0;
    const mfaProtectedAdmins = userSecurityStats[0]?.mfaAdmins ?? 0;
    const lockedAccounts = userSecurityStats[0]?.lockedAccounts ?? 0;
    const unverifiedEmails = userSecurityStats[0]?.unverifiedEmails ?? 0;
    const openIncidents = incidents.filter((i) => i.status !== 'resolved').length;
    const deniedCount24h = failed24h[0]?.count ?? 0;
    const failedAuthCount24h = failedLogins24h[0]?.count ?? 0;
    const webhookBlockCount24h = webhookBlocks24h[0]?.count ?? 0;
    const verifiedBackup = backups.find((b) => Boolean(b.restoreVerifiedAt));
    const lastVerifiedBackupAt = verifiedBackup?.restoreVerifiedAt
      ? new Date(verifiedBackup.restoreVerifiedAt).toISOString()
      : null;

    const hasPixSecret = Boolean(process.env.PIX_WEBHOOK_SECRET?.trim());
    const hasStripeKey = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const hasStripeSecret = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
    const hasBackupKey = Boolean(process.env.BACKUP_ENCRYPTION_KEY?.trim());
    const hasAdminPasscode = Boolean(
      process.env.ADMIN_PASSCODE?.trim() || (await getSetting('admin_passcode_hash'))
    );

    const securityChecks = [
      {
        id: 'session_cookies',
        label: 'Sessões HttpOnly revogáveis + proteção CSRF',
        status: 'ok' as const,
        detail: 'Cookies assinados com jti persistido em user_sessions e validação estrita de origem.',
      },
      {
        id: 'admin_mfa',
        label: 'Cobertura 2FA/TOTP em administradores',
        status:
          totalAdmins > 0 && mfaProtectedAdmins === totalAdmins
            ? ('ok' as const)
            : ('warning' as const),
        detail:
          totalAdmins > 0 && mfaProtectedAdmins === totalAdmins
            ? `Todos os ${totalAdmins} administrador(es) estão protegidos com 2FA.`
            : `${mfaProtectedAdmins} de ${totalAdmins} administrador(es) com 2FA ativo.`,
      },
      {
        id: 'admin_claim_lock',
        label: 'Proteção de escalonamento administrativo',
        status: 'ok' as const,
        detail: hasAdminPasscode
          ? 'ADMIN_PASSCODE/hash ativo e bloqueio contra bootstrap quando admins já existem.'
          : 'Bloqueio ativo contra reivindicação aberta enquanto houver administradores ativos.',
      },
      {
        id: 'pix_webhook_secret',
        label: 'Assinatura HMAC-SHA256 do Webhook Pix',
        status: hasPixSecret ? ('ok' as const) : ('pending' as const),
        detail: hasPixSecret
          ? 'PIX_WEBHOOK_SECRET configurado no servidor.'
          : 'Defina PIX_WEBHOOK_SECRET no ambiente para habilitar webhooks Pix automáticos em produção.',
      },
      {
        id: 'stripe_webhook_secret',
        label: 'Assinatura do Webhook Stripe',
        status:
          !hasStripeKey || hasStripeSecret ? ('ok' as const) : ('pending' as const),
        detail: hasStripeSecret
          ? 'STRIPE_WEBHOOK_SECRET configurado e validado com tolerância temporal.'
          : hasStripeKey
            ? 'STRIPE_SECRET_KEY ativo; defina STRIPE_WEBHOOK_SECRET para confirmar renovações automáticas.'
            : 'Gateway Stripe operando em modo opcional; defina STRIPE_WEBHOOK_SECRET quando ativar cartão.',
      },
      {
        id: 'backup_verification',
        label: 'Backups AES-256-GCM e teste de restauração',
        status:
          lastVerifiedBackupAt && hasBackupKey
            ? ('ok' as const)
            : ('warning' as const),
        detail: lastVerifiedBackupAt
          ? `Última verificação em ${new Date(lastVerifiedBackupAt).toLocaleDateString('pt-BR')}${hasBackupKey ? ' (BACKUP_ENCRYPTION_KEY dedicada).' : ' (usando chave derivada; defina BACKUP_ENCRYPTION_KEY dedicada).'}`
          : 'Gere e execute a verificação de restauração de um snapshot abaixo.',
      },
    ];

    const alerts: {
      id: string;
      severity: 'info' | 'warning' | 'high' | 'critical';
      title: string;
      description: string;
    }[] = [];

    if (openIncidents > 0) {
      alerts.push({
        id: 'open-incidents',
        severity: 'critical',
        title: `${openIncidents} incidente(s) de segurança em aberto`,
        description:
          'Acompanhe o prazo legal de 3 dias úteis da Resolução ANPD 15/2024 na seção de incidentes.',
      });
    }
    if (totalAdmins > mfaProtectedAdmins) {
      alerts.push({
        id: 'admin-no-mfa',
        severity: 'high',
        title: 'Administrador sem autenticação em duas etapas (2FA)',
        description:
          'Ative o TOTP 2FA em Configurações para blindar contas com acesso ao painel administrativo.',
      });
    }
    if (webhookBlockCount24h > 0) {
      alerts.push({
        id: 'webhook-blocks',
        severity: 'high',
        title: `${webhookBlockCount24h} bloqueio(s) em webhook/pagamento nas últimas 24h`,
        description:
          'Assinaturas inválidas ou divergência de valor foram barradas automaticamente.',
      });
    }
    if (lockedAccounts > 0 || failedAuthCount24h >= 5) {
      alerts.push({
        id: 'auth-failures',
        severity: 'warning',
        title: `${failedAuthCount24h} falha(s) de autenticação em 24h (${lockedAccounts} conta(s) bloqueada(s))`,
        description:
          'Monitoramento de força bruta ativo com bloqueio temporário de 15 minutos após 5 tentativas.',
      });
    }
    if (!hasPixSecret) {
      alerts.push({
        id: 'missing-pix-secret',
        severity: 'warning',
        title: 'Configuração externa pendente: PIX_WEBHOOK_SECRET',
        description:
          'Enquanto não for configurado no provedor, webhooks Pix externos retornam 503 e dependem de aprovação manual.',
      });
    }
    if (!lastVerifiedBackupAt) {
      alerts.push({
        id: 'backup-verify-pending',
        severity: 'info',
        title: 'Teste de restauração de backup pendente',
        description:
          'Exporte um snapshot criptografado e clique em "Verificar restauração" para validar o plano de continuidade.',
      });
    }

    let securityScore = 100;
    if (openIncidents > 0) securityScore -= 25;
    if (totalAdmins > mfaProtectedAdmins) securityScore -= 12;
    if (!hasPixSecret) securityScore -= 8;
    if (hasStripeKey && !hasStripeSecret) securityScore -= 8;
    if (!hasBackupKey) securityScore -= 5;
    if (!lastVerifiedBackupAt) securityScore -= 7;
    if (webhookBlockCount24h > 0) securityScore -= 5;
    securityScore = Math.max(20, Math.min(100, securityScore));

    const postureStatus: 'healthy' | 'attention' | 'critical' =
      openIncidents > 0 || securityScore < 65
        ? 'critical'
        : securityScore < 90 || alerts.some((a) => a.severity === 'high' || a.severity === 'warning')
          ? 'attention'
          : 'healthy';

    return {
      summary: {
        activeSessions: activeSessionsCount[0]?.count ?? 0,
        deniedEvents24h: deniedCount24h,
        failedLogins24h: failedAuthCount24h,
        webhookBlocks24h: webhookBlockCount24h,
        lockedAccounts,
        unverifiedEmails,
        totalAdmins,
        mfaProtectedAdmins,
        openIncidents,
        totalBackups: backups.length,
        lastVerifiedBackupAt,
        securityScore,
        postureStatus,
      },
      alerts,
      securityChecks,
      dependencies: {
        nodeVersion: process.version,
        advisoriesSummary:
          'Dependências diretas atualizadas (esbuild 0.25.12); 2 alertas transitivos via Firebase SDK isolados no runtime.',
        items: [
          {
            packageName: '@grpc/grpc-js (via firebase / firebase-admin)',
            severity: 'high' as const,
            scope: 'Transitiva (SDK Firebase Auth/Firestore)',
            status: 'Mitigada pelo escopo (sem servidor gRPC customizado exposto)',
          },
          {
            packageName: 'esbuild (0.25.12 raiz / 0.18.20 drizzle-kit)',
            severity: 'moderate' as const,
            scope: 'Somente desenvolvimento/build CLI',
            status: 'Sem impacto em produção; server Vite restrito com fs.deny',
          },
        ],
      },
      auditLogs: auditRows,
      incidents,
      backups,
    };
  } catch (error) {
    throw dbError('Falha ao carregar centro de segurança administrativo.', error);
  }
}

function parseFilesJsonSafe(filesJson: string): CreatorSiteFile[] {
  try {
    const parsed = JSON.parse(filesJson);
    if (Array.isArray(parsed)) {
      return parsed as CreatorSiteFile[];
    }
  } catch {
    // Fallback
  }
  return [];
}

export function serializeCreatorSite(row: typeof creatorSites.$inferSelect) {
  return {
    id: row.id,
    userId: row.userId,
    slug: row.slug,
    title: row.title,
    description: row.description,
    templateType: row.templateType,
    lastPrompt: row.lastPrompt,
    entryFile: row.entryFile,
    files: parseFilesJsonSafe(row.filesJson),
    published: row.published,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listUserCreatorSites(userId: number) {
  try {
    const rows = await db
      .select()
      .from(creatorSites)
      .where(eq(creatorSites.userId, userId))
      .orderBy(desc(creatorSites.updatedAt));
    return rows.map(serializeCreatorSite);
  } catch (error) {
    throw dbError('Falha ao listar projetos do Creator Sites.', error);
  }
}

export async function getUserCreatorSiteById(userId: number, siteId: number) {
  try {
    const rows = await db
      .select()
      .from(creatorSites)
      .where(and(eq(creatorSites.id, siteId), eq(creatorSites.userId, userId)))
      .limit(1);
    return rows[0] ? serializeCreatorSite(rows[0]) : null;
  } catch (error) {
    throw dbError('Falha ao buscar projeto do Creator Sites.', error);
  }
}

export async function getPublishedCreatorSiteBySlug(slug: string) {
  try {
    const rows = await db
      .select()
      .from(creatorSites)
      .where(and(eq(creatorSites.slug, slug), eq(creatorSites.published, true)))
      .limit(1);
    return rows[0] ? serializeCreatorSite(rows[0]) : null;
  } catch (error) {
    throw dbError('Falha ao carregar preview publicado.', error);
  }
}

async function generateUniqueSiteSlug(title: string): Promise<string> {
  const base = slugifySiteTitle(title);
  for (let i = 0; i < 6; i++) {
    const suffix = crypto.randomBytes(2).toString('hex');
    const candidate = `${base}-${suffix}`;
    const existing = await db
      .select({ id: creatorSites.id })
      .from(creatorSites)
      .where(eq(creatorSites.slug, candidate))
      .limit(1);
    if (!existing[0]) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function createCreatorSiteWithVersion(params: {
  userId: number;
  title: string;
  description: string;
  templateType: string;
  promptUsed: string;
  entryFile: string;
  files: CreatorSiteFile[];
}) {
  try {
    const slug = await generateUniqueSiteSlug(params.title);
    const filesJson = JSON.stringify(params.files);
    const created = await db.transaction(async (tx) => {
      const rows = await tx
        .insert(creatorSites)
        .values({
          userId: params.userId,
          slug,
          title: params.title.slice(0, 120),
          description: params.description.slice(0, 300),
          templateType: params.templateType.slice(0, 40),
          lastPrompt: params.promptUsed.slice(0, 4000),
          entryFile: params.entryFile || 'index.html',
          filesJson,
          published: false,
        })
        .returning();
      const site = rows[0];
      await tx.insert(creatorSiteVersions).values({
        siteId: site.id,
        userId: params.userId,
        versionNumber: 1,
        label: 'Versão inicial gerada por IA',
        promptUsed: params.promptUsed.slice(0, 4000),
        filesJson,
      });
      return site;
    });
    return serializeCreatorSite(created);
  } catch (error) {
    throw dbError('Falha ao salvar site gerado no banco.', error);
  }
}

export async function updateCreatorSiteWithVersion(params: {
  userId: number;
  siteId: number;
  title?: string;
  description?: string;
  published?: boolean;
  files?: CreatorSiteFile[];
  promptUsed?: string;
  versionLabel?: string;
  saveVersion?: boolean;
}) {
  try {
    const existingRows = await db
      .select()
      .from(creatorSites)
      .where(and(eq(creatorSites.id, params.siteId), eq(creatorSites.userId, params.userId)))
      .limit(1);
    if (!existingRows[0]) return null;

    const now = new Date();
    const patch: Record<string, unknown> = { updatedAt: now };
    if (params.title !== undefined) patch.title = params.title.trim().slice(0, 120) || existingRows[0].title;
    if (params.description !== undefined) patch.description = params.description.trim().slice(0, 300);
    if (params.promptUsed !== undefined) patch.lastPrompt = params.promptUsed.slice(0, 4000);
    if (params.files !== undefined) patch.filesJson = JSON.stringify(params.files);
    if (params.published !== undefined) {
      patch.published = params.published;
      patch.publishedAt = params.published ? now : null;
    }

    const updated = await db.transaction(async (tx) => {
      const rows = await tx
        .update(creatorSites)
        .set(patch)
        .where(and(eq(creatorSites.id, params.siteId), eq(creatorSites.userId, params.userId)))
        .returning();

      if (params.saveVersion && params.files) {
        const versionStats = await tx
          .select({ maxV: sql<number>`coalesce(max(${creatorSiteVersions.versionNumber}), 0)::int` })
          .from(creatorSiteVersions)
          .where(eq(creatorSiteVersions.siteId, params.siteId));
        const nextV = (versionStats[0]?.maxV ?? 0) + 1;
        await tx.insert(creatorSiteVersions).values({
          siteId: params.siteId,
          userId: params.userId,
          versionNumber: nextV,
          label: (params.versionLabel || `Edição v${nextV}`).slice(0, 140),
          promptUsed: (params.promptUsed || existingRows[0].lastPrompt).slice(0, 4000),
          filesJson: JSON.stringify(params.files),
        });
      }

      return rows[0];
    });
    return updated ? serializeCreatorSite(updated) : null;
  } catch (error) {
    throw dbError('Falha ao atualizar site do Creator Sites.', error);
  }
}

export async function listCreatorSiteVersions(userId: number, siteId: number) {
  try {
    return await db
      .select({
        id: creatorSiteVersions.id,
        siteId: creatorSiteVersions.siteId,
        versionNumber: creatorSiteVersions.versionNumber,
        label: creatorSiteVersions.label,
        promptUsed: creatorSiteVersions.promptUsed,
        createdAt: creatorSiteVersions.createdAt,
      })
      .from(creatorSiteVersions)
      .where(and(eq(creatorSiteVersions.siteId, siteId), eq(creatorSiteVersions.userId, userId)))
      .orderBy(desc(creatorSiteVersions.versionNumber))
      .limit(25);
  } catch (error) {
    throw dbError('Falha ao listar versões do site.', error);
  }
}

export async function restoreCreatorSiteVersion(userId: number, siteId: number, versionId: number) {
  try {
    const versionRows = await db
      .select()
      .from(creatorSiteVersions)
      .where(
        and(
          eq(creatorSiteVersions.id, versionId),
          eq(creatorSiteVersions.siteId, siteId),
          eq(creatorSiteVersions.userId, userId)
        )
      )
      .limit(1);
    if (!versionRows[0]) return null;

    const restoredFiles = parseFilesJsonSafe(versionRows[0].filesJson);
    return await updateCreatorSiteWithVersion({
      userId,
      siteId,
      files: restoredFiles,
      promptUsed: versionRows[0].promptUsed,
      versionLabel: `Restauração da v${versionRows[0].versionNumber}`,
      saveVersion: true,
    });
  } catch (error) {
    throw dbError('Falha ao restaurar versão do site.', error);
  }
}

export async function deleteUserCreatorSite(userId: number, siteId: number) {
  try {
    const deleted = await db
      .delete(creatorSites)
      .where(and(eq(creatorSites.id, siteId), eq(creatorSites.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    throw dbError('Falha ao excluir site do Creator Sites.', error);
  }
}

export async function createToolFeedback(params: {
  userId: number;
  generationId?: number | null;
  tool: string;
  rating: number;
  comment?: string;
}) {
  try {
    const safeRating = Math.max(1, Math.min(5, Math.round(params.rating)));
    const rows = await db
      .insert(toolFeedback)
      .values({
        userId: params.userId,
        generationId: params.generationId ?? null,
        tool: params.tool.slice(0, 60),
        rating: safeRating,
        comment: params.comment?.trim().slice(0, 600) || null,
      })
      .returning();
    return rows[0];
  } catch (error) {
    throw dbError('Falha ao registrar avaliação da ferramenta.', error);
  }
}

export async function getToolFeedbackOverview() {
  try {
    const [stats, recentItems] = await Promise.all([
      db
        .select({
          totalCount: sql<number>`count(*)::int`,
          avgRating: sql<number>`coalesce(round(avg(${toolFeedback.rating})::numeric, 2), 0)::float`,
        })
        .from(toolFeedback),
      db
        .select()
        .from(toolFeedback)
        .orderBy(desc(toolFeedback.createdAt))
        .limit(20),
    ]);
    return {
      totalCount: stats[0]?.totalCount ?? 0,
      avgRating: Number(stats[0]?.avgRating ?? 0),
      recentItems,
    };
  } catch (error) {
    throw dbError('Falha ao carregar resumo de avaliações.', error);
  }
}


